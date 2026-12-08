// 語意搜尋驗收：以既有介面（Ctrl+K 跨專案搜尋）與線上 API 實際執行題庫，記錄前五筆、排名與耗時。
// 用法：node acceptance/evidence/scripts/search_eval.mjs <本機網址> <線上 API 網址>
// 正解於執行前建立於 acceptance/evidence/search_ground_truth.json，本腳本只讀取不修改。
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const LOCAL = process.argv[2] ?? 'http://localhost:5174';
const API = process.argv[3] ?? 'https://rework-demo.qq928076.workers.dev';
const OUT = path.resolve('acceptance/evidence');
const gt = JSON.parse(fs.readFileSync(path.join(OUT, 'search_ground_truth.json'), 'utf8'));
const all = [...gt.fixed.map((x) => ({ ...x, set: '固定題' })), ...gt.adhoc.map((x) => ({ ...x, set: '臨場題' }))];
const ID_RE = /\b(?:HR|SG|EC)-(?:F\d{2}|\d{2})\b/;

// ---- 1. 本機介面（目前版本實際使用的搜尋路徑） ----
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1536, height: 900 }, locale: 'zh-TW' });
await page.goto(LOCAL);
await page.getByTestId('overview').waitFor();
const local = [];
for (const [i, t] of all.entries()) {
  await page.keyboard.press('Escape');
  await page.keyboard.press('Control+k');
  await page.getByTestId('palette-input').waitFor();
  await page.getByTestId('palette-input').fill(t.q);
  const t0 = Date.now();
  await page.getByTestId('palette-input').press('Enter');
  await page.waitForFunction(() => document.querySelector('[data-testid="palette-hit"], [data-testid="search-empty"]'), null, { timeout: 8000 }).catch(() => {});
  const ms = Date.now() - t0;
  const hits = await page.getByTestId('palette-hit').evaluateAll((els) => els.map((e) => ({
    title: e.querySelector('.sr-title')?.textContent ?? '', kind: [...e.querySelectorAll('.badge')].map((b) => b.textContent).join('／'), text: e.querySelector('.sr-text')?.textContent ?? '',
  })));
  const top5 = hits.slice(0, 5).map((h) => ({ ...h, id: (h.title.match(ID_RE) ?? [null])[0] }));
  const empty = await page.getByTestId('search-empty').count() > 0;
  const conflict = await page.getByTestId('value-conflict').count() > 0 ? await page.getByTestId('value-conflict').innerText() : null;
  if ([0, 4, 7, 10, 12, 13].includes(i)) await page.screenshot({ path: path.join(OUT, `search_local_${String(i + 1).padStart(2, '0')}.png`) });
  local.push({ q: t.q, set: t.set, ms, empty, conflict, top5 });
  console.log(`本機 ${i + 1}. ${t.q} → ${top5.map((h) => h.id ?? h.kind).join(', ') || '（無結果）'}（${ms} ms）`);
}
await browser.close();

// ---- 2. 線上 API（Cloudflare Workers AI 向量＋Vectorize＋D1） ----
const api = [];
for (const t of all) {
  const t0 = Date.now();
  let body; let status;
  try {
    const r = await fetch(`${API}/api/search?q=${encodeURIComponent(t.q)}&k=5`);
    status = r.status; body = await r.json();
  } catch (e) { status = 'ERR'; body = { error: String(e) }; }
  const ms = Date.now() - t0;
  const top5 = (body.hits ?? []).slice(0, 5).map((h) => ({ id: h.mailId, case: h.case, kind: h.kind, score: h.score, text: h.text.slice(0, 80) }));
  api.push({ q: t.q, set: t.set, status, ms, timing: body.timing ?? null, error: body.error ?? null, top5 });
  console.log(`API ${t.q} → ${status} ${top5.map((h) => `${h.case}:${h.id}`).join(', ')}（${ms} ms）`);
}
// 以新案例專案代碼篩選（前端 toCaseCode 送出的值）
const caseProbe = [];
for (const code of ['HR', 'SG', 'EC']) {
  const r = await fetch(`${API}/api/search?q=${encodeURIComponent('測試')}&case=${code}&k=3`);
  caseProbe.push({ case: code, status: r.status, body: await r.json() });
}

// ---- 3. 計分 ----
function score(rows) {
  return rows.map((r) => {
    const t = all.find((x) => x.q === r.q);
    const ids = r.top5.map((h) => h.id).filter(Boolean);
    const rel = new Set(t.relevant);
    const firstRank = ids.findIndex((id) => rel.has(id)) + 1;
    const found5 = [...new Set(ids.filter((id) => rel.has(id)))];
    const cross = ids.filter((id) => !id.startsWith(t.relevant[0]?.slice(0, 3) ?? (t.q.includes('人資') ? 'HR' : 'XX')));
    const forbidden = t.forbiddenPrefix ? ids.filter((id) => id.startsWith(t.forbiddenPrefix)) : [];
    return { ...r, relevant: t.relevant, type: t.type ?? t.project, negative: t.negative ?? null, attachmentOnly: !!t.attachmentOnly, crossLang: !!t.crossLang, multiSource: !!t.multiSource,
      firstRank: firstRank || null, hit1: firstRank === 1, hit3: firstRank >= 1 && firstRank <= 3, recall5: rel.size ? found5.length / rel.size : null, found5, otherProjectIds: cross, forbidden };
  });
}
const result = { at: new Date().toISOString(), local: LOCAL, api: API, localRows: score(local), apiRows: score(api), caseProbe };
fs.writeFileSync(path.join(OUT, 'search_results.json'), JSON.stringify(result, null, 2), 'utf8');
console.log('已寫入 acceptance/evidence/search_results.json');
