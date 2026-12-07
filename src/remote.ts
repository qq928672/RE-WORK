// 雲端資料：開站時從 Cloudflare D1 讀取模擬信件、語意搜尋走 Workers AI＋Vectorize。
// API 連不上（本機開發、驗收、離線）時沿用打包的 source-data.json，並在介面標示「本機備援」。
import { aLaterMails, baseMails, ddr5 } from './data';
import type { CaseId, Mail } from './types';

const API = (import.meta.env.VITE_API_BASE ?? '').replace(/\/$/, '');

export interface MailRow {
  id: string; case_code: 'A' | 'B' | 'DDR5'; date: string; time: string; subject: string; subject_zh: string | null;
  from_raw: string; from_dept: string | null; from_name: string | null; to_raw: string | null; lang: 'ZH' | 'JP';
  body: string; body_zh: string | null; thread_group: string | null; stage: 'inbox' | 'after_send'; synthetic: number; source_locator: string | null;
}

export type DataSource =
  | { mode: 'remote'; count: number; ms: number; added: number; at: string }
  | { mode: 'local'; reason: string };

export let dataSource: DataSource = { mode: 'local', reason: '尚未連線' };

export const toCaseId = (code: string): CaseId => (code === 'DDR5' ? 'D' : (code as CaseId));
const nn = <T,>(v: T | null | undefined) => (v === null ? undefined : v);

/** 以資料庫內容覆寫同編號信件的文字欄位；資料庫新增的信件加入收件匣（附件仍為靜態檔） */
function apply(rows: MailRow[]): number {
  let added = 0;
  const all = [...baseMails, ...aLaterMails];
  for (const r of rows) {
    if (r.id === ddr5.customerReply.id) {
      Object.assign(ddr5.customerReply, { subject: r.subject, body: r.body, zh: r.body_zh ?? ddr5.customerReply.zh, date: r.date, time: r.time });
      continue;
    }
    const m = all.find((x) => x.id === r.id);
    const text = {
      date: r.date, time: r.time, subject: r.subject, subjectZh: nn(r.subject_zh), from: r.from_raw, to: r.to_raw ?? '',
      body: r.body, bodyZh: nn(r.body_zh),
    };
    if (m) {
      Object.assign(m, text);
      if (m.case !== 'D') Object.assign(m, { fromDept: r.from_dept ?? m.fromDept, fromName: r.from_name ?? m.fromName });
      continue;
    }
    if (r.stage !== 'inbox') continue;
    const c = toCaseId(r.case_code);
    const mail: Mail = {
      ...text, id: r.id, case: c, fromDept: r.from_dept ?? r.thread_group ?? '其他', fromName: r.from_name ?? r.from_raw,
      lang: r.lang, attachments: [], page: 0, locator: r.source_locator ?? 'Cloudflare D1 新增的信件',
      group: r.thread_group ?? r.from_dept ?? '其他', synthetic: !!r.synthetic,
    };
    baseMails.push(mail);
    added++;
  }
  return added;
}

/** 開站時呼叫：最多等 4 秒，失敗就用本機資料 */
export async function loadRemoteMails(): Promise<DataSource> {
  // 開發伺服器（含驗收）沒有 /api；除非指定 VITE_API_BASE，否則直接用本機資料
  if (import.meta.env.DEV && !API) return (dataSource = { mode: 'local', reason: '開發模式未連雲端 API' });
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 4000);
  try {
    const t0 = performance.now();
    const res = await fetch(`${API}/api/mails`, { signal: ctl.signal, headers: { Accept: 'application/json' } });
    if (!res.ok || !res.headers.get('content-type')?.includes('application/json')) throw new Error(`API 回應 ${res.status}`);
    const body = (await res.json()) as { mails: MailRow[]; ms: number };
    if (!Array.isArray(body.mails) || !body.mails.length) throw new Error('資料庫沒有信件');
    const added = apply(body.mails);
    dataSource = { mode: 'remote', count: body.mails.length, ms: Math.round(performance.now() - t0), added, at: new Date().toLocaleTimeString('zh-TW', { hour12: false }) };
  } catch (e) {
    dataSource = { mode: 'local', reason: e instanceof Error && e.name === 'AbortError' ? '連線逾時' : '未連上雲端 API' };
  } finally {
    clearTimeout(timer);
  }
  return dataSource;
}

export interface CloudHit { chunkId: string; kind?: 'mail' | 'att'; cell?: string | null; field?: string | null; fileName?: string; mailId: string; case: string; text: string; score: number; subject: string; date: string; time: string; group: string | null }
export interface CloudResult { hits: CloudHit[]; model: string; index: string; db: string; timing: { embed: number; vector: number; d1: number; total: number }; roundTrip: number }

export async function cloudSearch(q: string, c?: CaseId, k = 6, signal?: AbortSignal): Promise<CloudResult> {
  const p = new URLSearchParams({ q, k: String(k) });
  if (c) p.set('case', c === 'D' ? 'DDR5' : c);
  const t0 = performance.now();
  const res = await fetch(`${API}/api/search?${p}`, { signal });
  if (!res.ok) throw new Error(((await res.json().catch(() => null)) as { error?: string } | null)?.error ?? `HTTP ${res.status}`);
  const body = (await res.json()) as Omit<CloudResult, 'roundTrip'>;
  return { ...body, roundTrip: Math.round(performance.now() - t0) };
}

export interface AskCitation extends CloudHit { n: number }
export interface AskResult {
  q: string; model: string; answer: string | null; reason?: string; insufficient?: boolean; grounded?: boolean;
  citations: AskCitation[]; retrieved?: number;
  /** 已查核回答：讀自 D1 ask_cache（會前由同一模型產生並通過查核） */
  cached?: boolean; cachedAt?: string; cacheMs?: number;
  /** 以 cache=only 查詢且沒有已查核答案（伺服器不現場生成） */
  uncached?: boolean;
  timing: { embed: number; vector: number; d1: number; llm?: number; total: number }; roundTrip: number;
}

/** 搜尋問答：伺服器先語意搜尋，再由 Workers AI 語言模型只依取回的段落回答，並查核引用與數字 */
export async function cloudAsk(q: string, c?: CaseId, signal?: AbortSignal, live = false): Promise<AskResult> {
  const p = new URLSearchParams({ q });
  // 一律只讀已查核的快取答案；沒有快取時不現場生成（live 保留給管理用途）
  if (live) p.set('live', '1'); else p.set('cache', 'only');
  if (c) p.set('case', c === 'D' ? 'DDR5' : c);
  const t0 = performance.now();
  const res = await fetch(`${API}/api/ask?${p}`, { signal });
  if (!res.ok) throw new Error(((await res.json().catch(() => null)) as { error?: string } | null)?.error ?? `HTTP ${res.status}`);
  const body = (await res.json()) as Omit<AskResult, 'roundTrip'>;
  return { ...body, roundTrip: Math.round(performance.now() - t0) };
}
