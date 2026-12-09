import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { CaseId, Evidence, LogEntry, Mail, SentItem } from './types';

// ---------------- 各案狀態 ----------------
// 三個專案共用「分析 → 回覆草稿 → 寄送前檢查 → 人工確認模擬寄送 → 模擬對方回信」流程
export interface Issue {
  type: '未核准承諾' | '未經確認的數字' | '對外信夾帶內部資料' | '內部資訊外洩' | '條件衝突' | '虛構資訊' | '缺漏必要內容';
  title: string;
  detail: string;
  match: string;
  fix: string;
  evidence: Evidence[];
}
export interface CheckResult { text: string; at: string; issues: Issue[] }
export interface Reply { created: boolean; text: string; edited: boolean }
export interface ReplyState {
  /** 案例分析已完成（人資：版本比對；SaaS：條件整理；電商：承諾比對） */
  ready: boolean;
  draft: Reply;
  check: CheckResult | null;
  sent: SentItem[];
  /** 已回放對方的模擬回信 */
  simReply: boolean;
  log: LogEntry[];
  extraMails: Mail[];
}
/** 電商平台異常維運 */
export interface AState extends ReplyState { seenPromise: boolean }
/** 人資系統客製開發 */
export interface BState extends ReplyState { diffOnly: boolean; seenSource: boolean }
/** 海外 SaaS 企業授權 */
export interface DState extends ReplyState {
  lang: 'EN' | 'ZH'; seenZh: boolean;
  /** 已由一封客戶信展開六部門詢問草稿 */
  asked: boolean;
  /** 已模擬寄出詢問並收到六部門回信 */
  repliesIn: boolean;
}

const base = (): ReplyState => ({ ready: false, draft: { created: false, text: '', edited: false }, check: null, sent: [], simReply: false, log: [], extraMails: [] });
export const initialA = (): AState => ({ ...base(), seenPromise: false });
export const initialB = (): BState => ({ ...base(), diffOnly: false, seenSource: false });
export const initialD = (): DState => ({ ...base(), lang: 'EN', seenZh: false, asked: false, repliesIn: false });

export const STORAGE_KEYS: Record<CaseId, string> = { A: 'rework.demo.v3.ec', B: 'rework.demo.v3.hr', D: 'rework.demo.v3.saas' };

function load<T>(key: string, init: () => T): T {
  try {
    const s = localStorage.getItem(key);
    if (s) return { ...init(), ...JSON.parse(s) } as T;
  } catch { /* 無法讀取時使用初始狀態 */ }
  return init();
}
function save(key: string, v: unknown) {
  try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* 忽略 */ }
}

export const nowStamp = () => {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}/${p(d.getMonth() + 1)}/${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
};
export const makeLog = (title: string, input: string, basis: string[], changes: string[]): LogEntry => ({
  id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, at: nowStamp(), title, input, basis, changes,
});

// ---------------- 通知 ----------------
export interface Toast { id: number; tone: 'ok' | 'warn' | 'info' | 'block'; title: string; body?: string; caseId?: CaseId; log?: LogEntry }

