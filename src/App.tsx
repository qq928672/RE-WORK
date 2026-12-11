import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CASE_ORDER, CASES, dataProblems, mailById, mailsOf } from './data';
import { StoreProvider, useStore } from './store';
import { describeRef, SEARCH_EXAMPLES, SearchPalette, traceText } from './tools';
import type { AiTab, CaseId, CenterView, EvidenceRef, FollowItem } from './types';
import { Badge, initialNav, NavContext, StatusBadge, ToastHost, UiProviders, useConfirm, useNav, useSnapState, type Nav, type Page } from './ui';
import { motion, MotionConfig } from 'motion/react';
import { Icon } from './icons';
import { Dashboard } from './dashboard';
import { InboxPage } from './inbox';
import { GuideBar } from './Workspace';
import { ClosedPage, CLOSED_COLOR, OtherPage, OTHER_COLOR } from './archive';
import { A_SPEC, aFacts, aFollow } from './caseA';
import { B_SPEC, bFacts, bFollow } from './caseB';
import { D_SPEC, dFacts, dFollow } from './caseD';
import { FollowList, passed } from './caseKit';

const NAV_KEY = 'rework.demo.v3.nav';

function NavProvider({ children }: { children: React.ReactNode }) {
  const { setA, setB } = useStore();
  // 追溯來源：人資案開啟附件章節、電商案開啟原承諾信，即完成該步驟
  const [nav, setNavState] = useState<Nav>(() => {
    try {
      const s = localStorage.getItem(NAV_KEY);
      if (s) {
        const n: Nav = { ...initialNav(), ...JSON.parse(s) };
        return n;
      }
    } catch { /* 忽略 */ }
    return initialNav();
  });
  useEffect(() => { try { localStorage.setItem(NAV_KEY, JSON.stringify(nav)); } catch { /* 忽略 */ } }, [nav]);
  const setNav = useCallback((f: (n: Nav) => Nav) => setNavState(f), []);
  const setCenter = useCallback((c: CaseId, v: CenterView) => setNavState((n) => ({ ...n, center: { ...n.center, [c]: v }, pane: 'center', focus: (n.focus ?? 0) + 1 })), []);
  const setTab = useCallback((c: CaseId, t: AiTab) => setNavState((n) => ({ ...n, tab: { ...n.tab, [c]: t }, pane: n.pane === 'list' ? 'ai' : n.pane === 'center' && window.innerWidth < 1180 ? 'ai' : n.pane })), []);
  const setScope = useCallback((c: CaseId, s: 'project' | 'group') => setNavState((n) => ({ ...n, scope: { ...n.scope, [c]: s } })), []);
  // 工作區已整合進收件匣：開啟專案或證據都回到收件匣，篩選不含該專案時改為該專案
  const inboxOf = (n: Nav, c: CaseId, v?: CenterView): Partial<Nav> => ({
    page: 'inbox', caseId: c,
    inboxCase: n.inboxCase === 'all' || n.inboxCase === c || !n.inboxCase ? (n.inboxCase ?? 'all') : c,
    ...(v?.kind === 'mail' ? { inboxSel: v.id } : {}),
  });
  const openCase = useCallback((c: CaseId, center?: CenterView, tab?: AiTab) => setNavState((n) => ({
    ...n, ...inboxOf(n, c, center),
    center: center ? { ...n.center, [c]: center } : n.center,
    tab: tab ? { ...n.tab, [c]: tab } : n.tab,
    focus: (n.focus ?? 0) + 1,
  })), []);
  const openEvidence = useCallback((c: CaseId, ref: EvidenceRef) => {
    // 跳到證據時保留目前分析範圍（scope）與分頁，只換中欄
    const v: CenterView = ref.kind === 'mail' ? { kind: 'mail', id: ref.id, quote: ref.quote } : { kind: 'att', id: ref.id, cell: ref.cell, field: ref.field };
    setNavState((n) => ({ ...n, ...inboxOf(n, c, v), center: { ...n.center, [c]: v }, pane: 'center', focus: (n.focus ?? 0) + 1, jump: (n.jump ?? 0) + 1 }));
    if (c === 'A' && ref.kind === 'mail' && ref.id === 'EC-02') setA((s) => (s.seenPromise ? s : { ...s, seenPromise: true }));
    if (c === 'B' && ref.kind === 'att') setB((s) => (s.seenSource ? s : { ...s, seenSource: true }));
  }, [setA, setB]);
  const value = useMemo(() => ({ nav, setNav, openCase, openEvidence, setCenter, setTab, setScope }), [nav, setNav, openCase, openEvidence, setCenter, setTab, setScope]);
  return <NavContext.Provider value={value}>{children}</NavContext.Provider>;
}

