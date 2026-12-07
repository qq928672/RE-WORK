// 「其他」（非專案郵件）與「已結案」專案頁：上方深色 AI 工作區＋下方郵件列表與內文。
// 資料為示意案例（未放入 D1，不列入收件匣計數與語意搜尋）；草稿、歸入專案皆不實際寄送或更動資料。
import { useMemo, useState } from 'react';
import { CASES } from './data';
import { useStore } from './store';
import type { CaseId } from './types';
import { useNav } from './ui';

export interface XMail { id: string; from: string; dept: string; date: string; subject: string; body: string; summary: string; reply: string }
export interface ClosedCase {
  id: string; name: string; steps: string[]; closedAt: string; summary: string; outcome: string;
  dept: string[]; record: [string, string][]; mails: XMail[];
}

export const OTHER_COLOR = '#969B92';
export const CLOSED_COLOR = '#7F887D';

export const OTHER_MAILS: XMail[] = [
  { id: 'O-01', from: '行政部', dept: '行政部', date: '2026-12-03 09:00', subject: '公司行政公告', body: '本週行政公告，請同仁參閱：\n1. 12/12（六）大樓消防檢查，當日 09:00–12:00 暫停電梯一部。\n2. 年終尾牙報名截止日為 12/10，請至內部系統登記。\n3. 茶水間咖啡機已更換新機，使用說明張貼於機台旁。', summary: '大樓消防檢查（12/12）、尾牙報名截止（12/10）與茶水間設備更新三項公告，無需回覆。', reply: '收到，謝謝行政部通知。尾牙報名將於 12/10 前完成登記。' },
  { id: 'O-02', from: '系統通知', dept: '資訊部', date: '2026-12-02 22:15', subject: '系統通知：例行系統維護', body: '各位同仁好：\n郵件與檔案伺服器將於 12/6（六）02:00–05:00 進行例行維護，期間無法收發信件與存取共用資料夾。\n如有緊急需求請提前下載所需檔案。', summary: '12/6 凌晨 02:00–05:00 郵件與檔案伺服器維護，期間無法收發信與存取共用資料夾。', reply: '收到維護通知，會提前備妥 12/6 前需要的檔案，謝謝。' },
  { id: 'O-03', from: '訂閱服務', dept: '訂閱服務', date: '2026-12-01 08:30', subject: '電子報：12 月供應鏈趨勢', body: '本期電子報資訊：\n・記憶體模組報價 11 月小幅上揚\n・年底物流旺季，海運艙位偏緊\n・企業資安法規更新整理\n（本信為訂閱電子報，請勿直接回覆）', summary: '訂閱電子報：記憶體報價、年底物流旺季與資安法規更新，僅供參考。', reply: '（訂閱電子報，不需回覆）' },
  { id: 'O-04', from: '人資部', dept: '人資部', date: '2026-11-30 16:40', subject: '教育訓練報名提醒：個資保護課程', body: '提醒同仁：年度必修「個人資料保護與資訊安全」線上課程須於 12/15 前完成，完成後系統自動登錄時數。\n尚未完成者將於 12/16 另行通知主管。', summary: '年度必修個資保護線上課程，12/15 前須完成。', reply: '收到，會於 12/15 前完成個資保護課程，謝謝提醒。' },
];

