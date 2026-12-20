// 三個專案共用的回覆流程：AI 分析 → 產生回覆草稿 → 寄送前檢查 → 人工確認模擬寄送 → 回放對方模擬回信。
// 各案只提供自己的資料（CaseSpec）：分析畫面、草稿範本、檢查規則、跟進事項與模擬回信。
// 「AI 處理中」動畫與草稿內容皆為示範預置，不是即時 AI 運算；畫面上以「示範預置內容」標示。
import { useEffect, useState, type ReactNode } from 'react';
import { cloudSummary, dataSource, type SummaryPayload, type SummaryResult } from './remote';
import { makeLog, useRole, useStore, type CheckResult, type Issue, type ReplyState } from './store';
import type { AiTab, CaseId, CenterView, Evidence, FollowItem, Mail, SentItem } from './types';
import { Badge, EvidenceChip, Flash, inScope, Prio, RoleLock, ScopeEmpty, StatusBadge, useAiRun, useConfirm, useNav, useScopeFilter } from './ui';
import { SourceTrace, type Fact } from './tools';
import { mailsOf } from './data';

export const evM = (id: string, quote?: string, label = ''): Evidence => ({ label, ref: { kind: 'mail', id, quote } });
export const evA = (id: string, cell?: string, label = ''): Evidence => ({ label, ref: { kind: 'att', id, cell } });
export const evF = (id: string, field: string, label = ''): Evidence => ({ label, ref: { kind: 'att', id, field } });

/** 示範預置內容標示：預先撰寫的翻譯、摘要與草稿，避免被誤認為即時 AI 運算 */
export function Preset({ what = '示範預置內容' }: { what?: string }) {
  return <span className="preset-tag" title="此內容為示範用的預先撰寫結果，不是即時 AI 運算" data-testid="preset-tag">{what}</span>;
}

/** 檢查規則：逐行比對，命中且未含排除語句即列為警示 */
export interface Rule {
  type: Issue['type'];
  title: string;
  /** 命中條件 */
  hit: RegExp;
  /** 同一行含有這些字詞時不算（例如「尚未確定」「待審查」） */
  unless?: RegExp;
  /** 只檢查含這些字詞的行 */
  when?: RegExp;
  detail: string;
  fix: string;
  evidence: Evidence[];
}
export function runRules(text: string, rules: Rule[]): Issue[] {
  const lines = text.split(/\n|(?<=[。！？；])|(?<=[.!?;])\s+/).map((l) => l.trim()).filter(Boolean);
  const out: Issue[] = [];
  for (const r of rules) {
    for (const l of lines) {
      if (r.when && !r.when.test(l)) continue;
      const m = l.match(r.hit);
      if (!m || (r.unless && r.unless.test(l))) continue;
      out.push({ type: r.type, title: r.title, detail: r.detail, match: l.length > 70 ? l.slice(0, 70) + '…' : l, fix: r.fix, evidence: r.evidence });
      break;
    }
  }
  return out;
}

/** 數字與日期白名單：草稿裡的金額、百分比、日期、時間、天數，必須出自「已核准的預置回覆」或「客戶自己的來信」。
 *  不必事先列出錯話的寫法，沒列進規則的數字（例：12/5 完成修復、保留 30 天）也會被抓到。 */
