// 總覽用：導入前後對照（量化）與今日到期／逾期清單
import { useMemo } from 'react';
import { CASES, mailsOf } from './data';
import { useStore } from './store';
import type { CaseId, FollowItem, LogEntry } from './types';
import { aFacts, aFollow } from './caseA';
import { bFacts, bFollow } from './caseB';
import { dFacts, dFollow } from './caseD';
import { traceText } from './tools';
import { ACTORS } from './tour';
import { Badge, Prio, StatusBadge, useNav } from './ui';

const OPEN = (f: FollowItem) => !['已確認', '已完成', '有效'].includes(f.status);

/** 估算假設（畫面上同步揭露） */
const MIN = { mail: 3, att: 4, item: 3, draft: 15, decision: 1.5, review: 2 };

function blockedCount(log: LogEntry[]) {
  return log.filter((l) => l.title.includes('承諾檢查')).reduce((n, l) => n + l.changes.filter((x) => !/無警示|無衝突|可模擬寄送/.test(x)).length, 0);
}

export function useImpact() {
  const { A, B, D } = useStore();
  return useMemo(() => {
    const rows = ([
      { c: 'A' as CaseId, mails: mailsOf('A', A.extraMails).length, atts: 0, drafts: 1, follow: aFollow(A), text: A.notice.text, facts: aFacts(A), log: A.log, done: A.simQA },
      { c: 'B' as CaseId, mails: mailsOf('B', B.extraMails).length, atts: 12, drafts: 1, follow: bFollow(B), text: B.draft, facts: bFacts(), log: B.log, done: B.simSupplier },
      { c: 'D' as CaseId, mails: mailsOf('D', D.extraMails).length, atts: 0, drafts: 8, follow: dFollow(D), text: D.formal.text, facts: dFacts(D.repliesIn), log: D.log, done: D.customerReply },
    ]).map((r) => {
      const human = ACTORS[r.c].filter((a) => a === '人' || a === 'AI→人').length;
      const ai = ACTORS[r.c].filter((a) => a === 'AI' || a === 'AI→人').length;
      const manual = Math.round(r.mails * MIN.mail + r.atts * MIN.att + r.follow.length * MIN.item + r.drafts * MIN.draft);
      const assisted = Math.round(human * MIN.decision + r.drafts * MIN.review + 2);
      const traced = r.text ? traceText(r.text, r.facts).traced.length : 0;
      return { ...r, human, ai, manual, assisted, saved: Math.round((1 - assisted / manual) * 100), traced, blocked: blockedCount(r.log), openItems: r.follow.filter(OPEN).length };
    });
    return rows;
  }, [A, B, D]);
}

export function ImpactCard() {
  const rows = useImpact();
  const { openCase } = useNav();
  const max = Math.max(...rows.map((r) => r.manual));
  return (
    <section className="card impact" data-testid="impact-card">
      <div className="row between"><h3>導入成效明細｜每個情境省下什麼</h3><span className="small muted">時間為示範估算；其餘為本次操作的實際計數</span></div>
      <div className="impact-grid">
        {rows.map((r) => (
          <div key={r.c} className="impact-col" data-testid={`impact-${r.c}`}>
            <div className="impact-h"><b>{CASES[r.c].code}｜{CASES[r.c].short}</b>{r.done ? <Badge tone="ok">主線完成</Badge> : <button className="btn sm ghost" onClick={() => openCase(r.c)}>進入 →</button>}</div>
            <div className="ib-row"><span>人工處理</span><div className="ib"><i className="ib-manual" style={{ width: `${(r.manual / max) * 100}%` }} /></div><b>約 {r.manual} 分</b></div>
            <div className="ib-row"><span>系統輔助</span><div className="ib"><i className="ib-ai" style={{ width: `${(r.assisted / max) * 100}%` }} /></div><b>約 {r.assisted} 分</b></div>
            <div className="impact-save">省下約 <b>{r.saved}%</b> 整理時間</div>
            <ul className="impact-facts">
              <li><b>{r.mails + r.atts}</b> 份信件／附件由 AI 先讀完並歸組</li>
              <li><b>{r.blocked}</b> 處錯誤承諾或內部資訊在寄出前被攔下</li>
              <li><b>{r.traced}</b> 個草稿數值可點回原始檔</li>
              <li><b>{r.openItems}</b>／{r.follow.length} 項未結事項持續自動追蹤</li>
              <li>AI 處理 <b>{r.ai}</b> 步・人工只做 <b>{r.human}</b> 個決定</li>
            </ul>
          </div>
        ))}
      </div>
      <p className="small muted">估算假設：讀一封信 {MIN.mail} 分、一份附件 {MIN.att} 分、核對一項待辦 {MIN.item} 分、撰寫一封信 {MIN.draft} 分；系統輔助下每個人工決定 {MIN.decision} 分、每封草稿審稿 {MIN.review} 分，另加 2 分瀏覽。實際依企業流程而定。</p>
    </section>
  );
}