// ---------------- 側欄 ----------------
const NAV_ITEMS: [Page, string][] = [['overview', '工作總覽'], ['inbox', '收件匣'], ['drafts', '草稿'], ['sent', '寄件備份'], ['follow', '跟進事項'], ['settings', '設定']];
const NAV_ICON: Record<Page, string> = { overview: 'overview', inbox: 'inbox', drafts: 'drafts', sent: 'sent', follow: 'follow', settings: 'settings', other: 'inbox', closed: 'inbox' };
const SIDE_COLOR: Record<CaseId, string> = { A: '#6E9DD9', B: '#B18BD3', D: '#38A99D' };
function Sidebar({ onCompose, open, onClose }: { onCompose: () => void; open: boolean; onClose: () => void }) {
  const { nav, setNav } = useNav();
  const { A, B, D } = useStore();
  const sentCount = A.sent.length + B.sent.length + D.sent.length;
  const mailCount = mailsOf('A', A.extraMails).length + mailsOf('B', B.extraMails).length + mailsOf('D', D.extraMails).length;
  const draftCount = [A, B, D].filter((s) => s.draft.created && !s.sent.length).length;
  const openFollow = [...aFollow(A), ...bFollow(B), ...dFollow(D)].filter(isOpen).length;
  const counts: Partial<Record<Page, number>> = { inbox: mailCount, drafts: draftCount, sent: sentCount, follow: openFollow };
  return (
    <>
    {open && <div className="side-back" onClick={onClose} data-testid="side-back" />}
    <aside className={`side ${open ? 'open' : ''}`} onClick={(e) => { if (open && (e.target as HTMLElement).closest('button')) onClose(); }}>
      <div className="logo">RE:WORK<button className="side-x" onClick={onClose} aria-label="關閉選單">✕</button></div>
      <motion.button className="compose" onClick={onCompose} data-testid="compose" whileHover={{ y: -1 }} whileTap={{ scale: 0.97 }}>＋ 撰寫</motion.button>
      <nav>
        {NAV_ITEMS.map(([p, l]) => {
          const on = nav.page === p && !(p === 'inbox' && nav.inboxCase && nav.inboxCase !== 'all' && nav.inboxCase !== 'star');
          const n = counts[p];
          return (
            <button key={p} className={on ? 'on' : ''} onClick={() => setNav((x) => ({ ...x, page: p, ...(p === 'inbox' ? { inboxCase: 'all' as const } : {}) }))} data-testid={`nav-${p}`}>
              {on && <motion.span className="nav-pill" layoutId="nav-pill" transition={{ type: 'spring', stiffness: 420, damping: 34 }} />}
              <span className="nav-l"><Icon name={NAV_ICON[p]} />{l}</span>
              {n ? <span className="count">{n}</span> : null}
            </button>
          );
        })}
      </nav>
      <div className="side-cases">
        <div className="side-h">專案</div>
        {CASE_ORDER.map((c) => (
          <button key={c} style={{ '--pc': SIDE_COLOR[c] } as React.CSSProperties} className={`side-proj ${nav.page === 'inbox' && nav.inboxCase === c ? 'on' : ''}`} onClick={() => setNav((n) => ({ ...n, page: 'inbox', caseId: c, inboxCase: c }))} data-testid={`side-case-${c}`} title={CASES[c].title}><i className="side-dot" />{CASES[c].short}</button>
        ))}
        <div className="side-sep" />
        <button style={{ '--pc': OTHER_COLOR } as React.CSSProperties} className={`side-proj ${nav.page === 'other' ? 'on' : ''}`} onClick={() => setNav((n) => ({ ...n, page: 'other' }))} data-testid="side-other"><i className="side-dot" />其他</button>
        <div className="side-sep" />
        <button style={{ '--pc': CLOSED_COLOR } as React.CSSProperties} className={`side-proj ${nav.page === 'closed' ? 'on' : ''}`} onClick={() => setNav((n) => ({ ...n, page: 'closed' }))} data-testid="side-closed"><i className="side-dot" />✓ 已結案</button>
      </div>
      <div className="side-foot">RE:WORK 示範工作站<br />示範環境・資料為模擬</div>
    </aside>
    </>
  );
}