const NUM_RE = /\d[\d,]*(?:\.\d+)?(?:\s*[/:：]\s*\d+)*\s*[%％]?/g;
const splitLines = (t: string) => t.split(/\n|(?<=[。！？；])|(?<=[.!?;])\s+/).map((l) => l.trim()).filter(Boolean);
const normNum = (s: string) => s.replace(/[\s,]/g, '').replace(/：/g, ':').replace(/％/g, '%').replace(/(^|[/:.])0+(?=\d)/g, '$1');
/** 行首的條列編號（1. 2、 (3)）不算數字 */
const numsIn = (line: string) => [...line.replace(/^\(?\d{1,2}[.、)）]\s*/, '').matchAll(NUM_RE)].map((m) => normNum(m[0])).filter((n) => /\d/.test(n));
const allowCache = new Map<CaseId, Set<string>>();
function allowedNums(spec: CaseSpec): Set<string> {
  let s = allowCache.get(spec.c);
  if (!s) {
    const customer = mailsOf(spec.c).filter((m) => m.fromDept === '客戶').map((m) => [m.subject, m.subjectZh, m.body, m.bodyZh].filter(Boolean).join('\n'));
    s = new Set([spec.template(), ...customer].flatMap((t) => splitLines(t).flatMap(numsIn)));
    allowCache.set(spec.c, s);
  }
  return s;
}
export function checkNumbers(text: string, spec: CaseSpec, already: Issue[]): Issue[] {
  const ok = allowedNums(spec);
  const flagged = already.map((i) => i.match.replace(/…$/, '')).filter(Boolean);
  const out: Issue[] = [];
  for (const l of splitLines(text)) {
    if (flagged.some((m) => l.startsWith(m))) continue; // 同一句已被其他規則擋下，不重複列
    // 比對用正規化後的值，警示顯示草稿裡原本的寫法（保留千分位）
    const raw = [...l.replace(/^\(?\d{1,2}[.、)）]\s*/, '').matchAll(NUM_RE)].map((m) => m[0].trim()).filter((r) => /\d/.test(r));
    const bad = [...new Set(raw.filter((r) => !ok.has(normNum(r))))];
    if (!bad.length) continue;
    out.push({
      type: '未經確認的數字', title: `沒有出處的數字：${bad.join('、')}`,
      detail: '草稿裡的金額、百分比、日期與時間，必須出自已核准的回覆內容或客戶來信；這句的數字兩邊都找不到。',
      match: l.length > 70 ? l.slice(0, 70) + '…' : l,
      fix: '確認數字的來源；尚未核准請改為「待確認」或刪除，或按「還原預置草稿」。', evidence: [],
    });
  }
  return out;
}

export interface CaseSpec {
  c: CaseId;
  draftId: string;
  /** 對外回覆的寄件人、收件人與主旨（顯示與寄件備份用） */
  from: string; to: string; subject: string;
  lang: 'ZH' | 'EN';
  what: string;
  template: () => string;
  rules: Rule[];
  /** 回覆必須提到的重點；寄送前檢查時缺少任一項即列為「缺漏必要內容」警示並停用寄送 */
  required: { k: string; re: RegExp }[];
  facts: Fact[];
  analyze: { title: string; steps: string[]; view: CenterView; tab: AiTab; input: string; basis: string[]; changes: string[]; toast: [string, string] };
  draftRun: { steps: string[]; input: string; basis: string[]; changes: string[] };
  checkBasis: string[];
  sendChanges: string[];
  sim: { mail: () => Mail; title: string; steps: string[]; changes: string[]; toast: [string, string]; button: string };
  testIds: { editor: string; text: string; check: string; send: string; panel: string; issue: string };
  /** 草稿下方的中文重點（英文草稿用） */
  note?: () => ReactNode;
}

type Setter = (f: (s: ReplyState) => ReplyState) => void;
export function useCaseState(c: CaseId): [ReplyState, Setter] {
  const st = useStore();
  const set = (c === 'A' ? st.setA : c === 'B' ? st.setB : st.setD) as unknown as Setter;
  return [st[c], set];
}

/** 草稿是否已通過最新內容的檢查 */
export const passed = (s: ReplyState) => !!s.check && s.check.text === s.draft.text && !s.check.issues.length;

