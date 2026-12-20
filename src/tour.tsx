// 互動式功能導覽（自動演示模式）：依「RE:WORK 展示腳本」跨三個專案全自動播放。
// 聚光燈、虛擬游標、點擊波紋與閱讀節奏；→ 下一步（快轉完成目前這步）、← 上一步（重設後快轉回到上一步）、空白鍵暫停／繼續。
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { useStore } from './store';
import type { AiTab, CaseId } from './types';
import { initialNav, restoreUiSnapshot, takeUiSnapshot, useNav, type Nav } from './ui';
import { CASES } from './data';
import { SEARCH_EXAMPLES } from './tools';
import { useBActions } from './caseB';
import { useDActions } from './caseD';
import { useAActions } from './caseA';

export type Actor = 'AI' | '人' | 'AI→人' | '模擬' | '導覽';
export const ACTOR_LABEL: Record<Actor, string> = { AI: 'AI 自動', 人: '人工決定', 'AI→人': 'AI 檢查・人工寄送', 模擬: '模擬回信', 導覽: '畫面導覽' };
export const actorCls = (a: Actor) => (a === 'AI' ? 'ai' : a === '人' ? 'human' : a === '模擬' ? 'sim' : a === '導覽' ? 'tour-nav' : 'mix');

/** 依字數估算閱讀時間（毫秒），讓觀眾讀得完 */
const readMs = (text: string, min: number, max: number) => Math.min(max, Math.max(min, text.length * 110));

type Op = {
  sel: string[];
  /** 同一組元件中，只選文字包含這段的那一個 */
  text?: string;
  /** click：點擊；confirm：確認視窗的確認鈕；point：只移動游標並聚光，不點擊；focus：讓輸入框取得焦點 */
  do?: 'click' | 'confirm' | 'point' | 'focus';
  note: string;
  /** 找不到元件時的後備動作；prefer 為真時一律用它執行（游標仍移到 sel 上） */
  run?: () => void;
  prefer?: boolean;
  skipIf?: () => boolean;
  /** 聚光燈範圍延伸到這個元件（從 sel 到 to 的聯集） */
  to?: string[];
};
/** 腳本的一步：屬於哪一段、目的、預期結果與之前→之後 */
interface ShowStep {
  sec?: number; secName: string;
  label: string; hint: string; expect: string; before: string; after: string;
  actor: Actor;
  ops: Op[];
  result: string[];
  /** 結果停留時間加長（毫秒），讓觀眾讀卡片 */
  hold?: number;
  /** 結果停留時間直接指定（毫秒），用於不需久看的畫面 */
  stay?: number;
  /** 結果區塊放不下時暫時縮小，讓整塊完整出現在畫面內（離開這一步就還原） */
  fit?: boolean;
}

/** 功能清單（演示以這 7 項為主）：編號與對應痛點 */
const FEATURES: Record<string, { n: number; pain: string[] }> = {
  工作總覽與優先排序: { n: 1, pain: ['跨部門協作複雜', '資訊碎片化'] },
  'AI 語意搜尋': { n: 2, pain: ['資訊碎片化'] },
  一鍵逐項進度追蹤: { n: 3, pain: ['跨部門協作複雜', '資訊碎片化'] },
  對話式信件情境梳理: { n: 4, pain: ['資訊碎片化'] },
  跨部門詢問拆解: { n: 5, pain: ['跨部門協作複雜'] },
  依確認版本產生回覆草稿: { n: 6, pain: ['對外承諾難以確認'] },
  寄出前承諾核對: { n: 7, pain: ['跨部門協作複雜', '資訊碎片化'] },
};

class Cancelled extends Error {}

interface Props { c: CaseId; onPick: (c: CaseId) => void; onExit: () => void }

const BAR_POS_KEY = 'rework.demo.v1.tourBar';
const sleepRaw = (ms: number) => new Promise((r) => window.setTimeout(r, ms));
const $ = (sel: string) => document.querySelector<HTMLElement>(sel);

function visibleEl(sels: string[], text?: string): HTMLElement | null {
  for (const s of sels) {
    for (const el of Array.from(document.querySelectorAll<HTMLElement>(s))) {
      if (text && !el.textContent?.includes(text)) continue;
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0 && (el.offsetParent !== null || getComputedStyle(el).position === 'fixed')) return el;
    }
  }
  return null;
}
const blocked = () => !!document.querySelector('.ai-run-back');
/** 元件被可捲動的外層區塊裁掉（在區塊可視範圍之外）：此時即使在視窗範圍內也要捲動 */
function clipped(el: HTMLElement) {
  const r = el.getBoundingClientRect();
  for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
    const oy = getComputedStyle(p).overflowY;
    if (oy !== 'auto' && oy !== 'scroll' && oy !== 'hidden') continue;
    const pr = p.getBoundingClientRect();
    if (r.top < pr.top - 1 || r.bottom > pr.bottom + 1) return true;
  }
  return false;
}
const modalOpen = () => !!document.querySelector('.modal-back');
const shrunk = () => !!document.querySelector('.xw.iw.shrink');

interface Rect { x: number; y: number; w: number; h: number }
/** 游標位置：小元件指在中間偏左；大區塊（卡片、整排）指在左上角外緣，不蓋住裡面的文字 */
const pointOf = (el: HTMLElement) => {
  const r = el.getBoundingClientRect();
  if (r.height > 80) return { x: r.left - 4, y: r.top - 4 };
  return { x: r.left + Math.min(r.width / 2, 60), y: r.top + Math.min(r.height / 2, 22) };
};
type Phase = 'intro' | 'act' | 'modal' | 'ai' | 'result' | 'paused' | 'done' | 'stuck' | 'ff';