/** 即時時鐘：中文日期＋星期，時間到秒、每秒更新 */
function Clock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { const id = window.setInterval(() => setNow(new Date()), 1000); return () => window.clearInterval(id); }, []);
  const p = (n: number) => String(n).padStart(2, '0');
  const week = '日一二三四五六'[now.getDay()];
  return (
    <span className="top-clock" data-testid="top-clock" title={`${now.getFullYear()} 年 ${now.getMonth() + 1} 月 ${now.getDate()} 日`}>
      <span className="tc-date">{now.getMonth() + 1} 月 {now.getDate()} 日・週{week}</span>
      <span className="tc-time"><i aria-hidden="true" />{p(now.getHours())}:{p(now.getMinutes())}:{p(now.getSeconds())}</span>
    </span>
  );
}

// ---------------- 通知（懸浮面板）：新進信件與 P1 未結事項；點開即標為已讀（灰色），未讀有黃點 ----------------
export const READ_KEY = 'rework.demo.v3.notiRead';
interface Noti { key: string; c: CaseId; kind: '新信件' | '待處理'; title: string; sub: string; go: () => void }
function NotifyBell() {
  const { A, B, D } = useStore();
  const { openCase, openEvidence, setNav } = useNav();
  const [open, setOpen] = useState(false);
  const [read, setRead] = useSnapState<string[]>('bell.read', () => { try { return JSON.parse(localStorage.getItem(READ_KEY) || '[]'); } catch { return []; } });
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { try { localStorage.setItem(READ_KEY, JSON.stringify(read)); } catch { /* 忽略 */ } }, [read]);
  // 重置全部情境時（其他分頁或設定頁）同步清除已讀紀錄
  useEffect(() => { const h = () => setRead([]); window.addEventListener('rework-reset', h); return () => window.removeEventListener('rework-reset', h); }, []);
  useEffect(() => {
    if (!open) return;
    const h = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', h); document.addEventListener('keydown', k);
    return () => { document.removeEventListener('mousedown', h); document.removeEventListener('keydown', k); };
  }, [open]);
  const st = { A, B, D };
  const follows: Record<CaseId, FollowItem[]> = { A: aFollow(A), B: bFollow(B), D: dFollow(D) };
  const items: Noti[] = [
    ...CASE_ORDER.flatMap((c) => [...st[c].extraMails].reverse().map((m): Noti => ({
      key: `mail:${m.id}`, c, kind: '新信件', title: `${m.fromName}：${m.subjectZh ?? m.subject}`, sub: `${CASES[c].short}・${m.date.slice(5)} ${m.time}${m.simulated ? '・模擬追加' : ''}`,
      go: () => openEvidence(c, { kind: 'mail', id: m.id }),
    }))),
    ...CASE_ORDER.flatMap((c) => follows[c].filter((x) => isOpen(x) && x.priority === 'P1').map((x): Noti => ({
      key: `todo:${x.id}:${x.status}`, c, kind: '待處理', title: x.title, sub: `${CASES[c].short}・${x.status}・期限 ${x.due}`,
      go: () => openCase(c, { kind: 'mail', id: CASES[c].entry }, '跟進'),
    }))),
  ];
  const unread = items.filter((n) => !read.includes(n.key)).length;
  const pick = (n: Noti) => { setRead((r) => (r.includes(n.key) ? r : [...r, n.key])); setOpen(false); n.go(); };
  return (
    <div className="bell-wrap" ref={box}>
      <button className={`top-bell ${open ? 'on' : ''}`} onClick={() => setOpen((o) => !o)} title={unread ? `${unread} 則未讀通知` : '通知'} aria-label={`通知：${unread} 則未讀`} aria-expanded={open} data-testid="top-bell">
        <Icon name="bell" size={20} />{unread > 0 && <motion.i className="bell-dot" initial={{ scale: 0 }} animate={{ scale: 1 }} data-testid="bell-dot" />}
      </button>
      {open && (
        <motion.div className="noti-pop" role="dialog" aria-label="通知" data-testid="noti-pop" initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.15 }}>
          <div className="noti-head"><b>通知</b><span className="small muted">{unread ? `${unread} 則未讀` : '全部已讀'}</span>
            <button className="noti-all" disabled={!unread} onClick={() => setRead((r) => [...new Set([...r, ...items.map((n) => n.key)])])} data-testid="noti-read-all">全部標為已讀</button>
          </div>
          {!items.length && <p className="small muted noti-empty">目前沒有通知</p>}
          <ul className="noti-list">{items.map((n) => {
            const isRead = read.includes(n.key);
            return (
              <li key={n.key}>
                <button className={`noti-item ${isRead ? 'read' : 'unread'}`} onClick={() => pick(n)} data-testid={`noti-${n.key}`} data-read={isRead ? '1' : '0'}>
                  <span className={`noti-kind ${n.kind === '新信件' ? 'nk-mail' : 'nk-todo'}`}>{n.kind}</span>
                  <span className="noti-t"><b>{n.title}</b><small>{n.sub}</small></span>
                  {!isRead && <i className="noti-dot" aria-label="未讀" />}
                </button>
              </li>
            );
          })}</ul>
          <button className="noti-foot" onClick={() => { setOpen(false); setNav((x) => ({ ...x, page: 'follow' })); }}>查看全部跟進事項 →</button>
        </motion.div>
      )}
    </div>
  );
}

