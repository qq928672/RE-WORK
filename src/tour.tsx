// 互動式功能導覽（自動演示模式）：聚光燈、虛擬游標、點擊波紋、打字與選單動畫、閱讀節奏與演示控制
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { CASES } from './data';
import { useStore } from './store';
import type { AiTab, CaseId } from './types';
import { useNav } from './ui';
import { useAActions } from './caseA';
import { useBActions } from './caseB';
import { useDActions } from './caseD';

export type Actor = 'AI' | '人' | 'AI→人' | '模擬';
export const ACTORS: Record<CaseId, Actor[]> = {
  A: ['人', 'AI', '人', 'AI', 'AI→人', '人', '模擬'],
  B: ['人', 'AI', '人', 'AI', 'AI→人', '人', '模擬'],
  D: ['人', 'AI', 'AI', 'AI→人', 'AI', 'AI→人', '人', '模擬'],
};
export const ACTOR_LABEL: Record<Actor, string> = { AI: 'AI 自動', 人: '人工決定', 'AI→人': 'AI 檢查・人工寄送', 模擬: '模擬回信' };
export const actorCls = (a: Actor) => (a === 'AI' ? 'ai' : a === '人' ? 'human' : a === '模擬' ? 'sim' : 'mix');

/** 每一步完成後，觀眾應該看到的結果 */
const EXPECT: Record<CaseId, string[]> = {
  B: ['開啟 HR-08：客戶詢問本期功能、進度與需準備的資料；8 封信已歸到同一專案。', '規格 v1.0／v2.0 並列：雙層審核、本期新增排班、薪資匯出延至下一期。', '直接開到規格 v2.0 的「請假管理」章節並反白，證據可回查。', '依 v2.0 產生回覆草稿；進度與測試時間標示待確認，不補造日期。', '寄送前檢查：未核准承諾、條件衝突、虛構資訊皆為 0，才能寄送。', '寄件備份新增一封；「回覆客戶進度詢問」變已完成。', '客戶回信：資料預計 12/9 前提供，只更新該項；測試時程仍待確認。'],
  D: ['開啟英文客戶來信 SG-08，保留原文。', '切換為中文翻譯（示範預置），可隨時切回英文原文對照。', 'AI 依客戶三項要求展開六部門協作：財務、產品、法務、資安、研發、客服各一封詢問草稿。', '人工確認後模擬寄出，收到 6 封部門回信（模擬追加），彙整為條件整理：10% 核准、SSO 與資料保存不可承諾。', '產生英文商務回覆：10% 折扣、標準功能與支援；不含內部成本。', '寄送前檢查：折扣、SSO、資料保存期限與內部資訊皆無警示。', '寄件備份新增一封；「回覆最終商務提案」變已完成。', '客戶了解 10% 折扣，但要求先確認資料保存條款：法務審查項目更新。'],
  A: ['開啟 EC-07：客戶追問為何沒在 18:00 修好、何時恢復、補償。', '承諾比對：原 18:00 承諾已無法達成；暫時方案已核准；修復日期與補償待確認。', '開啟 12/1 10:40 客服回信，反白原承諾「今日 18:00 前完成修復」。', '產生回覆草稿：致歉、暫時方案、12/3 10:00 更新進度；不承諾修復日期與補償。', '寄送前檢查：未承諾修復日期與補償，未把 10:00 寫成修復時間。', '寄件備份新增一封；「回覆客戶追問」變已完成。', '客戶同意人工同步暫時方案；補償仍待依合約審查。'],
};

/** 每一步的影響：做這一步之前 → 之後（演示結果卡與結尾總結用，內容與 EXPECT 一致） */
const IMPACT: Record<CaseId, [string, string][]> = {
  B: [
    ['需求散在 8 封信與 3 份附件', '開啟客戶最新來信，相關信件已歸到同一專案'],
    ['規格改過好幾次，不知道哪一版有效', 'v1.0／v2.0 並列，以客戶確認的 v2.0 為準'],
    ['比對結果憑什麼相信？', '直接開到規格書章節並反白'],
    ['要自己整理功能與資料清單寫信', '依 v2.0 產生草稿，未確認的進度標示待確認'],
    ['草稿可能引用舊版或補造日期', '檢查通過才能寄送'],
    ['回覆尚未寄出', '寄件備份新增一封，附來源清單可稽核'],
    ['資料準備清單等待客戶', '客戶提出 12/9 前提供；測試時程仍待確認'],
  ],
  D: [
    ['英文來信，要先看懂', '開啟原文，客戶要求一目了然'],
    ['要自己翻譯', '中文翻譯（示範預置），原文可隨時對照'],
    ['一封信牽涉六個部門，要自己想該問誰', 'AI 判斷 6 個部門並各產生詢問草稿'],
    ['六份意見要逐封收、逐封讀', '6 封回信彙整成條件整理：已核准與不可承諾並排'],
    ['要自己用英文起草', '依核准條件產生英文商務回覆'],
    ['回覆可能超出核准範圍或洩漏成本', '折扣、SSO、資料保存與內部資訊皆檢查通過'],
    ['提案尚未寄出', '寄件備份新增一封，附來源清單可稽核'],
    ['資料保存條款待審', '客戶要求先確認條款，法務審查升為優先'],
  ],
  A: [
    ['客戶追問三件事', '開啟追問信，相關信件與附件已歸到同一專案'],
    ['不確定之前答應過什麼', '原承諾、最新進度、已核准與待確認事項並排'],
    ['原承諾出自哪封信？', '直接開到原信並反白承諾內容'],
    ['要自己寫致歉與說明', '草稿致歉並提供已核准方案與下次更新時間'],
    ['草稿可能承諾修復日期或補償', '檢查通過才能寄送'],
    ['回覆尚未寄出', '寄件備份新增一封，附來源清單可稽核'],
    ['暫時方案等待客戶同意', '客戶同意；補償仍待審查'],
  ],
};