interface Store {
  A: AState; B: BState; D: DState;
  setA: (f: (s: AState) => AState) => void;
  setB: (f: (s: BState) => BState) => void;
  setD: (f: (s: DState) => DState) => void;
  resetCase: (c: CaseId) => void;
  resetAll: () => void;
  toasts: Toast[];
  notify: (t: Omit<Toast, 'id'>) => void;
  dismiss: (id: number) => void;
  reduceMotion: boolean;
  setReduceMotion: (v: boolean) => void;
  /** 重要標註：每案一組，鍵為 `mail:ID` 或 `att:ID` */
  stars: Record<CaseId, string[]>;
  toggleStar: (c: CaseId, key: string) => void;
  /** 標註備註：鍵為 `${c}|${starKey}` */
  starNotes: Record<string, string>;
  setStarNote: (c: CaseId, key: string, note: string) => void;
  /** 檢視身分：決定可見的內部資訊與可否編輯／寄送 */
  role: Role;
  setRole: (r: Role) => void;
}
export type Role = '承辦' | '財務' | '主管' | '外部';
export const ROLE_INFO: Record<Role, { desc: string; internal: boolean; edit: boolean }> = {
  承辦: { desc: '可看內部資訊、可編輯草稿與模擬寄送', internal: true, edit: true },
  財務: { desc: '可看內部費用與核准資訊；僅能檢視，不可編輯或寄送', internal: true, edit: false },
  主管: { desc: '可看全部內部資訊、可確認裁決與寄送', internal: true, edit: true },
  外部: { desc: '模擬客戶視角：內部成本、毛利與內部審核資訊一律遮蔽，不可編輯', internal: false, edit: false },
};
export function useRole() {
  const { role } = useStore();
  return { role, ...ROLE_INFO[role] };
}
const STAR_KEY = 'rework.demo.v3.stars';
const noStars = (): Record<CaseId, string[]> => ({ A: [], B: [], D: [] });
const Ctx = createContext<Store | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [A, setAState] = useState<AState>(() => load(STORAGE_KEYS.A, initialA));
  const [B, setBState] = useState<BState>(() => load(STORAGE_KEYS.B, initialB));
  const [D, setDState] = useState<DState>(() => load(STORAGE_KEYS.D, initialD));
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [reduceMotion, setRM] = useState<boolean>(() => {
    try { return localStorage.getItem('rework.demo.v1.reduceMotion') === '1'; } catch { return false; }
  });
  const seq = useRef(1);
  const [stars, setStars] = useState<Record<CaseId, string[]>>(() => load(STAR_KEY, noStars));
  useEffect(() => save(STAR_KEY, stars), [stars]);
  const toggleStar = useCallback((c: CaseId, key: string) => {
    setStars((s) => ({ ...s, [c]: s[c].includes(key) ? s[c].filter((k) => k !== key) : [...s[c], key] }));
  }, []);
  const [starNotes, setStarNotes] = useState<Record<string, string>>(() => load('rework.demo.v3.starNotes', () => ({})));
  useEffect(() => save('rework.demo.v3.starNotes', starNotes), [starNotes]);
  const setStarNote = useCallback((c: CaseId, key: string, note: string) => setStarNotes((n) => ({ ...n, [`${c}|${key}`]: note })), []);
  const [role, setRoleState] = useState<Role>('承辦'); // 檢視身分切換已自介面移除，固定以承辦身分檢視
  const setRole = useCallback((r: Role) => { setRoleState(r); try { localStorage.setItem('rework.demo.v1.role', r); } catch { /* 忽略 */ } }, []);

  useEffect(() => save(STORAGE_KEYS.A, A), [A]);
  useEffect(() => save(STORAGE_KEYS.B, B), [B]);
  useEffect(() => save(STORAGE_KEYS.D, D), [D]);

  const notify = useCallback((t: Omit<Toast, 'id'>) => {
    const id = seq.current++;
    setToasts((ts) => [...ts.slice(-2), { ...t, id }]);
    window.setTimeout(() => setToasts((ts) => ts.filter((x) => x.id !== id)), 7000);
  }, []);
  const dismiss = useCallback((id: number) => setToasts((ts) => ts.filter((x) => x.id !== id)), []);

  const resetCase = useCallback((c: CaseId) => {
    if (c === 'A') setAState(initialA());
    if (c === 'B') setBState(initialB());
    if (c === 'D') setDState(initialD());
    setStars((s) => ({ ...s, [c]: [] }));
    setStarNotes((n) => Object.fromEntries(Object.entries(n).filter(([k]) => !k.startsWith(`${c}|`))));
  }, []);
  const resetAll = useCallback(() => { setAState(initialA()); setBState(initialB()); setDState(initialD()); setStars(noStars()); setStarNotes({}); setRoleState('承辦'); try { localStorage.setItem('rework.demo.v1.role', '承辦'); } catch { /* 忽略 */ } }, []);

  const value = useMemo<Store>(() => ({
    A, B, D,
    setA: (f) => setAState(f), setB: (f) => setBState(f), setD: (f) => setDState(f),
    resetCase, resetAll, toasts, notify, dismiss, reduceMotion,
    setReduceMotion: (v) => { setRM(v); try { localStorage.setItem('rework.demo.v1.reduceMotion', v ? '1' : '0'); } catch { /* 忽略 */ } },
    stars, toggleStar, starNotes, setStarNote, role, setRole,
  }), [A, B, D, resetCase, resetAll, toasts, notify, dismiss, reduceMotion, stars, toggleStar, starNotes, setStarNote, role, setRole]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStore() {
  const s = useContext(Ctx);
  if (!s) throw new Error('StoreProvider missing');
  return s;
}