function Topbar({ onSearch, onMenu }: { onSearch: (q?: string) => void; onMenu: () => void }) {
  const { nav } = useNav();
  const [q, setQ] = useState('');
  const [sug, setSug] = useState(false);
  const hints = CASE_ORDER.map((x) => SEARCH_EXAMPLES[x][0]);
  const { A, B, D } = useStore();
  const c = nav.caseId;
  const label = NAV_ITEMS.find(([p]) => p === nav.page)?.[1] ?? '收件匣';
  const extra = [...A.extraMails, ...B.extraMails, ...D.extraMails];
  const picked = mailById(nav.inboxSel ?? '', extra);
  const sel = nav.page === 'inbox' ? (picked && picked.case === c ? picked : mailById(CASES[c].entry, extra)) : undefined;
  const inboxCrumb = sel ? `收件匣 / 所有信件 / ${CASES[sel.case].short}` : '收件匣 / 所有信件';
  const crumb = nav.page === 'inbox' ? inboxCrumb
    : nav.page === 'other' ? '收件匣 / 其他 / 非專案郵件' : nav.page === 'closed' ? '收件匣 / 已結案 / 歷史紀錄'
    : label;
  // 右上角使用者固定為 Peter／業務經理，進入各專案也不切換
  const who = 'Peter';
  const role = '業務經理';
  return (
    <header className={`top ${nav.page !== 'inbox' ? 'has-ai' : ''}`}>
      {/* 手機：開啟側欄選單（桌機隱藏） */}
      <button className="top-menu" onClick={onMenu} aria-label="開啟選單" data-testid="top-menu"><span /><span /><span /></button>
      {/* 收件匣已有 AI 智能搜尋，頂列不再放搜尋框（Ctrl K 仍可開啟） */}
      {nav.page === 'overview' ? (
        <>
          {/* 兩行：標題為主，日期時間與刷新為輔 */}
          <div className="top-today">
            <div className="crumb" data-testid="crumb">今日工作總覽</div>
            <div className="tt-meta">
              <Clock />
              <button className="top-refresh" onClick={() => window.location.reload()} title="重新讀取最新信件與資料（已做的操作會保留）" data-testid="top-refresh">⟳ 一鍵刷新</button>
            </div>
          </div>
        </>
      ) : <div className="crumb" data-testid="crumb" style={nav.page === 'inbox' ? { flex: 1 } : undefined}>{crumb}</div>}
      {/* 與收件匣「AI 智能搜尋」同款：輸入後開啟語意搜尋面板，聚焦時列出常用查詢 */}
      {nav.page !== 'inbox' && (
        <form className="xw-search top-ai" onSubmit={(e) => { e.preventDefault(); onSearch(q.trim()); }}>
          <b>AI 智能搜尋</b>
          <input value={q} onChange={(e) => setQ(e.target.value)} onFocus={() => setSug(true)} onBlur={() => setSug(false)} onKeyDown={(e) => { if (e.key === 'Escape') setSug(false); }} placeholder="搜尋專案、郵件或商務條件…" title="語意搜尋：用一句話描述要找的資訊" data-testid="open-palette" />
          <kbd>Ctrl K</kbd>
          <button aria-label="搜尋">↗</button>
          {sug && (
            <div className="iw-sug" data-testid="top-suggest">
              <span>常用查詢</span>
              {hints.map((h) => <button type="button" key={h} onMouseDown={(e) => e.preventDefault()} onClick={() => { setQ(h); setSug(false); onSearch(h); }} data-testid="top-hint">{h}</button>)}
            </div>
          )}
        </form>
      )}
      <GuideBar />
      <NotifyBell />
      <div className="who"><span className="avatar">{who.slice(0, 1)}</span><span className="who-t"><b>{who}</b><span>{role}</span></span></div>
    </header>
  );
}

