import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { ROLE_INFO, useStore } from './store';
import { mailById } from './data';
import type { AiTab, CaseId, CenterView, Evidence, EvidenceRef, ItemStatus, LogEntry, Scope } from './types';

// ---------------- 演示快照 ----------------
// 演示按 ← 時要瞬間回到上一個節點：畫面裡的小狀態（儀表板收合、搜尋視窗、群組展開…）
// 改用 useSnapState 登記，演示就能整批存起來、整批還原。平常使用時行為與 useState 相同。
type SnapEntry = { get: () => unknown; set: (v: unknown) => void };
const snapReg = new Map<string, SnapEntry>();
/** 還原時元件還沒掛上（例如換頁後才出現）：先暫存，元件掛上時當作初始值 */
const snapPending = new Map<string, unknown>();
export function useSnapState<T>(key: string, init: T | (() => T)) {
  const [v, setV] = useState<T>(() => {
    if (snapPending.has(key)) { const p = snapPending.get(key) as T; snapPending.delete(key); return p; }
    return typeof init === 'function' ? (init as () => T)() : init;
  });
  const ref = useRef(v); ref.current = v;
  useEffect(() => {
    const e: SnapEntry = { get: () => ref.current, set: (x) => setV(x as T) };
    snapReg.set(key, e);
    return () => { if (snapReg.get(key) === e) snapReg.delete(key); };
  }, [key]);
  return [v, setV] as const;
}
/** 目前畫面上所有登記的小狀態 */
export const takeUiSnapshot = (): Record<string, unknown> => Object.fromEntries([...snapReg].map(([k, e]) => [k, e.get()]));
/** 還原小狀態：已掛上的直接設定，沒掛上的等掛上時套用；快照裡沒有的鍵（當時沒掛上）清掉暫存 */
export function restoreUiSnapshot(s: Record<string, unknown>) {
  snapPending.clear();
  for (const [k, v] of Object.entries(s)) { const e = snapReg.get(k); if (e) e.set(v); else snapPending.set(k, v); }
  window.setTimeout(() => snapPending.clear(), 1500);
}

// ---------------- 導覽 ----------------
export type Page = 'overview' | 'inbox' | 'drafts' | 'sent' | 'follow' | 'settings' | 'other' | 'closed';
export interface Nav {
  page: Page;
  caseId: CaseId;
  center: Record<CaseId, CenterView>;
  tab: Record<CaseId, AiTab>;
  scope: Record<CaseId, Scope>;
  group: Record<CaseId, string>;
  pane: 'list' | 'center' | 'ai';
  focus?: number; // 每次跳轉遞增，用來觸發反白動畫
  /** 已結案頁目前選取的案例 */
  closedId?: string;
  /** 收件匣目前選取的信件 */
  inboxSel?: string;
  /** 收件匣篩選：全部、單一專案（側欄專案）或重要標註 */
  inboxCase?: CaseId | 'all' | 'star';
  /** 點證據跳轉的次數（收件匣據此切到證據畫面） */
  jump?: number;
}
export const initialNav = (): Nav => ({
  page: 'overview',
  caseId: 'B',
  center: { A: { kind: 'mail', id: 'EC-07' }, B: { kind: 'mail', id: 'HR-08' }, D: { kind: 'mail', id: 'SG-08' } },
  tab: { A: '摘要', B: '摘要', D: '摘要' },
  scope: { A: 'project', B: 'project', D: 'project' },
  group: { A: '客戶｜黃志偉', B: '客戶｜陳怡君', D: '客戶｜Daniel Tan' },
  pane: 'center',
  focus: 0,
});

interface NavCtx {
  nav: Nav;
  setNav: (f: (n: Nav) => Nav) => void;
  openCase: (c: CaseId, center?: CenterView, tab?: AiTab) => void;
  openEvidence: (c: CaseId, ref: EvidenceRef) => void;
  setCenter: (c: CaseId, v: CenterView) => void;
  setTab: (c: CaseId, t: AiTab) => void;
  setScope: (c: CaseId, s: Scope) => void;
}
export const NavContext = createContext<NavCtx | null>(null);
export const useNav = () => {
  const n = useContext(NavContext);
  if (!n) throw new Error('nav missing');
  return n;
};

