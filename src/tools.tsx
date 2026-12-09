// 共用工具：數值來源追蹤、重要標註、語意搜尋
import { useEffect, useMemo, useState } from 'react';
import { attachments, attById, CASE_ORDER, CASES, mailById, mailsOf } from './data';
import { cloudAsk, cloudSearch, dataSource, toCaseId, type AskResult, type CloudResult } from './remote';
import { useStore } from './store';
import type { CaseId, Evidence, EvidenceRef, FollowItem, Mail } from './types';
import { Badge, inScope, ScopeEmpty, StatusBadge, useNav, useScopeFilter } from './ui';

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export const lit = (s: string) => new RegExp(esc(s));

function useExtra(c: CaseId): Mail[] {
  const { A, B, D } = useStore();
  return c === 'A' ? A.extraMails : c === 'B' ? B.extraMails : D.extraMails;
}

/** 證據 → 人看得懂的來源檔描述 */
export function describeRef(ref: EvidenceRef, extra: Mail[]): { icon: string; file: string; where: string } {
  if (ref.kind === 'att') {
    const a = attById(ref.id);
    return { icon: a?.type === 'xlsx' ? '📊' : '📄', file: a ? `${a.id}｜${a.fileName}` : ref.id, where: ref.cell ? `工作表「${a?.xlsx?.sheet ?? ''}」儲存格 ${ref.cell}` : ref.field ? `章節「${ref.field}」` : '全檔' };
  }
  const m = mailById(ref.id, extra);
  return { icon: '✉', file: m ? `${m.id}｜${m.subjectZh ?? m.subject}` : ref.id, where: m ? `${m.fromName}・${m.date.slice(5)} ${m.time}・${m.locator}` : '' };
}

export function SourceLine({ c, ev }: { c: CaseId; ev: Evidence }) {
  const { openEvidence } = useNav();
  const extra = useExtra(c);
  const d = describeRef(ev.ref, extra);
  const loc = ev.ref.kind === 'att' ? `${ev.ref.id}${ev.ref.cell ? ' ' + ev.ref.cell : ''}${ev.ref.field ? '・' + ev.ref.field : ''}` : ev.ref.id;
  return (
    <button className="src-line" onClick={() => openEvidence(c, ev.ref)} data-testid={`src-${loc}`} title="開啟來源並反白">
      <span className="src-icon">{d.icon}</span>
      <span className="src-text"><b>{d.file}</b><span className="small muted">{d.where}{ev.ref.kind === 'mail' && ev.ref.quote ? `・「${ev.ref.quote}」` : ''}</span></span>
      <span className="src-go">↗</span>
    </button>
  );
}

// ---------------- 數值與事實來源追蹤 ----------------
export interface Fact { label: string; re: RegExp; ev: Evidence[]; show?: string }
interface Trace { value: string; label: string; ev: Evidence[] }

const NUM_RE = /NT\$\s?[\d,]+|USD\s?[\d,]+|\d{1,2}:\d{2}|\d+\s*(?:席|筆|小時)|\d{1,2}\s*月\s*\d{1,2}\s*日|\d{1,2}\/\d{1,2}(?:\s*\d{1,2}:\d{2})?|\d{1,2}:\d{2}\s*[–-]\s*\d{1,2}:\d{2}|[\d,]+\s*(?:件|箱|包|本|支|店)|\d+\s*[％%]/g;

export function traceText(text: string, facts: Fact[]) {
  const spans: [number, number][] = [];
  const traced: Trace[] = [];
  for (const f of facts) {
    const re = new RegExp(f.re.source, f.re.flags.includes('g') ? f.re.flags : f.re.flags + 'g');
    let first = true;
    for (const m of text.matchAll(re)) {
      if (!m[0]) continue;
      spans.push([m.index!, m.index! + m[0].length]);
      if (first) { traced.push({ value: f.show ?? m[0].trim(), label: f.label, ev: f.ev }); first = false; }
    }
  }
  const untraced: string[] = [];
  for (const m of text.matchAll(NUM_RE)) {
    const s = m.index!; const e = s + m[0].length;
    if (!spans.some(([a, b]) => s >= a && e <= b) && !untraced.includes(m[0].trim())) untraced.push(m[0].trim());
  }
  return { traced, untraced };
}

export function SourceTrace({ c, text, facts }: { c: CaseId; text: string; facts: Fact[] }) {
  const { traced, untraced } = useMemo(() => traceText(text, facts), [text, facts]);
  const [open, setOpen] = useState(true);
  return (
    <div className="trace" data-testid="source-trace">
      <button className="trace-h" onClick={() => setOpen(!open)} aria-expanded={open}>
        <b>數值與事實來源</b>
        <span className="small muted">{traced.length} 項可追蹤{untraced.length ? `・${untraced.length} 項無來源` : ''}</span>
        <span className="small">{open ? '▴' : '▾'}</span>
      </button>
      {open && (
        <>
          <p className="small muted">草稿中的每個數值、日期與條件都對應到原始檔；點來源即開啟該檔並反白。</p>
          {traced.map((t, i) => (
            <div key={i} className="trace-row" data-testid="trace-row">
              <div className="trace-top"><span className="trace-v">{t.value}</span><span className="small muted">{t.label}</span></div>
              {t.ev.map((e, k) => <SourceLine key={k} c={c} ev={e} />)}
            </div>
          ))}
          {untraced.length > 0 && (
            <div className="note warn small" data-testid="trace-untraced">以下數值出現在草稿，但找不到對應來源，寄出前請人工確認：<b>{untraced.join('、')}</b></div>
          )}
        </>
      )}
    </div>
  );
}