export function useReplyActions(spec: CaseSpec) {
  const { c } = spec;
  const [S, set] = useCaseState(c);
  const { notify } = useStore();
  const { setCenter, setTab } = useNav();
  const run = useAiRun();
  const confirm = useConfirm();

  const analyze = () => {
    if (S.ready) { setCenter(c, spec.analyze.view); return; }
    run({
      title: spec.analyze.title, steps: spec.analyze.steps,
      onDone: () => {
        const log = makeLog(spec.analyze.title, spec.analyze.input, spec.analyze.basis, spec.analyze.changes);
        set((s) => ({ ...s, ready: true, log: s.ready ? s.log : [...s.log, log] }));
        setCenter(c, spec.analyze.view);
        notify({ tone: 'warn', title: spec.analyze.toast[0], body: spec.analyze.toast[1], caseId: c, log });
      },
    });
  };

  const draft = () => {
    if (S.draft.created) { setCenter(c, { kind: 'draft', id: spec.draftId }); setTab(c, '檢查'); return; }
    run({
      title: `產生${spec.what}`, steps: spec.draftRun.steps,
      onDone: () => {
        const log = makeLog(`產生${spec.what}`, spec.draftRun.input, spec.draftRun.basis, spec.draftRun.changes);
        set((s) => ({ ...s, draft: { created: true, text: s.draft.text || spec.template(), edited: s.draft.edited }, check: null, log: [...s.log, log] }));
        setCenter(c, { kind: 'draft', id: spec.draftId });
        setTab(c, '檢查');
        notify({ tone: 'ok', title: `已建立${spec.what}`, body: '草稿為示範預置內容；請審閱後執行寄送前檢查，未通過前不可寄送。', caseId: c, log });
      },
    });
  };

  /** 還原為示範預置草稿（清除人工修改與檢查結果） */
  const restore = () => set((s) => ({ ...s, draft: { created: true, text: spec.template(), edited: false }, check: null }));

  const runCheck = () => {
    const text = S.draft.text;
    run({
      title: '寄送前檢查',
      steps: ['逐句比對草稿與已核准的來源', '檢查是否承諾未核准的條件', '檢查是否帶出內部資訊或自行補造資訊'],
      onDone: () => {
        const issues = runRules(text, spec.rules);
        issues.push(...checkNumbers(text, spec, issues));
        for (const r of spec.required) if (!r.re.test(text)) issues.push({ type: '缺漏必要內容', title: `缺少「${r.k}」`, detail: `草稿未提到「${r.k}」，回覆客戶的內容不完整。`, match: '（草稿中找不到此項）', fix: `補回「${r.k}」相關說明，或按「還原預置草稿」。`, evidence: [] });
        const res: CheckResult = { text, at: makeLog('', '', [], []).at, issues };
        const log = makeLog('寄送前檢查', `草稿 ${text.length} 字`, spec.checkBasis, issues.length ? issues.map((i) => `${i.type}：${i.title}（「${i.match}」）`) : ['無警示，可由人員確認模擬寄送']);
        set((s) => ({ ...s, check: res, log: [...s.log, log] }));
        setTab(c, '檢查');
        if (issues.length) notify({ tone: 'block', title: `寄送前檢查：${issues.length} 項警示`, body: '已停用模擬寄送；請修正草稿後重新檢查。', caseId: c, log });
        else notify({ tone: 'ok', title: '寄送前檢查通過', body: '可由人員確認模擬寄送。', caseId: c, log });
      },
    });
  };

  const send = async () => {
    if (!passed(S)) { notify({ tone: 'warn', title: '尚未通過寄送前檢查', body: '請先執行檢查並修正警示。' }); return; }
    const ok = await confirm({
      title: '確認模擬寄送',
      body: (<><p>收件人：{spec.to}</p><p>主旨：{spec.subject}</p><pre className="pre-preview">{S.draft.text}</pre><p className="muted">示範環境：不會真的寄出，只寫入本機寄件備份。</p></>),
      ok: '確認模擬寄送', testId: 'confirm-send',
    });
    if (!ok) return;
    const item: SentItem = { id: `SENT-${c}-${Date.now()}`, case: c, at: makeLog('', '', [], []).at, to: spec.to, subject: spec.subject, body: S.draft.text, note: '已通過寄送前檢查，由人員確認模擬寄送' };
    const log = makeLog('模擬寄送', '人工按下「確認模擬寄送」', ['寄送前檢查通過'], spec.sendChanges);
    set((s) => ({ ...s, sent: [...s.sent, item], log: [...s.log, log] }));
    setTab(c, '跟進');
    notify({ tone: 'ok', title: '已模擬寄送並寫入寄件備份', body: '下一步可在「進度追蹤」回放對方的模擬回信。', caseId: c, log });
  };

  const simReply = () => {
    if (!S.sent.length) { notify({ tone: 'warn', title: '請先完成模擬寄送', body: '模擬回信是對方對已寄出回覆的回應。' }); return; }
    if (S.simReply) { notify({ tone: 'info', title: '模擬回信已回放過', body: '重複回放同一封回信，狀態維持原狀。', caseId: c }); return; }
    run({
      title: spec.sim.title, steps: spec.sim.steps,
      onDone: () => {
        const mail = spec.sim.mail();
        const log = makeLog(spec.sim.title, `${mail.id}（模擬追加）`, [mail.id], spec.sim.changes);
        set((s) => (s.simReply ? s : { ...s, simReply: true, extraMails: [...s.extraMails, mail], log: [...s.log, log] }));
        setTab(c, '跟進');
        notify({ tone: 'ok', title: spec.sim.toast[0], body: spec.sim.toast[1], caseId: c, log });
      },
    });
  };

  return { analyze, draft, restore, runCheck, send, simReply };
}