// ---------------- 確認視窗 ----------------
interface ConfirmOpts { title: string; body: ReactNode; ok: string; danger?: boolean; testId?: string; /** 只有確定鈕（不能取消，點背景也不會關閉） */ okOnly?: boolean }
const ConfirmCtx = createContext<(o: ConfirmOpts) => Promise<boolean>>(async () => false);
export const useConfirm = () => useContext(ConfirmCtx);

// ---------------- AI 處理動畫 ----------------
interface RunOpts { title: string; steps: string[]; onDone: () => void }
const RunCtx = createContext<(o: RunOpts) => void>(() => {});
export const useAiRun = () => useContext(RunCtx);

export function UiProviders({ children }: { children: ReactNode }) {
  const { reduceMotion } = useStore();
  const [confirmState, setConfirm] = useState<(ConfirmOpts & { resolve: (v: boolean) => void }) | null>(null);
  const [run, setRun] = useState<(RunOpts & { step: number }) | null>(null);
  const timer = useRef<number | undefined>(undefined);

  const confirm = useCallback((o: ConfirmOpts) => new Promise<boolean>((resolve) => setConfirm({ ...o, resolve })), []);
  const close = (v: boolean) => { confirmState?.resolve(v); setConfirm(null); };
  // 演示退回節點時：中斷開著的確認視窗（視同取消）與 AI 處理動畫（不套用結果）
  useEffect(() => {
    const h = () => { if (confirmState) { confirmState.resolve(false); setConfirm(null); } if (run) { window.clearTimeout(timer.current); setRun(null); } };
    window.addEventListener('rework-abort-ui', h);
    return () => window.removeEventListener('rework-abort-ui', h);
  }, [confirmState, run]);

  const startRun = useCallback((o: RunOpts) => {
    if (reduceMotion) { o.onDone(); return; }
    setRun({ ...o, step: 0 });
  }, [reduceMotion]);

  useEffect(() => {
    if (!run) return;
    if (run.step >= run.steps.length) {
      timer.current = window.setTimeout(() => { const done = run.onDone; setRun(null); done(); }, 260);
    } else {
      timer.current = window.setTimeout(() => setRun((r) => (r ? { ...r, step: r.step + 1 } : r)), 420);
    }
    return () => window.clearTimeout(timer.current);
  }, [run]);

  const skip = () => { if (run) { window.clearTimeout(timer.current); const d = run.onDone; setRun(null); d(); } };

  return (
    <ConfirmCtx.Provider value={confirm}>
      <RunCtx.Provider value={startRun}>
        {children}
        {confirmState && (
          <div className="modal-back" role="presentation" onClick={() => { if (!confirmState.okOnly) close(false); }}>
            <div className="modal" role="dialog" aria-modal="true" aria-label={confirmState.title} data-testid={confirmState.testId ?? 'confirm-dialog'} onClick={(e) => e.stopPropagation()}>
              <h3>{confirmState.title}</h3>
              <div className="modal-body">{confirmState.body}</div>
              <div className="modal-actions">
                {!confirmState.okOnly && <button className="btn" onClick={() => close(false)}>取消</button>}
                <button className={confirmState.danger ? 'btn danger' : 'btn primary'} onClick={() => close(true)} data-testid="confirm-ok">{confirmState.ok}</button>
              </div>
            </div>
          </div>
        )}
        {run && (
          <div className="ai-run-back">
            <div className="ai-run" role="status" aria-live="polite" data-testid="ai-run">
              <div className="ai-run-head"><span className="ai-dot" />RE:WORK AI 處理中｜{run.title}</div>
              <ol>
                {run.steps.map((s, i) => (
                  <li key={s} className={i < run.step ? 'done' : i === run.step ? 'now' : ''}>
                    <span className="tick">{i < run.step ? '✓' : i === run.step ? '…' : ''}</span>{s}
                  </li>
                ))}
              </ol>
              <div className="ai-run-bar"><i style={{ width: `${(run.step / run.steps.length) * 100}%` }} /></div>
              <button className="link" onClick={skip}>略過動畫</button>
            </div>
          </div>
        )}
      </RunCtx.Provider>
    </ConfirmCtx.Provider>
  );
}

