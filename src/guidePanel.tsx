// 情境進度面板（新版）：標題列＋指標｜三階段步驟膠囊｜深色焦點列（步驟點＋目前聚焦＋成果）。目前套用於 A 案。
import type { ReactNode } from 'react';
import { Fragment } from 'react';
import { motion } from 'motion/react';
import { actorCls, type Actor } from './tour';

export interface GuideStep { label: string; done: boolean; hint: string }
export interface Kpi { label: string; value?: string; unit?: string; idle?: string; tone?: 'warn' | 'good' | 'plain' }
export interface GuideView {
  title: string;
  phases: { name: string; size: number }[];
  /** 步驟膠囊上的短名稱 */
  shorts: string[];
  /** 完成後的成果（滑鼠提示用） */
  outcomes: string[];
  /** 目前步驟：AI 會做什麼／需要你做什麼 */
  detail: { ai: string; you: string }[];
  kpis: Kpi[];
  summary: { headline: string; stats: { value: string; label: string }[] };
}

const SHORT: Record<Actor, string> = { AI: 'AI 自動', 人: '人工決定', 'AI→人': 'AI 檢查・人工寄送', 模擬: '模擬回信' };
const ease = [0.2, 0.8, 0.2, 1] as const;

function Ring({ pct }: { pct: number }) {
  const r = 19, c = 2 * Math.PI * r;
  return (
    <span className="gp-ring" aria-label={`完成 ${pct}%`}>
      <svg viewBox="0 0 46 46"><circle cx="23" cy="23" r={r} className="gp-ring-bg" /><motion.circle cx="23" cy="23" r={r} className="gp-ring-fg" strokeDasharray={c} initial={false} animate={{ strokeDashoffset: c * (1 - pct / 100) }} transition={{ duration: 0.8, ease }} /></svg>
      <b>{pct}%</b>
    </span>
  );
}

const Check = () => <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 8.4l2.6 2.6L12 5.5" /></svg>;