// ---------------- 畫面 ----------------
export function CheckBadge({ s }: { s: ReplyState }) {
  const stale = !!s.check && s.check.text !== s.draft.text;
  if (!s.check) return <Badge tone="wait">尚未檢查</Badge>;
  if (stale) return <Badge tone="wait">內容已修改，需重新檢查</Badge>;
  return s.check.issues.length ? <Badge tone="bad">{s.check.issues.length} 項警示</Badge> : <Badge tone="ok">檢查通過</Badge>;
}

export function DraftEditor({ spec }: { spec: CaseSpec }) {
  const [S, set] = useCaseState(spec.c);
  const act = useReplyActions(spec);
  const sent = S.sent.length > 0;
  const stale = !!S.check && S.check.text !== S.draft.text;
  const { edit } = useRole();
  const canSend = passed(S) && !sent && edit;
  const req = spec.required.map((r) => ({ ...r, ok: r.re.test(S.draft.text) }));
  if (!S.draft.created) return <div className="pad"><p className="muted">尚未產生{spec.what}。</p><button className="btn primary" onClick={act.draft}>產生{spec.what} →</button></div>;
  return (
    <div className="draft-editor" data-testid={spec.testIds.editor}>
      <RoleLock />
      <div className="eyebrow">草稿｜{spec.what}・{sent ? '已模擬寄出' : '尚未寄出'}</div>
      <h2>{spec.subject}</h2>
      <div className="mail-meta"><b>{spec.from} → {spec.to}</b><span className="muted">不會自動寄出；需通過寄送前檢查，並由人員確認模擬寄送</span></div>
      <div className="row between small">
        <span>編輯草稿 {spec.lang} <Preset what="示範預置草稿" /> {S.draft.edited && <Badge tone="wait">人工修改</Badge>}</span>
        <span data-testid="draft-check-state"><CheckBadge s={S} /></span>
      </div>
      <textarea
        className="draft-text" value={S.draft.text} readOnly={sent || !edit} data-testid={spec.testIds.text} lang={spec.lang === 'EN' ? 'en' : 'zh-Hant'}
        onChange={(e) => { const v = e.target.value; set((s) => ({ ...s, draft: { ...s.draft, text: v, edited: true } })); }}
      />
      <div className="req" title="提示：草稿是否提到這些重點（只檢查字詞，不代表內容正確；正確性以寄送前檢查為準）">
        {req.map((r) => <span key={r.k} className={r.ok ? 'req-ok' : 'req-miss'}>{r.ok ? '✓' : '○'} {r.k}</span>)}
      </div>
      {spec.note?.()}
      <div className="row gap">
        <button className="btn" onClick={act.runCheck} disabled={sent} data-testid={spec.testIds.check}>{S.check ? '重新檢查' : '寄送前檢查'}</button>
        <button className="btn primary" onClick={act.send} disabled={!canSend} data-testid={spec.testIds.send} title={canSend ? '' : '需先通過最新內容的寄送前檢查'}>確認模擬寄送</button>
        <button className="btn ghost" disabled={sent} onClick={act.restore} data-testid="draft-restore">還原預置草稿</button>
      </div>
      {!canSend && !sent && <p className="small muted">模擬寄送停用中：{!S.check ? '尚未執行寄送前檢查。' : stale ? '檢查後內容又被修改，請重新檢查。' : '仍有警示未修正。'}</p>}
    </div>
  );
}

/** 「對外信夾帶內部資料」舊名「內部資訊外洩」：瀏覽器裡存過的舊檢查結果仍可能是舊名；data-testid 維持舊名不變 */
const LEAK = new Set<string>(['對外信夾帶內部資料', '內部資訊外洩']);

