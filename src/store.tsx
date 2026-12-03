import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { CaseId, Evidence, LogEntry, Mail, SentItem } from './types';

// ---------------- 各案狀態 ----------------
export type Plan = '' | 'full' | 'pilot' | 'delay';
export interface AState {
  briefReady: boolean;
  decision: { plan: Plan; visual: '' | 'V2' | 'V3'; reason: string; status: 'none' | 'draft' | 'confirmed'; savedAt?: string; confirmedAt?: string };
  simQA: boolean;
  seenA11: boolean;
  seenPlans: boolean;
  notice: { created: boolean; text: string; edited: boolean };
  check: CheckResult | null;
  sent: SentItem[];
  log: LogEntry[];
  extraMails: Mail[];
}
export type VersionId = 'R0' | 'R1' | 'Q2' | 'R2';
export interface Issue {
  type: '未核准承諾' | '內部資訊外洩' | '條件衝突';
  title: string;
  detail: string;
  match: string;
  fix: string;
  evidence: Evidence[];
}
export interface CheckResult { text: string; at: string; issues: Issue[] }
export interface BState {
  compareReady: boolean;
  versions: [VersionId, VersionId];
  diffOnly: boolean;
  draftCreated: boolean;
  draft: string;
  draftEdited: boolean;
  check: CheckResult | null;
  sent: SentItem[];
  simSupplier: boolean;
  seenSource: boolean;
  log: LogEntry[];
  extraMails: Mail[];
}
export interface DDraft {
  id: string; dept: string; kind: '對內' | '對外'; to: string; subject: string; body: string; lang: 'ZH' | 'JP';
  status: '草稿' | '已模擬寄出' | '已取消'; edited: boolean; note?: string;
}
export interface DState {
  lang: 'JP' | 'ZH';
  draftsCreated: boolean;
  drafts: DDraft[];
  selectedDraft: string;
  repliesIn: boolean;
  decision: { discount: 'none' | '3' | '8'; upgrade: 'none' | 'quote' | 'commit'; delivery: 'none' | 'split' | '1218'; platform: boolean };
  formal: { text: string; edited: boolean };
  check: CheckResult | null;
  sent: SentItem[];
  customerReply: boolean;
  fx: { rate: number; discountPct: number; upgradeCostTwd: number; upgradeQty: number; chargeUpgrade: boolean };
  seenZh: boolean;
  seenContext: boolean;
  seenImpact: boolean;
  log: LogEntry[];
  extraMails: Mail[];
}

export const initialA = (): AState => ({ briefReady: false, decision: { plan: '', visual: '', reason: '', status: 'none' }, simQA: false, seenA11: false, seenPlans: false, notice: { created: false, text: '', edited: false }, check: null, sent: [], log: [], extraMails: [] });
export const initialB = (): BState => ({
  compareReady: false, versions: ['Q2', 'R2'], diffOnly: false, draftCreated: false, draft: '', draftEdited: false, check: null, sent: [], simSupplier: false, seenSource: false, log: [], extraMails: [],
});
export const initialD = (): DState => ({
  lang: 'JP', draftsCreated: false, drafts: [], selectedDraft: '', repliesIn: false,
  decision: { discount: '3', upgrade: 'quote', delivery: 'split', platform: true },
  formal: { text: '', edited: false }, check: null, sent: [], customerReply: false,
  fx: { rate: 0.2, discountPct: 8, upgradeCostTwd: 2000, upgradeQty: 1000, chargeUpgrade: false }, seenZh: false, seenContext: false, seenImpact: false, log: [], extraMails: [],
});

export const STORAGE_KEYS: Record<CaseId, string> = { A: 'rework.demo.v1.caseA', B: 'rework.demo.v1.caseB', D: 'rework.demo.v1.caseDDR5' };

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
  外部: { desc: '模擬供應商／客戶視角：內部上限、特批、財務審核一律遮蔽，不可編輯', internal: false, edit: false },
};
export function useRole() {
  const { role } = useStore();
  return { role, ...ROLE_INFO[role] };
}
const STAR_KEY = 'rework.demo.v1.stars';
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
  const [starNotes, setStarNotes] = useState<Record<string, string>>(() => load('rework.demo.v1.starNotes', () => ({})));
  useEffect(() => save('rework.demo.v1.starNotes', starNotes), [starNotes]);
  const setStarNote = useCallback((c: CaseId, key: string, note: string) => setStarNotes((n) => ({ ...n, [`${c}|${key}`]: note })), []);
  const [role, setRoleState] = useState<Role>(() => { try { return (localStorage.getItem('rework.demo.v1.role') as Role) || '承辦'; } catch { return '承辦'; } });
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
