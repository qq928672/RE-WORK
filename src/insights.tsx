// 總覽用：今日到期／逾期清單
import { useMemo } from 'react';
import { CASES } from './data';
import { useStore } from './store';
import type { CaseId, FollowItem } from './types';
import { aFollow } from './caseA';
import { bFollow } from './caseB';
import { dFollow } from './caseD';
import { Prio, StatusBadge, useNav } from './ui';

const OPEN = (f: FollowItem) => !['已確認', '已完成', '有效'].includes(f.status);

// ---------------- 今日到期／逾期 ----------------
export const TODAY = 1202; // 示範日 12/2（三個專案最新來信日）
export function dueKey(due: string): { k: number | null; time: string } {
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
      <div className="row between"><h3>今日到期／逾期</h3><span className="small muted">示範日 12/2・依期限排序</span></div>
      {groups.map(({ b, list }) => list.length > 0 && (
        <div key={b} className="due-grp">
          <div className={`due-h due-${b}`}>{LABEL[b]}・{list.length}</div>
          {list.slice(0, MAXN).map(({ c, f }) => (
            <button key={c + f.id} className="todo due-row" onClick={() => openCase(c, undefined, '跟進')} data-testid={`due-${f.id}`}>
              <Prio p={f.priority} />
              <span className="small due-t">{f.due.replace(/（.*?）/, '')}</span>
              <span className="small due-txt">{CASES[c].short}｜{f.title}<span className="muted">・{f.owner}</span></span>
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
