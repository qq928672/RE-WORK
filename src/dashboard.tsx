// 工作總覽（V15 新版）：郵件概況、待辦與協作、專案狀態、緊急處理、專案進度。
// 所有數字皆由目前情境狀態與信件資料（開站時由 Cloudflare D1 載入，失敗時為本機備援）計算，不使用示意數值。
import { useState } from 'react';
import { CASE_ORDER, CASES, mailsOf } from './data';
import { useStore, type AState, type BState, type DState } from './store';
import type { CaseId, FollowItem } from './types';
import { useNav } from './ui';
import { aFollow } from './caseA';
import { useGuide } from './Workspace';
import { bFollow } from './caseB';
import { dFollow } from './caseD';
import { dueKey, TODAY } from './insights';
import { CLOSED_CASES } from './archive';

const IDS: CaseId[] = CASE_ORDER;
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

/** 專案進度軸沿用各案「情境進度」的步驟，另給短名稱 */
const SHORTS: Record<CaseId, string[]> = {
  B: ['客戶詢問', '版本比對', '追溯來源', '回覆草稿', '寄送前檢查', '模擬寄送', '客戶回信'],
  D: ['英文原信', '中文翻譯', '六部門詢問', '部門回信', '英文回覆', '寄送前檢查', '模擬寄送', '客戶回信'],
  A: ['客戶追問', '承諾比對', '原承諾來源', '回覆草稿', '寄送前檢查', '模擬寄送', '客戶回信'],
};