// ---------------- 小元件 ----------------
const toneOf = (s: string): string => {
  if (/已確認|已完成|有效|通過|綠燈|已模擬寄出|已寄出|模擬裁決已確認|符合/.test(s)) return 'ok';
  if (/紅燈|阻擋|衝突|超過|外洩|未核准|已取消/.test(s)) return 'bad';
  if (/部分/.test(s)) return 'part';
  if (/待|等待|未|草案|需/.test(s)) return 'wait';
  return 'neutral';
};
export function Badge({ children, tone, testId }: { children: ReactNode; tone?: string; testId?: string }) {
  const t = tone ?? toneOf(String(children));
  return <span key={String(children)} className={`badge ${t}`} data-testid={testId}>{children}</span>;
}
export const StatusBadge = ({ s, testId }: { s: ItemStatus | string; testId?: string }) => <Badge testId={testId}>{s}</Badge>;
export const Prio = ({ p }: { p: 'P1' | 'P2' | 'P3' }) => <span className={`prio ${p}`}>{p}</span>;

export function EvidenceChip({ c, ev }: { c: CaseId; ev: Evidence }) {
  const { openEvidence } = useNav();
  const { A, B, D } = useStore();
  const loc = ev.ref.kind === 'att' ? `${ev.ref.id}${ev.ref.cell ? ' ' + ev.ref.cell : ''}${ev.ref.field ? '・' + ev.ref.field : ''}` : ev.ref.id;
  // 信件來源顯示「寄件人｜主旨」，不顯示內部編號（data-testid 仍用編號）
  const m = ev.ref.kind === 'mail' ? mailById(ev.ref.id, [...A.extraMails, ...B.extraMails, ...D.extraMails]) : undefined;
  const shown = m ? `${m.fromName}｜${m.subjectZh ?? m.subject}` : loc;
  const tip = m ? `回到來源：${shown}（${m.date.slice(5)} ${m.time}）` : `回到來源：${loc}`;
  return (
    <button className={`ev ${m ? 'ev-mail' : ''}`} onClick={() => openEvidence(c, ev.ref)} title={tip} data-testid={`ev-${loc}`}>
      <span className="ev-id">{shown}</span>{ev.label && <span className="ev-label">{ev.label}</span>}
    </button>
  );
}

/** 內部資訊：依目前檢視身分決定顯示或遮蔽 */
export function Internal({ children, inline }: { children: ReactNode; inline?: boolean }) {
  const { role } = useStore();
  if (ROLE_INFO[role].internal) return <>{children}</>;
  return inline
    ? <span className="locked" data-testid="locked" title="外部身分不可見">🔒</span>
    : <div className="locked-box" data-testid="locked">🔒 內部資訊已遮蔽（目前以「外部」身分檢視）</div>;
}

/** 依身分停用編輯／寄送時的提示 */
export function RoleLock() {
  const { role } = useStore();
  if (ROLE_INFO[role].edit) return null;
  return <div className="note warn small" data-testid="role-lock">目前以「{role}」身分檢視：{ROLE_INFO[role].desc}。切回「承辦」或「主管」才能編輯與寄送。</div>;
}

export function Highlighted({ text, quote, focus }: { text: string; quote?: string; focus?: number }) {
  if (!quote || !text.includes(quote)) return <>{text}</>;
  const i = text.indexOf(quote);
  return (
    <>
      {text.slice(0, i)}
      <mark key={focus} className="hl" data-testid="highlight">{quote}</mark>
      {text.slice(i + quote.length)}
    </>
  );
}