// ---------------- 重要標註 ----------------
export function StarButton({ c, k, label, text }: { c: CaseId; k: string; label?: string; text?: string }) {
  const { stars, toggleStar, notify } = useStore();
  const on = stars[c].includes(k);
  return (
    <button className={`star-btn ${on ? 'on' : ''}`} aria-pressed={on} data-testid={`star-${k}`}
      onClick={() => { toggleStar(c, k); notify({ tone: 'info', title: on ? '已取消重要標註' : '已標註為重要', body: on ? undefined : `${label ?? k}・可在右欄「重要」分頁找到` }); }}>
      {on ? `★ 已標註${text ?? '重要'}` : `☆ 標註${text ?? '重要'}`}
    </button>
  );
}

/** 標註鍵：`mail:ID`、`mail:ID@@引文`、`att:ID`、`att:ID@@G6`、`att:ID@@欄位` */
export function starRef(k: string): EvidenceRef {
  const kind = k.slice(0, k.indexOf(':'));
  const rest = k.slice(k.indexOf(':') + 1);
  const [id, sub] = rest.split('@@');
  if (kind === 'att') return sub ? (/^[A-Z]+\d+$/.test(sub) ? { kind: 'att', id, cell: sub } : { kind: 'att', id, field: sub }) : { kind: 'att', id };
  return { kind: 'mail', id, quote: sub };
}

/** 選取原信中的一段文字並標註 */
export function StarSelection({ c, id, body }: { c: CaseId; id: string; body: string }) {
  const { toggleStar, notify } = useStore();
  return (
    <button className="star-btn" onMouseDown={(e) => e.preventDefault()} data-testid="star-selection"
      onClick={() => {
        const sel = (window.getSelection()?.toString() ?? '').trim();
        if (!sel) { notify({ tone: 'warn', title: '請先反白選取一段文字', body: '在信件內容中拖曳選取要標註的段落，再按此按鈕。' }); return; }
        if (!body.includes(sel)) { notify({ tone: 'warn', title: '只能標註同一段落內的文字' }); return; }
        toggleStar(c, `mail:${id}@@${sel}`);
        notify({ tone: 'info', title: '已標註段落', body: `「${sel.slice(0, 30)}${sel.length > 30 ? '…' : ''}」・可在「重要」分頁加備註` });
      }}>☆ 標註選取段落</button>
  );
}

export function ImportantTab({ c }: { c: CaseId }) {
  const { stars, toggleStar, starNotes, setStarNote } = useStore();
  const { openEvidence } = useNav();
  const extra = useExtra(c);
  const sf = useScopeFilter();
  const keys = stars[c].filter((k) => !sf || sf.has(starRef(k)));
  return (
    <div data-testid="important-tab">
      <h4>重要標註｜{keys.length} 項</h4>
      {sf && !keys.length && stars[c].length > 0 && <ScopeEmpty what="已標註的重要項目" />}
      {!keys.length && !(sf && stars[c].length) && <p className="muted small">尚未標註。可標註整封信、反白的段落、試算表儲存格或 PDF 欄位，並加上備註；這裡隨時一鍵開回。</p>}
      {keys.map((k) => {
        const ref = starRef(k);
        const d = describeRef(ref, extra);
        const scope = ref.kind === 'mail' ? (ref.quote ? '段落' : '整封信') : ref.cell ? `儲存格 ${ref.cell}` : ref.field ? `欄位「${ref.field}」` : '整份檔案';
        const nk = `${c}|${k}`;
        return (
          <div key={k} className="imp-card" data-testid={`imp-${ref.id}${ref.kind === 'att' && ref.cell ? '-' + ref.cell : ''}`}>
            <div className="imp-row">
              <button className="imp-main" onClick={() => openEvidence(c, ref)}>
                <span className="src-icon">{d.icon}</span>
                <span className="src-text"><b>{d.file}</b><span className="small muted"><Badge tone="neutral">{scope}</Badge> {ref.kind === 'mail' && ref.quote ? `「${ref.quote}」` : d.where}</span></span>
              </button>
              <button className="imp-x" title="取消標註" onClick={() => toggleStar(c, k)}>★</button>
            </div>
            <input className="imp-note" placeholder="加備註（例如：這格是爭議點，會上要確認）" value={starNotes[nk] ?? ''} onChange={(e) => setStarNote(c, k, e.target.value)} data-testid="imp-note" />
          </div>
        );
      })}
    </div>
  );
}

