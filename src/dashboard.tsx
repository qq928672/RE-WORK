// 工作總覽（V15 新版）：郵件概況、待辦與協作、專案狀態、緊急處理、專案進度。
// 所有數字皆由目前情境狀態與信件資料（開站時由 Cloudflare D1 載入，失敗時為本機備援）計算，不使用示意數值。
import { useState } from 'react';
import { CASES, mailsOf } from './data';
import { useStore, type AState, type BState, type DState } from './store';
import type { CaseId, FollowItem } from './types';
import { useNav } from './ui';
import { aFollow, aGuideView, PLAN_LABEL } from './caseA';
import { useGuide } from './Workspace';
import { bFollow } from './caseB';
import { dFollow } from './caseD';
import { dueKey, TODAY } from './insights';
import { dataSource } from './remote';
import { CLOSED_CASES } from './archive';

const IDS: CaseId[] = ['A', 'B', 'D'];
export const PROJECT_COLOR: Record<CaseId, string> = { A: '#6E9DD9', B: '#B18BD3', D: '#38A99D' };
export const isOpen = (f: FollowItem) => !['已確認', '已完成', '有效'].includes(f.status);

export type Owner = 'mine' | 'others' | 'closed';
export interface Proj {
  c: CaseId; label: string; name: string; steps: string[]; stage: number; done: boolean[]; full: string[]; owner: Owner; status: string; block: string;
  headline: string; risk: string; follow: FollowItem[]; open: FollowItem[]; urgent: FollowItem[]; mails: number; groups: string[];
}

/** 依各案目前狀態推得專案階段、責任方與卡關點 */

/** 分類色：與篩選按鈕「待我方處理／待他方處理／緊急」一致；緊急優先 */
export type Cat = 'mine' | 'others' | 'urgent';
export const CAT_COLOR: Record<Cat, { c: string; t: string }> = {
  urgent: { c: '#D64F3F', t: '#A8321F' },
  mine: { c: '#E09A2D', t: '#8A5A0B' },
  others: { c: '#6F8BA8', t: '#44607E' },
};

/** 專案進度軸沿用各案「情境進度」的步驟；B、C 另給短名稱（A 用 aGuideView 的 shorts） */
const SHORTS: Record<'B' | 'D', string[]> = {
  B: ['開啟 B-10', '版本比對', '附件來源', '回覆草稿', '承諾檢查', '模擬寄送', '回放 B-SIM'],
  D: ['#142 原文', '歷史脈絡', '影響試算', '7 封草稿', '部門回信', '日文草稿', '承諾檢查', '客戶回信'],
};

