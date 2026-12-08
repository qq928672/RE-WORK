// Phase 3 後：以同一份正解（search_ground_truth.json，未修改）量測線上向量搜尋；不帶 case 篩選（線上 Worker 尚未部署新案件代碼時亦可執行）
// 用法：node acceptance/evidence/phase3/api_search_eval.mjs [API] [輸出檔名]
import fs from 'node:fs';
const API = process.argv[2] ?? 'https://rework-demo.qq928076.workers.dev';
const OUT = process.argv[3] ?? 'acceptance/evidence/phase3/api_search_after_reindex.json';
const gt = JSON.parse(fs.readFileSync('acceptance/evidence/search_ground_truth.json', 'utf8'));
const all = [...gt.fixed.map((x) => ({ ...x, set: '固定題' })), ...gt.adhoc.map((x) => ({ ...x, set: '臨場題' }))];
const P = { HR: '人資', SG: 'SaaS', EC: '電商' };
const projQ = (t) => t.project ?? (t.relevant.length ? P[t.relevant[0].slice(0, 2)] : /人資/.test(t.q) ? '人資' : '不明');
const rows = [];
for (const t of all) {
  const t0 = Date.now();
  const r = await fetch(`${API}/api/search?q=${encodeURIComponent(t.q)}&k=5`);
  const body = await r.json();
  const ms = Date.now() - t0;
  const ids = (body.hits ?? []).map((h) => h.mailId);
  const rel = new Set(t.relevant);
  const idx = ids.findIndex((id) => rel.has(id));
  const found = new Set(ids.filter((id) => rel.has(id)));
  const qp = projQ(t);
  rows.push({ q: t.q, set: t.set, type: t.type ?? `${t.project}臨場`, relevant: t.relevant, top5: (body.hits ?? []).map((h) => `${h.mailId}${h.kind === 'att' ? '・' + (h.cell ?? h.field) : ''}（${h.score}）`),
    rank: idx >= 0 ? idx + 1 : null, recall5: rel.size ? found.size / rel.size : null, multiOk: t.multiSource ? [...rel].filter((x) => x !== 'HR-04').every((x) => found.has(x)) : null,
    attachmentOnly: !!t.attachmentOnly, crossLang: !!t.crossLang, negative: t.negative ?? null,
    cross: (body.hits ?? []).filter((h) => P[h.mailId.slice(0, 2)] !== qp).map((h) => h.mailId), ms, serverMs: body.timing?.total ?? null, status: r.status });
  console.log(`${t.set}｜${t.q}｜排名 ${rows.at(-1).rank ?? '—'}｜${ids.join(',')}｜${ms}ms`);
}
const ans = rows.filter((x) => x.set === '固定題' && !x.negative);
const pct = (a, b) => `${a}/${b}（${((a / b) * 100).toFixed(1)}%）`;
const f = rows.filter((x) => x.set === '固定題');
const metrics = {
  hit1: pct(ans.filter((x) => x.rank === 1).length, ans.length), hit3: pct(ans.filter((x) => x.rank && x.rank <= 3).length, ans.length),
  recall5: `${((ans.reduce((s, x) => s + x.recall5, 0) / ans.length) * 100).toFixed(1)}%`,
  attachment: pct(f.filter((x) => x.attachmentOnly && x.rank && x.rank <= 3).length, f.filter((x) => x.attachmentOnly).length),
  crossLang: pct(f.filter((x) => x.crossLang && x.rank && x.rank <= 3).length, f.filter((x) => x.crossLang).length),
  multiSource: pct(rows.filter((x) => x.multiOk === true).length, rows.filter((x) => x.multiOk !== null).length),
  adhocHit3: pct(rows.filter((x) => x.set === '臨場題' && x.rank && x.rank <= 3).length, rows.filter((x) => x.set === '臨場題').length),
  crossProjectRefs: rows.reduce((s, x) => s + x.cross.length, 0), crossProjectQueries: rows.filter((x) => x.cross.length).length,
  msAvg: Math.round(rows.reduce((s, x) => s + x.ms, 0) / rows.length), msMax: Math.max(...rows.map((x) => x.ms)),
};
console.log(JSON.stringify(metrics));
fs.writeFileSync(OUT, JSON.stringify({ at: new Date().toISOString(), api: API, caseFilter: '未帶', metrics, rows }, null, 2), 'utf8');