// ---------------- 語意搜尋（本機概念詞庫＋字詞相似度） ----------------
// 概念詞庫：一般商務用語的同義詞（含中英對照，供本機備援搜尋跨語言比對）；不針對特定題目或答案
const CONCEPTS: { keys: string[]; terms: string[]; name: string }[] = [
  { name: '價格／費用', keys: ['錢', '費', '成本', '價', '報價', '預算', '多少錢', 'price', 'cost', 'fee'], terms: ['價', '報價', 'USD', 'NT$', 'price', 'pricing', '定價', '牌價', '費用'] },
  { name: '折扣／優惠', keys: ['折扣', '打折', '優惠', '降價', '便宜', '%', '％', 'discount'], terms: ['折扣', 'discount', '%', '優惠'] },
  { name: '時間／期限', keys: ['何時', '什麼時候', '哪天', '期限', '截止', '日期', '幾點', '多久', '時程', 'when', 'date', 'deadline'], terms: ['前', '期限', '日期', ':00', '時程', '時間', 'days', 'date', '下一期', '次日', '明天', '今日'] },
  { name: '版本／規格', keys: ['版本', '哪一版', '最新', '規格', '舊版', '原本', '最早', 'version'], terms: ['v1.0', 'v2.0', '規格', '版本', '取代', '初版', '確認版'] },
  { name: '範圍／交付', keys: ['交付', '範圍', '本期', '這一階段', '下一期', '功能', '包含', 'scope', 'feature', 'include'], terms: ['本期', '下一期', '範圍', '交付', '功能', 'features', 'included', 'scope'] },
  { name: '審核／核准', keys: ['誰', '核准', '同意', '批准', '簽核', '決定', '審核', '關', 'approve', 'approved'], terms: ['核准', '審核', '同意', '主管', 'approved', 'approve', '確認'] },
  { name: '請假／人事', keys: ['休假', '請假', '假', '員工', '同仁', '人事', '排班', '班表'], terms: ['請假', '假別', '員工', '排班', '班別', '主檔'] },
  { name: '授權／帳號', keys: ['帳號', '授權', '席', '使用者', '人數', 'license', 'user', 'seat'], terms: ['授權', '席', 'licenses', 'users', '使用者'] },
  { name: '資料／隱私', keys: ['資料', '保存', '隱私', '匯出', '帶走', '刪除', '安全', '加密', 'data', 'retention', 'privacy'], terms: ['資料', '保存', 'data', 'retention', 'retained', 'export', 'encryption', '加密', 'delete'] },
  { name: '合約／條款', keys: ['合約', '條款', '協議', '法務', '結束', '終止', 'contract', 'agreement', 'terms'], terms: ['合約', '條款', 'Agreement', 'termination', 'clause', '法務', 'legal'] },
  { name: '承諾', keys: ['答應', '承諾', '保證', '說過', 'promise', 'commit'], terms: ['承諾', '會在', '前完成', '保證', '答應'] },
  { name: '補償／賠償', keys: ['補償', '賠償', '損失', '退款', 'compensation'], terms: ['補償', '賠償', '審查', 'compensation'] },
  { name: '異常／修復', keys: ['故障', '異常', '修復', '恢復', '修好', '事故', '問題', '狀況', 'outage', 'fix'], terms: ['異常', '修復', '恢復', '同步', '排查', '事件'] },
  { name: '數量', keys: ['多少', '幾', '數量', '筆', '件', '個'], terms: ['筆', '件', '席', '人', '數'] },
  { name: '進度／通知', keys: ['進度', '通知', '更新', '回報', 'update', 'status'], terms: ['進度', '更新', '通知', 'update'] },
  { name: '內部資訊', keys: ['內部', '機密', '毛利'], terms: ['內部', '成本', '毛利', '不得對外'] },
];
const STOP = /[？?。，,！!、\s]|什麼|哪些|哪個|哪|是否|有沒有|嗎|的|了|我|要|請|怎麼|目前|現在|會|被|如果|需要|可以|能|呢/g;

interface Doc { id: string; c: CaseId; text: string; title: string; kind: string; ref: EvidenceRef; follow?: FollowItem; mail?: Pick<Mail, 'id' | 'date' | 'time' | 'group'> }
export function buildDocs(c: CaseId, extra: Mail[], follow: FollowItem[]): Doc[] {
  const docs: Doc[] = [];
  for (const m of mailsOf(c, extra)) {
    for (const body of [m.body, m.bodyZh].filter(Boolean) as string[]) {
      for (const s of body.split(/\n|(?<=[。！？])/).map((x) => x.trim()).filter((x) => x.length >= 6)) {
        docs.push({ id: `${c}:${m.id}:${s}`, c, text: s, title: `${m.id}｜${m.subjectZh ?? m.subject}`, kind: '郵件', ref: { kind: 'mail', id: m.id, quote: s }, mail: { id: m.id, date: m.date, time: m.time, group: m.group } });
      }
    }
  }
  // 附件正文：試算表以「列」為單位（項目＋數值＋說明），PDF／DOCX 以章節為單位
  for (const a of attachments.filter((x) => x.case === c)) {
    if (a.xlsx) {
      const rows = new Map<string, [string, string][]>();
      for (const [addr, v] of Object.entries(a.xlsx.cells)) { const r = addr.replace(/[A-Z]+/, ''); rows.set(r, [...(rows.get(r) ?? []), [addr, v]]); }
      for (const [, cells] of rows) {
        const text = cells.map(([, v]) => v).join('｜');
        const at = cells.find(([addr]) => addr.startsWith('B'))?.[0] ?? cells[0][0];
        if (text.length >= 2) docs.push({ id: `${a.id}:${at}`, c, text, title: `${a.id}｜${a.fileName} ${at}`, kind: '試算表', ref: { kind: 'att', id: a.id, cell: at } });
      }
    }
    if (a.doc) for (const sec of a.doc.sections) docs.push({ id: `${a.id}:${sec.heading}`, c, text: `${sec.heading}：${sec.paragraphs.join(' ')}`, title: `${a.id}｜${a.fileName}`, kind: a.type.toUpperCase(), ref: { kind: 'att', id: a.id, field: sec.heading } });
  }
  for (const f of follow) if (f.evidence[0]) docs.push({ id: `F:${c}:${f.id}`, c, text: `${f.title}。${f.detail}`, title: `跟進事項｜${f.owner}・期限 ${f.due}`, kind: '跟進', ref: f.evidence[0].ref, follow: f });
  return docs;
}
const CONCEPT_NAMES = CONCEPTS.map((k) => k.name);
/** 找不到時的引導：列出可描述的主題與相近提示詞 */
function NoResult({ cases, onPick }: { cases: CaseId[]; onPick: (q: string) => void }) {
  return (
    <div className="note small" data-testid="search-empty">
      <div>找不到直接相關的內容。可以換成描述這些主題：<b>{CONCEPT_NAMES.slice(0, 10).join('、')}</b>。</div>
      <div className="search-ex">試試：{cases.flatMap((c) => SEARCH_EXAMPLES[c].slice(0, cases.length > 1 ? 1 : 4)).map((p) => <button key={p} className="ex-chip" onClick={() => onPick(p)}>{p}</button>)}</div>
    </div>
  );
}