export function CheckPanel({ spec }: { spec: CaseSpec }) {
  const [S] = useCaseState(spec.c);
  const act = useReplyActions(spec);
  const stale = !!S.check && S.check.text !== S.draft.text;
  if (!S.draft.created) return <div><p className="muted">尚未建立草稿。</p><button className="btn primary wide" onClick={act.draft} data-testid="open-draft">產生{spec.what} →</button></div>;
  return (
    <div data-testid={spec.testIds.panel}>
      <div className="row between"><h4>寄送前檢查｜{S.check ? (S.check.issues.length ? `${S.check.issues.length} 項警示` : '無警示') : '尚未檢查'}</h4></div>
      <p className="small muted">依已核准的來源逐句比對（規則檢查，結果固定、可重現）；寄出仍需人員確認。</p>
      {stale && <div className="note warn">草稿在檢查後被修改，結果已失效；模擬寄送已停用，請重新檢查。</div>}
      {S.check?.issues.map((i, n) => (
        <div key={i.title} className={`issue ${LEAK.has(i.type) ? 'leak' : ''}`} data-testid={`${spec.testIds.issue}-${LEAK.has(i.type) ? '內部資訊外洩' : i.type}`}>
          <div className="issue-h"><span className="issue-n">{String(n + 1).padStart(2, '0')}</span><b>{i.type}｜{i.title}</b></div>
          <div>草稿：「<mark>{i.match}</mark>」</div>
          <div className="small">{i.detail}</div>
          <div className="small fix">修正方向：{i.fix}</div>
          <div className="evs">{i.evidence.map((e, k) => <EvidenceChip key={k} c={spec.c} ev={e} />)}</div>
        </div>
      ))}
      {S.check && !S.check.issues.length && !stale && <div className="note ok">未發現未核准承諾、內部資訊或自行補造的資訊；可由人員確認模擬寄送。</div>}
      <div className="row gap">
        <button className="btn primary" onClick={act.runCheck} disabled={S.sent.length > 0} data-testid="run-check-ai">{S.check ? '重新檢查' : '執行寄送前檢查'}</button>
        <button className="btn" onClick={act.draft}>開啟草稿</button>
      </div>
      <SourceTrace c={spec.c} text={S.draft.text} facts={spec.facts} />
    </div>
  );
}

/** 跟進分頁：模擬回信回放＋跟進清單 */
export function FollowTab({ spec, follow }: { spec: CaseSpec; follow: FollowItem[] }) {
  const [S] = useCaseState(spec.c);
  const act = useReplyActions(spec);
  const sf = useScopeFilter();
  const open = follow.filter((f) => inScope(sf, f.evidence) && !['已確認', '有效', '已完成'].includes(f.status)).length;
  return (
    <div>
      <h4>跟進事項｜{open} 項未結</h4>
      <div className="sim-box">
        <div><Badge tone="sim">模擬追加</Badge> {spec.sim.button}</div>
        <button className="btn primary" onClick={act.simReply} disabled={!S.sent.length} data-testid={`sim-reply-${spec.c}`}>{S.simReply ? '模擬客戶回覆（已回放）' : '模擬客戶回覆'}</button>
        {!S.sent.length && <div className="small muted">需先模擬寄出回覆。</div>}
      </div>
      <FollowList items={follow} c={spec.c} />
    </div>
  );
}

/** 負責人以「部門＋姓名」醒目標示：逐項追蹤時要能一眼看出該通知哪個部門、找誰 */
export function FollowList({ items: all, c }: { items: FollowItem[]; c: CaseId }) {
  // AI 工作區選「部門對話」時，只列出證據出自該對話的事項
  const sf = useScopeFilter();
  const items = all.filter((it) => inScope(sf, it.evidence));
  return (
    <div className="follow" data-testid={`follow-${c}`}>
      {!items.length && <ScopeEmpty what="相關的跟進事項" />}
      {items.map((it) => (
        <div key={it.id} className={`fi ${it.changed ? 'changed' : ''}`} data-testid={`fi-${it.id}`}>
          <div className="fi-head"><Prio p={it.priority} /><b>{it.title}</b><Flash value={it.status}><StatusBadge s={it.status} testId={`fs-${it.id}`} /></Flash></div>
          <div className="fi-meta"><span className="fi-owners" data-testid={`fo-${it.id}`}>{it.owner.split('、').map((o) => { const [d, n] = o.includes('／') ? o.split('／') : ['', o]; return <span key={o} className="fi-owner">{d && <em>{d}</em>}<b>{n}</b></span>; })}</span><span>期限 {it.due}</span></div>
          <div className="fi-detail">{it.detail}</div>
          <div className="fi-done">完成條件：{it.doneWhen}</div>
          <div className="evs">{it.evidence.map((e, i) => <EvidenceChip key={i} c={c} ev={e} />)}</div>
        </div>
      ))}
    </div>
  );
}

