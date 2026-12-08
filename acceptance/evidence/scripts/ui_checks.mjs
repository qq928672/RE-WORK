// 補充驗收：資料持久化、AI 處理動畫標示、行動尺寸版面、摘要關鍵事實、帳號／專案隔離（本機 localStorage）
// 用法：node acceptance/evidence/scripts/ui_checks.mjs http://localhost:5174
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const BASE = process.argv[2] ?? 'http://localhost:5174';
const OUT = path.resolve('acceptance/evidence');
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1536, height: 900 }, locale: 'zh-TW' });
const page = await ctx.newPage();
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(String(e)));
const T = (id) => page.getByTestId(id);
const r = {};

await page.goto(BASE); await T('overview').waitFor();
// 重置
await T('nav-settings').click(); await T('reset-all').click(); await T('confirm-ok').click(); await T('overview').waitFor();

// 1. AI 處理動畫：計時與是否有網路請求、是否標示示範預置
await T('go-D').click(); await T('inbox-page').waitFor();
const reqs = [];
page.on('request', (q) => { if (!q.url().startsWith(BASE + '/src') && !q.url().includes('/@') && !q.url().includes('node_modules')) reqs.push(q.url()); });
const t0 = Date.now();
await T('see-context').click();
await T('ai-run').waitFor();
const runText = await T('ai-run').innerText();
await page.screenshot({ path: path.join(OUT, 'ui_ai_run_overlay.png') });
await T('d-fanout').waitFor({ timeout: 15000 });
r.aiRun = { ms: Date.now() - t0, overlayText: runText, saysPreset: /示範|預置|模擬/.test(runText), networkRequestsDuringRun: reqs };

// 2. 摘要關鍵事實（預置）與示範標示
await T('inbox-tab-0').click(); await page.getByTestId('tab-摘要').click().catch(() => {});
const sum = await page.locator('[data-testid="d-summary"]').innerText().catch(() => '');
r.summary = { text: sum.slice(0, 400), has: Object.fromEntries(['100 席', '20%', '10%', 'SSO', '資料保存', '法務'].map((k) => [k, sum.includes(k)])), presetTag: /示範預置/.test(sum) };

// 3. 草稿編輯後重新整理是否保留（localStorage）
// 六部門協作已展開：「決策與回覆」的主按鈕此時為「確認並模擬寄出 6 封詢問」
await T('inbox-tab-1').click();
await T('inbox-act').click();
await T('confirm-ok').click();
await T('d-decision').waitFor({ timeout: 15000 });
await T('inbox-tab-1').click(); await T('inbox-act').click();
await T('d-formal-text').waitFor({ timeout: 15000 });
const MARK = '\n（驗收持久化測試：人工補充一句）';
await T('d-formal-text').fill((await T('d-formal-text').inputValue()) + MARK);
await page.waitForTimeout(300);
await page.reload(); await page.waitForTimeout(800);
const keys = await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('rework')));
const saas = await page.evaluate(() => JSON.parse(localStorage.getItem('rework.demo.v3.saas') || '{}'));
r.persistence = { draftKeptAfterReload: (saas.draft?.text ?? '').includes('驗收持久化測試'), extraMailsKept: (saas.extraMails ?? []).length, storageKeys: keys, storage: 'localStorage（瀏覽器本機）' };

// 4. 另一個瀏覽器設定檔（模擬不同使用者）看不到上述狀態 → 狀態僅存於各自瀏覽器，非帳號隔離
const ctx2 = await browser.newContext({ viewport: { width: 1536, height: 900 }, locale: 'zh-TW' });
const p2 = await ctx2.newPage(); await p2.goto(BASE); await p2.getByTestId('overview').waitFor();
r.isolation = { otherProfileSeesDraft: await p2.evaluate(() => (JSON.parse(localStorage.getItem('rework.demo.v3.saas') || '{}').draft?.text ?? '').includes('驗收持久化測試')) };
await ctx2.close();

// 5. 行動尺寸：375×812 是否有橫向溢位
for (const [w, h, name] of [[375, 812, 'mobile'], [768, 1024, 'tablet']]) {
  await page.setViewportSize({ width: w, height: h });
  for (const p of ['overview', 'inbox']) {
    await T(`nav-${p}`).click().catch(() => {}); await page.waitForTimeout(500);
    const ov = await page.evaluate(() => ({ scrollW: document.documentElement.scrollWidth, innerW: window.innerWidth }));
    r[`rwd_${name}_${p}`] = { ...ov, overflow: ov.scrollW > ov.innerW + 1 };
    await page.screenshot({ path: path.join(OUT, `ui_rwd_${name}_${p}.png`) });
  }
}
await page.setViewportSize({ width: 1536, height: 900 });

// 6. 收尾：重置，不留測試資料
await T('nav-settings').click(); await T('reset-all').click(); await T('confirm-ok').click();
r.consoleErrors = errors;
fs.writeFileSync(path.join(OUT, 'ui_checks.json'), JSON.stringify(r, null, 2), 'utf8');
console.log(JSON.stringify(r, null, 2));
await browser.close();