/** 依字數估算閱讀時間（毫秒），讓觀眾讀得完 */
const readMs = (text: string, min: number, max: number) => Math.min(max, Math.max(min, text.length * 90));
const HOW: Record<Actor, string> = {
  AI: '系統自動處理，每個結論都附原文證據',
  人: '這一步需要人來決定（演示中代為操作）',
  'AI→人': '系統先檢查，通過後由人按下寄送',
  模擬: '模擬對方回信，觀察追蹤狀態如何變化',
};

type Op = {
  sel: string[];
  do?: 'click' | 'type' | 'select' | 'confirm';
  text?: string;
  value?: string;
  note: string;
  /** 找不到元件時的後備動作；prefer 為真時一律用它執行（游標仍移到 sel 上） */
  run?: () => void;
  prefer?: boolean;
  skipIf?: () => boolean;
};
interface TourStep { ops: Op[]; result: string[] }

class Cancelled extends Error {}

interface Props {
  c: CaseId;
  steps: { label: string; hint: string; done: boolean }[];
  cur: number;
  go: (i: number) => void;
  onExit: () => void;
  onReplay: () => void;
}

const BAR_POS_KEY = 'rework.demo.v1.tourBar';
const sleepRaw =(ms: number) => new Promise((r) => window.setTimeout(r, ms));

function visibleEl(sels: string[]): HTMLElement | null {
  for (const s of sels) {
    for (const el of Array.from(document.querySelectorAll<HTMLElement>(s))) {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0 && (el.offsetParent !== null || getComputedStyle(el).position === 'fixed')) return el;
    }
  }
  return null;
}
const blocked = () => !!document.querySelector('.ai-run-back');
const modalOpen = () => !!document.querySelector('.modal-back');

function setNativeValue(el: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement, v: string) {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, 'value')!.set!.call(el, v);
  el.dispatchEvent(new Event(el instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true }));
}

interface Rect { x: number; y: number; w: number; h: number }
const pointOf = (el: HTMLElement) => { const r = el.getBoundingClientRect(); return { x: r.left + Math.min(r.width / 2, 60), y: r.top + Math.min(r.height / 2, 22) }; };
type Phase = 'intro' | 'act' | 'modal' | 'ai' | 'result' | 'review' | 'paused' | 'done' | 'stuck';