// ---------------- 工作總覽 ----------------
function useAllFollow() {
  const { A, B, D } = useStore();
  return { A: aFollow(A), B: bFollow(B), D: dFollow(D) };
}
const isOpen = (f: FollowItem) => !['已確認', '已完成', '有效'].includes(f.status);

// ---------------- 其他頁面 ----------------
function Drafts() {
  const st = useStore();
  const { openCase } = useNav();
  const rows = CASE_ORDER.map((c) => ({ c, s: st[c], spec: c === 'A' ? A_SPEC : c === 'B' ? B_SPEC : D_SPEC })).filter((x) => x.s.draft.created)
    .map(({ c, s, spec }) => ({ c, title: `${spec.subject} → ${spec.to}`, status: s.sent.length ? '已模擬寄出' : passed(s) ? '檢查通過' : '草稿未寄出', open: () => openCase(c, { kind: 'draft', id: spec.draftId }, '檢查') }));
  return (
    <div className="page"><h2>草稿｜{rows.length} 份</h2>
      {rows.length === 0 && <p className="muted">尚無草稿。可在各專案客戶最新來信按「產生回覆草稿」建立。</p>}
      <table className="tbl"><tbody>{rows.map((r, i) => <tr key={i} className="click" onClick={r.open}><td>{CASES[r.c].short}</td><td>{r.title}</td><td><StatusBadge s={r.status} /></td></tr>)}</tbody></table>
    </div>
  );
}