export const CLOSED_CASES: ClosedCase[] = [
  {
    id: 'X1', name: '內部系統權限更新', steps: ['需求確認', '方案確認', '執行', '驗收', '結案'], closedAt: '2026-11-20',
    summary: '年度帳號權限盤點與更新已完成驗收，專案正式結案。', outcome: '盤點 42 個系統帳號，移除離職人員帳號 6 個、調整權限 11 個；稽核報告已歸檔。',
    dept: ['資訊部', '人資部', '稽核室'],
    record: [['結案日期', '2026/11/20'], ['專案負責人', '資訊部／林冠宇'], ['驗收結果', '42 個帳號盤點完成，6 個停用、11 個調整'], ['驗收簽核', '稽核室／黃怡君 11/19 簽核'], ['歸檔文件', '權限盤點清單、稽核報告']],
    mails: [
      { id: 'X1-03', from: '林冠宇', dept: '資訊部', date: '2026-11-20 10:05', subject: '內部系統權限更新（示意）結案通知', body: '各位好：\n權限更新已完成驗收，稽核室已於 11/19 簽核，本專案正式結案。\n盤點清單與稽核報告已上傳至共用資料夾。', summary: '權限更新已完成驗收並經稽核簽核，專案正式結案。', reply: '收到結案通知，謝謝資訊部協助。' },
      { id: 'X1-02', from: '黃怡君', dept: '稽核室', date: '2026-11-19 15:30', subject: '權限盤點驗收確認', body: '已核對盤點清單：離職帳號 6 個已停用、權限調整 11 個均有主管簽核紀錄，驗收通過。', summary: '稽核室確認離職帳號停用與權限調整皆有簽核紀錄，驗收通過。', reply: '謝謝稽核室確認。' },
      { id: 'X1-01', from: '林冠宇', dept: '資訊部', date: '2026-11-03 09:20', subject: '年度權限盤點啟動', body: '請各部門於 11/10 前回覆所屬人員的系統權限清單，資訊部將彙整後進行調整。', summary: '資訊部啟動年度權限盤點，各部門 11/10 前回覆清單。', reply: '採購部門清單將於 11/10 前回覆。' },
    ],
  },
  {
    id: 'X2', name: 'PO-260903-02 濾芯第三季訂單', steps: ['下單', '交期確認', '分批交貨', '驗收入庫', '結案'], closedAt: '2026-10-28',
    summary: '第三季濾芯 800 件分兩批交貨，已全數驗收入庫並完成付款。', outcome: '兩批各 400 件於 10/14、10/24 到貨桃園一倉，抽驗合格；發票已入帳，訂單關閉。',
    dept: ['採購部門', '倉庫', '財務部門', '供應商'],
    record: [['結案日期', '2026/10/28'], ['訂單', 'PO-260903-02・800 件・未稅 NT$184,000'], ['交貨', '10/14 400 件、10/24 400 件（桃園一倉）'], ['驗收', '倉庫／謝佳穎抽驗合格'], ['付款', '財務 10/27 完成入帳']],
    mails: [
      { id: 'X2-03', from: '張佩婷', dept: '財務部門', date: '2026-10-27 17:10', subject: 'PO-260903-02 發票入帳完成', body: '供應商發票已核對訂單金額與驗收單，款項已入帳，本訂單可關閉。', summary: '發票與驗收單核對一致，款項入帳，訂單可關閉。', reply: '收到，採購端將關閉 PO-260903-02。' },
      { id: 'X2-02', from: '謝佳穎', dept: '倉庫', date: '2026-10-24 13:45', subject: '第 2 批濾芯驗收入庫', body: '第 2 批 400 件已到貨桃園一倉，抽驗 20 件全數合格，已完成入庫。', summary: '第 2 批 400 件抽驗合格並入庫，全數交貨完成。', reply: '謝謝倉庫協助驗收。' },
      { id: 'X2-01', from: '何文珊', dept: '供應商', date: '2026-09-05 11:00', subject: 'PO-260903-02 交期確認', body: '已收到訂單，第 1 批 10/14、第 2 批 10/24 交貨至桃園一倉，各 400 件。', summary: '供應商確認兩批交期與倉別。', reply: '收到交期確認，謝謝。' },
    ],
  },
  {
    id: 'X3', name: '辦公室事務機租約續約', steps: ['需求確認', '比價', '簽約', '交機', '結案'], closedAt: '2026-11-12',
    summary: '事務機租約比較三家報價後續約兩年，新機已交機並完成設定。', outcome: '續約兩年、月租 NT$3,200（較原約降 8%），含保養與碳粉；舊機已回收。',
    dept: ['總務', '採購部門', '資訊部'],
    record: [['結案日期', '2026/11/12'], ['合約', '兩年期・月租 NT$3,200（含保養、碳粉）'], ['比價', '三家報價，選最低且含到府保養者'], ['交機', '11/10 交機，資訊部完成網路列印設定'], ['歸檔文件', '比價表、租賃合約']],
    mails: [
      { id: 'X3-02', from: '總務', dept: '總務', date: '2026-11-12 09:40', subject: '事務機交機完成', body: '新事務機已於 11/10 交機，資訊部已完成網路列印設定，舊機由廠商回收。本案結案。', summary: '新機交機與設定完成、舊機回收，本案結案。', reply: '收到，謝謝總務與資訊部。' },
      { id: 'X3-01', from: '採購部門', dept: '採購部門', date: '2026-10-21 14:20', subject: '事務機租約比價結果', body: '三家報價比較後，建議續約現行廠商兩年，月租 NT$3,200，較原約降 8%，含保養與碳粉。', summary: '比價後建議續約兩年、月租降 8%。', reply: '同意比價結果，請安排簽約。' },
    ],
  },
];

