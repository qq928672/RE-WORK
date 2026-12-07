// 收件匣（整合工作頁）：上方深色 AI 工作區（郵件解析／決策與回覆／進度追蹤＋AI 智能搜尋），下方依部門分組的信件列表與工作內容。
// 舊版三欄工作區的功能（AI 分析、起草、承諾檢查、模擬寄送、跟進回放、自動演示）都在這一頁完成：
// 深色面板只放「目前該做什麼」與一顆主要按鈕；下方右欄是工作內容（信件、證據、AI 分析結果、草稿與檢查）。
import { useEffect, useMemo, useRef, useState } from 'react';
import { CASES, mailsOf } from './data';
import { useRole, useStore } from './store';
import type { AiTab, CaseId, Mail } from './types';
import { useNav } from './ui';
import { SEARCH_EXAMPLES, StarButton, SearchPalette } from './tools';
import { AAiPanel, aFollow, useAActions } from './caseA';
import { BAiPanel, bFollow, useBActions } from './caseB';
import { DAiPanel, dFollow, useDActions } from './caseD';
import { CenterBody, MailActions } from './Workspace';
import { CAT_COLOR, catOf, PROJECT_COLOR, useProjects } from './dashboard';

const IDS: CaseId[] = ['A', 'B', 'D'];
export const caseLabel = (c: CaseId) => (c === 'D' ? 'C｜JP-DDR5 日本客戶' : `${CASES[c].code}｜${CASES[c].short}`);
const key = (m: Mail) => `${m.date} ${m.time}`;
const excerpt = (s: string, n = 90) => { const t = s.replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n) + '…' : t; };
const PANEL_TABS: AiTab[] = ['摘要', '影響', '草稿', '檢查', '跟進'];
const SURFACE_LABEL: Partial<Record<AiTab, string>> = { 摘要: 'AI 分析・完整摘要', 影響: 'AI 分析・影響評估', 草稿: '決策與回覆・回覆草稿', 檢查: '決策與回覆・承諾檢查', 跟進: '進度追蹤' };
/** AI 工作區只顯示 5 個階段；各案原本的細步驟歸入階段，滑過時列出 */
const STAGES: Record<CaseId, [string, number[]][]> = {
  A: [['需求確認', [0, 1]], ['報價比較', [2, 3]], ['內部審核', [4, 5]], ['正式簽回', [6, 7]], ['結案', [8]]],
  B: [['需求確認', [0]], ['版本比對', [1, 2]], ['撰寫回覆', [3]], ['檢查寄送', [4, 5]], ['結案', [6]]],
  D: [['需求確認', [0, 1]], ['影響試算', [2]], ['部門協作', [3, 4]], ['正式回覆', [5, 6]], ['結案', [7]]],
};

export function useAllMails(): Mail[] {
  const { A, B, D } = useStore();
  return useMemo(() => [...mailsOf('A', A.extraMails), ...mailsOf('B', B.extraMails), ...mailsOf('D', D.extraMails)].sort((a, b) => key(b).localeCompare(key(a))), [A.extraMails, B.extraMails, D.extraMails]);
}