function Sent() {
  const { A, B, D } = useStore();
  const all = [...A.sent, ...B.sent, ...D.sent].sort((a, b) => b.at.localeCompare(a.at));
  const facts = useMemo(() => ({ A: aFacts(), B: bFacts(), D: dFacts() }), []);
  const extra = { A: A.extraMails, B: B.extraMails, D: D.extraMails };
  const [printing, setPrinting] = useState(false);
  const exportPdf = () => { setPrinting(true); window.setTimeout(() => { window.print(); setPrinting(false); }, 80); };
  return (
    <div className={`page ${printing ? 'print-area' : ''}`} data-testid="sent-page">
      <div className="row between"><h2>寄件備份｜{all.length} 封</h2>
        {all.length > 0 && <button className="btn no-print" onClick={exportPdf} data-testid="export-audit">⇩ 匯出稽核包（PDF）</button>}
      </div>
      <p className="small muted">示範環境：模擬寄送只寫入本機寄件備份（localStorage），不會真的寄出。稽核包含每封信的內容、寄送前檢查結果，以及信中每個數值的來源檔。</p>
      {all.length === 0 && <p className="muted">尚無寄件。</p>}
      {all.map((s) => {
        const tr = traceText(s.body, facts[s.case]);
        return (
          <details key={s.id} className="sent" open={printing || all.length <= 2} data-testid="sent-item">
            <summary><Badge tone="ok">已模擬寄出</Badge> <b>{CASES[s.case].short}</b>｜{s.subject} → {s.to}<span className="muted small">　{s.at}・{s.note}</span></summary>
            <pre>{s.body}</pre>
            {tr.traced.length > 0 && (
              <div className="audit" data-testid="audit-sources">
                <b className="small">來源清單｜{tr.traced.length} 項{tr.untraced.length ? `・${tr.untraced.length} 項無來源：${tr.untraced.join('、')}` : '・全部可追溯'}</b>
                <table className="tbl compact"><tbody>
                  {tr.traced.map((t, i) => (
                    <tr key={i}><td className="nowrap"><b>{t.value}</b></td><td className="small">{t.label}</td>
                      <td className="small">{t.ev.map((e, k) => { const d = describeRef(e.ref, extra[s.case]); return <div key={k}>{d.icon} {d.file}・{d.where}</div>; })}</td></tr>
                  ))}
                </tbody></table>
              </div>
            )}
          </details>
        );
      })}
    </div>
  );
}

function Follow() {
  const follow = useAllFollow();
  const [f, setF] = useState<'open' | 'all'>('open');
  return (
    <div className="page"><div className="row between"><h2>跟進事項</h2>
      <div className="seg"><button className={f === 'open' ? 'on' : ''} onClick={() => setF('open')}>未結</button><button className={f === 'all' ? 'on' : ''} onClick={() => setF('all')}>全部</button></div></div>
      {CASE_ORDER.map((c) => (
        <section key={c}><h3>{CASES[c].title}</h3><FollowList items={follow[c].filter((x) => f === 'all' || isOpen(x))} c={c} /></section>
      ))}
    </div>
  );
}

function Settings() {
  const { reduceMotion, setReduceMotion, resetAll, notify } = useStore();
  const confirm = useConfirm();
  const { setNav } = useNav();
  return (
    <div className="page"><h2>設定</h2>
      <div className="card">
        <h3>展示</h3>
        <label className="chk"><input type="checkbox" checked={reduceMotion} onChange={(e) => setReduceMotion(e.target.checked)} /> 略過 AI 處理動畫（直接顯示結果）</label>
      </div>
      <div className="card">
        <h3>資料與邊界</h3>
        <ul className="small">
          <li>三個專案（人資系統客製開發、海外 SaaS 企業授權、電商平台異常維運）的 24 封信件與 9 份附件為虛構示範資料，由 <code>scripts/v2/build.mjs</code> 產生；人物與公司皆為虛構，網域使用 example.com。</li>
          <li>附件為實際可開啟的 PDF、DOCX、XLSX 檔；畫面上的附件內容由原始檔解析，與下載檔一致。</li>
          <li>摘要、比對分析、英文信的中文翻譯與回覆草稿為「示範預置內容」，不是即時 AI 運算；AI 智能搜尋在連上雲端時才使用 Workers AI。</li>
          <li>寄送前檢查依已核准的來源以規則逐句比對；模擬寄送只寫入本機寄件備份，不會寄出實際郵件。</li>
          {dataProblems.length > 0 && <li className="bad">資料檢查問題：{dataProblems.join('；')}</li>}
        </ul>
      </div>
      <div className="card">
        <h3>重置</h3>
        <button className="btn danger" data-testid="reset-all" onClick={async () => { if (await confirm({ title: '重置全部情境', body: <p>清除三個專案所有人工草稿、檢查結果、寄件備份與模擬事件。</p>, ok: '確認重置全部', danger: true, testId: 'confirm-reset-all' })) { resetAll(); window.dispatchEvent(new Event('rework-reset')); setNav(() => initialNav()); notify({ tone: 'info', title: '全部情境已重置' }); } }}>重置全部情境</button>
      </div>
    </div>
  );
}