export function Tour({ c, onPick, onExit }: Props) {
  const store = useStore();
  const nav = useNav();
  const bAct = useBActions();
  const dAct = useDActions();
  const aAct = useAActions();
  // 最新的狀態與動作（非同步流程中讀取）
  const live = useRef({ store, nav, bAct, dAct, aAct });
  live.current = { store, nav, bAct, dAct, aAct };

  const [speed, setSpeed] = useState(1);
  const speedRef = useRef(1); speedRef.current = speed;
  const [paused, setPaused] = useState(false);
  const pausedRef = useRef(false); pausedRef.current = paused;
  const [spotOn, setSpotOn] = useState(true);
  /** 手動：每一步的「做什麼」與「結果」都停住，按 → 才往下；自動：依閱讀時間自己往下 */
  const [mode, setMode] = useState<'manual' | 'auto'>('manual');
  const modeRef = useRef(mode); modeRef.current = mode;
  /** 手動模式正在等觀眾按 → */
  const [waiting, setWaiting] = useState(false);
  const waitingRef = useRef(false);
  const advRef = useRef(false);
  /** 手動模式操作途中按 →：剩下的操作快轉做完，但仍停在「結果」 */
  const toResultRef = useRef(false);
  const [phase, setPhase] = useState<Phase>('intro');
  const [stepIdx, setStepIdx] = useState(0);
  const idxRef = useRef(0);
  /** 快轉：略過所有停留與動畫，只把操作做完（→ 跳步、← 回到上一步時使用） */
  const fastRef = useRef(false);
  const [opNote, setOpNote] = useState('');
  const [rect, setRect] = useState<Rect | null>(null);
  // 確認視窗的位置：說明卡要避開它並浮在它上層
  const [modalBox, setModalBox] = useState<Rect | null>(null);
  const [cursor, setCursor] = useState({ x: window.innerWidth / 2, y: window.innerHeight - 140, show: false, press: false });
  const cursorShownRef = useRef(false);
  cursorShownRef.current = cursor.show;
  const [ripples, setRipples] = useState<{ id: number; x: number; y: number }[]>([]);
  const [msg, setMsg] = useState('');
  const targetRef = useRef<HTMLElement | null>(null);
  /** 聚光燈範圍的另一端（有值時框住 target 到這裡的聯集） */
  const targetEndRef = useRef<HTMLElement | null>(null);
  /** 結果階段框住的範圍選擇器：元件重新繪製（換成新節點）時用來重新找回，聚光燈與說明卡才不會消失 */
  const resultSelRef = useRef<string[] | null>(null);
  /** 退回／跳到某個節點時，從頭快轉的過程用遮罩蓋住，觀眾只看到落點（值為顯示的文字） */
  const [rewind, setRewind] = useState<string | null>(null);
  // 保險：遮罩 8 秒仍未掀開，撤掉遮罩並停下，不讓畫面一直空白
  useEffect(() => {
    if (!rewind) return;
    const id = window.setTimeout(() => {
      token.current.cancelled = true; setRewind(null);
      setPhase('stuck'); setMsg('退回時沒有順利完成，請按 ⟲ 重新開始這一步'); pausedRef.current = true; setPaused(true);
    }, 8000);
    return () => window.clearTimeout(id);
  }, [rewind]);
  /** 每個小節點的畫面快照（鍵：步驟序號＋i 做什麼／r 結果），按 ← 直接還原，不必從頭重跑 */
  type Snap = { A: unknown; B: unknown; D: unknown; nav: Nav; ui: Record<string, unknown> };
  const snapsRef = useRef(new Map<string, Snap>());
  /** 這一步直接顯示「結果」（由快照還原時使用，不再執行說明與操作） */
  const resultOnlyRef = useRef(-1);
  /** 由快照還原的那一格：聚光燈與游標直接定位，不播移動動畫（到「按 →」等待時就恢復） */
  const quickRef = useRef(false);
  /** 這一步說明時確認視窗已經開著（觀眾已看過）：第一個確認動作不再停下來讀 */
  const introModalRef = useRef(false);
  const takeSnap = (key: string) => {
    // 確認視窗開著的節點（視窗內容無法存下）不存快照，退回時改用從頭快轉
    if (modalOpen()) { snapsRef.current.delete(key); return; }
    const { store: st, nav: n } = live.current;
    snapsRef.current.set(key, { A: st.A, B: st.B, D: st.D, nav: n.nav, ui: takeUiSnapshot() });
  };
  /** 暫時縮小過的結果區塊（換步驟或退出時還原） */
  const zoomedRef = useRef<HTMLElement | null>(null);
  const unzoom = () => { const z = zoomedRef.current; if (z) { z.style.zoom = ''; z.style.scrollMarginTop = ''; z.style.marginBottom = ''; zoomedRef.current = null; } };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => () => unzoom(), []);
  const calloutRef = useRef<HTMLDivElement | null>(null);
  const cursorEl = useRef<HTMLElement | null>(null);
  const barRef = useRef<HTMLDivElement | null>(null);
  const [calloutH, setCalloutH] = useState(0);
  const [barH, setBarH] = useState(64);
  /** 控制列實際位置（每次畫面更新後量測），說明卡據此避開 */
  const [barBoxM, setBarBoxM] = useState<{ x: number; y: number; w: number } | null>(null);
  // 控制列可拖曳：位置記在 localStorage，null 表示預設（底部置中）
  const [barPos, setBarPos] = useState<{ x: number; y: number } | null>(() => {
    try { const s = localStorage.getItem(BAR_POS_KEY); return s ? JSON.parse(s) : null; } catch { return null; }
  });
  const drag = useRef<{ dx: number; dy: number } | null>(null);
  const [barMini, setBarMini] = useState(false);
  const [toastOff, setToastOff] = useState(false);
  useEffect(() => {
    document.body.classList.toggle('hide-toasts', toastOff);
    return () => document.body.classList.remove('hide-toasts');
  }, [toastOff]);
  useEffect(() => {
    document.body.classList.add('touring');
    return () => document.body.classList.remove('touring');
  }, []);
  // 演示期間通知只停留 2.5 秒就自動關閉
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
  const token = useRef({ cancelled: false, skip: false });
  const running = useRef<{ cancelled: boolean; skip: boolean } | null>(null);
  const rm = store.reduceMotion;

  // ---- 計時：可暫停、可跳過、可取消；快轉時不等待 ----
  const sleep = useCallback(async (ms: number) => {
    const t = token.current;
    if (fastRef.current) { if (t.cancelled) throw new Cancelled(); return; }
    let left = ms * speedRef.current;
    while (left > 0) {
      if (t.cancelled) throw new Cancelled();
      if (t.skip) return;
      await sleepRaw(50);
      if (!pausedRef.current) left -= 50;
    }
    if (t.cancelled) throw new Cancelled();
  }, []);
  /** 手動模式：停在這裡直到按 →（切到自動或快轉時直接放行） */
  const gate = useCallback(async () => {
    const t = token.current;
    if (fastRef.current) { if (t.cancelled) throw new Cancelled(); return; }
    quickRef.current = false;
    advRef.current = false; waitingRef.current = true; setWaiting(true);
    try {
      while (!advRef.current && modeRef.current === 'manual') {
        if (t.cancelled) throw new Cancelled();
        if (t.skip) return;
        await sleepRaw(50);
      }
    } finally { waitingRef.current = false; setWaiting(false); }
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
      let el = targetRef.current; const end = targetEndRef.current;
      if (el && !el.isConnected && resultSelRef.current) { const again = visibleEl(resultSelRef.current); if (again) { targetRef.current = again; el = again; } }
      let r: { left: number; top: number; width: number; height: number } | null = el && el.isConnected ? el.getBoundingClientRect() : null;
      if (r && end && end.isConnected) {
        const b = end.getBoundingClientRect();
        const left = Math.min(r.left, b.left), top = Math.min(r.top, b.top);
        r = { left, top, width: Math.max(r.left + r.width, b.right) - left, height: Math.max(r.top + r.height, b.bottom) - top };
      }
      const next = r && r.width > 0 ? { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) } : null;
      setRect((p) => (p && next && p.x === next.x && p.y === next.y && p.w === next.w && p.h === next.h) || (!p && !next) ? p : next);
      const mr = document.querySelector(".modal, .palette")?.getBoundingClientRect(); // 搜尋視窗也比照確認視窗：說明卡浮在上層、放在旁邊
      const mb = mr && mr.width > 0 ? { x: Math.round(mr.left), y: Math.round(mr.top), w: Math.round(mr.width), h: Math.round(mr.height) } : null;
      setModalBox((p) => (p && mb && p.x === mb.x && p.y === mb.y && p.w === mb.w && p.h === mb.h) || (!p && !mb) ? p : mb);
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

  /** 移到新目標：目標已完整在可視範圍內就不捲動，避免整頁來回晃動 */
  const focusOn = useCallback(async (el: HTMLElement, endEl: HTMLElement | null = null) => {
    const t = token.current;
    targetRef.current = el; targetEndRef.current = endEl;
    cursorEl.current = null;
    const a0 = el.getBoundingClientRect(); const b0 = endEl?.getBoundingClientRect();
    const r0 = b0 ? { top: Math.min(a0.top, b0.top), bottom: Math.max(a0.bottom, b0.bottom), left: Math.min(a0.left, b0.left), right: Math.max(a0.right, b0.right), height: Math.max(a0.bottom, b0.bottom) - Math.min(a0.top, b0.top) } : a0;
    const inView = r0.top >= 64 && r0.bottom <= window.innerHeight - 96 && r0.left >= 0 && r0.right <= window.innerWidth && !clipped(el);
    if (!inView) el.scrollIntoView({ block: r0.height > window.innerHeight - 200 ? 'start' : 'center', inline: 'nearest', behavior: rm || fastRef.current || quickRef.current ? 'auto' : 'smooth' });
    if (fastRef.current) return;
    if (quickRef.current) { await sleepRaw(30); if (t.cancelled) throw new Cancelled(); targetRef.current = el; targetEndRef.current = endEl; return; }
    let last = ''; let stable = 0; const end = Date.now() + 1400;
    const t0 = Date.now();
    while (Date.now() < end && (stable < 3 || Date.now() - t0 < 300)) {
      await sleepRaw(60);
      const r = el.getBoundingClientRect(); const k = `${Math.round(r.top)}|${Math.round(r.left)}`;
      stable = k === last ? stable + 1 : 0; last = k;
    }
    if (t.cancelled) throw new Cancelled();
    targetRef.current = el; targetEndRef.current = endEl;
  }, [rm]);

  const moveCursor = useCallback(async (el: HTMLElement) => {
    const { x, y } = pointOf(el);
    // 游標已經停在這個元件上：不再重播移動，直接繼續
    if (cursorEl.current === el && cursorShownRef.current && !fastRef.current) return { x, y };
    cursorEl.current = el;
    setCursor((p) => ({ ...p, x, y, show: !fastRef.current }));
    if (!quickRef.current) await sleep(rm ? 100 : 900);
    return pointOf(el);
  }, [rm, sleep]);

  const clickAt = useCallback(async (p: { x: number; y: number }) => {
    if (fastRef.current) return;
    setCursor((q) => ({ ...q, press: true }));
    const id = Date.now() + Math.random();
    setRipples((rs) => [...rs, { id, x: p.x, y: p.y }]);
    window.setTimeout(() => setRipples((rs) => rs.filter((r) => r.id !== id)), 700);
    await sleep(260);
    setCursor((q) => ({ ...q, press: false }));
  }, [sleep]);

  /** AI 處理動畫：快轉時直接略過動畫 */
  const waitAi = useCallback(async () => {
    if (!blocked()) return;
    setPhase((p) => (p === 'ff' ? p : 'ai'));
    setCursor((q) => ({ ...q, show: false }));
    if (fastRef.current) $('.ai-run .link')?.click();
    await waitUntil(() => !blocked(), 25000);
    await sleep(400);
  }, [sleep, waitUntil]);

  // ---- 展示腳本（依「RE:WORK 展示腳本」，先後順序以原本流程的前後依賴為準） ----
  const script = useCallback((): ShowStep[] => {
    const fold = (want: boolean, note: string): Op => ({ sel: ['[data-testid="inbox-fold"]'], note, skipIf: () => shrunk() === want });
    const closePalette = (): Op => ({
      sel: ['[data-testid="palette-input"]'], note: '關閉搜尋', prefer: true, skipIf: () => !$('[data-testid="palette"]'),
      run: () => $('[data-testid="palette-input"]')?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })),
    });
    const S0 = '工作總覽與優先排序', S1 = 'AI 語意搜尋';
    const name = CASES[c].short;
    // 共同開場：從工作總覽進入這個專案，接著用一句話搜尋
    const QUERY: Record<CaseId, string> = { B: SEARCH_EXAMPLES.B[0], D: SEARCH_EXAMPLES.D[0], A: SEARCH_EXAMPLES.A[0] };
    const head: ShowStep[] = [
      { secName: S0, actor: '導覽', label: '工作總覽', hint: '專案狀態、待辦與緊急案件集中一頁，先看該處理哪件。', expect: `下方「專案進度」列出「${name}」的目前步驟與下一步。`,
        before: '要翻信、問同事才知道專案進行到哪', after: `一眼看到「${name}」目前在哪一步、下一步做什麼`,
        ops: [{ sel: ['[data-testid="nav-overview"]'], note: '進入「工作總覽」', skipIf: () => !!$('[data-testid="overview"]') }, { sel: ['.dash-metrics'], to: ['[data-testid^="dash-urgent-"]'], do: 'point', note: '專案狀態、待辦與協作、專案概況、緊急處理' }], result: [`[data-testid="dash-proj-${c}"]`] },
      { secName: S0, actor: '人', label: '進入專案', hint: '從專案卡片直接進入處理。', expect: `進入「${name}」的收件匣與 AI 工作區。`,
        before: '要自己找信、判斷進行到哪', after: 'AI 工作區列出目前階段與這封信的 AI 摘要',
        ops: [{ sel: [`[data-testid="go-${c}"]`], note: '點「進入專案」' }], result: ['[data-testid="inbox-ai"]'] },
      { secName: S1, actor: 'AI', label: '一句話搜尋', hint: '用一句話描述要找的內容，不必猜關鍵字。', expect: `搜尋「${QUERY[c]}」，列出相關信件與附件段落。`,
        before: '要猜關鍵字、逐封翻信', after: '相關信件與附件段落依相關度列出，可點開原文',
        ops: [
          fold(false, '展開儀表板'),
          { sel: [`[data-testid="inbox-filter-${c}"]`], note: `篩選「${name}」，只搜尋這個案例`, skipIf: () => !!$(`[data-testid="inbox-filter-${c}"].on`) },
          { sel: ['[data-testid="inbox-search"]'], do: 'focus', note: '點「AI 智能搜尋」，展開常用查詢' },
          { sel: ['[data-testid="inbox-hint"]'], text: QUERY[c], note: `選「${QUERY[c]}」` },
        ], result: ['[data-testid="palette"]'], stay: 2500 },
    ];
    const F6 = '依確認版本產生回覆草稿', F7 = '寄出前承諾核對', F3 = '一鍵逐項進度追蹤';
    const ED: Record<CaseId, string> = { A: 'a-notice', B: 'b-draft', D: 'd-formal' };
    const PANEL: Record<CaseId, string> = { A: 'a-check', B: 'b-check', D: 'd-check' };
    const REPLY: Record<CaseId, string> = { A: 'EC-REPLY', B: 'HR-REPLY', D: 'SG-PROP' };
    const act = (note: string): Op => ({ sel: ['[data-testid="inbox-act"]'], note });
    const replyFlow = (draftHint: string, draftExpect: string, draftAfter: string): ShowStep[] => [
      { secName: F6, actor: 'AI', label: '產生回覆草稿', hint: draftHint, expect: draftExpect,
        before: '要自己翻信、對條件再寫回覆', after: draftAfter,
        ops: [closePalette(), fold(false, '展開儀表板'), { sel: ['[data-testid="inbox-tab-1"]'], note: '切到「決策與回覆」' }, act('產生回覆草稿')], result: [`[data-testid="${ED[c]}"]`] },
      { secName: F7, actor: 'AI→人', label: '寄送前檢查', hint: '逐句核對草稿裡的承諾，未通過前不能寄送。', expect: '未核准承諾、條件衝突、沒出處的數字皆為 0。',
        before: '草稿可能承諾了還沒核准的條件', after: '檢查通過，才開放「確認模擬寄送」',
        ops: [{ sel: ['[data-testid="inbox-tab-1"]'], note: '回到「決策與回覆」' }, act('點「寄送前檢查」')], result: ['[data-testid="draft-check-state"]', `[data-testid="${PANEL[c]}"]`] },
      { secName: F7, actor: '人', label: '確認模擬寄送', hint: '檢查通過後，由人確認收件人與內容才寄出。', expect: '寄件備份新增一封，回覆事項變已完成。',
        before: '回覆事項還掛著未完成', after: '寄出後，這項回覆事項自動標為「已完成」',
        ops: [{ sel: ['[data-testid="inbox-tab-1"]'], note: '回到「決策與回覆」' }, act('檢查通過，點「確認模擬寄送」'), { sel: ['[data-testid="confirm-ok"]'], do: 'confirm', note: '寄送前最後確認收件人與內容' }],
        result: [`[data-testid="fi-${REPLY[c]}"]`, '.ai-body'] },
    ];
    const tail: Record<CaseId, ShowStep[]> = {
      // 電商：承諾比對 → 回覆 → 寄出 → 一鍵逐項進度追蹤（重點）→ 客戶回信
      A: [
        { secName: F6, actor: 'AI', label: '承諾比對', hint: '先釐清說過哪些承諾，現在還能不能兌現。', expect: '承諾分成正式、已無法達成、已核准、待確認。',
          before: '承諾散在客服、研發、合約多封信裡', after: '每項承諾附提出者、時間與原始信件',
          ops: [closePalette(), fold(false, '展開儀表板'), { sel: ['[data-testid="inbox-tab-0"]'], note: '切到「郵件解析」' }, { sel: ['[data-testid="inbox-analyze"]'], note: '點「承諾比對」', run: () => live.current.aAct.prepare() }, { sel: ['[data-testid="a-timeline"]'], do: 'point', note: '承諾時間軸：原 18:00 承諾已無法達成' }],
          result: ['[data-testid="a-brief"]'] },
        ...replyFlow('只寫已確認的內容：原因、已核准的暫時方案與更新時間。', '修復日期與補償標示為尚未確定。', '依已核准事項產生草稿，未確認的不承諾'),
        { secName: F3, actor: '人', label: '查看跟進', hint: '一封追問拆成多項，各自追蹤負責人與期限。', expect: '回覆已完成，其他事項逐項列出。',
          before: '一封信有好幾件事，容易漏', after: '每件事拆成一張跟進卡片',
          ops: [{ sel: ['[data-testid="inbox-tab-2"]'], note: '切換至「進度追蹤」' }, { sel: ['[data-testid="tab-跟進"]'], note: '點「查看跟進」' }], result: ['[data-testid="follow-A"]'] },
        { secName: F3, actor: '導覽', label: '部門＋負責人', hint: '醒目標示部門＋負責人，方便馬上通知。', expect: '待處理事項列出部門＋負責人與期限。',
          before: '不知道該找哪個部門、找誰', after: '部門＋負責人一眼看出，馬上知道要通知誰',
          // 指向尚未完成、需要通知部門處理的事項（向客戶更新處理進度）
          ops: [{ sel: ['[data-testid="fo-EC-UPDATE"]', '[data-testid="follow-A"] .fi-owners'], do: 'point', note: '待處理事項的部門＋負責人：客服｜蔡佳蓉' }],
          result: ['[data-testid="fi-EC-UPDATE"]', '[data-testid="follow-A"] .fi'], hold: 1500 },
        { secName: F3, actor: '模擬', label: '回放客戶回信', hint: '客戶回信後，只更新相關的跟進事項。', expect: '客戶同意暫時方案；補償仍待審查。',
          before: '客戶回信要自己對照哪幾件事有變', after: '回信內容自動對應到相關跟進事項',
          ops: [{ sel: ['[data-testid="sim-reply-A"]', '[data-testid="inbox-sim"]'], note: '回放客戶回信（模擬）', run: () => live.current.aAct.simQA() }], result: ['[data-testid="fi-EC-UPDATE"]', '[data-testid="follow-A"]'], hold: 1500 },
      ],
      // SaaS：跨部門詢問拆解
      D: [
        { secName: '跨部門詢問拆解', actor: 'AI', label: '六部門協作', hint: '把客戶需求拆成各部門要確認的事項。', expect: 'AI 判斷要詢問哪些部門。',
          before: '一封信牽涉六個部門，要自己想該問誰', after: 'AI 判斷 6 個部門，列出原因等你確認',
          ops: [closePalette(), { sel: ['[data-testid="inbox-tab-0"]'], note: '切到「郵件解析」' }, { sel: ['[data-testid="inbox-analyze"]'], note: '點「六部門協作」', run: () => live.current.dAct.fanOut() }], result: ['[data-testid="d-picker"]'] },
        { secName: '跨部門詢問拆解', actor: '人', label: '勾選確認部門', hint: '由人確認 AI 判斷的部門，才建立詢問。', expect: '先在視窗看 6 封草稿內容，確定後才出現在下方。',
          before: 'AI 判斷不一定對、詢問要自己逐封寫', after: '人工確認後建立 6 封詢問草稿，各附原因與依據（未寄出）',
          ops: [
            { sel: ['[data-testid="confirm-ok"]'], do: 'confirm', note: '按「確定，建立詢問草稿」' },
            { sel: ['[data-testid="confirm-ok"]'], do: 'confirm', note: '檢視 6 封詢問草稿，按「確定」' },
          ], result: ['[data-testid="d-asks"]'], fit: true },
        { secName: '跨部門詢問拆解', actor: 'AI→人', label: '模擬寄出 6 封詢問', hint: '確認 6 位部門窗口（示範環境不會真的寄出）。', expect: '收到 6 封部門回信（模擬），彙整成條件。',
          before: '六份意見要逐封收、逐封讀', after: '6 封回信彙整成條件整理：已核准與不可承諾並排',
          ops: [
            { sel: ['[data-testid="d-send-asks"]'], note: '點「確認並模擬寄出 6 封詢問」' },
            { sel: ['[data-testid="confirm-ok"]'], do: 'confirm', note: '確認 6 位部門窗口與信箱' },
          ], result: ['[data-testid="d-decision"]'] },
        ...replyFlow('依六部門意見撰寫英文回覆，內部成本不寫入。', 'SSO、資料保存標示為另行確認。', '依六部門回覆產生英文草稿，未核准的不承諾'),
        { secName: F3, actor: '模擬', label: '回放客戶回信', hint: '客戶回信後，只更新相關的跟進事項。', expect: '客戶回信對應到相關跟進事項。',
          before: '客戶回信要自己對照哪幾件事有變', after: '回信內容自動對應到相關跟進事項',
          ops: [{ sel: ['[data-testid="inbox-tab-2"]'], note: '切到「進度追蹤」' }, { sel: ['[data-testid="inbox-sim"]', '[data-testid="sim-reply-D"]'], note: '回放客戶回信（模擬）', run: () => live.current.dAct.simCustomer() }], result: ['[data-testid="follow-D"]', '.ai-body'], hold: 1500 },
      ],
      // 人資：寄出前承諾核對 → 對話式信件情境梳理
      B: [
        { secName: F6, actor: 'AI', label: '規格版本比對', hint: '先確認客戶最後確認的規格版本。', expect: 'v2.0（11/26 客戶確認）取代 v1.0。',
          before: '規格改過好幾版，容易引用舊版', after: '以 v2.0 為準，與 v1.0 的差異逐項並排',
          ops: [closePalette(), { sel: ['[data-testid="inbox-tab-0"]'], note: '切到「郵件解析」' }, { sel: ['[data-testid="inbox-analyze"]'], note: '點「規格版本比對」', run: () => live.current.bAct.compare() }], result: ['[data-testid="b-compare"]'] },
        { secName: '依確認版本產生回覆草稿', actor: 'AI', label: '產生回覆草稿', hint: '依確認版 v2.0 撰寫回覆，避免誤用舊規格。', expect: '草稿依 v2.0 產生，未確認的標示待確認。',
          before: '要自己整理功能與資料清單寫信', after: '依 v2.0 產生草稿，未確認的進度標示待確認',
          ops: [{ sel: ['[data-testid="inbox-tab-1"]'], note: '切到「決策與回覆」' }, { sel: ['[data-testid="inbox-act"]'], note: '產生回覆草稿', run: () => live.current.bAct.draft() }], result: ['[data-testid="b-draft"]'] },
        { secName: '寄出前承諾核對', actor: '導覽', label: '草稿清單', hint: '草稿集中在左側，狀態一眼可見。', expect: '1 份回覆陳怡君的草稿，尚未寄出。',
          before: '不知道哪些回覆還沒寄', after: '草稿與狀態集中列出',
          ops: [{ sel: ['[data-testid="nav-drafts"]'], note: '點左側「草稿」' }], result: ['.page .tbl tr.click', '.page .tbl'] },
        { secName: '寄出前承諾核對', actor: 'AI→人', label: '寄送前檢查', hint: '逐句核對草稿裡的承諾，未通過前不能寄送。', expect: '未核准承諾、條件衝突、沒出處的數字皆為 0。',
          before: '草稿可能引用舊版或補造日期', after: '檢查通過，才開放「確認模擬寄送」',
          ops: [
            { sel: ['.page .tbl tr.click'], note: '開啟草稿，確認內容' },
            { sel: ['[data-testid="sim-send"]'], do: 'point', note: '尚未檢查前，模擬寄送為停用' },
            { sel: ['[data-testid="run-check"]'], note: '點「寄送前檢查」', run: () => live.current.bAct.runCheck() },
          ], result: ['[data-testid="draft-check-state"]', '[data-testid="b-check"]'] },
        { secName: '寄出前承諾核對', actor: 'AI→人', label: '確認模擬寄送', hint: '檢查通過後，由人確認收件人與內容才寄出。', expect: '寄件備份新增一封，回覆事項變已完成。',
          before: '回覆事項還掛著未完成', after: '寄出後，這項回覆事項自動標為「已完成」',
          ops: [
            { sel: ['[data-testid="sim-send"]:not(:disabled)'], note: '檢查通過，點「確認模擬寄送」' },
            { sel: ['[data-testid="confirm-ok"]'], do: 'confirm', note: '寄送前最後確認收件人與內容' },
          ], result: ['[data-testid="fi-HR-REPLY"]', '.ai-body'] },
        { secName: '對話式信件情境梳理', actor: '模擬', label: '回放客戶回信', hint: '客戶回信後，只更新相關的跟進事項。', expect: '客戶 12/9 前提供資料；測試時程待確認。',
          before: '資料準備清單等待客戶', after: '客戶提出 12/9 前提供；只更新該項',
          ops: [
            { sel: ['[data-testid="inbox-tab-2"]'], note: '切到「進度追蹤」' },
            { sel: ['[data-testid="inbox-sim"]', '[data-testid="sim-reply-B"]'], note: '回放客戶回信（模擬）', run: () => live.current.bAct.simSupplier() },
          ], result: ['[data-testid="fi-HR-DATA"]', '.ai-body'] },
        { secName: '對話式信件情境梳理', actor: '導覽', label: '對話時間軸', hint: '依時間看往來：左邊客戶、右邊我方。', expect: '最下方是剛回放的客戶回信。',
          before: '要逐封打開才拼得出來龍去脈', after: '剛回放的客戶回信接在時間軸最下方',
          ops: [
            { sel: ['[data-testid="inbox-mail-HR-08"]'], note: '開啟客戶來信' },
            { sel: ['[data-testid="inbox-thread"]'], note: '開啟「客戶｜陳怡君」對話' },
            { sel: ['[data-testid="bubble-HR-06"]'], do: 'point', note: '我方回覆在右側（專案管理 林雅雯）' },
            { sel: ['[data-testid="bubble-HR-09"]'], do: 'point', note: '最下方：模擬追加的客戶回信' },
          ], result: ['[data-testid="bubble-HR-09"]'] },
      ],
    };
    // 依段落編號
    const all = [...head, ...tail[c]];
    const names = [...new Set(all.map((x) => x.secName))];
    return all.map((x) => ({ ...x, sec: names.indexOf(x.secName) + 1 }));
  }, [c]);

  // ---- 執行單一操作 ----
  const runOp = useCallback(async (op: Op) => {
    if (op.skipIf?.()) return;
    setOpNote(op.note);
    const fast = fastRef.current;
    if (op.do === 'confirm') {
      if (!fast) setPhase('modal');
      const seen = introModalRef.current; introModalRef.current = false;
      await waitUntil(modalOpen, 8000);
      // 視窗一打開就把框線與游標移到視窗的確定鈕，不留在視窗後方上一個按鈕
      const okEl = await waitUntil(() => !!visibleEl(op.sel), 3000) ? visibleEl(op.sel) : null;
      targetEndRef.current = null;
      if (okEl) { targetRef.current = okEl; if (!fast) await moveCursor(okEl); }
      else targetRef.current = null;
      // 讓觀眾讀確認視窗；說明階段已經看過這個視窗就不再停
      if (!seen) await sleep(1200);
    } else if (!fast) {
      setPhase(modalOpen() ? 'modal' : 'act');
    }
    // 收件匣 AI 工作區的「查看跟進」等按鈕分屬不同分頁，不在畫面上時先切到所屬分頁
    const tabOf = op.sel[0]?.match(/data-testid="tab-([^"]+)"/)?.[1];
    const caseNow = live.current.nav.nav.caseId;
    if (tabOf && !visibleEl(op.sel)) { live.current.nav.setTab(caseNow, tabOf as AiTab); await waitUntil(() => !!visibleEl(op.sel), 1500); }
    const el = visibleEl(op.sel) ?? (await waitUntil(() => !!visibleEl(op.sel), op.run ? 2000 : 5000) ? visibleEl(op.sel) : null);
    if (!el) {
      if (op.do === 'point') return;
      if (op.run) { op.run(); await sleep(500); await waitAi(); return; }
      throw new Error(`找不到操作元件：${op.note}`);
    }
    if (op.do === 'confirm' || modalOpen()) { targetRef.current = el; targetEndRef.current = null; }
    else await focusOn(el, op.to ? visibleEl(op.to) : null);
    await sleep(op.do === 'confirm' ? 150 : 400);
    const p = await moveCursor(el);
    if (op.do === 'point') { await sleep(900); return; }
    await clickAt(p);
    if (op.do === 'focus') (el as HTMLInputElement).focus();
    else if (op.prefer && op.run) op.run();
    else el.click();
    await sleep(700);
    await waitAi();
  }, [clickAt, focusOn, moveCursor, sleep, waitAi, waitUntil]);

  // ---- 執行一整步：說明 → 操作 → 結果停留 ----
  const runStep = useCallback(async (i: number) => {
    const spec = script()[i];
    if (!spec) return;
    idxRef.current = i; unzoom(); resultSelRef.current = null;
    setStepIdx(i); setMsg('');
    { const st = live.current.store; st.toasts.forEach((t) => st.dismiss(t.id)); }
    const only = resultOnlyRef.current === i;
    if (only) resultOnlyRef.current = -1;
    // 上一步留下的搜尋視窗先關掉，不在下一步的說明期間繼續停留（直接還原到結果時不關）
    if (!only && $('[data-testid="palette"]')) { $('[data-testid="palette-input"]')?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await sleepRaw(200); }
    // 說明：先把聚光燈放在第一個操作元件
    const first = spec.ops.find((o) => !o.skipIf?.());
    /** 「做什麼」時已經框好的「指給你看」動作，按 → 後不再重指一次（避免多出一段） */
    let shown: Op | null = null;
    if (!only) takeSnap(`${i}i`);
    if (!fastRef.current && !only) {
      setPhase('intro'); setOpNote(first?.note ?? spec.label); setRewind(null);
      const firstEl = first ? visibleEl(first.sel) : null;
      if (firstEl && !modalOpen()) { await focusOn(firstEl, first?.to ? visibleEl(first.to) : null); await moveCursor(firstEl); if (first?.do === 'point') shown = first; }
      if (modeRef.current === 'manual') await gate(); else await sleep(readMs(spec.hint, 2600, 4800));
    }
    quickRef.current = false; // 自動模式沒有 gate：開始操作前恢復動畫
    introModalRef.current = !only && modalOpen();
    if (!only) for (const op of spec.ops) { if (op !== shown) await runOp(op); }
    // 手動模式操作途中按 →：操作已快轉做完，回到正常速度顯示結果
    if (toResultRef.current) { toResultRef.current = false; fastRef.current = false; token.current.skip = false; }
    const ok = await waitUntil(() => !!visibleEl(spec.result), 10000);
    if (ok && !only) { await sleepRaw(fastRef.current ? 80 : 0); takeSnap(`${i}r`); }
    if (!fastRef.current) {
      // 結果：焦點移到變化的區塊並停留
      setPhase('result'); setCursor((q) => ({ ...q, show: false })); setRewind(null);
      const res = visibleEl(spec.result);
      if (res && spec.fit) {
        zoomedRef.current = res;
        // 暫時在下方留出控制列的空間，讓整塊能捲到頁首正下方；仍放不下才稍微縮小
        const bar = barRef.current?.getBoundingClientRect();
        const barTop = bar && bar.width > 0 ? bar.top : window.innerHeight;
        res.style.marginBottom = `${Math.round(window.innerHeight - barTop + 24)}px`;
        res.style.scrollMarginTop = '80px';
        res.scrollIntoView({ block: 'start', behavior: 'auto' });
        await sleepRaw(120);
        const r0 = res.getBoundingClientRect();
        const room = barTop - 16 - r0.top;
        if (r0.height > room) { res.style.zoom = String(Math.max(0.75, room / r0.height)); res.scrollIntoView({ block: 'start', behavior: 'auto' }); }
        await sleepRaw(60);
      }
      if (res) { resultSelRef.current = spec.result; await focusOn(res); }
      quickRef.current = false;
      // 最後一步做完後只短暫停留，緊接著顯示演示總結
      const isLast = i === script().length - 1;
      if (modeRef.current === 'manual') await gate();
      else await sleep(isLast ? 1500 : spec.stay ?? readMs(spec.before + spec.after, 4200, 7000) + (spec.hold ?? 0));
    }
    if (!ok) throw new Error('這一步的結果沒有出現，請按 → 重試或手動操作');
  }, [focusOn, gate, moveCursor, runOp, script, sleep, waitUntil]);

  /** 重設三個專案的示範狀態與畫面，回到第 1 步之前 */
  const resetDemo = useCallback(async () => {
    const { store: s, nav: n } = live.current;
    // 上一輪中途被打斷時可能留下確認視窗，先關掉再重設
    const back = document.querySelector<HTMLElement>('.modal-back');
    if (back) { back.click(); await sleepRaw(150); }
    s.resetCase(c);
    snapsRef.current.clear();
    window.dispatchEvent(new Event('rework-reset'));
    n.setNav(() => initialNav());
    window.scrollTo({ top: 0 });
    await sleepRaw(400);
  }, []);

  // ---- 主迴圈：from 開始，ffTo 之前的步驟快轉 ----
  /** resultAt：這一步直接停在「結果」（← 退回上一個小節點時使用） */
  const loop = useCallback(async (from: number, ffTo = 0, reset = false, resultAt = -1) => {
    if (running.current && !running.current.cancelled) return;
    const tok = { cancelled: false, skip: false };
    running.current = tok;
    token.current = tok;
    const total = script().length;
    try {
      if (reset) await resetDemo();
      for (let i = from; i < total; i++) {
        fastRef.current = i < ffTo;
        if (fastRef.current) { setPhase('ff'); setMsg(`快轉到第 ${ffTo + 1} 步…`); targetRef.current = null; setCursor((q) => ({ ...q, show: false })); }
        tok.skip = false; toResultRef.current = false;
        // 直接停在這一步的「結果」：說明與操作快轉做完，結果正常顯示
        if (i === resultAt) { fastRef.current = true; toResultRef.current = true; }
        await runStep(i);
        if (tok.cancelled) throw new Cancelled();
      }
      fastRef.current = false;
      setPhase('done'); setRewind(null); targetRef.current = null; setCursor((q) => ({ ...q, show: false })); setMsg('');
      setBarMini(false); // 控制列收起時也要立刻看到演示總結
    } catch (e) {
      fastRef.current = false; if (!(e instanceof Cancelled)) setRewind(null);
      if (!(e instanceof Cancelled)) { setPhase('stuck'); setMsg((e as Error).message); pausedRef.current = true; setPaused(true); setCursor((q) => ({ ...q, show: false })); }
    } finally {
      if (running.current === tok) running.current = null;
    }
  }, [resetDemo, runStep, script]);

  useEffect(() => {
    // 從頭開始：先重設三個專案的示範狀態
    const id = window.setTimeout(() => loop(0, 0, true), 0);
    return () => { window.clearTimeout(id); token.current.cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---- 控制 ----
  const total = script().length;
  const isRunning = () => !!running.current && !running.current.cancelled;
  const setP = (v: boolean) => { pausedRef.current = v; setPaused(v); };
  const pause = () => setP(true);
  const resume = () => {
    setP(false);
    if (!isRunning() && phase !== 'done') loop(idxRef.current, phase === 'stuck' ? idxRef.current : 0);
  };
  /** 從頭重播到第 target 步（之前的步驟快轉） */
  const goTo = async (target: number, atResult = false) => {
    token.current.cancelled = true;
    await sleepRaw(250); // 等上一輪在下一個等待點自行結束
    setP(false);
    const t = Math.max(0, Math.min(total - 1, target));
    const lb = script()[t]?.label;
    setRewind(t === 0 && !atResult ? '回到第 1 步…' : `回到「${lb}・${atResult ? '結果' : '做什麼'}」…`);
    loop(0, t, true, atResult ? t : -1);
  };
  /** 下一步：目前這步快轉做完，接著正常播放下一步 */
  const next = () => {
    if (phase === 'done') return;
    // 手動模式：等待中按 → 就往下一段；操作途中按 → 把操作快轉做完，停在結果
    if (waitingRef.current) { advRef.current = true; return; }
    if (isRunning() && modeRef.current === 'manual' && phase !== 'result' && phase !== 'ff' && !fastRef.current) {
      toResultRef.current = true; fastRef.current = true; token.current.skip = true; setP(false); return;
    }
    if (isRunning()) { fastRef.current = true; token.current.skip = true; setP(false); setPhase('ff'); setMsg('快轉到下一步…'); return; }
    setP(false);
    loop(idxRef.current, idxRef.current + 1);
  };
  /** 上一個小節點：在「結果」→ 同一步的「做什麼」；在「做什麼」→ 上一步的「結果」 */
  /** 由快照瞬間還原到某個小節點；沒有快照時回傳 false（改用從頭快轉） */
  const restoreTo = async (i: number, atResult: boolean) => {
    let snap = snapsRef.current.get(`${i}${atResult ? 'r' : 'i'}`);
    // 這一格沒有快照（確認視窗開著）：還原最近一格有快照的「做什麼」，只快轉這一小段
    let base = i; const exact = !!snap;
    if (!snap) for (let j = i; j >= 0; j--) { const x = snapsRef.current.get(`${j}i`); if (x && (atResult || j < i)) { snap = x; base = j; break; } }
    if (!snap) return false;
    token.current.cancelled = true;
    window.dispatchEvent(new Event('rework-abort-ui'));
    // 等上一輪在下一個等待點結束
    for (let k = 0; k < 30 && running.current; k++) await sleepRaw(30);
    setP(false); unzoom(); targetRef.current = null; targetEndRef.current = null; resultSelRef.current = null;
    setCursor((q) => ({ ...q, show: false }));
    const { store: st, nav: n } = live.current;
    st.setA(() => snap.A as typeof st.A); st.setB(() => snap.B as typeof st.B); st.setD(() => snap.D as typeof st.D);
    n.setNav(() => snap.nav);
    restoreUiSnapshot(snap.ui);
    st.toasts.forEach((t) => st.dismiss(t.id));
    await sleepRaw(120);
    if (exact) {
      resultOnlyRef.current = atResult ? i : -1;
      quickRef.current = true;
      loop(i, 0, false);
    } else {
      setRewind(`回到「${script()[i]?.label}・${atResult ? '結果' : '做什麼'}」…`);
      loop(base, i, false, atResult ? i : -1);
    }
    return true;
  };
  /** 回到某個小節點：有快照就瞬間還原，否則從頭快轉 */
  const backTo = async (i: number, atResult: boolean) => { if (!(await restoreTo(i, atResult))) goTo(i, atResult); };
  /** 上一個小節點：在「結果」或操作中 → 同一步的「做什麼」；在「做什麼」→ 上一步的「結果」 */
  const prev = () => {
    const i = idxRef.current;
    if (phase === 'done') backTo(total - 1, true);
    else if (phase !== 'intro') backTo(i, false);
    else if (i > 0) backTo(i - 1, true);
    else backTo(0, false);
  };
  const replay = () => goTo(0);
  /** 重播這一步：還原到這一步開始前的畫面，再正常播放這一步 */
  const redoStep = () => backTo(phase === 'done' ? total - 1 : idxRef.current, false);
  const [more, setMore] = useState(false);
  const exit = () => { token.current.cancelled = true; targetRef.current = null; unzoom(); onExit(); };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!e.isTrusted) return; // 演示腳本自己送出的按鍵（例如關閉搜尋的 Esc）不算
      const t = e.target as HTMLElement;
      if (t && (t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || (t.tagName === 'INPUT' && (t as HTMLInputElement).type !== 'checkbox' && t.dataset.testid !== 'inbox-search' && t.dataset.testid !== 'palette-input'))) return;
      if (e.key === ' ') { e.preventDefault(); if (pausedRef.current) resume(); else pause(); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); next(); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); prev(); }
      else if (e.key === 'Escape' && !modalOpen()) exit();
      else if (e.key === 'r' || e.key === 'R') { if (e.ctrlKey || e.metaKey) return; e.preventDefault(); redoStep(); }
      else if (e.key === 'h' || e.key === 'H') { e.preventDefault(); setBarMini((v) => !v); }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  });

  // ---- 版面計算 ----
  const steps = script();
  const vw = window.innerWidth; const vh = window.innerHeight;
  const pad = 6;
  const showHole = spotOn && rect && !['ai', 'done', 'stuck', 'ff', 'modal'].includes(phase);
  const hole = rect ? { left: Math.max(4, rect.x - pad), top: Math.max(4, rect.y - pad), width: Math.min(vw - 8, rect.w + pad * 2), height: Math.min(vh - 8, rect.h + pad * 2) } : null;
  const calloutW = Math.min(400, vw - 24);
  // 控制列只擋住它左右範圍內的位置：說明卡不和控制列左右重疊時，可以用到畫面底部
  const barW = barBoxM?.w ?? 600;
  const barBox = barBoxM ?? { x: (vw - barW) / 2, y: vh - barH - 16 };
  const safeAt = (left: number, top: number) => {
    const overlap = left < barBox.x + barW + 8 && left + calloutW > barBox.x - 8 && barBox.y > top;
    return overlap ? barBox.y - 16 : vh - 16;
  };
  const ch = calloutH || 180;
  let callout: { left: number; top: number } | null = null;
  if (hole) {
    const clampX = (x: number) => Math.min(Math.max(12, x), vw - calloutW - 12);
    const hb = hole.top + hole.height; const hr = hole.left + hole.width;
    const safeBottom = safeAt(clampX(hole.left), hb);
    const clampYAt = (left: number, y: number) => Math.min(Math.max(8, y), Math.max(8, safeAt(left, 8) - ch));
    if (hb + 14 + ch <= safeBottom) callout = { left: clampX(hole.left), top: hb + 14 };
    // 左側被控制列擋住時，改靠範圍右側放（不和控制列左右重疊）
    else if (hb + 14 + ch <= safeAt(clampX(hr - calloutW), hb)) callout = { left: clampX(hr - calloutW), top: hb + 14 };
    else if (hole.top - 14 - ch >= 8) callout = { left: clampX(hole.left), top: hole.top - 14 - ch };
    else if (hr + 16 + calloutW <= vw - 12) callout = { left: hr + 16, top: clampYAt(hr + 16, hole.top) };
    else if (hole.left - 16 - calloutW >= 12) callout = { left: hole.left - 16 - calloutW, top: clampYAt(hole.left - 16 - calloutW, hole.top) };
    // 範圍很大、四周都放不下整張卡：卡片維持完整（不出捲軸），放在空間較大的一側，必要時蓋住範圍邊緣
    else {
      const lx = clampX(hr - calloutW); const sb = safeAt(lx, 8);
      const below = sb - hb - 14, above = hole.top - 22;
      // 平板與手機：固定貼在控制列上方，不跳到畫面頂端去蓋住總覽上方的卡片
      callout = below >= above || vw <= 1180
        ? { left: lx, top: Math.max(8, Math.min(hb + 14, sb - ch)) }
        : { left: lx, top: Math.max(8, hole.top - 14 - ch) };
    }
  }
  // 確認視窗開著時：說明卡浮在視窗上層，依序放在視窗右側 → 左側 → 上方（卡片維持完整，不出捲軸）
  if (modalBox) {
    const mr = modalBox.x + modalBox.w;
    if (mr + 16 + calloutW <= vw - 12) callout = { left: mr + 16, top: Math.max(12, modalBox.y) };
    else if (modalBox.x - 16 - calloutW >= 12) callout = { left: modalBox.x - 16 - calloutW, top: Math.max(12, modalBox.y) };
    else { callout = { left: Math.min(Math.max(12, modalBox.x), vw - calloutW - 12), top: Math.max(8, modalBox.y - 12 - ch) }; }
  }
  const st = steps[stepIdx];
  const a = st?.actor ?? '人';
  const showCallout = callout && st && !['ai', 'done', 'stuck', 'ff'].includes(phase);
  const SPEEDS: [number, string][] = [[1.5, '慢'], [1, '標準'], [0.7, '快']];
  const secs = [...new Map(steps.map((x) => [x.sec, x.secName])).entries()];

  useLayoutEffect(() => {
    // 量卡片完整內容的高度（縮短顯示時不重量，避免位置來回跳動）
    const el = calloutRef.current; const h1 = el && !el.classList.contains('tight') ? el.scrollHeight : 0; const h2 = barRef.current?.offsetHeight ?? 64;
    if (h1 && Math.abs(h1 - calloutH) > 2) setCalloutH(h1);
    if (Math.abs(h2 - barH) > 2) setBarH(h2);
    const br = barRef.current?.getBoundingClientRect();
    if (br && br.width > 0 && (!barBoxM || Math.abs(br.left - barBoxM.x) > 2 || Math.abs(br.top - barBoxM.y) > 2 || Math.abs(br.width - barBoxM.w) > 2)) setBarBoxM({ x: br.left, y: br.top, w: br.width });
  });

  return createPortal(
    <div className={`tour ${rm ? 'no-anim' : ''}`} data-testid="tour">
      {showHole && hole && (
        <>
          <svg className={`spot-mask ${phase === 'result' ? 'result' : ''}`} width={vw} height={vh} aria-hidden="true">
            <defs>
              <mask id="spot-cut">
                <rect x="0" y="0" width={vw} height={vh} fill="#fff" />
                <rect className="spot-cut-rect" rx="10" ry="10" fill="#000" style={{ x: hole.left, y: hole.top, width: hole.width, height: hole.height } as CSSProperties} />
              </mask>
            </defs>
            <rect x="0" y="0" width={vw} height={vh} mask="url(#spot-cut)" />
          </svg>
          <div className={`spot-hole ${phase === 'result' ? 'result' : ''}`} style={hole} data-testid="spotlight" aria-hidden="true" />
        </>
      )}
      {showHole && hole && (phase === 'result' || hole.width * hole.height > vw * vh * 0.1 || hole.height > 240) && (
        <div className={`spot-frame ${phase === 'result' ? 'result' : ''} ${showCallout && callout && callout.top < hole.top ? (hole.top + hole.height > vh - 120 ? 'tag-in-b' : 'tag-b') : hole.top < 40 ? 'tag-in' : ''}`} style={hole} data-testid="spot-frame" aria-hidden="true">
          <i className="sf-c tl" /><i className="sf-c tr" /><i className="sf-c bl" /><i className="sf-c br" />
        </div>
      )}
      {phase === 'modal' && hole && <div className="spot-ring" style={hole} aria-hidden="true" />}
      {showCallout && callout && st && (
        <div className={`spot-callout ${modalBox ? 'over-modal' : ''} `} ref={calloutRef} style={{ left: callout.left, top: callout.top, width: calloutW }} data-testid="spot-callout" role="status" aria-live="polite">
          <div className="sc-sec">功能 {FEATURES[st.secName]?.n}｜{st.secName}{FEATURES[st.secName]?.pain.map((p) => <span key={p} className="sc-pain">{p}</span>)}</div>
          <div className="sc-top">
            {phase === 'result' ? <span className="sc-done">✓ 完成</span> : <span className="sc-n">{stepIdx + 1}</span>}
            <b>{st.label}</b><span className={`actor-tag ${actorCls(a)}`}>{ACTOR_LABEL[a]}</span>
            {waiting && <span className="sc-go" data-testid="spot-go">按 → {phase === 'result' ? (stepIdx === steps.length - 1 ? '看總結' : '下一步') : '開始操作'}</span>}
          </div>
          <div className="sc-beats" aria-hidden="true">
            {['做什麼', '結果'].map((b, k) => {
              const at = phase === 'result' ? 1 : 0;
              return <span key={b} className={k === at ? 'on' : k < at ? 'past' : ''}>{k + 1} {b}</span>;
            })}
          </div>
          {phase === 'result' ? (
            <div className="sc-impact" data-testid="spot-impact">
              <div className="sc-before"><span className="sc-k">之前</span>{st.before}</div>
              <div className="sc-after"><span className="sc-k">結果</span>{st.after}</div>
            </div>
          ) : (
            <>
              <div className="sc-why"><span className="sc-k">目的</span>{st.hint}</div>
              <div className={`sc-now ${phase === 'intro' ? 'quiet' : ''}`} data-testid="spot-now"><span className="sc-dot" />{opNote}</div>
              <div className="sc-body sc-exp"><span className="sc-k">預期</span>{st.expect}</div>
            </>
          )}
        </div>
      )}
      {phase === 'done' && !barMini && <div className="tsum-back" aria-hidden="true" />}
      {phase === 'done' && !barMini && (
        <div className="tour-summary" data-testid="tour-summary" role="dialog" aria-label="演示總結">
          <div className="tsum-head"><span className="sc-done">✓ 展示完成</span><b>{CASES[c].short}｜{secs.length} 項功能</b></div>
          <ol className="tsum-list">
            {secs.map(([n, name]) => {
              const last = [...steps].reverse().find((x) => x.sec === n)!;
              return (
                <li key={n}>
                  <span className={`actor-tag ${actorCls(last.actor)}`}>功能 {FEATURES[name]?.n}</span>
                  <b>{name}</b><span className="tsum-after">{last.after}</span>
                </li>
              );
            })}
          </ol>
          <div className="tsum-foot">
            <span>共 {total} 步・← → 可回看任一步</span>
            <button className="tbtn" onClick={replay} data-testid="ts-replay">↻ 重新演示</button>
            <button className="tbtn main" onClick={exit} data-testid="ts-exit">結束演示</button>
          </div>
        </div>
      )}
      {ripples.map((r) => <span key={r.id} className="click-ripple" style={{ left: r.x, top: r.y }} />)}
      {cursor.show && !['ai', 'ff'].includes(phase) && (
        <div className={`v-cursor ${cursor.press ? 'press' : ''}`} style={{ left: cursor.x, top: cursor.y, transitionDuration: `${Math.round(820 * speed)}ms` }} data-testid="v-cursor" aria-hidden="true">
          <svg width="22" height="26" viewBox="0 0 22 26"><path d="M2 2 L2 20 L7 15.5 L10.5 23 L13.6 21.6 L10.2 14.3 L17 14 Z" fill="#161a16" stroke="#fff" strokeWidth="1.6" strokeLinejoin="round" /></svg>
        </div>
      )}
      {rewind && <div className="tour-rewind" data-testid="tour-rewind" role="status" aria-live="polite"><span>{rewind}</span></div>}
      <div className={`tour-bar ${rewind ? 'rewinding' : ''} ${barPos ? 'moved' : ''} ${barMini ? 'mini' : ''}`} ref={barRef} data-testid="demo-bar" role="region" aria-label="演示控制"
        style={barPos ? (() => { const p = clampBar(barPos.x, barPos.y); return { left: p.x, top: p.y }; })() : undefined}>
        <span className="tour-grip" onPointerDown={onGripDown} onPointerMove={onGripMove} onPointerUp={onGripUp} onPointerCancel={onGripUp}
          onDoubleClick={resetBar} tabIndex={-1} role="button"
          title="拖曳移動控制列（雙擊回到底部）" aria-label="移動控制列" data-testid="tour-grip">⠿</span>
        {barMini ? (
          <button className="tour-expand" onClick={() => setBarMini(false)} title="展開演示控制（H）" data-testid="tour-show">
            <span className="demo-badge">{mode === 'auto' ? '自動演示' : '演示'}</span>
            <span className="small">{phase === 'done' ? '完成' : `${stepIdx + 1}/${total}`}</span>
            {paused && phase !== 'done' && <span className="tour-paused">已暫停</span>}
            <span aria-hidden="true">▴</span>
          </button>
        ) : (<>
        <div className="tb-col">
          <div className="tb-row">
            <span className="demo-badge">{mode === 'auto' ? '自動演示' : '演示'}</span>
            <select className="tsel tcase" value={c} onChange={(e) => onPick(e.target.value as CaseId)} title="選擇要演示的專案（切換後從頭播放）" data-testid="tour-case">
              {(['B', 'D', 'A'] as CaseId[]).map((x) => <option key={x} value={x}>{CASES[x].short}</option>)}
            </select>
            <b className="tb-feat">{st ? `功能 ${FEATURES[st.secName]?.n}｜${st.secName}` : ''}</b>
            {paused && phase !== 'done' && <span className="tour-paused">已暫停</span>}
            <span className="tb-tools">
              <span className="tb-more">
                <button className={`tbtn sm ${more ? 'on' : ''}`} onClick={() => setMore(!more)} aria-expanded={more} title="更多設定：速度、聚光燈、通知" data-testid="tour-more">⋯</button>
                {more && (
                  <span className="tb-pop" role="menu" data-testid="tour-more-pop">
                    <label>播放<select className="tsel" value={mode} onChange={(e) => setMode(e.target.value as 'manual' | 'auto')} title="手動：每段按 → 前進；自動：依閱讀時間自己往下" data-testid="tour-mode">
                      <option value="manual">手動</option><option value="auto">自動</option>
                    </select></label>
                    <label>速度<select disabled={mode === 'manual'} className="tsel" value={speed} onChange={(e) => setSpeed(Number(e.target.value))} title="演示速度" data-testid="tour-speed">
                      {SPEEDS.map(([v, l]) => <option key={l} value={v}>{l}</option>)}
                    </select></label>
                    <button className={`tbtn wide ${spotOn ? 'on' : ''}`} onClick={() => setSpotOn(!spotOn)} aria-pressed={spotOn} title="聚光燈" data-testid="spot-toggle">◎ 聚光燈{spotOn ? '：開' : '：關'}</button>
                    <button className={`tbtn wide ${toastOff ? '' : 'on'}`} onClick={() => setToastOff(!toastOff)} aria-pressed={!toastOff} title={toastOff ? '顯示右下角通知' : '暫時隱藏右下角通知'} data-testid="toast-toggle">{toastOff ? '🔕 通知：關' : '🔔 通知：開'}</button>
                  </span>
                )}
              </span>
              <button className="tbtn sm" onClick={() => setBarMini(true)} title="收起控制列（H）" data-testid="tour-hide">▾</button>
              <button className="tbtn sm" onClick={exit} title="退出（Esc）" data-testid="tour-exit">✕</button>
            </span>
          </div>
          <div className="tb-row">
            <span className="tour-prog">
              <span className="tour-dots">{steps.map((x, i) => {
                const now = i === stepIdx && phase !== 'done'; const sub = phase === 'result' ? 1 : 0;
                return <i key={i} className={`${i < stepIdx || phase === 'done' ? 'done' : ''} ${now ? 'now sub' : ''} ${i > 0 && steps[i - 1].sec !== x.sec ? 'sec-start' : ''}`} title={`功能 ${FEATURES[x.secName]?.n}｜${x.secName}｜${x.label}`}>
                  {now && <><s className={sub === 0 ? 'on' : 'done'} title="做什麼" /><s className={sub === 1 ? 'on' : ''} title="結果" /></>}
                </i>;
              })}</span>
              <span className="small">{phase === 'done' ? `完成 ${total}/${total}` : `${stepIdx + 1}/${total} ${st?.label ?? ''}・${phase === 'result' ? '結果' : '做什麼'}`}</span>
              {msg && <span className="tour-msg" data-testid="tour-msg">{msg}</span>}
            </span>
            <span className="tour-ctl">
              <button className="tbtn" onClick={prev} title="上一個節點（←）" data-testid="tour-prev">⏮</button>
              <button className="tbtn" onClick={redoStep} title="重播這一步（R）" data-testid="tour-redo">⟲</button>
              {paused || phase === 'done' || phase === 'stuck'
                ? <button className="tbtn main" onClick={resume} disabled={phase === 'done'} title="繼續（空白鍵）" data-testid="tour-resume">▶</button>
                : <button className="tbtn main" onClick={pause} title="暫停（空白鍵）" data-testid="tour-pause">⏸</button>}
              <button className={`tbtn ${waiting ? 'go' : ''}`} onClick={next} disabled={phase === 'done'} title={waiting ? (phase === 'result' ? '下一步（→）' : '開始操作（→）') : '下一步（→）'} data-testid="tour-next">⏭</button>
              <button className="tbtn" onClick={replay} title="從頭重新演示" data-testid="tour-replay">↻</button>
            </span>
          </div>
        </div>
        </>)}
      </div>
    </div>,
    document.body,
  );
}