const PROJECT_COLOR: Record<CaseId, string> = { A: '#6E9DD9', B: '#B18BD3', D: '#38A99D' };

function DraftBox({ to, text }: { to: string; text: string }) {
  const { notify } = useStore();
  const [saved, setSaved] = useState(false);
  return (
    <div className="xw-detail">
      <b>回覆草稿</b><p>對象：{to}</p>
      <textarea defaultValue={text} key={text} data-testid="xw-draft" />
      {saved ? <span className="xw-ok">✓ 已儲存示意草稿（未寄送）</span>
        : <button className="btn primary" onClick={() => { setSaved(true); notify({ tone: 'ok', title: '已儲存示意草稿', body: '示範環境：不會寄出。' }); }} data-testid="xw-save">儲存草稿</button>}
    </div>
  );
}

/** 深色 AI 工作區（其他／已結案共用外框） */
function Workspace({ left, tabs, tab, setTab, children, query, setQuery }: {
  left: React.ReactNode; tabs: string[]; tab: number; setTab: (i: number) => void; children: React.ReactNode; query: string; setQuery: (q: string) => void;
}) {
  const [q, setQ] = useState(query);
  return (
    <section className="xw" data-testid="xw-ai">
      <div className="xw-top">
        <h2>✧ AI WORKSPACE</h2>
        <form className="xw-search" onSubmit={(e) => { e.preventDefault(); setQuery(q.trim()); }}>
          <b>AI 智能搜索</b>
          <input value={q} onChange={(e) => { setQ(e.target.value); if (!e.target.value) setQuery(''); }} placeholder="搜尋專案、郵件或商務條件…" data-testid="xw-search" />
          <button aria-label="搜尋">↗</button>
        </form>
      </div>
      <div className="xw-body">
        <div className="xw-left">{left}</div>
        <div className="xw-right">
          <div className="xw-tabs">{tabs.map((t, i) => <button key={t} className={tab === i ? 'on' : ''} onClick={() => setTab(i)} data-testid={`xw-tab-${i}`}>{t}</button>)}</div>
          <div className="xw-instant">{children}</div>
        </div>
      </div>
    </section>
  );
}

function MailList({ title, chips, mails, sel, onSel, tagOf, colorOf, query }: {
  title: string; chips: string[]; mails: XMail[]; sel: string; onSel: (id: string) => void; tagOf: (m: XMail) => string; colorOf: (m: XMail) => string; query: string;
}) {
  return (
    <section className="xw-panel" data-testid="xw-list">
      <h2>{title}</h2>
      <div className="xw-chips">{chips.map((c) => <span key={c}>{c}</span>)}{query && <span>搜尋「{query}」・{mails.length} 筆</span>}</div>
      <div className="xw-sep" />
      {mails.length === 0 && <p className="muted">沒有符合的郵件。</p>}
      {mails.map((m) => (
        <button key={m.id} className={`xw-mail ${sel === m.id ? 'on' : ''}`} style={{ '--pc': colorOf(m) } as React.CSSProperties} onClick={() => onSel(m.id)} data-testid={`xw-mail-${m.id}`}>
          <span className="small muted">{m.dept}・{m.date.slice(5, 10)}</span>
          <strong>{m.subject}</strong>
          <span className="xw-tag"><i />{tagOf(m)}</span>
        </button>
      ))}
    </section>
  );
}