/** 草稿分頁：對外回覆卡片＋內部參考 */
export function DraftTab({ spec, summary, internal }: { spec: CaseSpec; summary: string; internal?: ReactNode }) {
  const [S] = useCaseState(spec.c);
  const act = useReplyActions(spec);
  return (
    <div data-testid={`${spec.c.toLowerCase()}-draft-tab`}>
      <h4>回覆草稿｜1 封對外</h4>
      <div className="collab">
        <div className="row between"><b>對外｜{spec.to}</b>{S.sent.length ? <Badge tone="ok">已模擬寄出</Badge> : S.draft.created ? <Badge tone="wait">草稿未寄出</Badge> : <Badge tone="wait">未建立</Badge>}</div>
        <div className="small">{summary}</div>
        <button className="btn primary wide" onClick={act.draft} data-testid="open-draft">{S.draft.created ? '開啟草稿' : `產生${spec.what} →`}</button>
      </div>
      {internal}
    </div>
  );
}

/** 指南步驟：完成狀態一律由案例狀態推得 */
export interface GuideStep { label: string; done: boolean; hint: string }
export const replySteps = (s: ReplyState, sim: string): GuideStep[] => [
  { label: '產生回覆草稿', done: s.draft.created, hint: '依最新、已核准的來源產生可編輯草稿（示範預置內容）；內部資訊只留在工作區。' },
  { label: '寄送前檢查', done: passed(s) || s.sent.length > 0, hint: '逐句比對草稿與來源，抓出未核准承諾、內部資訊與自行補造的資訊；通過才可寄送。' },
  { label: '確認模擬寄送', done: s.sent.length > 0, hint: '由人員確認後才寫入寄件備份；不會自動寄出實際郵件。' },
  { label: sim, done: s.simReply, hint: '回放對方的模擬回信，只更新回信中確認的事項。' },
];

// ---------------- 專案摘要：依目前進度由 AI 產生（連上雲端時） ----------------
/** 同一份進度的摘要在本次瀏覽中只取一次（切換分頁不重抓） */
const summaryMemo = new Map<string, SummaryResult>();

/** 把案件狀態整理成送給 AI 的「目前進度」：只放已發生的事實（不含未寄出的草稿內文，避免每次打字都重新產生） */
export function summaryPayload(s: ReplyState, follow: FollowItem[], o: { analyzed: string; extraFacts?: string[]; stageExtra?: string }): SummaryPayload {
  const sent = s.sent.at(-1);
  const facts = [
    `${o.analyzed}：${s.ready ? '已完成' : '尚未完成'}`,
    ...(o.extraFacts ?? []),
    // 不放實際寄送時間：摘要以進度內容為快取鍵，放了時間會讓重置後重走同一步永遠讀不到已存摘要
    `回覆草稿：${sent ? '已模擬寄出' : s.draft.created ? '已產生，尚未寄出' : '尚未產生'}`,
    `對方回信：${s.simReply ? '已收到（模擬追加）' : sent ? '等待對方回覆' : '尚未寄出回覆'}`,
    ...follow.filter((f) => f.status !== '已完成').slice(0, 8).map((f) => `未結事項：${f.title}（負責：${f.owner}；期限：${f.due}；狀態：${f.status}）`),
  ];
  const extra: SummaryPayload['extra'] = [
    ...s.extraMails.map((m) => ({ id: m.id, kind: 'mail' as const, from: m.fromName || m.from, date: m.date, time: m.time, subject: m.subjectZh ?? m.subject, body: m.bodyZh ?? m.body })),
    ...s.sent.map((x) => ({ id: '寄件備份', kind: 'sent' as const, from: `寄給 ${x.to}`, date: '', time: '', subject: x.subject, body: x.body })),
  ];
  const stage = [s.ready ? '已分析' : '未分析', o.stageExtra, sent ? '已寄出' : s.draft.created ? '有草稿' : '無草稿', s.simReply ? '已回信' : ''].filter(Boolean).join('・');
  return { stage, facts, extra };
}