const grams = (s: string) => { const t = s.replace(STOP, ''); const g = new Set<string>(); for (let i = 0; i < t.length - 1; i++) g.add(t.slice(i, i + 2)); return g; };

export function semanticSearch(q: string, docs: Doc[], limit = 6) {
  const concepts = CONCEPTS.filter((k) => k.keys.some((w) => q.includes(w)));
  const terms = [...new Set(concepts.flatMap((k) => k.terms))];
  const qg = grams(q);
  const wantsNumber = /多少|幾|哪天|何時|什麼時候|期限/.test(q);
  const scored = docs.map((d) => {
    const hitTerms = terms.filter((t) => d.text.includes(t));
    const dg = grams(d.text);
    const overlap = [...qg].filter((g) => dg.has(g));
    const conceptHits = concepts.filter((k) => k.terms.some((t) => d.text.includes(t))).length;
    const score = conceptHits * 3 + hitTerms.length + overlap.length * 2 + (d.kind === '跟進' ? 0.5 : 0) + (wantsNumber && /\d/.test(d.text) ? 3 : 0);
    return { d, score, hitTerms, overlap };
  }).filter((x) => x.score >= 3).sort((a, b) => b.score - a.score);
  const seen = new Set<string>(); const out: typeof scored = [];
  for (const x of scored) { const k = x.d.text; if (seen.has(k)) continue; seen.add(k); out.push(x); if (out.length >= limit) break; }

  // 同主題新舊數值：找出同一對話中數值改變的信件，標示最新／已取代，並把最新的排到舊的前面
  const conflicts = findValueChanges(concepts.map((k) => k.name), docs);
  const status = new Map<string, { tag: 'latest' | 'old'; by?: string; concept: string }>();
  for (const cf of conflicts) {
    const last = cf.steps[cf.steps.length - 1];
    for (const st of cf.steps) {
      if (st.mailId === last.mailId) status.set(st.mailId, { tag: 'latest', concept: cf.concept });
      else if (st.value !== last.value) status.set(st.mailId, { tag: 'old', by: last.mailId, concept: cf.concept });
    }
    const firstOld = out.findIndex((x) => x.d.mail && status.get(x.d.mail.id)?.tag === 'old');
    if (firstOld < 0) continue;
    const at = out.findIndex((x) => x.d.mail?.id === last.mailId);
    if (at >= 0 && at < firstOld) continue;
    const pick = at >= 0 ? out.splice(at, 1)[0] : scored.find((x) => x.d.mail?.id === last.mailId) ?? { d: last.doc, score: 0, hitTerms: [], overlap: [] };
    out.splice(firstOld, 0, pick);
    if (out.length > limit) out.pop();
  }
  return { results: out, concepts: concepts.map((k) => k.name), conflicts, status };
}

/** 可追蹤新舊數值的概念：只納入語意單一、不易誤判的數值 */
const VALUE_RULES: Record<string, RegExp> = {
  折扣: /\d+(?:\.\d+)?\s*[%％]/g,
};
interface ValueStep { mailId: string; date: string; time: string; value: string; doc: Doc }
export interface ValueChange { concept: string; group: string; steps: ValueStep[] }

/** 同一對話（同部門／同客戶）內，同一概念的數值隨時間改變時回傳變化序列（由舊到新） */
function findValueChanges(conceptNames: string[], docs: Doc[]): ValueChange[] {
  const out: ValueChange[] = [];
  for (const concept of conceptNames) {
    const rule = VALUE_RULES[concept];
    if (!rule) continue;
    const byMail = new Map<string, ValueStep & { group: string }>();
    for (const d of docs) {
      if (!d.mail) continue;
      const vals = (d.text.match(rule) ?? []).map((v) => v.replace(/\s/g, '').replace('％', '%'));
      if (!vals.length) continue;
      const prev = byMail.get(d.mail.id);
      // 同一封信的原文與中文翻譯合併計算；引用優先取中文句
      const merged = [...new Set([...(prev ? prev.value.split('、') : []), ...vals])].sort().join('、');
      byMail.set(d.mail.id, { mailId: d.mail.id, date: d.mail.date, time: d.mail.time, value: merged, doc: prev && /[\u4e00-\u9fff]/.test(prev.doc.text) ? prev.doc : d, group: d.mail.group });
    }
    const groups = new Map<string, ValueStep[]>();
    for (const st of byMail.values()) groups.set(st.group, [...(groups.get(st.group) ?? []), st]);
    for (const [group, steps] of groups) {
      steps.sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));
      if (new Set(steps.map((s) => s.value)).size >= 2) out.push({ concept, group, steps });
    }
  }
  return out;
}

