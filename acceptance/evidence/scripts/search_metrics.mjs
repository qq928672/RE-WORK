// 依 search_ground_truth.json（執行前建立）計算搜尋指標；跟進事項不是原始信件或附件，不計為命中來源，但其專案別計入跨專案干擾。
import fs from 'node:fs';
const gt = JSON.parse(fs.readFileSync('acceptance/evidence/search_ground_truth.json', 'utf8'));
const res = JSON.parse(fs.readFileSync('acceptance/evidence/search_results.json', 'utf8'));
const all = [...gt.fixed.map((x) => ({ ...x, set: '固定題' })), ...gt.adhoc.map((x) => ({ ...x, set: '臨場題' }))];
const PROJ_OF_PREFIX = { HR: '人資', SG: 'SaaS', EC: '電商' };
const projOfHit = (h) => {
  if (h.id) return PROJ_OF_PREFIX[h.id.slice(0, 2)] ?? '舊案例';
  if (h.case) return '舊案例';
  if (/人資/.test(h.kind)) return '人資'; if (/SaaS/.test(h.kind)) return 'SaaS'; if (/電商/.test(h.kind)) return '電商';
  return '不明';
};
const projOfQ = (t) => (t.project ? t.project : t.relevant.length ? PROJ_OF_PREFIX[t.relevant[0].slice(0, 2)] : /人資/.test(t.q) ? '人資' : '不明');

function evaluate(rows, label) {
  const out = rows.map((r) => {
    const t = all.find((x) => x.q === r.q);
    const ids = r.top5.map((h) => h.id ?? null);
    const rel = new Set(t.relevant);
    const idx = ids.findIndex((id) => id && rel.has(id));
    const rank = idx >= 0 ? idx + 1 : null;
    const found = new Set(ids.filter((id) => id && rel.has(id)));
    const qp = projOfQ(t);
    const crossHits = r.top5.filter((h) => projOfHit(h) !== qp).map((h) => h.id ?? h.kind);
    return { q: t.q, set: t.set, type: t.type ?? `${t.project}臨場`, relevant: t.relevant, top5: r.top5.map((h) => h.id ?? `（跟進事項：${h.kind}）`), rank, hit1: rank === 1, hit3: !!rank && rank <= 3,
      recall5: rel.size ? found.size / rel.size : null, multiOk: t.multiSource ? [...rel].filter((x) => x !== 'HR-04').every((x) => found.has(x)) : null,
      attachmentOnly: !!t.attachmentOnly, crossLang: !!t.crossLang, negative: t.negative ?? null, crossHits, ms: r.ms, status: r.status ?? null, empty: r.empty ?? null };
  });
  const answerable = out.filter((x) => x.set === '固定題' && !x.negative);
  const pct = (a, b) => `${a}/${b}（${b ? ((a / b) * 100).toFixed(1) : '0'}%）`;
  const m = {
    label,
    hit1: pct(answerable.filter((x) => x.hit1).length, answerable.length),
    hit3: pct(answerable.filter((x) => x.hit3).length, answerable.length),
    recall5: `${((answerable.reduce((s, x) => s + x.recall5, 0) / answerable.length) * 100).toFixed(1)}%`,
    attachment: pct(out.filter((x) => x.set === '固定題' && x.attachmentOnly && x.hit3).length, out.filter((x) => x.set === '固定題' && x.attachmentOnly).length),
    crossLang: pct(out.filter((x) => x.set === '固定題' && x.crossLang && x.hit3).length, out.filter((x) => x.set === '固定題' && x.crossLang).length),
    multiSource: pct(out.filter((x) => x.multiOk === true).length, out.filter((x) => x.multiOk !== null).length),
    adhocHit3: pct(out.filter((x) => x.set === '臨場題' && x.hit3).length, out.filter((x) => x.set === '臨場題').length),
    crossProjectRefs: out.reduce((s, x) => s + x.crossHits.length, 0),
    crossProjectQueries: out.filter((x) => x.crossHits.length).length,
    msAvg: Math.round(out.reduce((s, x) => s + x.ms, 0) / out.length), msMax: Math.max(...out.map((x) => x.ms)),
  };
  return { rows: out, metrics: m };
}
const local = evaluate(res.localRows, '本機介面搜尋（目前版本實際路徑）');
const api = evaluate(res.apiRows, '線上 API 向量搜尋（部署中的 D1／Vectorize）');
fs.writeFileSync('acceptance/evidence/search_metrics.json', JSON.stringify({ local, api, caseProbe: res.caseProbe.map((p) => ({ case: p.case, status: p.status, error: p.body.error })) }, null, 2), 'utf8');
for (const e of [local, api]) {
  console.log('\n==', e.metrics.label, JSON.stringify(e.metrics));
  for (const r of e.rows) console.log(`${r.set}｜${r.q}｜排名 ${r.rank ?? '—'}｜R@5 ${r.recall5 ?? '—'}｜跨專案 ${r.crossHits.join(',') || '0'}｜${r.ms}ms`);
}
console.log(res.caseProbe.map((p) => `${p.case}:${p.status} ${p.body.error ?? ''}`).join(' / '));