function MailBody({ m }: { m?: XMail }) {
  if (!m) return <section className="xw-panel" />;
  return (
    <section className="xw-panel" data-testid="xw-body">
      <h2>{m.subject}</h2>
      <div className="small muted">{m.from}（{m.dept}）・{m.date}・示意郵件</div>
      <div className="xw-sep" />
      <p className="xw-text">{m.body}</p>
    </section>
  );
}

const match = (q: string, m: XMail, extra = '') => !q || (m.subject + m.body + m.from + m.dept + extra).toLowerCase().includes(q.toLowerCase());

// ---------------- 其他（非專案郵件） ----------------
export function OtherPage() {
  const { openCase } = useNav();
  const { notify } = useStore();
  const [sel, setSel] = useState(OTHER_MAILS[0].id);
  const [tab, setTab] = useState(0);
  const [query, setQuery] = useState('');
  const m = OTHER_MAILS.find((x) => x.id === sel) ?? OTHER_MAILS[0];
  const list = OTHER_MAILS.filter((x) => match(query, x));
  const pick = (id: string) => { setSel(id); };
  return (
    <div className="xpage" data-testid="other-page" style={{ '--pc': OTHER_COLOR } as React.CSSProperties}>
      <Workspace query={query} setQuery={setQuery} tab={tab} setTab={setTab} tabs={['郵件摘要', '快速回覆', '歸入專案']}
        left={<>
          <div className="xw-ctx"><strong><i className="xw-dot" />其他</strong><span className="xw-status muted">● 非專案郵件</span></div>
          <p className="xw-note">非專案郵件・不顯示專案進度軸</p>
          <p className="xw-note">共 {OTHER_MAILS.length} 封：{[...new Set(OTHER_MAILS.map((x) => x.dept))].join('、')}</p>
        </>}>
        {tab === 0 && <>
          <h3>{m.subject}</h3>
          <p>{m.summary}</p>
          <div className="xw-actions"><button className="btn primary" onClick={() => setTab(1)} data-testid="xw-quick">快速回覆 ↗</button></div>
        </>}
        {tab === 1 && <>
          <h3>一般郵件回覆</h3>
          <p>依目前選取郵件準備回覆草稿；所有寄送皆由人工確認。</p>
          <DraftBox to={m.from} text={m.reply} />
        </>}
        {tab === 2 && <>
          <h3>郵件分類</h3>
          <p>可將「{m.subject}」歸入既有專案，不預設建立追蹤（示意，不更動資料）。</p>
          <div className="xw-actions">
            {(['A', 'B', 'D'] as CaseId[]).map((c) => (
              <button key={c} className="btn" style={{ borderLeft: `3px solid ${PROJECT_COLOR[c]}` }} onClick={() => notify({ tone: 'info', title: `已標記「${m.subject}」歸入 ${c === 'D' ? 'C' : c}｜${CASES[c].short}`, body: '示意操作，不更動資料。' })} data-testid={`xw-classify-${c}`}>{c === 'D' ? 'C' : c}｜{CASES[c].short}</button>
            ))}
            <button className="btn ghost" onClick={() => openCase('A')}>前往專案工作區 →</button>
          </div>
        </>}
      </Workspace>
      <div className="xw-cols">
        <MailList title="其他郵件" chips={[`全部 ${OTHER_MAILS.length}`, '非專案郵件']} mails={list} sel={m.id} onSel={pick} query={query} tagOf={() => '其他'} colorOf={() => OTHER_COLOR} />
        <MailBody m={m} />
      </div>
    </div>
  );
}