/** 總覽右上：導入成效摘要（一眼可見；明細在頁面下方） */
export function ImpactSummary() {
  const rows = useImpact();
  const { openCase } = useNav();
  const manual = rows.reduce((n, r) => n + r.manual, 0);
  const assisted = rows.reduce((n, r) => n + r.assisted, 0);
  const saved = Math.round((1 - assisted / manual) * 100);
  const blocked = rows.reduce((n, r) => n + r.blocked, 0);
  const toDetail = () => document.querySelector('[data-testid="impact-card"]')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  return (
    <section className="card impact-sum" data-testid="impact-summary">
      <div className="row between"><h3>導入成效</h3><button className="due-more small" onClick={toDetail} data-testid="impact-detail">計算明細 ↓</button></div>
      <div className="is-body">
      <div className="is-hero">
        <div><b className="is-big">{saved}%</b><span className="small muted">整理時間省下</span></div>
        <div><b className="is-mid">約 {manual} → {assisted} 分</b><span className="small muted">人工處理 → 系統輔助</span></div>
        <div><b className="is-mid">{blocked}</b><span className="small muted">處錯誤寄出前攔下</span></div>
      </div>
      <div className="is-rows">
      {rows.map((r) => (
        <button key={r.c} className="is-row" onClick={() => openCase(r.c)} data-testid={`impact-sum-${r.c}`} title="進入此專案">
          <span className="is-code">{CASES[r.c].code}</span>
          <span className="ib"><i className="ib-ai" style={{ width: `${100 - r.saved}%` }} /></span>
          <span className="small muted is-min">{r.manual}→{r.assisted} 分</span>
          <b className="is-pct">−{r.saved}%</b>
        </button>
      ))}
      </div>
      </div>
    </section>
  );
}

// ---------------- 今日到期／逾期 ----------------
const TODAY = 1203; // 示範日 12/3
function dueKey(due: string): { k: number | null; time: string } {
  const m = due.match(/(\d{1,2})\/(\d{1,2})(?:\D*?(\d{1,2}:\d{2}))?/);
  if (!m) return { k: null, time: '' };
  return { k: Number(m[1]) * 100 + Number(m[2]), time: m[3] ?? '' };
}

export function DueList() {
  const { A, B, D } = useStore();
  const { openCase, setNav } = useNav();
  const items = useMemo(() => {
    const all = ([['A', aFollow(A)], ['B', bFollow(B)], ['D', dFollow(D)]] as [CaseId, FollowItem[]][])
      .flatMap(([c, fs]) => fs.filter(OPEN).map((f) => ({ c, f, ...dueKey(f.due) })));
    const bucket = (k: number | null) => (k === null ? 3 : k < TODAY ? 0 : k === TODAY ? 1 : k <= TODAY + 3 ? 2 : 3);
    return all.map((x) => ({ ...x, b: bucket(x.k) })).sort((a, b) => a.b - b.b || (a.k ?? 9999) - (b.k ?? 9999) || a.time.localeCompare(b.time) || a.f.priority.localeCompare(b.f.priority));
  }, [A, B, D]);
  const MAXN = 5;
  const LABEL = ['已逾期', '今天到期', '3 天內', '其他／期限待確認'];
  const groups = [0, 1, 2].map((b) => ({ b, list: items.filter((x) => x.b === b) }));
  const rest = items.filter((x) => x.b === 3).length;
  return (
    <section className="card" data-testid="due-list">
      <div className="row between"><h3>今日到期／逾期</h3><span className="small muted">示範日 12/3・依期限排序</span></div>
      {groups.map(({ b, list }) => list.length > 0 && (
        <div key={b} className="due-grp">
          <div className={`due-h due-${b}`}>{LABEL[b]}・{list.length}</div>
          {list.slice(0, MAXN).map(({ c, f }) => (
            <button key={c + f.id} className="todo due-row" onClick={() => openCase(c, undefined, '跟進')} data-testid={`due-${f.id}`}>
              <Prio p={f.priority} />
              <span className="small due-t">{f.due.replace(/（.*?）/, '')}</span>
              <span className="small due-txt">{CASES[c].code}｜{f.title}<span className="muted">・{f.owner}</span></span>
              <StatusBadge s={f.status} />
            </button>
          ))}
          {list.length > MAXN && <button className="due-more small" onClick={() => setNav((n) => ({ ...n, page: 'follow' }))} data-testid={`due-more-${b}`}>還有 {list.length - MAXN} 項 →</button>}
        </div>
      ))}
      {rest > 0 && <p className="small muted">另有 {rest} 項無明確期限，請到「跟進事項」查看。</p>}
    </section>
  );
}