/** 決策與回覆三步驟：產生草稿 → 承諾檢查 → 模擬寄送（狀態全部取自各案情境） */
function useReplyFlow(c: CaseId) {
  const { A, B, D } = useStore();
  const { setTab } = useNav();
  const aAct = useAActions();
  const bAct = useBActions();
  const dAct = useDActions();
  if (c === 'A') {
    return {
      draft: A.notice.created, check: A.check, stale: !!A.check && A.check.text !== A.notice.text, sent: A.sent.length > 0, what: '簽回信（給供應商）',
      prep: A.decision.status !== 'confirmed'
        ? { label: '選定簽回版本 →', hint: '先記錄要簽回的報價版本並由人確認，AI 才會依該版本產生簽回信。', run: () => setTab('A', '草稿') }
        : { label: 'AI 產生簽回信 →', hint: '已確認簽回版本；AI 依報價單與 12/3 決議列出條件與待辦。', run: aAct.createNotice },
      runCheck: aAct.checkNotice, send: aAct.sendNotice,
    };
  }
  if (c === 'B') {
    return {
      draft: B.draftCreated, check: B.check, stale: !!B.check && B.check.text !== B.draft, sent: B.sent.length > 0, what: '對外回覆（給何文珊）',
      prep: { label: 'AI 產生回覆草稿 →', hint: '以 R2 為買方最新版逐項列出條件；內部上限只留在工作區，不寫入對外信。', run: bAct.draft },
      runCheck: bAct.runCheck, send: bAct.send,
    };
  }
  return {
    draft: !!D.formal.text, check: D.check, stale: !!D.check && D.check.text !== D.formal.text, sent: D.sent.some((x) => x.id.startsWith('SENT-D-FORMAL')), what: '正式日文回覆（給田中）',
    prep: !D.draftsCreated
      ? { label: '準備 7 封內外部草稿 →', hint: '先向 6 個部門詢問待確認資訊，並回覆客戶收件確認。', run: dAct.createDrafts }
      : !D.repliesIn
        ? { label: '模擬收到部門回信 →', hint: '內部草稿已備妥；模擬寄出後收到 4／6 部門回覆。', run: dAct.simReplies }
        : { label: '確認條件並開啟日文草稿 →', hint: '勾選可承諾的條件，中文決策與正式日文草稿同步產生。', run: () => setTab('D', '草稿') },
    runCheck: dAct.runCheck, send: dAct.sendFormal,
  };
}

function CasePanel({ c, tab }: { c: CaseId; tab: AiTab }) {
  const props = { tab, scopeGroup: null, groupMails: [] as Mail[] };
  return c === 'A' ? <AAiPanel {...props} /> : c === 'B' ? <BAiPanel {...props} /> : <DAiPanel {...props} />;
}