function stateOf(c: CaseId, A: AState, B: BState, D: DState): Pick<Proj, 'steps' | 'stage' | 'owner' | 'block' | 'headline' | 'risk'> {
  if (c === 'A') {
    const steps = ['需求確認', '報價比較', '內部審核', '正式簽回', '結案'];
    const confirmed = A.decision.status === 'confirmed';
    const plan = A.decision.plan ? PLAN_LABEL[A.decision.plan] : '';
    if (A.simFinal) return { steps, stage: 4, owner: 'mine', block: '雙方已用印，追蹤演練與上線條件', headline: `已簽回 ${plan}，雙方用印 FINAL 已回傳`, risk: '12/11 前置準備、12/18 演練與正式上線條件仍待追蹤' };
    if (A.sent.length) return { steps, stage: 3, owner: 'others', block: '等待供應商回傳雙方簽章版', headline: `簽回信已模擬寄出（${plan}）`, risk: '雙方簽章完成前不可寫成已確定導入' };
    if (confirmed) return { steps, stage: 3, owner: 'mine', block: '待產生並檢查簽回信', headline: `已確認簽回 ${plan}`, risk: '上線日期仍須通過介面測試' };
    return { steps, stage: 3, owner: 'mine', block: A.decision.status === 'draft' ? '簽回草案待確認' : '等待版本核准', headline: 'D-13 防詐模組 V3 正式報價待簽回（有效至 12/11）', risk: '上線日期仍須通過介面測試' };
  }
  if (c === 'B') {
    const steps = ['提出變更', '版本分析', '條件確認', '工單更新', '結案'];
    if (B.simSupplier) return { steps, stage: 2, owner: 'others', block: '供應商已確認第 1 批倉別，其餘條件待回覆', headline: 'B-10 回信已寄出，供應商部分確認', risk: '加急費仍超出內部上限' };
    if (B.sent.length) return { steps, stage: 2, owner: 'others', block: '等待供應商逐項書面確認', headline: 'B-10 回信已模擬寄出', risk: '加急費超出內部上限' };
    return { steps, stage: B.draftCreated ? 2 : 1, owner: 'mine', block: B.draftCreated ? '回覆草稿待檢查與寄出' : '待比對 Q2／R2 版本並回覆供應商', headline: 'B-10 PO-261125-07 能否照 Q2 更新工單', risk: '加急費超出內部上限' };
  }
  const steps = ['需求接收', '需求拆解', '部門確認', '客戶回覆', '結案'];
  const formalSent = D.sent.some((x) => x.id.startsWith('SENT-D-FORMAL'));
  if (D.customerReply) return { steps, stage: 3, owner: 'mine', block: '客戶已接受 3%，其餘事項持續追蹤', headline: '日本客戶 #142 已回覆', risk: '不可承諾未確認的交付條件' };
  if (formalSent) return { steps, stage: 3, owner: 'others', block: '等待客戶回覆', headline: '#142 正式日文回覆已模擬寄出', risk: '不可承諾未確認的交付條件' };
  if (D.repliesIn) return { steps, stage: 3, owner: 'mine', block: '部門已回覆，等待我方回覆客戶', headline: '日本客戶 #142（DDR5）待正式回覆', risk: '不可承諾未確認的交付條件' };
  if (D.draftsCreated) return { steps, stage: 2, owner: 'others', block: '等待財務／研發／採購／物流回覆', headline: '#142 已向各部門詢問', risk: '不可承諾未確認的交付條件' };
  return { steps, stage: 1, owner: 'mine', block: '待拆解客戶要求並詢問部門', headline: '日本客戶 #142：8% 折扣、規格升級、12/18 入庫', risk: '不可承諾未確認的交付條件' };
}

const STATUS_LABEL: Record<Owner, string> = { mine: '待我方處理', others: '待他方處理', closed: '已結案' };
const pad = (n: number) => String(n).padStart(2, '0');

function Ring({ parts, n, label }: { parts: { v: number; color: string }[]; n: number; label: string }) {
  const sum = parts.reduce((s, p) => s + p.v, 0) || 1;
  let acc = 0;
  const stops = parts.map((p) => { const a = (acc / sum) * 100; acc += p.v; return `${p.color} ${a}% ${(acc / sum) * 100}%`; }).join(',');
  return (
    <div className="dash-ring" style={{ background: `conic-gradient(${stops || '#e5e8df 0 100%'})` }}>
      <div className="dash-ring-in"><b>{pad(n)}</b><small>{label}</small></div>
    </div>
  );
}

/** 三個專案的狀態、進度（沿用情境進度步驟）與跟進事項；總覽與收件匣共用 */
export function useProjects(): Proj[] {
  const { A, B, D } = useStore();
  const guides: Record<CaseId, { label: string; done: boolean }[]> = { A: useGuide('A'), B: useGuide('B'), D: useGuide('D') };
  return (() => {
    const follows: Record<CaseId, FollowItem[]> = { A: aFollow(A), B: bFollow(B), D: dFollow(D) };
    const extra: Record<CaseId, typeof A.extraMails> = { A: A.extraMails, B: B.extraMails, D: D.extraMails };
    return IDS.map((c) => {
      const s = stateOf(c, A, B, D);
      const g = guides[c];
      const first = g.findIndex((x) => !x.done);
      const steps = c === 'A' ? aGuideView(A).shorts : SHORTS[c];
      Object.assign(s, { steps, stage: first < 0 ? g.length : first });
      const follow = follows[c];
      const open = follow.filter(isOpen);
      const urgent = open.filter((f) => { const k = dueKey(f.due).k; return f.priority === 'P1' && k !== null && k <= TODAY; });
      const mails = mailsOf(c, extra[c]);
      const groups = [...new Set(mails.map((m) => m.group))];
      const owner: Owner = open.length === 0 ? 'closed' : s.owner;
      return { c, ...s, done: g.map((x) => x.done), full: g.map((x) => x.label), owner, status: STATUS_LABEL[owner], label: c === 'D' ? 'C' : CASES[c].code, name: c === 'D' ? CASES[c].project + ' 日本客戶' : CASES[c].short, follow, open, urgent, mails: mails.length, groups };
    });
  })();
}