/** 數值衝突提示：列出同主題的新舊數值，點擊可回原信 */
function ValueChangeNote({ c, list, onOpen }: { c?: CaseId; list: ValueChange[]; onOpen: (c: CaseId, ref: EvidenceRef) => void }) {
  if (!list.length) return null;
  return (
    <div className="vc-note" data-testid="value-conflict">
      {list.map((cf) => (
        <div key={cf.concept + cf.group} className="vc-row">
          <div className="vc-title">⚠ 「{cf.concept}」有 {new Set(cf.steps.map((s) => s.value)).size} 個不同數值<span className="vc-group">（{cf.group}）</span></div>
          <div className="vc-steps">
            {cf.steps.map((s, i) => (
              <span key={s.mailId} className="vc-step-wrap">
                {i > 0 && <span className="vc-arrow">→</span>}
                <button className={`vc-step ${i === cf.steps.length - 1 ? 'latest' : ''}`} onClick={() => onOpen(c ?? s.doc.c, s.doc.ref)} data-testid={`vc-step-${s.mailId}`}>
                  <b>{s.value}</b><span>{s.date.slice(5)}・{s.mailId}{i === cf.steps.length - 1 ? '・最新' : ''}</span>
                </button>
              </span>
            ))}
          </div>
          <div className="vc-hint">以最新一封為準；舊數值僅供追溯。</div>
        </div>
      ))}
    </div>
  );
}

/** 搜尋結果上的新舊標記 */
function VersionTag({ d, status }: { d: Doc; status: Map<string, { tag: 'latest' | 'old'; by?: string; concept: string }> }) {
  const st = d.mail && status.get(d.mail.id);
  if (!st) return null;
  return st.tag === 'latest'
    ? <span className="vtag latest" data-testid="vtag-latest">最新・{st.concept}</span>
    : <span className="vtag old" data-testid="vtag-old">已被 {st.by} 取代</span>;
}

// ---------------- 雲端語意搜尋（Cloudflare Workers AI 向量＋Vectorize＋D1） ----------------
/** 以 EmbeddingGemma 2 產生查詢向量，在 Vectorize 找最相近的信件段落，再由 D1 取回原文。
 *  status：ok＝雲端有結果（只顯示雲端）；loading＝查詢中；fallback／off＝雲端失敗、沒找到或未連線，改顯示本機比對 */
/** 雲端結果轉成可開啟的證據：附件段落開到儲存格／欄位，信件段落開到原句 */
const refOfHit = (h: CloudResult['hits'][number]): EvidenceRef => (h.kind === 'att' ? { kind: 'att', id: h.mailId, ...(h.cell ? { cell: h.cell } : {}), ...(h.field ? { field: h.field } : {}) } : { kind: 'mail', id: h.mailId, quote: h.text });
type CloudHitView = { h: CloudResult['hits'][number]; cc: CaseId; ref: EvidenceRef };
interface CloudState { status: 'off' | 'loading' | 'ok' | 'fallback'; res?: CloudResult; err?: string; hits: CloudHitView[] }
function useCloudSearch(q: string, c: CaseId | undefined, keep: (caseId: CaseId, ref: EvidenceRef) => boolean, limit: number): CloudState {
  const [state, setState] = useState<{ q: string; res?: CloudResult; err?: string } | null>(null);
  const remote = dataSource.mode === 'remote';
  useEffect(() => {
    if (!remote || !q) return;
    const ctl = new AbortController();
    setState({ q });
    cloudSearch(q, c, 12, ctl.signal).then((res) => setState({ q, res }), (e) => { if (!ctl.signal.aborted) setState({ q, err: e instanceof Error ? e.message : String(e) }); });
    return () => ctl.abort();
  }, [q, c, remote]);
  if (!remote) return { status: 'off', hits: [] };
  const cur = state?.q === q ? state : null;
  if (cur?.err) return { status: 'fallback', err: cur.err, hits: [] };
  if (!cur?.res) return { status: 'loading', hits: [] };
  const hits = cur.res.hits.map((h) => ({ h, cc: toCaseId(h.case), ref: refOfHit(h) }))
    .filter((x) => keep(x.cc, x.ref)).slice(0, limit);
  return { status: hits.length ? 'ok' : 'fallback', res: cur.res, hits };
}

function CloudResults({ cloud, c, onOpen }: { cloud: CloudState; c?: CaseId; onOpen: (caseId: CaseId, ref: EvidenceRef) => void }) {
  const CODE: Record<CaseId, string> = { A: CASES.A.short, B: CASES.B.short, D: CASES.D.short };
  // 雲端未連線或失敗時不顯示說明，直接列出本機比對結果
  if (cloud.status === 'off' || cloud.status === 'fallback') return null;
  const { res, hits } = cloud;
  return (
    <div className="cloud-res" data-testid="cloud-results">
      <div className="cloud-h"><b>雲端語意搜尋</b><span className="small">Cloudflare Workers AI・Vectorize・D1</span></div>
      {cloud.status === 'loading' && <p className="small muted" data-testid="cloud-loading">產生查詢向量、比對{c ? `「${CODE[c]}」` : '全部專案'}的信件與附件段落中…</p>}
      {hits.map(({ h, cc, ref }, i) => (
        <button key={h.chunkId} className="sr cloud-hit" onClick={() => onOpen(cc, ref)} data-testid="cloud-hit">
          <span className="sr-top"><span className="sr-n">{i + 1}</span>{!c && <Badge tone="neutral">{CODE[cc]}</Badge>}<span className="small muted sr-title">{h.kind === 'att' ? <><Badge tone="neutral">附件</Badge>{h.mailId}・{h.cell ?? h.field}</> : <>{h.mailId}｜{h.subject}</>}</span>
            <span className="cloud-score" title="向量相似度（cosine）"><i><em style={{ width: `${Math.max(0, Math.min(1, h.score)) * 100}%` }} /></i>{h.score.toFixed(2)}</span></span>
          <span className="sr-text">{h.text.length > 140 ? h.text.slice(0, 140) + '…' : h.text}</span>
        </button>
      ))}
      {res && <p className="small muted cloud-foot" data-testid="cloud-timing">查詢向量 {res.timing.embed} ms → Vectorize {res.timing.vector} ms → D1 取原文 {res.timing.d1} ms｜來回共 {res.roundTrip} ms・模型 {res.model.replace('@cf/', '')}</p>}
    </div>
  );
}