export function LogPanel({ log, testId }: { log: LogEntry[]; testId?: string }) {
  const [open, setOpen] = useState(false);
  const last = log[log.length - 1];
  return (
    <div className="logpanel" data-testid={testId ?? 'log-panel'}>
      <button className="logpanel-head" onClick={() => setOpen(!open)} aria-expanded={open}>
        <span>系統處理紀錄</span>
        <span className="muted">{last ? `最近：${last.title}` : '尚無處理'}</span>
        <span>{open ? '收合 ▴' : '展開 ▾'}</span>
      </button>
      {open && (
        <div className="logpanel-body">
          {log.length === 0 && <p className="muted">尚未執行 AI 處理或模擬事件。</p>}
          {[...log].reverse().map((l, i) => (
            <div key={l.id} className={`log-entry ${i === 0 ? 'latest' : ''}`}>
              <div className="log-title"><b>{l.title}</b><span className="muted">{l.at}</span></div>
              <dl>
                <dt>輸入</dt><dd>{l.input}</dd>
                <dt>依據</dt><dd>{l.basis.join('、') || '—'}</dd>
                <dt>狀態變更</dt><dd><ul>{l.changes.map((c) => <li key={c}>{c}</li>)}</ul></dd>
              </dl>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function ToastHost() {
  const { toasts, dismiss } = useStore();
  const [openLog, setOpenLog] = useState<number | null>(null);
  return (
    <div className="toasts" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={`toast ${t.tone}`} data-testid="toast">
          <div className="toast-title">{t.title}</div>
          {t.body && <div className="toast-body">{t.body}</div>}
          {t.log && (
            <>
              <button className="link" onClick={() => setOpenLog(openLog === t.id ? null : t.id)}>{openLog === t.id ? '收合處理紀錄' : '查看系統處理紀錄'}</button>
              {openLog === t.id && (
                <dl className="toast-log">
                  <dt>輸入</dt><dd>{t.log.input}</dd>
                  <dt>依據</dt><dd>{t.log.basis.join('、')}</dd>
                  <dt>變更</dt><dd>{t.log.changes.join('；')}</dd>
                </dl>
              )}
            </>
          )}
          <button className="toast-x" onClick={() => dismiss(t.id)} aria-label="關閉通知">×</button>
        </div>
      ))}
    </div>
  );
}

/** 數字變動時短暫閃爍，讓觀眾看到狀態被更新 */
export function Flash({ value, children }: { value: string | number | boolean; children: ReactNode }) {
  return <span key={String(value)} className="flash">{children}</span>;
}

// ---------------- 分析範圍（部門對話）篩選 ----------------
/** AI 工作區選「部門對話」時提供：判斷某個證據是否屬於該對話的信件（或其附件） */
export interface ScopeFilter { c: CaseId; group: string; has: (ref: EvidenceRef) => boolean }
export const ScopeContext = createContext<ScopeFilter | null>(null);
/** 未提供（整體專案、跟進總覽頁等）時回傳 null，表示不篩選 */
export const useScopeFilter = () => useContext(ScopeContext);
/** 證據清單中任一筆屬於目前對話即保留 */
export const inScope = (f: ScopeFilter | null, evs: (Evidence | undefined)[]) => !f || evs.some((e) => e && f.has(e.ref));

/** 部門對話中沒有相關項目時的提示，可一鍵改看整體專案 */
export function ScopeEmpty({ what }: { what: string }) {
  const f = useScopeFilter();
  const { setScope } = useNav();
  if (!f) return null;
  return (
    <div className="note small scope-empty" data-testid="scope-empty">
      「{f.group}」這段對話中沒有{what}。
      <button className="btn ghost sm" onClick={() => setScope(f.c, 'project')}>改看整體專案</button>
    </div>
  );
}