/** 摘要排版：依句號分成一句一列；日期、版本、金額標示重點，未確認／待辦類字句用橘色提醒（只改顯示，不改 AI 內容與引用） */
const HL_RE = /(\d{4}\/\d{1,2}\/\d{1,2}|\d{1,2}\/\d{1,2}|v\d+(?:\.\d+)*|NT\$\s?[\d,]+|[\d,]+\s?(?:元|萬元|人天|週|天|人)|尚未[^，。、；]{0,12}|未確認|未完成|不在本期|延至[^，。、；]{0,8}|待(?:確認|回覆|處理|補充|客戶提供[^，。、；\d]{0,8}|對方[^，。、；\d]{0,6}))/gi;
const WARN_RE = /尚未|未確認|未完成|不在本期|延至|待|仍需|不可/;
function hlText(t: string, key: number): ReactNode[] {
  return t.split(HL_RE).map((seg, i) => (i % 2 === 1
    ? <mark key={`${key}-${i}`} className={`ls-hl ${/^(尚未|未確認|未完成|不在本期|延至|待)/.test(seg) ? 'warn' : ''}`}>{seg}</mark>
    : seg));
}
type SumTok = { t: 'text' | 'cite'; v: string };
function splitSentences(parts: string[]): SumTok[][] {
  const out: SumTok[][] = []; let cur: SumTok[] = [];
  const flush = () => { if (cur.some((x) => x.t === 'text' && x.v.trim())) out.push(cur); cur = []; };
  for (const p of parts) {
    if (/^〔\d+〕$/.test(p)) { if (!cur.length && out.length) out[out.length - 1].push({ t: 'cite', v: p }); else cur.push({ t: 'cite', v: p }); continue; }
    const segs = p.split('。');
    segs.forEach((seg, k) => {
      if (seg) cur.push({ t: 'text', v: seg });
      if (k < segs.length - 1) { cur.push({ t: 'text', v: '。' }); flush(); }
    });
  }
  flush();
  return out;
}