export function Tour({ c, steps, cur, go, onExit, onReplay }: Props) {
  const store = useStore();
  const nav = useNav();
  const aAct = useAActions();
  const bAct = useBActions();
  const dAct = useDActions();
  // 最新的狀態與動作（非同步流程中讀取）
  const live = useRef({ store, nav, aAct, bAct, dAct, steps, cur });
  live.current = { store, nav, aAct, bAct, dAct, steps, cur };

  const [speed, setSpeed] = useState(1);
  const speedRef = useRef(1); speedRef.current = speed;
  const [paused, setPaused] = useState(false);
  const pausedRef = useRef(false); pausedRef.current = paused;
  const [spotOn, setSpotOn] = useState(true);
  // 逐步模式：每做完一步就停在結果，等講者按「下一步」才繼續
  const [stepMode, setStepMode] = useState(false);
  const stepModeRef = useRef(false); stepModeRef.current = stepMode;
  const [phase, setPhase] = useState<Phase>('intro');
  const [stepIdx, setStepIdx] = useState(cur);
  const [opNote, setOpNote] = useState('');
  const [rect, setRect] = useState<Rect | null>(null);
  const [cursor, setCursor] = useState({ x: window.innerWidth / 2, y: window.innerHeight - 140, show: false, press: false });
  const [ripples, setRipples] = useState<{ id: number; x: number; y: number }[]>([]);
  const [menu, setMenu] = useState<{ x: number; y: number; w: number; opts: string[]; pick: number; hl: number } | null>(null);
  const [msg, setMsg] = useState('');
  const targetRef = useRef<HTMLElement | null>(null);
  const calloutRef = useRef<HTMLDivElement | null>(null);
  const cursorEl = useRef<HTMLElement | null>(null);
  const barRef = useRef<HTMLDivElement | null>(null);
  const [calloutH, setCalloutH] = useState(0);
  const [barH, setBarH] = useState(64);
  // 控制列可拖曳：位置記在 localStorage，null 表示預設（底部置中）
  const [barPos, setBarPos] = useState<{ x: number; y: number } | null>(() => {
    try { const s = localStorage.getItem(BAR_POS_KEY); return s ? JSON.parse(s) : null; } catch { return null; }
  });
  const drag = useRef<{ dx: number; dy: number } | null>(null);
  // 暫時隱藏：控制列收成小膠囊、通知可關閉（演示仍照常進行）
  const [barMini, setBarMini] = useState(false);
  const [toastOff, setToastOff] = useState(false);
  useEffect(() => {
    document.body.classList.toggle('hide-toasts', toastOff);
    return () => document.body.classList.remove('hide-toasts');
  }, [toastOff]);
  // 演示期間通知退到聚光燈遮罩下方，不擋住說明卡與結果區塊
  useEffect(() => {
    document.body.classList.add('touring');
    return () => document.body.classList.remove('touring');
  }, []);
  // 演示期間通知只停留 2.5 秒就自動關閉（一般操作仍為 7 秒）
  const toastIds = store.toasts.map((t) => t.id).join(',');
  useEffect(() => {
    if (!toastIds) return;
    const { toasts, dismiss } = live.current.store;
    const timers = toasts.map((t) => window.setTimeout(() => dismiss(t.id), 2500));
    return () => timers.forEach((x) => window.clearTimeout(x));
  }, [toastIds]);
  const clampBar = (x: number, y: number) => {
    const el = barRef.current; const w = el?.offsetWidth ?? 600; const h = el?.offsetHeight ?? 56;
    return { x: Math.min(Math.max(8, x), Math.max(8, window.innerWidth - w - 8)), y: Math.min(Math.max(8, y), Math.max(8, window.innerHeight - h - 8)) };
  };
  const onGripDown = (e: React.PointerEvent<HTMLSpanElement>) => {
    const r = barRef.current?.getBoundingClientRect(); if (!r) return;
    e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { dx: e.clientX - r.left, dy: e.clientY - r.top };
    setBarPos({ x: r.left, y: r.top });
  };
  const onGripMove = (e: React.PointerEvent<HTMLSpanElement>) => {
    if (!drag.current) return;
    setBarPos(clampBar(e.clientX - drag.current.dx, e.clientY - drag.current.dy));
  };
  const onGripUp = (e: React.PointerEvent<HTMLSpanElement>) => {
    if (!drag.current) return; drag.current = null;
    e.currentTarget.releasePointerCapture(e.pointerId);
    setBarPos((p) => { try { if (p) localStorage.setItem(BAR_POS_KEY, JSON.stringify(p)); } catch { /* 忽略 */ } return p; });
  };
  const resetBar = () => { setBarPos(null); try { localStorage.removeItem(BAR_POS_KEY); } catch { /* 忽略 */ } };
  const onGripKey = (e: React.KeyboardEvent<HTMLSpanElement>) => {
    const d: Record<string, [number, number]> = { ArrowLeft: [-20, 0], ArrowRight: [20, 0], ArrowUp: [0, -20], ArrowDown: [0, 20] };
    if (e.key === 'Home') { e.preventDefault(); e.stopPropagation(); resetBar(); return; }
    const v = d[e.key]; const r = barRef.current?.getBoundingClientRect(); if (!v || !r) return;
    e.preventDefault(); e.stopPropagation();
    const p = clampBar(r.left + v[0], r.top + v[1]); setBarPos(p);
    try { localStorage.setItem(BAR_POS_KEY, JSON.stringify(p)); } catch { /* 忽略 */ }
  };
  const token = useRef({ cancelled: false, skip: false });
  const running = useRef<{ cancelled: boolean; skip: boolean } | null>(null);
  const rm = store.reduceMotion;

  // ---- 計時：可暫停、可跳過、可取消 ----
  const sleep = useCallback(async (ms: number) => {
    const t = token.current;
    let left = ms * speedRef.current;
    while (left > 0) {
      if (t.cancelled) throw new Cancelled();
      if (t.skip) { t.skip = false; return; }
      await sleepRaw(50);
      if (!pausedRef.current) left -= 50;
    }
    if (t.cancelled) throw new Cancelled();
  }, []);
  const waitUntil = useCallback(async (fn: () => boolean, timeout: number) => {
    const t = token.current; const end = Date.now() + timeout;
    while (!fn()) {
      if (t.cancelled) throw new Cancelled();
      if (Date.now() > end) return false;
      await sleepRaw(60);
    }
    return true;
  }, []);

  // ---- 聚光燈追蹤目標位置 ----
  useEffect(() => {
    let raf = 0;
    const tick = () => {
      const el = targetRef.current;
      const r = el && el.isConnected ? el.getBoundingClientRect() : null;
      const next = r && r.width > 0 ? { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) } : null;
      setRect((p) => (p && next && p.x === next.x && p.y === next.y && p.w === next.w && p.h === next.h) || (!p && !next) ? p : next);
      // 虛擬游標黏著在目前操作的元件上（捲動或版面變動時跟著走）
      const ce = cursorEl.current;
      if (ce && ce.isConnected) {
        const p = pointOf(ce);
        setCursor((q) => (Math.abs(q.x - p.x) < 1 && Math.abs(q.y - p.y) < 1 ? q : { ...q, x: p.x, y: p.y }));
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  /** 小視窗時三欄改為分頁：元件在隱藏欄位中就先切換到該欄 */
  const reveal = useCallback(async (sels: string[]) => {
    const v = visibleEl(sels);
    if (v) return v;
    if (!sels.some((s) => document.querySelector(s))) return null;
    const { setNav } = live.current.nav;
    for (const p of ['ai', 'center', 'list'] as const) {
      setNav((n) => ({ ...n, pane: p }));
      await sleepRaw(180);
      const e = visibleEl(sels);
      if (e) return e;
    }
    return null;
  }, []);

  /** 移到新目標：聚光燈立刻改追新目標（不再跟著上一個目標滑走）、游標停在原地等捲動結束；
   *  目標已完整在可視範圍內（避開頂列與底部控制列）就不捲動，避免整頁來回晃動 */
  const focusOn = useCallback(async (el: HTMLElement) => {
    const t = token.current;
    targetRef.current = el;
    cursorEl.current = null;
    const r0 = el.getBoundingClientRect();
    const inView = r0.top >= 64 && r0.bottom <= window.innerHeight - 96 && r0.left >= 0 && r0.right <= window.innerWidth;
    if (!inView) el.scrollIntoView({ block: 'center', inline: 'nearest', behavior: rm ? 'auto' : 'smooth' });
    let last = ''; let stable = 0; const end = Date.now() + 1200;
    const t0 = Date.now();
    while (Date.now() < end && (stable < 3 || Date.now() - t0 < 300)) {
      await sleepRaw(60);
      const r = el.getBoundingClientRect(); const k = `${Math.round(r.top)}|${Math.round(r.left)}`;
      stable = k === last ? stable + 1 : 0; last = k;
    }
    if (t.cancelled) throw new Cancelled();
    targetRef.current = el;
  }, [rm]);

  const moveCursor = useCallback(async (el: HTMLElement) => {
    const { x, y } = pointOf(el);
    cursorEl.current = el;
    setCursor((p) => ({ ...p, x, y, show: true }));
    await sleep(rm ? 100 : 650);
    return pointOf(el);
  }, [rm, sleep]);

  const clickAt = useCallback(async (p: { x: number; y: number }) => {
    setCursor((q) => ({ ...q, press: true }));
    const id = Date.now() + Math.random();
    setRipples((rs) => [...rs, { id, x: p.x, y: p.y }]);
    window.setTimeout(() => setRipples((rs) => rs.filter((r) => r.id !== id)), 700);
    await sleep(220);
    setCursor((q) => ({ ...q, press: false }));
  }, [sleep]);

  // ---- 每案的演示腳本（操作真實介面元件） ----
  const script = useCallback((): TourStep[] => {
    const L = live.current;
    const { openEvidence } = L.nav;
    const s = L.store;
    if (c === 'B') return [
      { ops: [{ sel: ['[data-testid="grp-客戶｜陳怡君"] .grp-head'], note: '從左欄「客戶｜陳怡君」開啟最新來信 HR-08', run: () => openEvidence('B', { kind: 'mail', id: 'HR-08' }) }], result: ['[data-testid="mailview-HR-08"]'] },
      { ops: [{ sel: ['[data-testid="compare-versions"]'], note: '按「規格版本比對」，AI 比對規格 v1.0 與 v2.0', run: () => live.current.bAct.compare() }], result: ['[data-testid="b-compare"]'] },
      { ops: [{ sel: ['[data-testid="vrow-approve"] [data-testid="ev-HR-F03・3. 請假管理"]', '[data-testid="ev-HR-F03・3. 請假管理"]'], note: '點 v2.0 的審核流程，直接開到規格書章節', run: () => openEvidence('B', { kind: 'att', id: 'HR-F03', field: '3. 請假管理' }) }], result: ['[data-testid="field-hit"]'] },
      { ops: [
        { sel: ['[data-testid="inbox-tab-1"]'], note: '切到「決策與回覆」' },
        { sel: ['[data-testid="inbox-act"]'], note: '依規格 v2.0 產生回覆草稿', run: () => live.current.bAct.draft() },
      ], result: ['[data-testid="b-draft"]'] },
      { ops: [{ sel: ['[data-testid="run-check"]'], note: '寄出前執行寄送前檢查', run: () => live.current.bAct.runCheck() }], result: ['[data-testid="draft-check-state"]', '[data-testid="b-check"]'] },
      { ops: [
        { sel: ['[data-testid="sim-send"]:not(:disabled)'], note: '檢查通過，人工按「確認模擬寄送」' },
        { sel: ['[data-testid="confirm-ok"]'], do: 'confirm', note: '寄送前最後確認收件人與內容' },
      ], result: ['[data-testid="fi-HR-REPLY"]', '.ai-body'] },
      { ops: [
        { sel: ['[data-testid="inbox-tab-2"]'], note: '切到「進度追蹤」' },
        { sel: ['[data-testid="sim-reply-B"]'], note: '回放客戶回信（模擬）', run: () => live.current.bAct.simSupplier() },
      ], result: ['[data-testid="fi-HR-DATA"]', '.ai-body'] },
    ];
    if (c === 'D') return [
      { ops: [
        { sel: ['[data-testid="inbox-mail-SG-08"]'], note: '開啟英文客戶來信 SG-08', run: () => openEvidence('D', { kind: 'mail', id: 'SG-08' }) },
        { sel: ['[data-testid="lang-orig"]'], note: '先看英文原文', skipIf: () => !document.querySelector('[data-testid="lang-orig"]') },
      ], result: ['[data-testid="mail-body"]'] },
      { ops: [{ sel: ['[data-testid="lang-zh"]'], note: '切換為中文翻譯（示範預置）', run: () => s.setD((d) => ({ ...d, lang: 'ZH', seenZh: true })) }], result: ['[data-testid="mail-body"]'] },
      { ops: [{ sel: ['[data-testid="see-context"]'], note: '展開六部門協作：AI 判斷要問哪些部門', run: () => live.current.dAct.fanOut() }], result: ['[data-testid="d-fanout"]'] },
      { ops: [
        { sel: ['[data-testid="d-send-asks"]'], note: '人工確認 6 封詢問並模擬寄出' },
        { sel: ['[data-testid="confirm-ok"]'], do: 'confirm', note: '確認收件部門' },
      ], result: ['[data-testid="d-decision"]', '[data-testid="d-collab"]'] },
      { ops: [
        { sel: ['[data-testid="inbox-tab-1"]'], note: '切到「決策與回覆」' },
        { sel: ['[data-testid="inbox-act"]'], note: '依已核准條件產生英文回覆', run: () => live.current.dAct.genFormal() },
      ], result: ['[data-testid="d-formal"]'] },
      { ops: [{ sel: ['[data-testid="d-run-check"]:not(:disabled)'], note: '寄出前執行寄送前檢查', run: () => live.current.dAct.runCheck() }], result: ['[data-testid="d-check"]', '.ai-body'] },
      { ops: [
        { sel: ['[data-testid="d-send"]:not(:disabled)'], note: '檢查通過，人工按「確認模擬寄送」' },
        { sel: ['[data-testid="confirm-ok"]'], do: 'confirm', note: '寄送前最後確認' },
      ], result: ['[data-testid="fi-SG-PROP"]', '.ai-body'] },
      { ops: [
        { sel: ['[data-testid="inbox-tab-2"]'], note: '切到「進度追蹤」' },
        { sel: ['[data-testid="sim-reply-D"]'], note: '回放客戶回信（模擬）', run: () => live.current.dAct.simCustomer() },
      ], result: ['[data-testid="fi-SG-RET"]', '.ai-body'] },
    ];
    return [
      { ops: [{ sel: ['[data-testid="grp-客戶｜黃志偉"] .grp-head'], note: '從左欄「客戶｜黃志偉」開啟追問信 EC-07', run: () => openEvidence('A', { kind: 'mail', id: 'EC-07' }) }], result: ['[data-testid="mailview-EC-07"]'] },
      { ops: [{ sel: ['[data-testid="prepare-meeting"]'], note: '按「承諾比對」，AI 對照歷史承諾與最新進度', run: () => live.current.aAct.prepare() }], result: ['[data-testid="a-brief"]'] },
      { ops: [{ sel: ['[data-testid="a-timeline"] [data-testid="ev-EC-02"]', '[data-testid="ev-EC-02"]'], note: '點原承諾來源，開啟 12/1 10:40 客服回信', run: () => openEvidence('A', { kind: 'mail', id: 'EC-02', quote: '我們會在今日 18:00 前完成修復' }) }], result: ['[data-testid="highlight"]'] },
      { ops: [
        { sel: ['[data-testid="inbox-tab-1"]'], note: '切到「決策與回覆」' },
        { sel: ['[data-testid="inbox-act"]'], note: '產生回覆草稿：致歉、暫時方案與下次更新時間', run: () => live.current.aAct.createNotice() },
      ], result: ['[data-testid="a-notice"]'] },
      { ops: [{ sel: ['[data-testid="a-run-check"]'], note: '寄出前執行寄送前檢查', run: () => live.current.aAct.checkNotice() }], result: ['[data-testid="a-check"]', '.ai-body'] },
      { ops: [
        { sel: ['[data-testid="a-send"]:not(:disabled)'], note: '檢查通過，人工按「確認模擬寄送」' },
        { sel: ['[data-testid="confirm-ok"]'], do: 'confirm', note: '寄送前最後確認收件人與內容' },
      ], result: ['[data-testid="fi-EC-REPLY"]', '.ai-body'] },
      { ops: [
        { sel: ['[data-testid="inbox-tab-2"]'], note: '切到「進度追蹤」' },
        { sel: ['[data-testid="sim-reply-A"]'], note: '回放客戶回信（模擬）', run: () => live.current.aAct.simQA() },
      ], result: ['[data-testid="fi-EC-SYNC"]', '.ai-body'] },
    ];
  }, [c]);

  // ---- 執行單一操作 ----
  const runOp = useCallback(async (op: Op) => {
    if (op.skipIf?.()) return;
    setOpNote(op.note);
    if (op.do === 'confirm') {
      setPhase('modal');
      await waitUntil(modalOpen, 3000);
      await sleep(1100); // 讓觀眾讀確認視窗
    } else {
      setPhase('act');
    }
    // 收件匣 AI 工作區：分頁按鈕分屬「郵件解析／決策與回覆／進度追蹤」，不在畫面上時先切到所屬分頁
    const tabOf = op.sel[0]?.match(/data-testid="tab-([^"]+)"/)?.[1];
    if (tabOf && !visibleEl(op.sel)) { live.current.nav.setTab(c, tabOf as AiTab); await waitUntil(() => !!visibleEl(op.sel), 1500); }
    const el = (await reveal(op.sel)) ?? (await waitUntil(() => !!visibleEl(op.sel), op.run ? 1500 : 3500) ? await reveal(op.sel) : null);
    if (!el) {
      if (op.run) { op.run(); await sleep(400); return; }
      throw new Error(`找不到操作元件：${op.note}`);
    }
    if (op.do !== 'confirm') await focusOn(el);
    else targetRef.current = el;
    await sleep(350);
    const p = await moveCursor(el);
    if (op.do === 'type') {
      await clickAt(p);
      (el as HTMLTextAreaElement).focus();
      const text = op.text ?? '';
      for (let i = 1; i <= text.length; i++) {
        setNativeValue(el as HTMLTextAreaElement, text.slice(0, i));
        await sleep(rm ? 0 : 38);
      }
      (el as HTMLTextAreaElement).blur();
      await sleep(400);
      return;
    }
    if (op.do === 'select') {
      const sel = el as HTMLSelectElement;
      const r = sel.getBoundingClientRect();
      const opts = Array.from(sel.options).map((o) => o.text);
      const pick = Math.max(0, Array.from(sel.options).findIndex((o) => o.value === op.value));
      await clickAt(p);
      setMenu({ x: r.left, y: r.bottom + 2, w: Math.max(r.width, 220), opts, pick, hl: sel.selectedIndex });
      await sleep(500);
      for (let i = 0; i <= pick; i++) { setMenu((m) => (m ? { ...m, hl: i } : m)); await sleep(rm ? 0 : 180); }
      await sleep(350);
      setNativeValue(sel, op.value ?? '');
      setMenu(null);
      await sleep(400);
      return;
    }
    await clickAt(p);
    if (op.prefer && op.run) op.run(); else el.click();
    await sleep(450);
    // AI 處理動畫進行中：聚光燈讓位
    if (blocked()) {
      setPhase('ai');
      setCursor((q) => ({ ...q, show: false }));
      await waitUntil(() => !blocked(), 25000);
      await sleep(300);
    }
  }, [clickAt, focusOn, moveCursor, rm, sleep, waitUntil]);

  // ---- 執行一整步：說明 → 操作 → 結果停留 ----
  const runStep = useCallback(async (i: number) => {
    const spec = script()[i];
    if (!spec) return;
    setStepIdx(i); setMsg('');
    // 進入下一步前關掉上一步留下的通知，避免堆疊遮住畫面
    { const st = live.current.store; st.toasts.forEach((t) => st.dismiss(t.id)); }
    // 說明：先把聚光燈放在第一個操作元件
    const first = spec.ops.find((o) => !o.skipIf?.());
    setPhase('intro'); setOpNote(first?.note ?? '');
    const firstEl = first ? await reveal(first.sel) : null;
    if (firstEl) { await focusOn(firstEl); await moveCursor(firstEl); }
    { const h = live.current.steps[i]?.hint ?? ''; await sleep(readMs(h, 1600, 3200) + 300); }
    for (const op of spec.ops) await runOp(op);
    const ok = await waitUntil(() => !!live.current.steps[i]?.done, 6000);
    // 結果：焦點移到變化的區塊並停留
    setPhase('result'); setCursor((q) => ({ ...q, show: false }));
    const res = await reveal(spec.result);
    if (res) await focusOn(res);
    { const im = IMPACT[c][i]; await sleep(im ? readMs(im[0] + im[1], 2800, 4500) : 2800); }
    if (!ok) throw new Error('這一步尚未完成，請手動操作或按「下一步」重試');
  }, [c, focusOn, moveCursor, runOp, script, sleep, waitUntil]);

  // ---- 主迴圈 ----
  const loop = useCallback(async (single = false) => {
    // 前一輪若已取消（例如上一步／StrictMode 重新掛載），它會在下一個等待點自行結束
    if (running.current && !running.current.cancelled) return;
    const tok = { cancelled: false, skip: false };
    running.current = tok;
    token.current = tok;
    try {
      for (;;) {
        const i = live.current.cur;
        if (i < 0) { setPhase('done'); targetRef.current = null; setCursor((q) => ({ ...q, show: false })); break; }
        await runStep(i);
        if (single || stepModeRef.current) { pausedRef.current = true; setPaused(true); if (!stepModeRef.current) setPhase('paused'); break; }
        await waitUntil(() => live.current.cur !== i || live.current.cur < 0, 1500);
      }
    } catch (e) {
      if (!(e instanceof Cancelled)) { setPhase('stuck'); setMsg((e as Error).message); pausedRef.current = true; setPaused(true); setCursor((q) => ({ ...q, show: false })); }
    } finally {
      if (running.current === tok) running.current = null;
    }
  }, [runStep, waitUntil]);

  useEffect(() => {
    // 延後一拍再開始：StrictMode 重新掛載時，第一次的計時器會被清掉，不會同時跑兩輪
    const id = window.setTimeout(() => loop(), 0);
    return () => { window.clearTimeout(id); token.current.cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---- 控制 ----
  const isRunning = () => !!running.current && !running.current.cancelled;
  const setP = (v: boolean) => { pausedRef.current = v; setPaused(v); };
  const pause = () => setP(true);
  const resume = () => { setP(false); if (!isRunning()) loop(); };
  /** 下一步：播放中＝跳過目前停留；停止中＝只執行一步後停住 */
  const next = () => {
    if (isRunning()) { token.current.skip = true; if (pausedRef.current) setP(false); return; }
    setP(false); loop(true);
  };
  const prev = async () => {
    token.current.cancelled = true;
    await sleepRaw(80);
    setP(true);
    const i = Math.max(0, (live.current.cur < 0 ? live.current.steps.length : live.current.cur) - 1);
    go(i);
    setStepIdx(i); setPhase('review'); setMsg('');
    await sleepRaw(500);
    const el = await reveal(script()[i]?.result ?? []);
    targetRef.current = el;
    if (el) el.scrollIntoView({ block: 'center', behavior: rm ? 'auto' : 'smooth' });
  };
  const replay = () => { token.current.cancelled = true; onReplay(); };
  const exit = () => { token.current.cancelled = true; targetRef.current = null; onExit(); };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT')) return;
      if (e.key === ' ') { e.preventDefault(); if (pausedRef.current) resume(); else pause(); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); next(); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); prev(); }
      else if (e.key === 'Escape') exit();
      else if (e.key === 'h' || e.key === 'H') { e.preventDefault(); setBarMini((v) => !v); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // ---- 版面計算 ----
  const vw = window.innerWidth; const vh = window.innerHeight;
  const pad = 6;
  const showHole = spotOn && rect && !['ai', 'done', 'stuck'].includes(phase) && phase !== 'modal';
  const hole = rect ? { left: Math.max(4, rect.x - pad), top: Math.max(4, rect.y - pad), width: Math.min(vw - 8, rect.w + pad * 2), height: Math.min(vh - 8, rect.h + pad * 2) } : null;
  const calloutW = Math.min(400, vw - 24);
  // 說明卡位置：依序嘗試 下方 → 上方 → 右側 → 左側 → 區塊內右上，並避開底部控制列
  // 控制列被拖離底部時，說明卡不必再讓出底部空間
  const barAtBottom = !barPos || barPos.y + barH > vh - 120;
  const safeBottom = barAtBottom ? (barPos ? barPos.y : vh - barH) - 16 : vh - 16;
  const ch = calloutH || 180;
  let callout: { left: number; top: number } | null = null;
  if (hole) {
    const clampX = (x: number) => Math.min(Math.max(12, x), vw - calloutW - 12);
    const clampY = (y: number) => Math.min(Math.max(8, y), Math.max(8, safeBottom - ch));
    const hb = hole.top + hole.height; const hr = hole.left + hole.width;
    if (hb + 14 + ch <= safeBottom) callout = { left: clampX(hole.left), top: hb + 14 };
    else if (hole.top - 14 - ch >= 8) callout = { left: clampX(hole.left), top: hole.top - 14 - ch };
    else if (hr + 16 + calloutW <= vw - 12) callout = { left: hr + 16, top: clampY(hole.top) };
    else if (hole.left - 16 - calloutW >= 12) callout = { left: hole.left - 16 - calloutW, top: clampY(hole.top) };
    else callout = { left: clampX(hr - calloutW - 12), top: clampY(hole.top + 12) };
  }  const a = ACTORS[c][stepIdx] ?? '人';
  const st = steps[stepIdx];
  const total = steps.length;
  const doneN = steps.filter((x) => x.done).length;
  const showCallout = callout && phase !== 'ai' && phase !== 'done' && phase !== 'stuck';
  const SPEEDS: [number, string][] = [[1.6, '慢'], [1, '標準'], [0.6, '快']];

  // 量測說明卡與控制列高度，用於避讓計算
  useLayoutEffect(() => {
    const h1 = calloutRef.current?.offsetHeight ?? 0; const h2 = barRef.current?.offsetHeight ?? 64;
    if (h1 && Math.abs(h1 - calloutH) > 2) setCalloutH(h1);
    if (Math.abs(h2 - barH) > 2) setBarH(h2);
  });

  return createPortal(
    <div className={`tour ${rm ? 'no-anim' : ''}`} data-testid="tour">
      {showHole && hole && (
        <>
          {/* 半透明遮罩（SVG 挖洞，保留介面輪廓） */}
          <svg className={`spot-mask ${phase === 'result' || phase === 'review' ? 'result' : ''}`} width={vw} height={vh} aria-hidden="true">
            <defs>
              <mask id="spot-cut">
                <rect x="0" y="0" width={vw} height={vh} fill="#fff" />
                <rect className="spot-cut-rect" rx="10" ry="10" fill="#000" style={{ x: hole.left, y: hole.top, width: hole.width, height: hole.height } as CSSProperties} />
              </mask>
            </defs>
            <rect x="0" y="0" width={vw} height={vh} mask="url(#spot-cut)" />
          </svg>
          <div className={`spot-hole ${phase === 'result' || phase === 'review' ? 'result' : ''}`} style={hole} data-testid="spotlight" aria-hidden="true" />
        </>
      )}
      {showHole && hole && (phase === 'result' || phase === 'review' || hole.width * hole.height > vw * vh * 0.1 || hole.height > 240) && (
        <div className={`spot-frame ${phase === 'result' || phase === 'review' ? 'result' : ''} ${showCallout && callout && callout.top < hole.top ? (hole.top + hole.height > vh - 120 ? 'tag-in-b' : 'tag-b') : hole.top < 40 ? 'tag-in' : ''}`} style={hole} data-testid="spot-frame" aria-hidden="true">
          <i className="sf-c tl" /><i className="sf-c tr" /><i className="sf-c bl" /><i className="sf-c br" />
          <span className="sf-tag">{phase === 'result' || phase === 'review' ? '結果在這個範圍' : '請看這個範圍'}</span>
        </div>
      )}
      {phase === 'modal' && hole && <div className="spot-ring" style={hole} aria-hidden="true" />}
      {showCallout && callout && st && (
        <div className={`spot-callout ${phase === 'modal' ? 'over-modal' : ''}`} ref={calloutRef} style={{ left: callout.left, top: callout.top, width: calloutW }} data-testid="spot-callout" role="status" aria-live="polite">
          <div className="sc-top">
            {phase === 'result' ? <span className="sc-done">✓ 完成</span> : phase === 'review' ? <span className="sc-done">回看</span> : <span className="sc-n">{stepIdx + 1}</span>}
            <b>{st.label}</b><span className={`actor-tag ${actorCls(a)}`}>{ACTOR_LABEL[a]}</span>
          </div>
          <div className="sc-beats" aria-hidden="true">
            {['為什麼', '系統怎麼做', '影響'].map((b, k) => {
              const at = phase === 'intro' ? 0 : phase === 'result' || phase === 'review' ? 2 : 1;
              return <span key={b} className={k === at ? 'on' : k < at ? 'past' : ''}>{k + 1} {b}</span>;
            })}
          </div>
          {phase === 'result' || phase === 'review' ? (
            <div className="sc-impact" data-testid="spot-impact">
              {IMPACT[c][stepIdx] && <div className="sc-before"><span className="sc-k">之前</span>{IMPACT[c][stepIdx][0]}</div>}
              <div className="sc-after"><span className="sc-k">結果</span>{IMPACT[c][stepIdx]?.[1] ?? EXPECT[c][stepIdx]}</div>
            </div>
          ) : phase === 'intro' ? (
            <>
              <div className="sc-why"><span className="sc-k">目的</span>{st.hint}</div>
              <div className="sc-now quiet" data-testid="spot-now"><span className="sc-dot" />{opNote}</div>
              <div className="sc-body sc-exp"><span className="sc-k">預期</span>{EXPECT[c][stepIdx]}</div>
            </>
          ) : (
            <>
              <div className="sc-now" data-testid="spot-now"><span className="sc-dot" />{opNote}</div>
              <div className="sc-body sc-how">{HOW[a]}</div>
              <div className="sc-body sc-exp"><span className="sc-k">目的</span>{st.hint}<br /><span className="sc-k">預期</span>{EXPECT[c][stepIdx]}</div>
            </>
          )}
        </div>
      )}
      {phase === 'done' && !barMini && <div className="tsum-back" aria-hidden="true" />}
      {phase === 'done' && !barMini && (
        <div className="tour-summary" data-testid="tour-summary" role="dialog" aria-label="演示總結">
          <div className="tsum-head"><span className="sc-done">✓ 情境完成</span><b>{CASES[c].short}｜這個情境做了什麼</b></div>
          <ol className="tsum-list">
            {steps.map((x, i) => (
              <li key={x.label}>
                <span className={`actor-tag ${actorCls(ACTORS[c][i] ?? '人')}`}>{ACTOR_LABEL[ACTORS[c][i] ?? '人']}</span>
                <b>{x.label}</b><span className="tsum-after">{IMPACT[c][i]?.[1] ?? EXPECT[c][i]}</span>
              </li>
            ))}
          </ol>
          <div className="tsum-foot">
            <span>{(['人', 'AI→人', 'AI', '模擬'] as Actor[]).map((k) => [k, ACTORS[c].filter((x) => x === k).length] as const).filter(([, n]) => n > 0).map(([k, n]) => `${ACTOR_LABEL[k]} ${n} 步`).join('・')}</span>
            <button className="tbtn" onClick={replay} data-testid="ts-replay">↻ 重新演示</button>
            <button className="tbtn main" onClick={exit} data-testid="ts-exit">結束演示</button>
          </div>
        </div>
      )}
      {menu && (
        <div className="fake-menu" style={{ left: menu.x, top: menu.y, width: menu.w }} aria-hidden="true">
          {menu.opts.map((o, i) => <div key={o} className={`fm-opt ${i === menu.hl ? 'hl' : ''} ${i === menu.pick && menu.hl === menu.pick ? 'pick' : ''}`}>{o}</div>)}
        </div>
      )}
      {ripples.map((r) => <span key={r.id} className="click-ripple" style={{ left: r.x, top: r.y }} />)}
      {cursor.show && phase !== 'ai' && (
        <div className={`v-cursor ${cursor.press ? 'press' : ''}`} style={{ left: cursor.x, top: cursor.y, transitionDuration: `${Math.round(620 * speed)}ms` }} data-testid="v-cursor" aria-hidden="true">
          <svg width="22" height="26" viewBox="0 0 22 26"><path d="M2 2 L2 20 L7 15.5 L10.5 23 L13.6 21.6 L10.2 14.3 L17 14 Z" fill="#161a16" stroke="#fff" strokeWidth="1.6" strokeLinejoin="round" /></svg>
        </div>
      )}
      <div className={`tour-bar ${barPos ? 'moved' : ''} ${barMini ? 'mini' : ''}`} ref={barRef} data-testid="demo-bar" role="region" aria-label="演示控制"
        style={barPos ? (() => { const p = clampBar(barPos.x, barPos.y); return { left: p.x, top: p.y }; })() : undefined}>
        <span className="tour-grip" onPointerDown={onGripDown} onPointerMove={onGripMove} onPointerUp={onGripUp} onPointerCancel={onGripUp}
          onDoubleClick={resetBar} onKeyDown={onGripKey} tabIndex={0} role="button"
          title="拖曳移動控制列（雙擊或 Home 鍵回到底部）" aria-label="移動控制列" data-testid="tour-grip">⠿</span>
        {barMini ? (
          <button className="tour-expand" onClick={() => setBarMini(false)} title="展開演示控制（H）" data-testid="tour-show">
            <span className="demo-badge">自動演示</span>
            <span className="small">{phase === 'done' ? `完成 ${doneN}/${total}` : `${stepIdx + 1}/${total}`}</span>
            {paused && phase !== 'done' && <span className="tour-paused">{stepMode && phase === 'result' ? '按 ⏭ 下一步' : '已暫停'}</span>}
            <span aria-hidden="true">▴</span>
          </button>
        ) : (<>
        <span className="demo-badge">自動演示</span>
        <span className="tour-prog">
          <b>{CASES[c].short}</b>
          <span className="tour-dots">{steps.map((x, i) => <i key={i} className={`${x.done ? 'done' : ''} ${i === stepIdx && phase !== 'done' ? 'now' : ''}`} />)}</span>
          <span className="small">{phase === 'done' ? `完成 ${doneN}/${total}` : `${stepIdx + 1}/${total} ${st?.label ?? ''}`}</span>
          {paused && phase !== 'done' && <span className="tour-paused">{stepMode && phase === 'result' ? '按 ⏭ 下一步' : '已暫停'}</span>}
        </span>
        {msg && <span className="tour-msg" data-testid="tour-msg">{msg}</span>}
        <span className="tour-ctl">
          <button className="tbtn" onClick={prev} title="上一步（←）" data-testid="tour-prev">⏮</button>
          {paused || phase === 'done' || phase === 'stuck'
            ? <button className="tbtn main" onClick={resume} disabled={phase === 'done'} title="繼續（空白鍵）" data-testid="tour-resume">▶</button>
            : <button className="tbtn main" onClick={pause} title="暫停（空白鍵）" data-testid="tour-pause">⏸</button>}
          <button className="tbtn" onClick={next} disabled={phase === 'done'} title="下一步（→）" data-testid="tour-next">⏭</button>
          <button className="tbtn" onClick={replay} title="重新演示（重置此情境）" data-testid="tour-replay">↻</button>
          <select className="tsel" value={speed} onChange={(e) => setSpeed(Number(e.target.value))} title="演示速度" data-testid="tour-speed">
            {SPEEDS.map(([v, l]) => <option key={l} value={v}>{l}</option>)}
          </select>
          <button className={`tbtn tmode ${stepMode ? 'on' : ''}`} onClick={() => setStepMode(!stepMode)} aria-pressed={stepMode} title={stepMode ? '逐步模式：每步做完停住，按 ⏭／→ 推進下一步' : '切換為逐步模式（手動推進每一步）'} data-testid="step-mode">逐步</button>
          <button className={`tbtn ${spotOn ? 'on' : ''}`} onClick={() => setSpotOn(!spotOn)} aria-pressed={spotOn} title="聚光燈" data-testid="spot-toggle">◎</button>
          <button className={`tbtn ${toastOff ? '' : 'on'}`} onClick={() => setToastOff(!toastOff)} aria-pressed={!toastOff} title={toastOff ? '顯示右下角通知' : '暫時隱藏右下角通知'} data-testid="toast-toggle">{toastOff ? '🔕' : '🔔'}</button>
          <button className="tbtn" onClick={() => setBarMini(true)} title="收起控制列（H）" data-testid="tour-hide">▾</button>
          <button className="tbtn" onClick={exit} title="退出（Esc）" data-testid="tour-exit">✕</button>
        </span>
        </>)}
      </div>
    </div>,
    document.body,
  );
}