export function InboxPage() {
  const { A, B, D, stars, setD } = useStore();
  const { nav, setNav, setTab, setCenter, openEvidence } = useNav();
  const { edit } = useRole();
  const all = useAllMails();
  const projects = useProjects();
  const filter = nav.inboxCase ?? 'all';
  const setFilter = (f: 'all' | CaseId | 'star') => setNav((n) => ({ ...n, inboxCase: f, ...(f !== 'all' && f !== 'star' ? { caseId: f } : {}) }));
  const [fold, setFold] = useState<Record<string, boolean>>({});
  const [q, setQ] = useState('');
  const [palette, setPalette] = useState<string | null>(null);
  const [lang, setLang] = useState<'orig' | 'zh'>('zh');
  // 下方右欄：center＝信件、證據或 AI 產出（摘要、比對）；ai＝目前分頁的 AI 工作內容
  const [view, setView] = useState<'center' | 'ai'>('center');

  const isStar = (m: Mail) => stars[m.case].includes(`mail:${m.id}`) || m.attachments.some((a) => stars[m.case].some((k) => k === `att:${a.id}` || k.startsWith(`att:${a.id}@@`)));
  const list = all.filter((m) => filter === 'all' || (filter === 'star' ? isStar(m) : m.case === filter));
  const c = nav.caseId;
  const v = nav.center[c];
  const sel = all.find((x) => x.id === nav.inboxSel);
  const m = (sel && sel.case === c ? sel : undefined) ?? (v.kind === 'mail' ? all.find((x) => x.id === v.id && x.case === c) : undefined) ?? all.find((x) => x.id === CASES[c].entry) ?? all[0];
  const p = projects.find((x) => x.c === c)!;
  const cat = CAT_COLOR[catOf(p)];
  const follow = { A: aFollow(A), B: bFollow(B), D: dFollow(D) };
  const starN = all.filter(isStar).length;
  const body = lang === 'zh' && m.bodyZh ? m.bodyZh : m.body;
  const t: AiTab = PANEL_TABS.includes(nav.tab[c]) ? nav.tab[c] : '摘要';
  const aAct = useAActions();
  const bAct = useBActions();
  const dAct = useDActions();
  const [sug, setSug] = useState(false);
  const stages = STAGES[c].map(([name, idx]) => ({ name, steps: idx.map((i) => p.full[i]), done: idx.every((i) => p.done[i]) }));
  const cur = stages.findIndex((x) => !x.done);
  const main = t === '草稿' || t === '檢查' ? 1 : t === '跟進' ? 2 : 0;
  const flow = useReplyFlow(c);
  const passed = !!flow.check && !flow.stale && !flow.check.issues.length;
  const step = !flow.draft ? 0 : flow.sent ? 3 : passed ? 2 : 1;

  // AI 動作會切換中欄內容或分頁：開啟草稿時顯示工作內容；開啟信件、證據、摘要或比對時顯示該內容
  const prev = useRef({ c, t, focus: nav.focus, jump: nav.jump });
  useEffect(() => {
    const was = prev.current; prev.current = { c, t, focus: nav.focus, jump: nav.jump };
    if (was.c !== c) return;
    if (was.jump !== nav.jump) { setView('center'); return; }
    // 模擬回信等動作會同時帶入新信件與切換分頁：停留在 AI 工作內容（新信件已列在左側）
    if (was.focus !== nav.focus) { setView((cur) => (v.kind === 'draft' || (v.kind === 'mail' && t !== '摘要' && cur === 'ai') ? 'ai' : 'center')); return; }
    if (was.t !== t && t !== '摘要') setView('ai');
  }, [c, t, nav.focus, nav.jump, v.kind]);
  // 摘要已含歷史脈絡：看過 C 案完整摘要即完成「歷史脈絡」
  useEffect(() => {
    if (c === 'D' && view === 'ai' && t === '摘要') setD((s) => (s.seenContext ? s : { ...s, seenContext: true }));
  }, [c, view, t, setD]);
  // 日文原信看過中文翻譯，即完成 C 案第 1 步
  const plainMail = v.kind === 'mail' && !v.quote && v.id === m.id;
  useEffect(() => {
    if (m.case === 'D' && lang === 'zh' && m.bodyZh && view === 'center' && plainMail) setD((s) => (s.seenZh ? s : { ...s, seenZh: true }));
  }, [m, lang, view, plainMail, setD]);

  const pick = (x: Mail) => {
    setNav((n) => ({ ...n, caseId: x.case, inboxSel: x.id, center: { ...n.center, [x.case]: { kind: 'mail', id: x.id } } }));
    setView('center'); setLang('zh');
  };
  const toMail = () => { setCenter(c, { kind: 'mail', id: m.id }); setView('center'); };
  const openAi = (tab: AiTab) => { setTab(c, tab); setView('ai'); };
  const goMain = (i: number) => {
    if (i === 0) { setTab(c, '摘要'); setView('center'); }
    else openAi(i === 1 ? (flow.draft ? '檢查' : '草稿') : '跟進');
  };

  // 依部門群組：單一專案以部門分組；全部則以「專案・部門」分組；重要標註維持平鋪
  const groups: { k: string; c: CaseId; name: string; mails: Mail[] }[] = [];
  if (filter !== 'star') for (const x of list) {
    const dept = x.group || x.fromDept;
    const k = `${x.case}|${dept}`;
    const g = groups.find((y) => y.k === k);
    if (g) g.mails.push(x); else groups.push({ k, c: x.case, name: dept, mails: [x] });
  }
  const mailItem = (x: Mail, tag: boolean) => (
    <button key={x.id} className={`xw-mail ${x.id === m.id ? 'on' : ''}`} style={{ '--pc': PROJECT_COLOR[x.case] } as React.CSSProperties} onClick={() => pick(x)} data-testid={`inbox-mail-${x.id}`}>
      <span className="small muted">{x.fromName}・{x.date.slice(5)} {x.time}{x.simulated ? '・新' : ''}</span>
      <strong>{isStar(x) && <span className="iw-star">★ </span>}{x.id} {x.subjectZh ?? x.subject}</strong>
      {tag && <span className="xw-tag"><i />{caseLabel(x.case)}</span>}
    </button>
  );
  // 郵件解析：一句結論＋最多三顆按鈕
  const analyze: [string, () => void, string][] = [['查看完整摘要 ↗', () => openAi('摘要'), 'tab-摘要']];
  if (c === 'A') analyze.push([A.briefReady ? '開啟核對摘要 ↗' : '開始核對 ↗', A.briefReady ? () => setCenter('A', { kind: 'brief' }) : aAct.prepare, 'inbox-prepare'], ['比較三版報價 ↗', () => openAi('影響'), 'tab-影響']);
  if (c === 'B') analyze.push([B.compareReady ? '開啟版本比對 ↗' : '版本比對 ↗', B.compareReady ? () => setCenter('B', { kind: 'compare' }) : bAct.compare, 'inbox-compare'], ['影響評估 ↗', () => openAi('影響'), 'tab-影響']);
  if (c === 'D') analyze.push(['商務影響試算 ↗', () => openAi('影響'), 'tab-影響']);
  const status = step === 0 ? flow.prep.hint
    : step === 3 ? '✓ 已模擬寄出；後續回信在「進度追蹤」回放。'
    : !flow.check ? '草稿已建立，寄出前需通過承諾檢查。'
    : flow.stale ? '草稿在檢查後被修改，請重新檢查。'
    : flow.check.issues.length ? `⚠ ${flow.check.issues.length} 項警示（${flow.check.issues.map((i) => i.title).join('、')}），請在下方修正草稿後重新檢查。`
    : '✓ 承諾檢查通過，可由人員確認模擬寄送。';
  const top = p.open.find((f) => f.priority === 'P1') ?? p.open[0];
  const sim = c === 'A' ? aAct.simQA : c === 'B' ? bAct.simSupplier : dAct.simCustomer;
  const simDone = c === 'A' ? A.simFinal : c === 'B' ? B.simSupplier : D.customerReply;
  const hints = filter === 'all' || filter === 'star' ? IDS.map((x) => SEARCH_EXAMPLES[x][0]) : SEARCH_EXAMPLES[c];
  const surfaceTitle = v.kind === 'brief' ? 'AI 產出・簽回前核對' : v.kind === 'compare' ? 'AI 產出・版本比對' : v.kind === 'att' ? `附件 ${v.id}` : v.kind === 'thread' ? `部門對話・${v.group}` : v.kind === 'draft' ? '草稿' : `信件 ${v.id}`;

  return (
    <div className="xpage" data-testid="inbox-page">
      {palette !== null && <SearchPalette initial={palette} follow={follow} onClose={() => setPalette(null)} />}
      <section className="xw iw" data-testid="inbox-ai" style={{ '--pc': PROJECT_COLOR[c], '--cat': cat.c } as React.CSSProperties}>
        <div className="xw-top">
          <h2>✧ AI WORKSPACE</h2>
          <form className="xw-search" onSubmit={(e) => { e.preventDefault(); if (q.trim()) setPalette(q.trim()); }}>
            <b>AI 智能搜尋</b>
            <input value={q} onChange={(e) => setQ(e.target.value)} onFocus={() => setSug(true)} onBlur={() => setSug(false)} onKeyDown={(e) => { if (e.key === 'Escape') setSug(false); }} placeholder="搜尋專案、郵件或商務條件…（語意搜尋）" data-testid="inbox-search" />
            <button aria-label="搜尋">↗</button>
            {sug && (
              <div className="iw-sug" data-testid="inbox-suggest">
                <span>常用查詢</span>
                {hints.map((h) => <button type="button" key={h} onMouseDown={(e) => e.preventDefault()} onClick={() => { setQ(h); setSug(false); setPalette(h); }} data-testid="inbox-hint">{h}</button>)}
              </div>
            )}
          </form>
        </div>
        <div className="xw-body">
          <div className="xw-left">
            <div className="xw-ctx"><strong><i className="xw-dot" />{caseLabel(c)}</strong><span className="xw-status" style={{ color: cat.c }}>● {p.urgent.length ? `緊急・${p.status}` : p.status}</span></div>
            <div className="iw-steps" style={{ '--n': 5 } as React.CSSProperties} data-testid="inbox-stages">
              {stages.map((x, j) => (
                <div key={x.name} title={x.steps.map((st, k) => `${k + 1}. ${st}`).join('\n')} className={`iw-step ${x.done ? 'done' : ''} ${j === cur ? 'current' : ''}`}><span>{x.done ? '✓' : j + 1}</span>{x.name}</div>
              ))}
            </div>
            <div className="iw-stage">
              <div className="iw-kicker"><i />{cur >= 0 ? '目前階段' : '主線已完成'}</div>
              <div className="iw-stage-name">{cur >= 0 ? stages[cur].name : '持續追蹤未結事項'}</div>
              <div className="iw-desc">{p.block}</div>
            </div>
          </div>
          <div className="xw-right">
            <div className="xw-tabs">{['郵件解析', '決策與回覆', '進度追蹤'].map((x, i) => <button key={x} className={main === i ? 'on' : ''} onClick={() => goMain(i)} data-testid={`inbox-tab-${i}`}>{x}</button>)}</div>
            <div className="xw-instant">
              {main === 0 && <>
                <h3>{m.id} {m.subjectZh ?? m.subject}・AI 摘要</h3>
                <p className="iw-lead">{p.headline}。</p>
                <p className="xw-sub">目前郵件：{excerpt(m.bodyZh ?? m.body, 70)}</p>
                <div className="iw-risk">⚠ {p.risk}</div>
                <div className="xw-actions">{analyze.map(([label, run, id], i) => <button key={id} className={`btn ${i === 0 ? 'primary' : ''}`} onClick={run} data-testid={id}>{label}</button>)}</div>
              </>}
              {main === 1 && <>
                <h3>{flow.what}</h3>
                <p className="iw-lead" data-testid="inbox-check-state">{status}</p>
                <div className="xw-actions">
                  {step === 0 && <button className="btn primary" onClick={() => { flow.prep.run(); setView('ai'); }} data-testid="inbox-act">{flow.prep.label}</button>}
                  {step === 1 && <button className="btn primary" onClick={flow.runCheck} data-testid="inbox-act">{flow.check ? '重新執行承諾檢查 ↗' : 'AI 承諾檢查 ↗'}</button>}
                  {step === 2 && <button className="btn primary" disabled={!edit} title={edit ? '' : '目前角色不可寄送'} onClick={flow.send} data-testid="inbox-act">確認模擬寄送 ↗</button>}
                  {step === 3 && <button className="btn primary" onClick={() => openAi('跟進')} data-testid="inbox-act">前往進度追蹤 ↗</button>}
                </div>
              </>}
              {main === 2 && <>
                <h3>進度追蹤・未結 {p.open.length} 項</h3>
                <p className="iw-lead">{top ? `最優先：${top.title}（${top.owner}・${top.due.replace(/（.*?）/, '')}）` : '所有事項皆已結案。'}</p>
                <div className="xw-actions">
                  <button className="btn primary" onClick={() => openAi('跟進')} data-testid="tab-跟進">查看跟進 ↗</button>
                  <button className="btn" disabled={!flow.sent} title={flow.sent ? '' : '需先模擬寄出回覆'} onClick={() => { sim(); setView('ai'); }} data-testid="inbox-sim">{simDone ? '模擬回信（已回放）' : '模擬回信 ↗'}</button>
                </div>
              </>}
            </div>
          </div>
        </div>
      </section>

      <div className="xw-cols">
        <section className="xw-panel" data-testid="inbox-list">
          <h2>{filter === 'all' || filter === 'star' ? '所有信件' : caseLabel(filter)}</h2>
          <div className="iw-filters">
            <button className={filter === 'all' ? 'on' : ''} onClick={() => setFilter('all')}>全部 {all.length}</button>
            {IDS.map((x) => <button key={x} className={filter === x ? 'on' : ''} onClick={() => setFilter(x)} data-testid={`inbox-filter-${x}`}><i style={{ background: PROJECT_COLOR[x] }} />{x === 'D' ? 'C' : x} {all.filter((y) => y.case === x).length}</button>)}
            <button className={filter === 'star' ? 'on' : ''} onClick={() => setFilter('star')} data-testid="inbox-filter-star">★ 重要 {starN}</button>
          </div>
          <div className="xw-sep" />
          {list.length === 0 && <p className="muted small">{filter === 'star' ? '尚無重要標註；在信件或附件上按「☆ 標註重要」。' : '沒有信件。'}</p>}
          {filter === 'star' ? list.map((x) => mailItem(x, true)) : groups.map((g) => (
            <div key={g.k} className="iw-group" style={{ '--pc': PROJECT_COLOR[g.c] } as React.CSSProperties} data-testid={filter === 'all' ? `inbox-group-${g.k}` : `grp-${g.name}`}>
              <div className="iw-ghead">
                <button className="iw-caret" onClick={() => setFold((f) => ({ ...f, [g.k]: !f[g.k] }))} aria-expanded={!fold[g.k]} aria-label={fold[g.k] ? '展開' : '收合'}>{fold[g.k] ? '▸' : '▾'}</button>
                <button className="grp-head" onClick={() => { setFold((f) => ({ ...f, [g.k]: false })); pick(g.mails[0]); }} title="開啟此部門最新一封">
                  <i /><b>{g.name}</b>{filter === 'all' && <span className="iw-gcase">{g.c === 'D' ? 'C' : g.c}</span>}
                </button>
                <span className="iw-gmeta">{g.mails.length} 封・{g.mails[0].date.slice(5)}</span>
              </div>
              {!fold[g.k] && g.mails.map((x) => mailItem(x, false))}
            </div>
          ))}
        </section>
        <section className="xw-panel" data-testid="inbox-body">
          {view === 'ai' ? (
            <div className="iw-surface" key={`ai-${c}-${t}`}>
              <div className="iw-surface-head"><b>{SURFACE_LABEL[t]}</b><span className="muted small">{caseLabel(c)}</span><button className="link" onClick={toMail} data-testid="inbox-back">← 回到信件 {m.id}</button></div>
              <div className="ai-body iw-ai">
                {main === 1 && v.kind === 'draft' && <div className="iw-editor"><CenterBody c={c} /></div>}
                <CasePanel c={c} tab={t} />
              </div>
            </div>
          ) : !plainMail ? (
            <div className="iw-surface" key={`c-${c}-${JSON.stringify(v)}-${nav.focus ?? 0}`}>
              <div className="iw-surface-head"><b>{surfaceTitle}</b><span className="muted small">{caseLabel(c)}</span><button className="link" onClick={toMail} data-testid="inbox-back">← 回到信件 {m.id}</button></div>
              <CenterBody c={c} />
            </div>
          ) : (
            <div data-testid={`mailview-${m.id}`}>
              <div className="iw-head">
                <h2>{m.id} {m.subjectZh ?? m.subject}</h2>
                <StarButton c={c} k={`mail:${m.id}`} label={`${m.id} ${m.subjectZh ?? m.subject}`} />
              </div>
              <div className="small muted">{m.from}・{m.date} {m.time}{m.synthetic ? '・依簡報補寫' : ''}{m.simulated ? '・模擬追加' : ''}</div>
              <div className="iw-actions">
                {m.bodyZh && <span className="iw-seg"><button className={lang === 'orig' ? 'on' : ''} onClick={() => setLang('orig')} data-testid="lang-orig">原文{m.lang === 'JP' ? ' JP' : ''}</button><button className={lang === 'zh' ? 'on' : ''} onClick={() => setLang('zh')} data-testid="lang-zh">中文</button></span>}
                <MailActions c={c} id={m.id} />
                <button className="btn sm" onClick={() => { setCenter(c, { kind: 'thread', group: m.group }); setNav((n) => ({ ...n, group: { ...n.group, [c]: m.group } })); }} data-testid="inbox-thread">{m.group} 對話 →</button>
              </div>
              <div className="xw-sep" />
              <p className="xw-text" data-testid="mail-body">{body}</p>
              {m.attachments.length > 0 && (
                <div className="iw-atts">
                  {m.attachments.map((a) => (
                    <div key={a.id} className="iw-att">
                      <button className="iw-att-name" onClick={() => openEvidence(c, { kind: 'att', id: a.id })} data-testid={`inbox-att-${a.id}`}>📎 {a.id}｜{a.fileName}</button>
                      <StarButton c={c} k={`att:${a.id}`} label={a.fileName} />
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
