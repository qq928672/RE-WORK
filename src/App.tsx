import { useCallback, useEffect, useMemo, useState } from 'react';
import { baseMails, CASES, dataProblems, mailsOf } from './data';
import { StoreProvider, useStore } from './store';
import { describeRef, SearchPalette, traceText } from './tools';
import type { AiTab, CaseId, CenterView, EvidenceRef, FollowItem, Mail } from './types';
import { Badge, initialNav, NavContext, StatusBadge, ToastHost, UiProviders, useConfirm, useNav, type Nav, type Page } from './ui';
import { Workspace } from './Workspace';
import { motion, MotionConfig } from 'motion/react';
import { Icon } from './icons';
import { DueList } from './insights';
import { aDepts, aFacts, aFollow, FollowList, PLAN_LABEL } from './caseA';
import { bFacts, bFollow, B_DRAFT_ID } from './caseB';
import { dFacts, dFollow, D_FORMAL } from './caseD';
import { ddr5 } from './data';
import { dataSource } from './remote';

const NAV_KEY = 'rework.demo.v1.nav';

function NavProvider({ children }: { children: React.ReactNode }) {
  const { setA, setB } = useStore();
  const [nav, setNavState] = useState<Nav>(() => {
    try {
      const s = localStorage.getItem(NAV_KEY);
      if (s) {
        const n: Nav = { ...initialNav(), ...JSON.parse(s) };
        // A 案已換成防詐資安加購情境：舊版存的 A-xx 位置改回新入口
        const a = n.center?.A as { id?: string } | undefined;
        if (a?.id?.startsWith('A-') && a.id !== 'A-NOTICE') { n.center = { ...n.center, A: initialNav().center.A }; n.group = { ...n.group, A: initialNav().group.A }; }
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
  const openCase = useCallback((c: CaseId, center?: CenterView, tab?: AiTab) => setNavState((n) => ({
    ...n, page: 'work', caseId: c,
    center: center ? { ...n.center, [c]: center } : n.center,
    tab: tab ? { ...n.tab, [c]: tab } : n.tab,
    focus: (n.focus ?? 0) + 1,
  })), []);
  const openEvidence = useCallback((c: CaseId, ref: EvidenceRef) => {
    // 跳到證據時保留目前分析範圍（scope）與分頁，只換中欄
    const v: CenterView = ref.kind === 'mail' ? { kind: 'mail', id: ref.id, quote: ref.quote } : { kind: 'att', id: ref.id, cell: ref.cell, field: ref.field };
    setNavState((n) => ({ ...n, page: 'work', caseId: c, center: { ...n.center, [c]: v }, pane: 'center', focus: (n.focus ?? 0) + 1 }));
    if (c === 'A' && ((ref.kind === 'att' && ref.id === 'D-F12') || (ref.kind === 'mail' && ref.id === 'D-12'))) setA((s) => (s.seenDecision ? s : { ...s, seenDecision: true }));
    if (c === 'B' && ref.kind === 'att') setB((s) => (s.seenSource ? s : { ...s, seenSource: true }));
  }, [setA, setB]);
  const value = useMemo(() => ({ nav, setNav, openCase, openEvidence, setCenter, setTab, setScope }), [nav, setNav, openCase, openEvidence, setCenter, setTab, setScope]);
  return <NavContext.Provider value={value}>{children}</NavContext.Provider>;
}

// ---------------- 側欄 ----------------
const NAV_ITEMS: [Page, string][] = [['overview', '工作總覽'], ['inbox', '收件匣'], ['drafts', '草稿'], ['sent', '寄件備份'], ['projects', '專案'], ['follow', '跟進事項'], ['settings', '設定']];
const NAV_ICON: Record<Page, string> = { overview: 'overview', inbox: 'inbox', drafts: 'drafts', sent: 'sent', projects: 'projects', follow: 'follow', settings: 'settings', work: 'inbox' };
function Sidebar({ onCompose }: { onCompose: () => void }) {
  const { nav, setNav } = useNav();
  const { A, B, D } = useStore();
  const sentCount = A.sent.length + B.sent.length + D.sent.length;
  const mailCount = mailsOf('A', A.extraMails).length + mailsOf('B', B.extraMails).length + mailsOf('D', D.extraMails).length;
  const dFormalSent = D.sent.some((x) => x.id.startsWith('SENT-D-FORMAL'));
  const draftCount = (A.decision.status === 'draft' ? 1 : 0) + (A.notice.created && !A.sent.length ? 1 : 0) + (B.draftCreated && !B.sent.length ? 1 : 0) + D.drafts.filter((d) => d.status === '草稿').length + (D.formal.text && !dFormalSent ? 1 : 0);
  const openFollow = [...aFollow(A), ...bFollow(B), ...dFollow(D)].filter(isOpen).length;
  const counts: Partial<Record<Page, number>> = { inbox: mailCount, drafts: draftCount, sent: sentCount, follow: openFollow };
  return (
    <aside className="side">
      <div className="logo">RE:WORK</div>
      <motion.button className="compose" onClick={onCompose} data-testid="compose" whileHover={{ y: -1 }} whileTap={{ scale: 0.97 }}>＋ 撰寫</motion.button>
      <nav>
        {NAV_ITEMS.map(([p, l]) => {
          const on = nav.page === p || (p === 'inbox' && nav.page === 'work');
          const n = counts[p];
          return (
            <button key={p} className={on ? 'on' : ''} onClick={() => setNav((x) => ({ ...x, page: p }))} data-testid={`nav-${p}`}>
              {on && <motion.span className="nav-pill" layoutId="nav-pill" transition={{ type: 'spring', stiffness: 420, damping: 34 }} />}
              <span className="nav-l"><Icon name={NAV_ICON[p]} />{l}</span>
              {n ? <span className="count">{n}</span> : null}
            </button>
          );
        })}
      </nav>
      <div className="side-cases">
        <div className="side-h">專案</div>
        {(['A', 'B', 'D'] as CaseId[]).map((c) => (
          <button key={c} className={nav.page === 'work' && nav.caseId === c ? 'on' : ''} onClick={() => setNav((n) => ({ ...n, page: 'work', caseId: c }))} data-testid={`side-case-${c}`}>{c === 'D' ? `C｜${CASES[c].project}` : `${CASES[c].code}｜${CASES[c].short}`}</button>
        ))}
      </div>
      <div className="side-foot">RE:WORK 示範工作站<br />示範環境・資料為模擬</div>
    </aside>
  );
}

/** 信件資料來源：Cloudflare D1（雲端）或打包的本機資料（備援） */
function DataSourceTag() {
  const s = dataSource;
  return s.mode === 'remote'
    ? <span className="db-tag on" data-testid="data-source" title={`開站時（${s.at}）由 Cloudflare D1 讀取 ${s.count} 封信件，來回 ${s.ms} ms${s.added ? `；含資料庫新增 ${s.added} 封` : ''}。語意搜尋走 Workers AI＋Vectorize。`}><i />Cloudflare D1・{s.count} 封・{s.ms} ms</span>
    : <span className="db-tag" data-testid="data-source" title={`${s.reason}，改用網站內建的本機資料。`}><i />本機備援資料</span>;
}

function Topbar({ onSearch }: { onSearch: () => void }) {
  const { nav, setNav } = useNav();
  const { A, B, D } = useStore();
  const c = nav.caseId;
  const v = nav.center[c];
  const label = NAV_ITEMS.find(([p]) => p === nav.page)?.[1] ?? '收件匣';
  const crumb = nav.page === 'work'
    ? `${v.kind === 'draft' || v.kind === 'compare' ? '草稿' : '收件匣'} / ${CASES[c].project} / ${CASES[c].entry} 關聯工作`
    : `${label} / 2026.12.03 / 示範專案`;
  const who = nav.page === 'work' ? CASES[c].persona : '示範工作帳號';
  const role = nav.page === 'work' ? CASES[c].role : '3 個專案';
  const urgent = [...aFollow(A), ...bFollow(B), ...dFollow(D)].filter((f) => isOpen(f) && f.priority === 'P1').length;
  return (
    <header className="top">
      <div className="crumb" data-testid="crumb">{crumb}</div>
      <button className="top-search" onClick={onSearch} data-testid="open-palette"><Icon name="search" size={17} /><span>搜尋全域專案、郵件或關鍵字</span><kbd>Ctrl K</kbd></button>
      <DataSourceTag />
      <span className="demo-tag">示範環境</span>
      <button className="top-bell" onClick={() => setNav((n) => ({ ...n, page: 'follow' }))} title={`${urgent} 項 P1 未結事項`} aria-label={`通知：${urgent} 項 P1 未結事項`} data-testid="top-bell">
        <Icon name="bell" size={20} />{urgent > 0 && <motion.i className="bell-dot" initial={{ scale: 0 }} animate={{ scale: 1 }} />}
      </button>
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

/** 匯報項目上方的來信資訊（原「優先收件匣」併入此處） */
function MailMeta({ c, id }: { c: CaseId; id: string }) {
  const { openCase } = useNav();
  const m = baseMails.find((x) => x.id === id)!;
  return <button className="brief-meta small" onClick={() => openCase(c, { kind: 'mail', id })} data-testid={`pi-${id}`}>{m.date.slice(5)} {m.time}・{m.fromName}・{id} →</button>;
}

function Overview() {
  const { A, B, D } = useStore();
  const { openCase, setNav } = useNav();
  const dFormalSent = D.sent.some((x) => x.id.startsWith('SENT-D-FORMAL'));
  const metrics = [
    { n: (B.sent.length ? 0 : 1) + (dFormalSent ? 0 : 1), l: '待回覆郵件', go: () => setNav((n) => ({ ...n, page: 'inbox' })) },
    { n: (A.decision.status === 'confirmed' ? 0 : 1) + (D.customerReply ? 0 : 1) + (B.simSupplier ? 0 : 1), l: '待裁決／變更要求', go: () => setNav((n) => ({ ...n, page: 'projects' })) },
    { n: aDepts(A).filter((d) => !['已確認', '已完成'].includes(d.status)).length + (D.repliesIn ? 2 : 6) + 1, l: '待協作部門', go: () => setNav((n) => ({ ...n, page: 'follow' })) },
    { n: (A.decision.status === 'draft' ? 1 : 0) + (A.notice.created && !A.sent.length ? 1 : 0) + (B.draftCreated && !B.sent.length ? 1 : 0) + D.drafts.filter((d) => d.status === '草稿').length + (D.formal.text && !dFormalSent ? 1 : 0), l: '已建立草稿', go: () => setNav((n) => ({ ...n, page: 'drafts' })) },
  ];
  return (
    <div className="overview" data-testid="overview">
      <div className="metrics">
        {metrics.map((m) => (
          <button key={m.l} className="metric" onClick={m.go} data-testid={`metric-${m.l}`}><b key={m.n} className="flash">{String(m.n).padStart(2, '0')}</b><span>{m.l}</span></button>
        ))}
      </div>
      <div className="ov-grid">
        <section className="brief-box" data-testid="daily-brief">
          <div className="row between" data-testid="priority-inbox"><h3>AI 工作匯報 / DAILY BRIEF</h3><span className="small muted">依優先順序・3 封待處理</span></div>
          <div className="brief-item">
            <MailMeta c="A" id="D-13" />
            <h4>優先處理｜D-13 防詐事件模組 V3 正式報價待簽回（有效至 12/11）</h4>
            <p>{A.decision.status === 'confirmed' && A.decision.plan ? `已確認簽回 ${PLAN_LABEL[A.decision.plan]}；${A.simFinal ? '雙方用印 FINAL 已回傳' : A.sent.length ? '簽回信已模擬寄出，待供應商回傳雙方簽章版' : '待產生並檢查簽回信'}。` : 'V3 首年未稅 NT$390,000，需核對是否符合 12/3 審核決議後再簽回。'}</p>
            <p className="risk-line">風險提示：{A.simFinal ? '雙方已用印；12/11 前置準備、12/18 演練與正式上線條件仍待追蹤。' : '廠商稱「滿足打詐專法」未獲法務採用；正式環境最早 2027/1/8，須通過介面測試，不可寫成已確定上線。'}</p>
            <div className="row gap"><button className="btn primary" onClick={() => openCase('A', { kind: 'mail', id: 'D-13' })} data-testid="go-A">處理 D-13 →</button><button className="btn" onClick={() => openCase('A', { kind: A.briefReady ? 'brief' : 'mail', id: 'D-13' } as CenterView, '影響')}>查看三版報價比較 →</button></div>
          </div>
          <div className="brief-item">
            <MailMeta c="B" id="B-10" />
            <h4>供應商詢問｜B-10 PO-261125-07 能否照 Q2 更新工單</h4>
            <p>{B.sent.length ? `回信已模擬寄出${B.simSupplier ? '；供應商已確認第 1 批桃園二倉，其餘條件仍待回覆' : '，等待供應商逐項確認'}。` : 'Q2 與 R2 第 1 批倉別不一致；Q2 加急費超過內部上限。R0 仍為現行有效訂單。'}</p>
            <div className="row gap"><button className="btn primary" onClick={() => openCase('B', { kind: 'mail', id: 'B-10' })} data-testid="go-B">處理 B-10 →</button><button className="btn" onClick={() => openCase('B', { kind: 'compare' }, '影響')}>查看版本差異 →</button></div>
          </div>
          <div className="brief-item">
            <MailMeta c="D" id="#142" />
            <h4>共用能力驗收｜日本客戶 #142（DDR5）</h4>
            <p>客戶要求 8% 折扣、1K 規格升級、降低升級價差，並將入庫提前至 12/18。{D.customerReply ? '客戶已接受 3%，其餘 5 項仍追蹤。' : ''}</p>
            <div className="row gap"><button className="btn primary" onClick={() => openCase('D', { kind: 'mail', id: '#142' })} data-testid="go-D">處理 #142 →</button><button className="btn" onClick={() => openCase('D', { kind: 'mail', id: '#142' }, '影響')}>查看商務影響 →</button></div>
          </div>
          <p className="small muted brief-foot">建議下一步｜先核對歷史與證據，再詢問相關部門；所有寄送皆由人工確認。</p>
        </section>
        <div className="ov-right">
          <DueList />
        </div>
      </div>
    </div>
  );
}

// ---------------- 其他頁面 ----------------
function Inbox() {
  const { A, B, D } = useStore();
  const { openCase, setNav } = useNav();
  const key = (m: Mail) => `${m.date} ${m.time}`;
  const extra = { A: A.extraMails, B: B.extraMails, D: D.extraMails };
  const projects = (['A', 'B', 'D'] as CaseId[]).map((c) => {
    const mails = [...baseMails.filter((m) => m.case === c), ...extra[c]];
    const g = new Map<string, Mail[]>();
    for (const m of mails) { if (!g.has(m.group)) g.set(m.group, []); g.get(m.group)!.push(m); }
    const groups = [...g.entries()]
      .map(([name, list]) => ({ name, list: list.sort((a, b) => key(b).localeCompare(key(a))) }))
      .sort((a, b) => key(b.list[0]).localeCompare(key(a.list[0])));
    return { c, mails, groups };
  });
  const total = projects.reduce((n, p) => n + p.mails.length, 0);
  const SHOW = 4;
  const [more, setMore] = useState<Record<string, boolean>>({});
  const open = (c: CaseId, m: Mail) => {
    openCase(c, { kind: 'mail', id: m.id });
    setNav((n) => ({ ...n, group: { ...n.group, [c]: m.group } }));
  };
  const openThread = (c: CaseId, group: string) => {
    openCase(c, { kind: 'thread', group });
    setNav((n) => ({ ...n, group: { ...n.group, [c]: group } }));
  };
  return (
    <div className="page"><h2>收件匣｜{total} 封（{projects.length} 個專案）</h2>
      <p className="small muted">每張卡片是一個專案，只列各部門最新動態；點部門進入該部門完整對話窗，點信件編號直接開該封。</p>
      <div className="inbox-cards">
        {projects.map(({ c, mails, groups }) => (
          <section key={c} className="pcard" data-testid={`inbox-card-${c}`}>
            <header className="pcard-h">
              <div>
                <div className="pcard-code">{CASES[c].code}｜{CASES[c].short}</div>
                <div className="small muted">{CASES[c].project}・扮演 {CASES[c].persona}</div>
              </div>
              <div className="pcard-n"><b>{mails.length}</b><span>封</span></div>
            </header>
            <div className="pcard-meta small muted">{groups.length} 個部門・最新 {groups[0] && `${groups[0].list[0].date.slice(5)} ${groups[0].list[0].time}`}</div>
            <div className="pcard-body">
              {(more[c] ? groups : groups.slice(0, SHOW)).map((gr) => {
                const last = gr.list[0];
                return (
                  <div key={gr.name} className={`dgrp ${last.simulated ? 'is-new' : ''}`}>
                    <button className="dgrp-main" onClick={() => openThread(c, gr.name)} data-testid={`inbox-grp-${c}-${gr.name}`} title="開啟部門對話窗">
                      <b className="dgrp-name">{gr.name}</b>
                      <span className="dgrp-sub">{last.subjectZh ?? last.subject}</span>
                      {last.simulated && <Badge tone="sim">新</Badge>}
                      <span className="dgrp-time">{last.date.slice(5)}</span>
                    </button>
                    <div className="dgrp-ids">
                      {gr.list.map((m) => (
                        <button key={m.id} className="id-chip" onClick={() => open(c, m)} data-testid={`inbox-mail-${m.id}`} title={m.subjectZh ?? m.subject}>{m.id}</button>
                      ))}
                      <span className="dgrp-n">{gr.list.length} 封</span>
                    </div>
                  </div>
                );
              })}
              {groups.length > SHOW && (
                <button className="pcard-more" onClick={() => setMore((s) => ({ ...s, [c]: !s[c] }))} data-testid={`inbox-more-${c}`}>
                  {more[c] ? '收合 ▲' : `展開其餘 ${groups.length - SHOW} 個部門 ▼`}
                </button>
              )}
            </div>
            <button className="btn primary pcard-go" onClick={() => openCase(c)}>進入專案工作區 →</button>
          </section>
        ))}
      </div>
    </div>
  );
}

function Drafts() {
  const { A, B, D } = useStore();
  const { openCase } = useNav();
  const rows: { c: CaseId; title: string; status: string; open: () => void }[] = [];
  if (A.decision.status !== 'none' && A.decision.plan) rows.push({ c: 'A', title: `簽回版本${A.decision.status === 'draft' ? '草案' : '（已確認）'}：${PLAN_LABEL[A.decision.plan]}`, status: A.decision.status === 'draft' ? '簽回草案' : '簽回版本已確認', open: () => openCase('A', undefined, '草稿') });
  if (A.notice.created) rows.push({ c: 'A', title: '簽回信 → 供應商業務／吳庭維', status: A.sent.length ? '已模擬寄出' : '草稿未寄出', open: () => openCase('A', { kind: 'draft', id: 'A-NOTICE' }, '檢查') });
  if (B.draftCreated) rows.push({ c: 'B', title: 'RE: PO-261125-07 分批交付_逐項核對 → 何文珊', status: B.sent.length ? '已模擬寄出' : B.check && B.check.text === B.draft && !B.check.issues.length ? '檢查通過' : '草稿未寄出', open: () => openCase('B', { kind: 'draft', id: B_DRAFT_ID }, '檢查') });
  D.drafts.forEach((d) => rows.push({ c: 'D', title: `${d.kind}｜${d.subject}`, status: d.status, open: () => openCase('D', { kind: 'draft', id: d.id }, '草稿') }));
  if (D.formal.text) rows.push({ c: 'D', title: '對外｜Re: DDR5 正式日文回覆', status: D.sent.some((x) => x.id.startsWith('SENT-D-FORMAL')) ? '已模擬寄出' : '草稿未寄出', open: () => openCase('D', { kind: 'draft', id: D_FORMAL }, '檢查') });
  return (
    <div className="page"><h2>草稿｜{rows.length} 份</h2>
      {rows.length === 0 && <p className="muted">尚無草稿。可由 D-13「簽回前核對」、B-10「產生回覆草稿」或 #142「準備 7 封草稿」建立。</p>}
      <table className="tbl"><tbody>{rows.map((r, i) => <tr key={i} className="click" onClick={r.open}><td>{CASES[r.c].code}</td><td>{r.title}</td><td><StatusBadge s={r.status} /></td></tr>)}</tbody></table>
    </div>
  );
}

function Sent() {
  const { A, B, D } = useStore();
  const all = [...A.sent, ...B.sent, ...D.sent].sort((a, b) => b.at.localeCompare(a.at));
  const facts = useMemo(() => ({ A: aFacts(A), B: bFacts(), D: dFacts(D.repliesIn) }), [A, D.repliesIn]);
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
            <summary><Badge tone="ok">已模擬寄出</Badge> <b>{CASES[s.case].code}</b>｜{s.subject} → {s.to}<span className="muted small">　{s.at}・{s.note}</span></summary>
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

function Projects() {
  const { openCase } = useNav();
  const follow = useAllFollow();
  return (
    <div className="page"><h2>專案</h2>
      <div className="proj-grid">
        {(['A', 'B', 'D'] as CaseId[]).map((c) => {
          const open = follow[c].filter(isOpen).length;
          return (
            <div key={c} className="card proj">
              <div className="eyebrow">{CASES[c].code}・{CASES[c].project}</div>
              <h3>{CASES[c].title}</h3>
              <p className="small">角色：{CASES[c].persona}（{CASES[c].role}）・入口 {CASES[c].entry}</p>
              <p>未結事項 <b>{open}</b> / {follow[c].length}</p>
              <p className="small muted">{c === 'D' ? '資料來源：產品簡報 V1.7 DDR5 合成案例（介面與共用能力驗收）' : c === 'A' ? '資料來源：合成郵件資料集 D・防詐資安加購與報價簽回（15 封郵件、15 份附件）' : `資料來源：企業情境包 ${c}（12 封郵件、12 份附件）`}</p>
              <button className="btn primary" onClick={() => openCase(c)}>進入工作區</button>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function Follow() {
  const follow = useAllFollow();
  const [f, setF] = useState<'open' | 'all'>('open');
  return (
    <div className="page"><div className="row between"><h2>跟進事項</h2>
      <div className="seg"><button className={f === 'open' ? 'on' : ''} onClick={() => setF('open')}>未結</button><button className={f === 'all' ? 'on' : ''} onClick={() => setF('all')}>全部</button></div></div>
      {(['A', 'B', 'D'] as CaseId[]).map((c) => (
        <section key={c}><h3>{CASES[c].code}｜{CASES[c].title}</h3><FollowList items={follow[c].filter((x) => f === 'all' || isOpen(x))} c={c} /></section>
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
          <li>A 情境（防詐資安加購與報價簽回）由 <code>scripts/build_case_a.mjs</code> 從「新案例」資料夾的合成郵件與附件 PDF 產生；B 情境由 <code>scripts/build_data.mjs</code> 從企業情境原始 PDF／Excel 產生；郵件原文只作為資料顯示。</li>
          <li>DDR5 案例取自產品簡報 V1.7 的虛構資料，#137／#112／#038 內文為依簡報結論補寫。</li>
          <li>AI 工作區使用事前整理的來源、案例規則與固定回信事件；匯率為模擬值。</li>
          <li>未串接 Gmail／Outlook、即時匯率、多人簽核與正式排程（簡報第 18 頁後續規劃）。</li>
          {dataProblems.length > 0 && <li className="bad">資料檢查問題：{dataProblems.join('；')}</li>}
        </ul>
        <p className="small">原始檔：<a href={`${import.meta.env.BASE_URL}sources/product_brief.pdf`} target="_blank" rel="noreferrer">產品簡報</a>・<a href={`${import.meta.env.BASE_URL}sources/scenario_brief.pdf`} target="_blank" rel="noreferrer">展示情境與驗收重點</a>・{ddr5.project}</p>
      </div>
      <div className="card">
        <h3>重置</h3>
        <button className="btn danger" data-testid="reset-all" onClick={async () => { if (await confirm({ title: '重置全部情境', body: <p>清除 A、B、DDR5 所有人工草稿、裁決、寄件備份與模擬事件。</p>, ok: '確認重置全部', danger: true, testId: 'confirm-reset-all' })) { resetAll(); setNav(() => initialNav()); notify({ tone: 'info', title: '全部情境已重置' }); } }}>重置全部情境</button>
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
          <button className="btn" onClick={() => go('A', undefined, '草稿')}>A｜確認簽回版本</button>
          <button className="btn" onClick={() => go('B', undefined, '草稿')}>B｜回覆供應商何文珊</button>
          <button className="btn" onClick={() => go('D', undefined, '草稿')}>DDR5｜內外部草稿</button>
        </div>
        <div className="modal-actions"><button className="btn" onClick={onClose}>取消</button></div>
      </div>
    </div>
  );
}

function Shell() {
  const { nav } = useNav();
  const [compose, setCompose] = useState(false);
  const [palette, setPalette] = useState(false);
  const follow = useAllFollow();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setPalette((p) => !p); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  const { reduceMotion } = useStore();
  return (
    <MotionConfig reducedMotion={reduceMotion ? 'always' : 'user'}>
    <div className="app">
      <Sidebar onCompose={() => setCompose(true)} />
      <main className="main">
        <Topbar onSearch={() => setPalette(true)} />
        {palette && <SearchPalette onClose={() => setPalette(false)} follow={follow} />}
        <div className="content">
          {nav.page === 'overview' && <Overview />}
          {nav.page === 'work' && <Workspace key={nav.caseId} c={nav.caseId} />}
          {nav.page === 'inbox' && <Inbox />}
          {nav.page === 'drafts' && <Drafts />}
          {nav.page === 'sent' && <Sent />}
          {nav.page === 'projects' && <Projects />}
          {nav.page === 'follow' && <Follow />}
          {nav.page === 'settings' && <Settings />}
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