// ---------------- 搜尋問答（Workers AI 語言模型，只依取回的信件段落回答） ----------------
/** 現場生成超過這個時間，先請使用者看下方搜尋結果（回答到了仍會補上） */
const ASK_SLOW_MS = 10000;
type AskState = { status: 'off' | 'loading' | 'slow' | 'ok' | 'none' | 'rejected' | 'error'; res?: AskResult; err?: string; live?: boolean; regenerate?: () => void };
function useCloudAsk(q: string, c: CaseId | undefined): AskState {
  const [state, setState] = useState<{ q: string; live: boolean; res?: AskResult; err?: string; slow?: boolean } | null>(null);
  const [liveQ, setLiveQ] = useState<{ q: string; n: number } | null>(null);
  const remote = dataSource.mode === 'remote';
  const live = liveQ?.q === q;
  const liveN = live ? liveQ!.n : 0;
  useEffect(() => {
    if (!remote || !q) return;
    const ctl = new AbortController();
    setState({ q, live });
    const timer = setTimeout(() => setState((s) => (s && s.q === q && !s.res && !s.err ? { ...s, slow: true } : s)), ASK_SLOW_MS);
    cloudAsk(q, c, ctl.signal, live).then((res) => setState({ q, live, res }), (e) => { if (!ctl.signal.aborted) setState({ q, live, err: e instanceof Error ? e.message : String(e) }); })
      .finally(() => clearTimeout(timer));
    return () => { ctl.abort(); clearTimeout(timer); };
  }, [q, c, remote, live, liveN]);
  if (!remote || !q) return { status: 'off' };
  const regenerate = () => setLiveQ((p) => ({ q, n: (p?.q === q ? p.n : 0) + 1 }));
  const cur = state?.q === q && state.live === live ? state : null;
  if (cur?.err) return { status: 'error', err: cur.err, live, regenerate };
  if (!cur?.res) return { status: cur?.slow ? 'slow' : 'loading', live, regenerate };
  const r = cur.res;
  // 沒有已查核的快取答案：不顯示 AI 回答，只列搜尋結果
  if (r.uncached) return { status: 'off' };
  if (r.answer && r.grounded) return { status: 'ok', res: r, live, regenerate };
  if (r.insufficient) return { status: 'none', res: r, live, regenerate };
  return { status: 'rejected', res: r, live, regenerate };
}

function AiAnswer({ ask, onOpen, canOpen }: { ask: AskState; onOpen: (caseId: CaseId, ref: EvidenceRef) => void; canOpen: (caseId: CaseId, ref: EvidenceRef) => boolean }) {
  if (ask.status === 'off') return null;
  const head = <div className="ask-h"><span className="ask-badge">AI 回答</span><span className="small">Workers AI 語言模型・只依找到的信件與附件段落回答</span></div>;
  // 只讀快取時查詢很快，查詢中不顯示，避免沒有快取時畫面閃一下
  if (ask.status === 'loading' && !ask.live) return null;
  if (ask.status === 'loading') return <div className="ask" data-testid="ask-loading">{head}<p className="ask-wait">{ask.live ? '現場重新生成中：' : ''}正在閱讀找到的信件與附件段落並整理回答<span className="ask-dots" /></p></div>;
  if (ask.status === 'slow') return <div className="ask ask-muted" data-testid="ask-slow">{head}<p className="small">AI 回答超過 10 秒仍在生成，請先參考下方搜尋結果；回答完成並通過查核後會顯示在這裡<span className="ask-dots" /></p></div>;
  if (ask.status === 'error') return <div className="ask ask-muted" data-testid="ask-error">{head}<p className="small muted">AI 回答暫時無法取得（{ask.err}），請參考下方搜尋結果。</p></div>;
  const r = ask.res!;
  if (ask.status === 'none') return <div className="ask ask-muted" data-testid="ask-none">{head}<p className="ask-text">{r.answer}</p><p className="small muted">資料庫中的信件與附件都沒有足以回答的內容，AI 不會自行推測。</p></div>;
  if (ask.status === 'rejected') return <div className="ask ask-muted" data-testid="ask-rejected">{head}<p className="small">AI 回答未通過查核，已隱藏：{r.reason}。請參考下方搜尋結果。</p></div>;
  const byN = new Map(r.citations.map((c) => [c.n, c]));
  const cite = (n: number, key: string) => {
    const c = byN.get(n);
    if (!c) return <span key={key}>〔{n}〕</span>;
    const cc = toCaseId(c.case); const ref = refOfHit(c);
    return canOpen(cc, ref)
      ? <button key={key} className="ask-cite" onClick={() => onOpen(cc, ref)} title={`開啟 ${c.mailId}：${c.text}`} data-testid="ask-cite">{n}・{c.mailId}</button>
      : <span key={key} className="ask-cite off">{n}・{c.mailId}</span>;
  };
  const parts = r.answer!.split(/(〔\d+〕)/g).map((p, i) => { const m = p.match(/^〔(\d+)〕$/); return m ? cite(Number(m[1]), `c${i}`) : <span key={`t${i}`}>{p}</span>; });
  return (
    <div className="ask" data-testid="ask-answer">
      {head}
      <p className="ask-text">{parts}</p>
      <div className="ask-src">{r.citations.map((c) => <span key={c.n} className="ask-src-i"><b>{c.n}</b>{c.kind === 'att' ? `附件 ${c.mailId}・${c.cell ?? c.field}` : c.mailId}｜{c.text.length > 60 ? c.text.slice(0, 60) + '…' : c.text}</span>)}</div>
      <p className="small muted ask-foot" data-testid="ask-timing">{r.cached ? <><b className="ask-stored" data-testid="ask-cached">✓ 已查核，存放於實際資料庫當中</b></> : '✓ 已查核：引用的段落都在搜尋結果中、回答中的數字都出現在原文'}</p>
    </div>
  );
}