/** 摘要段落：連上雲端時由 AI 依目前進度產生（附引用、可回到來源）；未連線、產生中或查核未通過時顯示示範預置內容並說明原因 */
export function LiveSummary({ c, title, payload, fallback }: { c: CaseId; title: string; payload: SummaryPayload; fallback: ReactNode }) {
  const remote = dataSource.mode === 'remote';
  const key = JSON.stringify(payload);
  const [st, setSt] = useState<{ key: string; res?: SummaryResult; err?: string; loading?: boolean; live?: boolean }>(() => ({ key, res: summaryMemo.get(key) }));
  const [nonce, setNonce] = useState(0);
  const { openEvidence } = useNav();
  useEffect(() => {
    if (!remote) return;
    const live = nonce > 0;
    if (!live && summaryMemo.has(key)) { setSt({ key, res: summaryMemo.get(key) }); return; }
    const ctl = new AbortController();
    setSt({ key, loading: true, live });
    // 90 秒逾時：模型卡住時不要一直停在產生中（伺服器端若之後完成仍會存檔，重新產生時可直接讀到）
    let timedOut = false;
    const limit = window.setTimeout(() => { timedOut = true; ctl.abort(); }, 90_000);
    const id = window.setTimeout(() => {
      cloudSummary(c, JSON.parse(key) as SummaryPayload, live, ctl.signal).then(
        (res) => { window.clearTimeout(limit); if (res.answer) summaryMemo.set(key, res); setSt({ key, res }); },
        (e) => {
          window.clearTimeout(limit);
          if (timedOut) setSt({ key, err: '等候超過 90 秒仍未完成' });
          else if (!ctl.signal.aborted) setSt({ key, err: e instanceof Error ? e.message : String(e) });
        },
      );
    }, 250);
    return () => { window.clearTimeout(id); window.clearTimeout(limit); ctl.abort(); };
  }, [c, key, nonce, remote]);

  const r = st.key === key ? st.res : undefined;
  const ok = remote && !!r?.answer;
  const reason = !remote ? (dataSource.mode === 'local' ? `未連上雲端（${dataSource.reason}）` : '未連上雲端')
    : st.key === key && st.loading ? null
    : st.err ? `AI 摘要取得失敗：${st.err}` : r && !r.answer ? `AI 摘要未通過查核：${r.reason ?? '沒有內容'}` : null;
  const openCite = (x: SummaryResult['citations'][number]) => {
    if (x.kind === 'mail' || x.kind === 'extra') openEvidence(c, { kind: 'mail', id: x.id });
    else if (x.kind === 'att') openEvidence(c, { kind: 'att', id: x.id, ...(x.cell ? { cell: x.cell } : {}), ...(x.field ? { field: x.field } : {}) });
  };
  const byN = new Map((r?.citations ?? []).map((x) => [x.n, x]));
  const label = (x: SummaryResult['citations'][number]) => (x.kind === 'state' ? '系統進度' : x.kind === 'sent' ? '寄件備份' : x.title.split('｜').slice(2).join('｜') || x.title);

  if (!ok) {
    return (
      <>
        <h4>{title} <Preset /></h4>
        {remote && st.key === key && st.loading && <div className="note info small" data-testid="live-summary-loading">AI 正在依目前進度產生摘要（{payload.stage}）…首次約 20～60 秒（最多等 90 秒），完成前先顯示示範預置內容。</div>}
        {reason && <div className="small muted" data-testid="live-summary-off">{reason}；以下為示範預置內容。{remote && <button className="linklike" onClick={() => setNonce((n) => n + 1)} data-testid="live-summary-retry">重新產生</button>}</div>}
        {fallback}
      </>
    );
  }
  // 連續引用之間的頓號、空白拿掉（〔1〕、〔3〕→ 1 3），行尾空白一併清掉
  const parts = r!.answer!.replace(/〕[、,，\s]*〔/g, '〕〔').replace(/[ \t]+\n/g, '\n').split(/(〔\d+〕)/);
  return (
    <>
      <h4>{title} <span className="live-tag" title="由語言模型依目前進度產生，並通過引用與數字查核" data-testid="live-summary-tag">AI 依目前進度產生</span></h4>
      <div className="live-summary" data-testid="live-summary">
        {splitSentences(parts).map((sen, si) => {
          const plain = sen.filter((x) => x.t === 'text').map((x) => x.v).join('');
          return (
            <p key={si} className={`ls-s ${si === 0 ? 'lead' : ''} ${WARN_RE.test(plain) ? 'warn' : 'ok'}`}>
              {sen.map((x, i) => {
                if (x.t === 'text') return <span key={i}>{hlText(x.v, i)}</span>;
                const m = x.v.match(/^〔(\d+)〕$/);
                const c = m ? byN.get(Number(m[1])) : undefined;
                if (!m || !c) return null;
                const link = c.kind === 'mail' || c.kind === 'extra' || c.kind === 'att';
                return link
                  ? <button key={i} className="ls-cite" onClick={() => openCite(c)} title={`回到來源：${c.title}`}>{m[1]}</button>
                  : <span key={i} className="ls-cite off" title={c.title}>{m[1]}</span>;
              })}
            </p>
          );
        })}
      </div>
      <details className="ls-srcbox"><summary>引用來源（{r!.citations.length}）</summary><div className="ls-src">{r!.citations.map((x) => (
        <span key={x.n} className="ls-src-i"><b>{x.n}</b>{x.kind === 'att' ? `附件 ${x.title.split('｜')[1] ?? ''}・${x.cell ?? x.field ?? ''}` : label(x)}</span>
      ))}</div></details>
      <details className="ls-srcbox"><summary>產生資訊・{r!.cached ? '已存摘要' : '即時產生'}</summary>
      <div className="ls-meta small muted" data-testid="live-summary-meta">
        <span>進度：{r!.stage || payload.stage}</span>
        <span>{r!.cached ? `已存摘要（產生於 ${r!.cachedAt}）` : `即時產生 ${((r!.timing?.total ?? r!.roundTrip) / 1000).toFixed(1)} 秒`}</span>
        <span>{r!.model}・已查核引用與數字</span>
        <button className="linklike" onClick={() => setNonce((n) => n + 1)} disabled={st.loading} data-testid="live-summary-regen">{st.loading ? '產生中…' : '重新產生'}</button>
      </div>
      </details>
    </>
  );
}