// ---------------- 已結案 ----------------
export function ClosedPage() {
  const { nav, setNav } = useNav();
  const caseId = CLOSED_CASES.some((x) => x.id === nav.closedId) ? nav.closedId! : CLOSED_CASES[0].id;
  const k = CLOSED_CASES.find((x) => x.id === caseId)!;
  const [sel, setSel] = useState(k.mails[0].id);
  const [tab, setTab] = useState(0);
  const [query, setQuery] = useState('');
  const all = useMemo(() => CLOSED_CASES.flatMap((c) => c.mails.map((m) => ({ c, m }))), []);
  const m = k.mails.find((x) => x.id === sel) ?? k.mails[0];
  const list = all.filter(({ c, m: x }) => match(query, x, c.name));
  const pick = (id: string) => {
    const hit = all.find((x) => x.m.id === id)!;
    if (hit.c.id !== caseId) setNav((n) => ({ ...n, closedId: hit.c.id }));
    setSel(id);
  };
  const selectCase = (id: string) => { const c = CLOSED_CASES.find((x) => x.id === id)!; setNav((n) => ({ ...n, closedId: id })); setSel(c.mails[0].id); };
  return (
    <div className="xpage" data-testid="closed-page" style={{ '--pc': CLOSED_COLOR } as React.CSSProperties}>
      <Workspace query={query} setQuery={setQuery} tab={tab} setTab={setTab} tabs={['結案摘要', '歷史往來', '結案紀錄']}
        left={<>
          <div className="xw-ctx"><strong><i className="xw-dot" />{k.name}</strong><span className="xw-status muted">● 已結案・{k.closedAt.slice(5).replace('-', '/')}</span></div>
          <div className="xw-steps">{k.steps.map((s) => <div key={s} className="xw-step"><span>✓</span>{s}</div>)}</div>
          <div className="xw-blocker">
            <div className="xw-kicker"><i />結案狀態</div>
            <div className="xw-stage">✓ 已完成全部階段</div>
            <div className="xw-desc">此專案已結案，可查看歷史紀錄。</div>
          </div>
          <div className="xw-cases">{CLOSED_CASES.map((c) => <button key={c.id} className={c.id === caseId ? 'on' : ''} onClick={() => selectCase(c.id)} data-testid={`xw-case-${c.id}`}>{c.name}</button>)}</div>
        </>}>
        {tab === 0 && <>
          <h3>結案摘要</h3>
          <p>{k.summary}</p>
          <p className="xw-sub">{k.outcome}</p>
          <div className="xw-actions"><button className="btn primary" onClick={() => setTab(2)} data-testid="xw-record">查看結案紀錄 ↗</button></div>
        </>}
        {tab === 1 && <>
          <h3>歷史往來・{k.mails.length} 封</h3>
          <div className="xw-history">{k.mails.map((x) => <button key={x.id} className={x.id === m.id ? 'on' : ''} onClick={() => setSel(x.id)}><span>{x.date.slice(5, 10)}・{x.dept}</span>{x.subject}</button>)}</div>
        </>}
        {tab === 2 && <>
          <h3>結案紀錄</h3>
          <table className="xw-table"><tbody>{k.record.map(([a, b]) => <tr key={a}><th>{a}</th><td>{b}</td></tr>)}</tbody></table>
          <p className="xw-sub">協作：{k.dept.join('／')}・歷史紀錄保留，不再建立待辦。</p>
        </>}
      </Workspace>
      <div className="xw-cols">
        <MailList title="已結案紀錄" chips={[`全部 ${all.length}`, `已結案 ${CLOSED_CASES.length} 案`]} mails={list.map((x) => x.m)} sel={m.id} onSel={pick} query={query}
          tagOf={(x) => all.find((y) => y.m.id === x.id)!.c.name} colorOf={() => CLOSED_COLOR} />
        <MailBody m={m} />
      </div>
    </div>
  );
}