function stateOf(c: CaseId, A: AState, B: BState, D: DState): Pick<Proj, 'steps' | 'stage' | 'owner' | 'block' | 'headline' | 'risk'> {
  const steps = SHORTS[c];
  if (c === 'B') {
    const risk = '薪資匯出不在本期；進度與測試時間尚未確認，不可自行補造';
    if (B.simReply) return { steps, stage: 0, owner: 'mine', block: '客戶預計 12/9 前提供資料；測試時程待我方確認', headline: '客戶已確認本期範圍與規格 v2.0 一致', risk };
    if (B.sent.length) return { steps, stage: 0, owner: 'others', block: '等待客戶提供資料準備清單', headline: '已回覆客戶本期功能與需準備資料', risk };
    return { steps, stage: 0, owner: 'mine', block: B.draft.created ? '回覆草稿待檢查與寄出' : '客戶詢問本期功能、進度與需準備的資料', headline: 'HR-08 客戶詢問開發進度（規格以 v2.0 為準）', risk };
  }
  if (c === 'D') {
    const risk = '客戶要求 20% 不是核准結果；SSO 與資料保存條款不可承諾';
    if (D.simReply) return { steps, stage: 0, owner: 'mine', block: '客戶等待資料保存條款的法務審查結果', headline: '客戶已了解 10% 折扣', risk };
    if (D.sent.length) return { steps, stage: 0, owner: 'others', block: '等待客戶管理層評選', headline: '英文商務提案已模擬寄出', risk };
    // 部門回信收齊前，球在六個部門手上：待他方處理（藍燈）
    if (!D.repliesIn && !D.draft.created) return { steps, stage: 0, owner: 'others', block: '等待六部門確認最終提案內容（財務、產品、法務、資安、研發、客服）', headline: 'SG-08 Meridian Logistics 要求最終商務提案', risk };
    return { steps, stage: 0, owner: 'mine', block: D.draft.created ? '英文回覆待檢查與寄出' : '六部門皆已回覆，待產生英文回覆', headline: 'SG-08 Meridian Logistics 要求最終商務提案', risk };
  }
  const risk = '原 18:00 修復承諾已無法達成；修復日期與補償不可承諾';
  if (A.simReply) return { steps, stage: 0, owner: 'mine', block: '12/3 10:00 前更新進度；根因修復與補償審查進行中', headline: '客戶同意人工同步暫時方案', risk };
  if (A.sent.length) return { steps, stage: 0, owner: 'others', block: '等待客戶回覆；12/3 10:00 前更新進度', headline: '已回覆客戶並提供暫時方案', risk };
  return { steps, stage: 0, owner: 'mine', block: A.draft.created ? '回覆草稿待檢查與寄出' : '客戶追問未如期修復、恢復時間與補償', headline: 'EC-07 品悅生活電商追問修復進度與補償', risk };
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
      Object.assign(s, { stage: first < 0 ? g.length : first });
      const follow = follows[c];
      const open = follow.filter(isOpen);
      const urgent = open.filter((f) => { const k = dueKey(f.due).k; return f.priority === 'P1' && k !== null && k <= TODAY; });
      const mails = mailsOf(c, extra[c]);
      const groups = [...new Set(mails.map((m) => m.group))];
      const owner: Owner = open.length === 0 ? 'closed' : s.owner;
      return { c, ...s, done: g.map((x) => x.done), full: g.map((x) => x.label), owner, status: STATUS_LABEL[owner], label: CASES[c].short, name: CASES[c].title, follow, open, urgent, mails: mails.length, groups };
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
  const go = (p: Proj) => openCase(p.c, { kind: 'mail', id: CASES[p.c].entry });

  return (
    <div className="dash" data-testid="overview">
      <div className="dash-head">
        <div><h1>工作總覽</h1></div>
      </div>

      <div className="dash-metrics">
        <section className="dash-card" data-testid="dash-mail">
          <h3>郵件概況</h3>
          <div className="dash-flex">
            <Ring n={totalMail} label="所有信件" parts={projects.map((p) => ({ v: p.mails, color: PROJECT_COLOR[p.c] }))} />
            <div className="dash-legend">
              {projects.map((p) => <span key={p.c}><i style={{ background: PROJECT_COLOR[p.c] }} />{p.name} {p.mails} 封</span>)}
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
        <div className="dash-sec"><h2 className="dash-red">緊急處理</h2></div>
        {urgent.map((p) => (
          <section key={p.c} className="dash-card dash-urgent" data-testid={`dash-urgent-${p.c}`}>
            <div style={{ flex: 1 }}>
              <h3 className="dash-urgent-t">{p.label}｜{p.headline}</h3>
              <span className="small muted">{p.block}・{p.urgent.map((f) => `${f.title}（${f.due.replace(/（.*?）/, '')}）`).join('、')}</span>
            </div>
            <button className="btn primary" onClick={() => openCase(p.c, { kind: 'mail', id: CASES[p.c].entry }, '跟進')}>立即處理 →</button>
          </section>
        ))}
      </>}

      <div className="dash-sec"><h2>專案進度</h2></div>
      <div className="dash-filters">
        {([['all', '全部'], ['mine', '待我方處理'], ['others', '待他方處理'], ['urgent', '緊急']] as const).map(([k, t]) => (
          <button key={k} className={`btn ${filter === k ? 'on' : ''}`} onClick={() => setFilter(k)} data-testid={`dash-filter-${k}`}>{k !== 'all' && <i className="fdot" style={{ background: CAT_COLOR[k].c }} />}{t}</button>
        ))}
      </div>
      {rows.map((p) => (
        <article key={p.c} className="dash-card dash-proj" style={{ '--pc': PROJECT_COLOR[p.c], '--n': p.steps.length, '--cat': CAT_COLOR[catOf(p)].c, '--cat-t': CAT_COLOR[catOf(p)].t } as React.CSSProperties} data-testid={`dash-proj-${p.c}`}>
          <div>
            <div className="small muted">{CASES[p.c].type}・{CASES[p.c].stage}・{p.mails} 封・未結 {p.open.length} 項</div>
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
          {closed.map((p) => <p key={p.c}>{p.name}　<span className="muted small">跟進事項皆已完成</span> <button className="btn" onClick={() => go(p)} data-testid={`go-${p.c}`}>查看歷史紀錄 →</button></p>)}
          {CLOSED_CASES.map((k) => <p key={k.id}>{k.name}　<span className="muted small">{k.closedAt.slice(5).replace('-', '/')} 結案・{k.summary}</span> <button className="btn" onClick={() => openClosed(k.id)} data-testid={`dash-closed-${k.id}`}>查看歷史紀錄 →</button></p>)}
        </details>
      )}
    </div>
  );
}