// 情境提示詞：只放一般操作範例，不使用驗收題庫的題目
export const SEARCH_EXAMPLES: Record<CaseId, string[]> = {
  B: ['本期確定交付的功能有哪些？', '最新版規格是哪一份？', '排班功能是誰提出的？', '開發進度有沒有確定日期？'],
  D: ['客戶在問哪些合約條款？', '技術支援提供到幾點？', 'SSO 可以提供嗎？', '法務對合約有什麼意見？'],
  A: ['異常的原因是什麼？', '目前的暫時處理方式？', '合約對修復時間怎麼規定？', '誰確認了對外回覆原則？'],
};

/** 跨語言實測（SaaS 專案客戶信為英文、內部信為中文）：用英文查中文、用中文查英文 */
export const CROSS_LANG_EXAMPLES: Partial<Record<CaseId, { lang: string; q: string }[]>> = {
  D: [
    { lang: 'EN', q: 'What are the support hours?' },
    { lang: 'EN', q: 'Is single sign-on included?' },
    { lang: '中', q: '客戶的法遵團隊關心哪些事？' },
  ],
};

function Marked({ text, terms }: { text: string; terms: string[] }) {
  const ts = [...new Set(terms)].filter((t) => t && (t.length >= 2 || /[%％]/.test(t))).sort((a, b) => b.length - a.length);
  if (!ts.length) return <>{text}</>;
  const parts = text.split(new RegExp(`(${ts.map(esc).join('|')})`, 'g'));
  return <>{parts.map((p, i) => (ts.includes(p) ? <mark key={i} className="hl-soft">{p}</mark> : <span key={i}>{p}</span>))}</>;
}