function ComposeDialog({ onClose }: { onClose: () => void }) {
  const { openCase } = useNav();
  const go = (c: CaseId, v: CenterView | undefined, t: AiTab) => { openCase(c, v, t); onClose(); };
  return (
    <div className="modal-back" onClick={onClose}>
      <div className="modal" role="dialog" aria-label="撰寫" onClick={(e) => e.stopPropagation()}>
        <h3>撰寫｜選擇專案</h3>
        <p className="small muted">RE:WORK 依專案與事項維護唯一有效草稿，避免重複建稿。</p>
        <div className="col-btns">
          <button className="btn" onClick={() => go('B', undefined, '草稿')}>{CASES.B.short}｜回覆陳怡君</button>
          <button className="btn" onClick={() => go('D', undefined, '草稿')}>{CASES.D.short}｜英文回覆 Daniel Tan</button>
          <button className="btn" onClick={() => go('A', undefined, '草稿')}>{CASES.A.short}｜回覆黃志偉</button>
        </div>
        <div className="modal-actions"><button className="btn" onClick={onClose}>取消</button></div>
      </div>
    </div>
  );
}

function Shell() {
  const { nav } = useNav();
  const [compose, setCompose] = useState(false);
  // 手機側欄抽屜：切換頁面後自動收起
  const [menu, setMenu] = useState(false);
  useEffect(() => { setMenu(false); }, [nav.page, nav.inboxCase]);
  const [palette, setPalette] = useSnapState<string | null>('shell.palette', null);
  const follow = useAllFollow();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setPalette((p) => (p === null ? '' : null)); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  const { reduceMotion } = useStore();
  return (
    <MotionConfig reducedMotion={reduceMotion ? 'always' : 'user'}>
    <div className="app">
      <Sidebar onCompose={() => { setMenu(false); setCompose(true); }} open={menu} onClose={() => setMenu(false)} />
      <main className="main">
        <Topbar onSearch={(q) => setPalette(q ?? '')} onMenu={() => setMenu(true)} />
        {palette !== null && <SearchPalette initial={palette || undefined} onClose={() => setPalette(null)} follow={follow} />}
        <div className="content">
          {nav.page === 'overview' && <Dashboard />}
          {nav.page === 'inbox' && <InboxPage />}
          {nav.page === 'drafts' && <Drafts />}
          {nav.page === 'sent' && <Sent />}
          {nav.page === 'follow' && <Follow />}
          {nav.page === 'settings' && <Settings />}
          {nav.page === 'other' && <OtherPage />}
          {nav.page === 'closed' && <ClosedPage />}
        </div>
      </main>
      {compose && <ComposeDialog onClose={() => setCompose(false)} />}
      <ToastHost />
    </div>
    </MotionConfig>
  );
}

export default function App() {
  return (
    <StoreProvider>
      <NavProvider>
        <UiProviders>
          <Shell />
        </UiProviders>
      </NavProvider>
    </StoreProvider>
  );
}