export const catOf = (p: Proj): Cat => (p.urgent.length > 0 ? 'urgent' : p.owner === 'others' ? 'others' : 'mine');

export function Dashboard() {
  const { openCase, setNav } = useNav();
  const [filter, setFilter] = useState<'all' | Owner | 'urgent'>('all');

  const projects = useProjects();

  const active = projects.filter((p) => p.owner !== 'closed');
  const closed = projects.filter((p) => p.owner === 'closed');
  const closedN = closed.length + CLOSED_CASES.length;
  const openClosed = (id: string) => setNav((n) => ({ ...n, page: 'closed', closedId: id }));
  const totalMail = projects.reduce((n, p) => n + p.mails, 0);
  const mine = active.filter((p) => p.owner === 'mine').length;
  const others = active.filter((p) => p.owner === 'others').length;
  const urgent = active.filter((p) => p.urgent.length > 0);
  const rows = active.filter((p) => filter === 'all' || (filter === 'urgent' ? p.urgent.length > 0 : p.owner === filter));
  const src = dataSource.mode === 'remote' ? `Cloudflare D1・${dataSource.count} 封` : '本機備援資料';
  const go = (p: Proj) => openCase(p.c, { kind: 'mail', id: CASES[p.c].entry });

  return (
    <div className="dash" data-testid="overview">
      <div className="dash-head">
        <div><h1>工作總覽</h1><p>掌握專案進度、處理責任與下一步行動</p></div>
        <span className="small muted" data-testid="dash-source">資料來源：{src}</span>
      </div>

      <div className="dash-metrics">
        <section className="dash-card" data-testid="dash-mail">
          <h3>郵件概況</h3>
          <div className="dash-flex">
            <Ring n={totalMail} label="所有信件" parts={projects.map((p) => ({ v: p.mails, color: PROJECT_COLOR[p.c] }))} />
            <div className="dash-legend">
              {projects.map((p) => <span key={p.c}><i style={{ background: PROJECT_COLOR[p.c] }} />{p.label}｜{p.name} {p.mails} 封</span>)}
              <button className="btn" onClick={() => setNav((n) => ({ ...n, page: 'inbox' }))} data-testid="dash-all-mail">查看所有信件 ↗</button>
            </div>
          </div>
        </section>
        <section className="dash-card" data-testid="dash-todo">
          <h3>待辦與協作</h3>
          <button className={`dash-mbtn ${filter === 'mine' ? 'on' : ''}`} onClick={() => setFilter(filter === 'mine' ? 'all' : 'mine')} data-testid="dash-mine"><b>{pad(mine)}</b><span>待我方處理<br /><small>需要我方採取行動</small></span></button>
          <button className={`dash-mbtn secondary ${filter === 'others' ? 'on' : ''}`} onClick={() => setFilter(filter === 'others' ? 'all' : 'others')} data-testid="dash-others"><b>{pad(others)}</b><span>待他方處理<br /><small>等待協作或回覆</small></span></button>
          <small className="muted">以進行中專案數統計・未結跟進事項 {projects.reduce((n, p) => n + p.open.length, 0)} 項</small>
        </section>
        <section className="dash-card" data-testid="dash-projects">
          <h3>專案狀態</h3>
          <div className="dash-flex">
            <Ring n={projects.length + CLOSED_CASES.length} label="專案總數" parts={[{ v: active.length, color: '#c5f36b' }, { v: closedN, color: '#dfe3d9' }]} />
            <div className="dash-legend">
              <span><i style={{ background: '#c5f36b' }} />進行中 {active.length}</span>
              <span><i style={{ background: '#dfe3d9' }} />已結案 {closedN}</span>
              <span className="dash-red">緊急處理 {urgent.length}（含於進行中）</span>
            </div>
          </div>
        </section>
      </div>

      {urgent.length > 0 && <>
        <div className="dash-sec"><h2 className="dash-red">緊急處理</h2><span className="small muted">{pad(urgent.length)} 項優先事項・P1 今日到期或逾期</span></div>
        {urgent.map((p) => (
          <section key={p.c} className="dash-card dash-urgent" data-testid={`dash-urgent-${p.c}`}>
            <div style={{ flex: 1 }}>
              <h3>{p.label}｜{p.headline}</h3>
              <span className="small muted">{p.block}・{p.urgent.map((f) => `${f.title}（${f.due.replace(/（.*?）/, '')}）`).join('、')}</span>
            </div>
            <button className="btn primary" onClick={() => openCase(p.c, { kind: 'mail', id: CASES[p.c].entry }, '跟進')}>立即處理 →</button>
          </section>
        ))}
      </>}

      <div className="dash-sec"><h2>專案進度</h2><span className="small muted">目前步驟以分類色標示・緊急優先</span></div>
      <div className="dash-filters">
        {([['all', '全部'], ['mine', '待我方處理'], ['others', '待他方處理'], ['urgent', '緊急']] as const).map(([k, t]) => (
          <button key={k} className={`btn ${filter === k ? 'on' : ''}`} onClick={() => setFilter(k)} data-testid={`dash-filter-${k}`}>{k !== 'all' && <i className="fdot" style={{ background: CAT_COLOR[k].c }} />}{t}</button>
        ))}
      </div>
      {rows.map((p) => (
        <article key={p.c} className="dash-card dash-proj" style={{ '--pc': PROJECT_COLOR[p.c], '--n': p.steps.length, '--cat': CAT_COLOR[catOf(p)].c, '--cat-t': CAT_COLOR[catOf(p)].t } as React.CSSProperties} data-testid={`dash-proj-${p.c}`}>
          <div>
            <div className="small muted">專案 {p.label}・{p.mails} 封・未結 {p.open.length} 項</div>
            <h3>{p.name}</h3>
            <div className="dash-status">{p.urgent.length > 0 ? `緊急・${p.status}` : p.status}</div>
            <div className="small muted dash-risk">⚠ {p.risk}</div>
          </div>
          <div className="dash-steps">
            {p.steps.map((t, j) => (
              <div key={t} title={p.full[j]} className={`ds ${p.done[j] ? 'done' : ''} ${j === p.stage ? 'current' : ''}`}><span className="ddot">{p.done[j] ? '✓' : j + 1}</span>{t}</div>
            ))}
          </div>
          <div className="dash-block">
            <small>{p.stage < p.steps.length ? `下一步・${p.full[p.stage]}` : '主線已完成'}（{p.done.filter(Boolean).length}/{p.steps.length} 步）</small>
            <b>{p.block}</b>
            <small>協作：{p.groups.slice(0, 3).join('／')}{p.groups.length > 3 ? ` 等 ${p.groups.length} 個單位` : ''}</small>
            <button className="btn primary" onClick={() => go(p)} data-testid={`go-${p.c}`}>進入專案 →</button>
          </div>
        </article>
      ))}
      {rows.length === 0 && <div className="dash-card muted">沒有符合的專案</div>}
      {closedN > 0 && (
        <details className="dash-card dash-archive">
          <summary>✓ 已結案專案（{closedN}）</summary>
          {closed.map((p) => <p key={p.c}>{p.label}｜{p.name}　<span className="muted small">跟進事項皆已完成</span> <button className="btn" onClick={() => go(p)} data-testid={`go-${p.c}`}>查看歷史紀錄 →</button></p>)}
          {CLOSED_CASES.map((k) => <p key={k.id}>{k.name}　<span className="muted small">{k.closedAt.slice(5).replace('-', '/')} 結案・{k.summary}</span> <button className="btn" onClick={() => openClosed(k.id)} data-testid={`dash-closed-${k.id}`}>查看歷史紀錄 →</button></p>)}
        </details>
      )}
    </div>
  );
}