/** 跨專案搜尋（Ctrl+K） */
export function SearchPalette({ onClose, follow, initial }: { onClose: () => void; follow: Record<CaseId, FollowItem[]>; initial?: string }) {
  const { A, B, D } = useStore();
  const { openEvidence, nav } = useNav();
  // 在專案工作區時，提示詞只列目前專案的；在總覽等頁面則每個專案各列 2 個
  const here = nav.page === 'inbox' && nav.inboxCase && nav.inboxCase !== 'all' && nav.inboxCase !== 'star' ? nav.inboxCase : null;
  const examples = here ? SEARCH_EXAMPLES[here].map((p) => ({ c: here, p })) : CASE_ORDER.flatMap((c) => SEARCH_EXAMPLES[c].slice(0, 2).map((p) => ({ c, p })));
  // 收件匣已篩選某個專案時，只搜尋該專案的信件、附件與跟進事項
  const docs = useMemo(() => [...buildDocs('B', B.extraMails, follow.B), ...buildDocs('D', D.extraMails, follow.D), ...buildDocs('A', A.extraMails, follow.A)].filter((d) => !here || d.c === here), [A.extraMails, B.extraMails, D.extraMails, follow, here]);
  const [q, setQ] = useState(initial ?? '');
  const [ran, setRan] = useState((initial ?? '').trim());
  const res = useMemo(() => (ran ? semanticSearch(ran, docs, 8) : null), [ran, docs]);
  const run = (v: string) => { setQ(v); setRan(v.trim()); };
  const CODE: Record<CaseId, string> = { A: CASES.A.short, B: CASES.B.short, D: CASES.D.short };
  const extraOf = (cc: CaseId) => (cc === 'A' ? A.extraMails : cc === 'B' ? B.extraMails : D.extraMails);
  const canOpen = (cc: CaseId, ref: EvidenceRef) => (ref.kind === 'att' ? !!attById(ref.id) : ref.kind === 'mail' && !!mailById(ref.id, extraOf(cc)));
  const cloud = useCloudSearch(ran, here ?? undefined, canOpen, 4);
  const ask = useCloudAsk(ran, here ?? undefined);
  const showLocal = cloud.status === 'off' || cloud.status === 'fallback';
  return (
    <div className="palette-back" onClick={onClose} role="presentation">
      <div className="palette" role="dialog" aria-label="跨專案搜尋" onClick={(e) => e.stopPropagation()} data-testid="palette">
        <form className="search-box" onSubmit={(e) => { e.preventDefault(); run(q); }}>
          <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === 'Escape') onClose(); }} placeholder={here ? `在「${CASES[here].short}」搜尋：用一句話描述要找的資訊…` : '跨 3 個專案搜尋：用一句話描述要找的資訊…'} data-testid="palette-input" />
          <button className="btn primary" type="submit">搜尋</button>
        </form>
        {!res && (
          <div className="search-ex"><span className="small muted">情境提示詞：</span>
            {examples.map(({ c, p }) => <button key={p} className="ex-chip" onClick={() => run(p)}><b>{CODE[c]}</b> {p}</button>)}
          </div>
        )}
        {res && (
          <div className="search-res" data-testid="palette-results">
            <AiAnswer ask={ask} canOpen={canOpen} onOpen={(cc, ref) => { openEvidence(cc, ref); onClose(); }} />
            <CloudResults cloud={cloud} onOpen={(cc, ref) => { openEvidence(cc, ref); onClose(); }} />
            {showLocal && !res.results.length && <NoResult cases={CASE_ORDER} onPick={run} />}
            {showLocal && <ValueChangeNote list={res.conflicts} onOpen={(cc, ref) => { openEvidence(cc, ref); onClose(); }} />}
            {showLocal && res.results.map(({ d, hitTerms, overlap }, i) => (
              <button key={d.id} className="sr" onClick={() => { openEvidence(d.c, d.ref); onClose(); }} data-testid="palette-hit">
                <span className="sr-top"><span className="sr-n">{i + 1}</span><Badge tone="neutral">{CODE[d.c]}</Badge><Badge tone="neutral">{d.kind}</Badge><span className="small muted sr-title">{d.title}</span><VersionTag d={d} status={res.status} /></span>
                <span className="sr-text"><Marked text={d.text.length > 140 ? d.text.slice(0, 140) + '…' : d.text} terms={[...hitTerms, ...overlap]} /></span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export function SearchTab({ c, follow }: { c: CaseId; follow: FollowItem[] }) {
  const extra = useExtra(c);
  const { openEvidence } = useNav();
  const sf = useScopeFilter();
  // 部門對話範圍：只搜該對話的信件、其附件，以及證據出自該對話的跟進事項
  const docs = useMemo(() => buildDocs(c, extra, follow).filter((d) => !sf || (d.follow ? inScope(sf, d.follow.evidence) : sf.has(d.ref))), [c, extra, follow, sf]);
  const [q, setQ] = useState('');
  const [ran, setRan] = useState('');
  const res = useMemo(() => (ran ? semanticSearch(ran, docs) : null), [ran, docs]);
  const run = (v: string) => { setQ(v); setRan(v.trim()); };
  const canOpen = (_: CaseId, ref: EvidenceRef) => (ref.kind === 'att' ? !!attById(ref.id) : ref.kind === 'mail' && !!mailById(ref.id, extra)) && (!sf || sf.has(ref));
  const cloud = useCloudSearch(ran, c, canOpen, 5);
  // 部門對話範圍無法對應到伺服器端的專案篩選，只在整體專案範圍提供 AI 回答
  const ask = useCloudAsk(sf ? '' : ran, c);
  const showLocal = cloud.status === 'off' || cloud.status === 'fallback';
  return (
    <div data-testid="search-tab">
      <h4>語意搜尋｜用描述找資訊</h4>
      <form className="search-box" onSubmit={(e) => { e.preventDefault(); run(q); }}>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="例如：最新版規格是哪一份？" data-testid="search-input" />
        <button className="btn primary" type="submit" data-testid="search-run">搜尋</button>
      </form>
      <div className="search-ex">
        <span className="small muted">情境提示詞：</span>
        {SEARCH_EXAMPLES[c].map((p) => <button key={p} className="ex-chip" onClick={() => run(p)} data-testid="search-example">{p}</button>)}
      </div>
      {CROSS_LANG_EXAMPLES[c] && (
        <div className="search-ex">
          <span className="small muted">跨語言實測：</span>
          {CROSS_LANG_EXAMPLES[c]!.map(({ lang, q: p }) => <button key={p} className="ex-chip" onClick={() => run(p)} data-testid="search-xlang"><b>{lang}</b> {p}</button>)}
        </div>
      )}
      {res && (
        <div className="search-res" data-testid="search-results">
          <AiAnswer ask={ask} canOpen={canOpen} onOpen={openEvidence} />
          <CloudResults cloud={cloud} c={c} onOpen={openEvidence} />
          {showLocal && <p className="small muted">搜尋範圍：{sf ? `「${sf.group}」對話` : '本專案'} {docs.length} 段郵件、附件與跟進事項{res.concepts.length ? `・理解為「${res.concepts.join('、')}」` : ''}</p>}
          {showLocal && !res.results.length && <NoResult cases={[c]} onPick={run} />}
          {showLocal && <ValueChangeNote c={c} list={res.conflicts} onOpen={openEvidence} />}
          {showLocal && res.results.map(({ d, hitTerms, overlap }, i) => (
            <button key={d.id} className="sr" onClick={() => openEvidence(c, d.ref)} data-testid="search-hit">
              <span className="sr-top"><span className="sr-n">{i + 1}</span><Badge tone="neutral">{d.kind}</Badge><span className="small muted sr-title">{d.title}</span>{d.follow && <StatusBadge s={d.follow.status} />}<VersionTag d={d} status={res.status} /></span>
              <span className="sr-text"><Marked text={d.text.length > 140 ? d.text.slice(0, 140) + '…' : d.text} terms={[...hitTerms, ...overlap]} /></span>
              <span className="small sr-go">開啟來源 ↗</span>
            </button>
          ))}
          <p className="small muted">{!showLocal ? '雲端語意搜尋以 Cloudflare Workers AI 向量比對資料庫中的信件與附件段落；結果都可點回原文或附件儲存格反白。' : '示範環境：以本機概念詞庫與字詞相似度比對，不呼叫外部模型；結果都可點回原文。'}</p>
        </div>
      )}
    </div>
  );
}