export function GuidePanel({ view, steps, actors, cur, slim, controls, onGo, onStep, doneAction }: {
  view: GuideView; steps: GuideStep[]; actors: Actor[]; cur: number; slim: boolean; controls: ReactNode;
  onGo: () => void; onStep: (i: number) => void; doneAction: ReactNode;
}) {
  const N = steps.length;
  const doneN = steps.filter((s) => s.done).length;
  const pct = Math.round((doneN / N) * 100);
  const focus = cur >= 0 ? cur : N - 1;
  let start = 0;
  const phases = view.phases.map((p) => { const idx = Array.from({ length: p.size }, (_, k) => start + k); start += p.size; return { ...p, idx }; });
  const tipOf = (i: number) => `${steps[i].label}（${SHORT[actors[i] ?? '人']}）｜${steps[i].done ? '成果：' + view.outcomes[i] : steps[i].hint}`;

  return (
    <div className={`gp ${slim ? 'gp-slim' : ''}`} data-testid="guide" data-spot="guide">
      <div className="gp-head">
        <Ring pct={pct} />
        <div className="gp-ttl">
          <span className="gp-k">情境進度</span><span className="gp-v">{view.title}</span><small>{doneN} / {N} 步</small>
        </div>
        <div className="gp-kpis" data-spot="guide-kpis">
          {view.kpis.map((k) => (
            <motion.div key={`${k.label}:${k.value ?? ''}:${k.tone ?? ''}`} className={`gp-kpi ${k.value === undefined ? 'idle' : k.tone ?? 'plain'}`} data-testid="guide-kpi"
              initial={{ scale: 0.94, opacity: 0.6 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 380, damping: 18 }}>
              <span className="gp-kpi-k">{k.label}</span>
              <span className="gp-kpi-v">{k.value === undefined ? k.idle : <>{k.value}{k.unit && <small>{k.unit}</small>}</>}</span>
            </motion.div>
          ))}
        </div>
        <div className="gp-ctl">{controls}</div>
      </div>

      {!slim && (
        <div className="gp-phases" style={{ gridTemplateColumns: view.phases.map((p) => `${p.size}fr`).join(' auto ') }} data-spot="guide-steps">
          {phases.map((p, pi) => {
            const d = p.idx.filter((i) => steps[i]?.done).length;
            const st = d === p.size ? 'is-ok' : p.idx.includes(cur) ? 'is-on' : '';
            return (
              <Fragment key={p.name}>
                {pi > 0 && <span className="gp-sep" aria-hidden="true">›</span>}
                <div className={`gp-phase ${st}`}>
                  <div className="gp-ph-head">
                    <span className="gp-ph-name"><i>{'①②③④'[pi]}</i>{p.name}</span>
                    <span className="gp-ph-bar"><motion.i initial={false} animate={{ width: `${(d / p.size) * 100}%` }} transition={{ duration: 0.7, ease }} /></span>
                    <span className="gp-ph-n">{d === p.size ? <Check /> : `${d}/${p.size}`}</span>
                  </div>
                  <div className="gp-ph-steps" style={{ gridTemplateColumns: `repeat(${p.size}, minmax(0, 1fr))` }}>
                    {p.idx.map((i) => {
                      const s = steps[i]; const a = actors[i] ?? '人';
                      const state = s.done ? 'done' : i === cur ? 'now' : 'todo';
                      return (
                        <button key={s.label} className={`gp-step is-${state}`} onClick={() => onStep(i)} title={tipOf(i)} data-testid={`step-${i + 1}`} data-spot={`guide-step-${i + 1}`}>
                          <motion.span key={state} className="gp-n" initial={state === 'done' ? { scale: 0.4 } : false} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 420, damping: 16 }}>{s.done ? <Check /> : i + 1}</motion.span>
                          <span className="gp-s-name">{view.shorts[i] ?? s.label}</span>
                          <span className={`actor-tag gp-actor ${actorCls(a)}`} aria-label={SHORT[a]} />
                        </button>
                      );
                    })}
                  </div>
                </div>
              </Fragment>
            );
          })}
        </div>
      )}

      <div className={`gp-now ${cur < 0 ? 'gp-done' : ''}`} data-spot="guide-now">
        <motion.div key={cur < 0 ? 'done' : `now-${cur}`} className="gp-now-main" initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.35 }}>
          {cur >= 0 ? (
            <><span className="gp-pill">下一步・第 {cur + 1} 步</span><span className="gp-big">{steps[cur].label}</span><span className={`actor-tag ${actorCls(actors[cur] ?? '人')}`}>{SHORT[actors[cur] ?? '人']}</span></>
          ) : (
            <><span className="gp-pill">情境完成</span><span className="gp-big">{view.summary.headline}</span></>
          )}
        </motion.div>
        <div className="gp-dots-row" aria-label={`步驟 ${doneN}/${N}`}>
          {steps.map((s, i) => (
            <Fragment key={s.label}>
              {i > 0 && <span className={`gp-link ${steps[i - 1].done ? 'is-on' : ''}`} />}
              <button className={`gp-dot ${s.done ? 'is-done' : ''} ${i === focus ? 'is-focus' : ''}`} onClick={() => onStep(i)} title={tipOf(i)}>{i + 1}</button>
            </Fragment>
          ))}
        </div>
        {cur >= 0 ? (
          <>
            <div className="gp-focus" title={`AI：${view.detail[cur]?.ai}\n你：${view.detail[cur]?.you}`}><span className="gp-focus-k">你</span><span className="gp-focus-v">{view.detail[cur]?.you}</span></div>
            <div className="gp-now-act"><button className="gp-go" onClick={onGo} data-testid="guide-go">帶我去 →</button></div>
          </>
        ) : (
          <>
            <span className="gp-focus-pill">目前聚焦：{steps[N - 1].label}</span>
            <div className="gp-stats">{view.summary.stats.map((s) => <span key={s.label} className="gp-stat"><b>{s.value}</b>{s.label}</span>)}</div>
            <div className="gp-now-act">{doneAction}</div>
          </>
        )}
      </div>
    </div>
  );
}
