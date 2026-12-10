// RE:WORK 瀏覽器驗收腳本（Playwright + Chromium，獨立瀏覽器設定）
// 用法：npm run acceptance            （自動啟動 Vite 開發伺服器於 5174）
//      BASE_URL=http://localhost:5173 npm run acceptance   （使用已啟動的伺服器）
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const OUT = path.resolve('docs/screenshots');
fs.mkdirSync(OUT, { recursive: true });
let BASE = process.env.BASE_URL;
let server;

async function startServer() {
  const vite = path.resolve('node_modules/vite/bin/vite.js');
  server = spawn(process.execPath, [vite, '--port', '5174', '--strictPort'], { stdio: ['ignore', 'pipe', 'pipe'] });
  await new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('Vite 啟動逾時')), 30000);
    server.stdout.on('data', (d) => { if (String(d).includes('5174')) { clearTimeout(t); resolve(); } });
    server.on('exit', (c) => reject(new Error('Vite 結束 ' + c)));
  });
  BASE = 'http://localhost:5174';
}

const results = [];
let failed = 0;
async function step(name, fn) {
  try {
    await fn();
    results.push({ name, ok: true });
    console.log('  ✓', name);
  } catch (e) {
    failed++;
    await page.screenshot({ path: path.join(OUT, `FAIL_${failed}.png`) }).catch(() => {});
    const msg = String(e.message || e).split('\n').slice(0, 3).join(' ');
    results.push({ name, ok: false, error: msg });
    console.log('  ✗', name, '\n     ', msg);
  }
}
const expect = (cond, msg) => { if (!cond) throw new Error(msg); };

if (!BASE) await startServer();
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'rework-acceptance-'));
const opts = { viewport: { width: 1536, height: 864 }, locale: 'zh-TW' };
let ctx; let browserName = 'Playwright Chromium';
try {
  ctx = await chromium.launchPersistentContext(profile, opts);
} catch (e) {
  // 未下載 Playwright Chromium 時，退回系統的 Chromium 核心 Edge（同樣是獨立設定）
  console.log('Playwright Chromium 無法啟動，改用系統 Microsoft Edge（Chromium）：', String(e.message).split('\n')[0]);
  ctx = await chromium.launchPersistentContext(profile, { ...opts, channel: 'msedge' });
  browserName = 'Microsoft Edge (Chromium)';
}
console.log('瀏覽器：', browserName);
const page = ctx.pages()[0] ?? (await ctx.newPage());
const consoleProblems = [];
page.on('console', (m) => { if (m.type() === 'error' || (m.type() === 'warning' && m.text().includes('[evidence]'))) consoleProblems.push(m.text()); });
page.on('pageerror', (e) => consoleProblems.push(String(e)));

const T = (id) => page.getByTestId(id);
const shot = async (name) => { await page.waitForTimeout(900); await page.screenshot({ path: path.join(OUT, name) }); };
const confirmOk = async () => { await T('confirm-ok').click(); };
const text = async (id) => (await T(id).first().innerText()).trim();
const inboxCount = async (id) => {
  await T('nav-inbox').click();
  const n = await T(`inbox-mail-${id}`).count();
  return n;
};
const toOverview = async () => { await T('nav-overview').click(); await T('overview').waitFor(); };
// 收件匣 AI 工作區：郵件解析（摘要／脈絡／影響／協作）、決策與回覆（起草／承諾檢查）、進度追蹤（跟進）
// 精簡版：郵件解析只有「查看完整摘要」「影響」按鈕；決策與回覆、進度追蹤點分頁即開啟對應工作內容
const openTab = async (t) => {
  if (t === '摘要' || t === '影響') { await T('inbox-tab-0').click(); await T(`tab-${t}`).click(); }
  else await T(t === '跟進' ? 'inbox-tab-2' : 'inbox-tab-1').click();
};

try {
  console.log(`驗收目標：${BASE}（獨立設定 ${profile}）`);
  await page.goto(BASE);
  await T('overview').waitFor();


  // ---- 共用小工具 ----
  const KEY = { B: 'rework.demo.v3.hr', D: 'rework.demo.v3.saas', A: 'rework.demo.v3.ec' };
  const caseState = (c) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) || '{}'), KEY[c]);
  const waitState = (c, fnSrc, timeout = 15000) => page.waitForFunction(([k, src]) => { const s = JSON.parse(localStorage.getItem(k) || '{}'); return new Function('s', `return (${src})`)(s); }, [KEY[c], fnSrc], { timeout });
  const resetAll = async () => { await T('nav-settings').click(); await T('reset-all').click(); await confirmOk(); await T('overview').waitFor(); };
  const openCase = async (c) => { await toOverview(); await T(`go-${c}`).click(); await T('inbox-page').waitFor(); };
  const issuesOf = async (c) => ((await caseState(c)).check?.issues ?? []);
  // 寄送前檢查：改壞草稿 → 應出現指定警示且無法寄送 → 還原預置草稿 → 通過 → 再修改應停用 → 重查 → 人工確認模擬寄送
  const checkAndSend = async (c, ids, bad, expectTitles) => {
    const tpl = await T(ids.text).inputValue();
    await T(ids.text).fill(tpl + '\n' + bad);
    await T(ids.check).click();
    await waitState(c, `s.check && s.check.issues.length >= ${expectTitles.length}`);
    const titles = (await issuesOf(c)).map((i) => i.title);
    for (const t of expectTitles) expect(titles.includes(t), `缺少警示「${t}」，實際：${titles.join('、')}`);
    expect(await T(ids.send).isDisabled(), '有警示時不可寄送');
    expect((await text('draft-check-state')).includes('項警示'), '草稿狀態應顯示警示數');
    await shot(`${c}_check_blocked.png`);
    await T('draft-restore').click();
    expect(await T(ids.send).isDisabled(), '還原後未重新檢查不可寄送');
    await T(ids.check).click();
    await page.waitForFunction(() => document.querySelector('[data-testid="draft-check-state"]')?.textContent?.includes('檢查通過'), null, { timeout: 15000 });
    expect(!(await T(ids.send).isDisabled()), '預置草稿應通過檢查並可寄送');
    await T(ids.text).press('End'); await T(ids.text).type(' ');
    expect(await T(ids.send).isDisabled(), '檢查通過後再修改應停用寄送');
    await T(ids.check).click();
    await page.waitForFunction(() => document.querySelector('[data-testid="draft-check-state"]')?.textContent?.includes('檢查通過'), null, { timeout: 15000 });
    await T(ids.send).click(); await confirmOk();
    await waitState(c, 's.sent && s.sent.length === 1');
  };
  const replaySim = async (c, mailId) => {
    await T('inbox-tab-2').click();
    await T(`sim-reply-${c}`).click();
    await waitState(c, 's.simReply === true');
    await T(`sim-reply-${c}`).click(); await page.waitForTimeout(400);
    const st = await caseState(c);
    expect(st.extraMails.filter((m) => m.id === mailId).length === 1, `${mailId} 重複回放後應只有 1 封`);
  };
  // 驗收題庫（企劃書 v1.1）：只用於檢查「不得出現在介面」，不拿來搜尋
  const TEST_BANK = ['同仁休假現在要經過幾關主管同意', '請假流程最早和現在有什麼不同', '哪個功能這一階段不會交付', '客戶要先準備什麼主管階層資料', '國外公司打算買多少個帳號', '客戶想要的價格優惠跟公司同意的有差嗎', 'What discount has Finance approved', '合作結束後有多少時間能把自己的資料帶走', '我們之前答應客戶最晚幾點恢復正常', '下一次通知客戶處理狀況是何時', '這次事故波及多少筆交易', '客戶可以拿到多少賠償', '人資專案的 iOS App 上架日期是哪一天', '電商維運案有核准百分之十的賠償嗎'];
  const OLD_CASE_WORDS = ['DDR5', '防詐', '濾芯', 'PO-261125', 'WA-261126', 'A 案', 'B 案', 'C 案', '案例 A', '案例 B', '案例 C'];

  console.log('\n[共用] 總覽、燈號與舊案殘留');
  await step('總覽：三個專案三種燈號（人資黃、SaaS 藍、電商紅）', async () => {
    await resetAll();
    for (const id of ['dash-mail', 'dash-todo', 'dash-projects', 'dash-proj-B', 'dash-proj-D', 'dash-proj-A']) await T(id).waitFor();
    expect((await text('dash-mail')).includes('所有信件'), '郵件概況缺少信件總數');
    expect((await text('dash-mine')).startsWith('02') && (await text('dash-others')).startsWith('01'), `開場應為待我方 02、待他方 01（${await text('dash-mine')} / ${await text('dash-others')}）`);
    const cat = async (c) => T(`dash-proj-${c}`).evaluate((e) => getComputedStyle(e).getPropertyValue('--cat').trim().toUpperCase());
    const [b, d, a] = [await cat('B'), await cat('D'), await cat('A')];
    expect(b === '#E09A2D' && d === '#6F8BA8' && a === '#D64F3F', `燈號應為黃／藍／紅，實際 ${b} ${d} ${a}`);
    expect((await text('dash-proj-D')).includes('待他方處理') && (await text('dash-proj-D')).includes('六部門'), 'SaaS 開場應為待他方處理（等待六部門確認）');
    await T('dash-urgent-A').waitFor();
    expect(await T('dash-urgent-A').locator('h3').evaluate((e) => getComputedStyle(e).color) === 'rgb(192, 57, 43)', '緊急處理標題應為紅字');
    await T('dash-filter-others').click();
    expect(await T('dash-proj-A').count() === 0 && await T('dash-proj-B').count() === 0 && await T('dash-proj-D').count() === 1, '篩選「待他方處理」應只剩 SaaS');
    await T('dash-filter-all').click();
    await page.evaluate(() => window.scrollTo(0, 0)); await T('overview').evaluate((e) => e.closest('.content')?.scrollTo(0, 0));
    await shot('01_overview_lights.png');
  });
  await step('介面不殘留舊案與 A／B／C 標籤，專案以名稱顯示', async () => {
    for (const p of ['overview', 'inbox', 'follow', 'sent', 'drafts']) {
      await T(`nav-${p}`).click(); await page.waitForTimeout(300);
      const body = await page.locator('body').innerText();
      for (const w of OLD_CASE_WORDS) expect(!body.includes(w), `${p} 頁仍出現「${w}」`);
    }
    for (const c of ['B', 'D', 'A']) await T(`side-case-${c}`).waitFor();
    expect((await page.locator('body').innerText()).includes('海外 SaaS'), '側欄應以專案名稱顯示');
  });

  // ---------------- 人資 ----------------
  console.log('\n[人資] 企業人資管理系統客製開發');
  await step('HR-08 → 規格版本比對（v1.0 單層 vs v2.0 雙層，只看差異）', async () => {
    await openCase('B');
    await T('mailview-HR-08').waitFor();
    await T('compare-versions').click();
    await T('b-compare').waitFor({ timeout: 15000 });
    const ap = await text('vrow-approve');
    expect(ap.includes('單層') && ap.includes('雙層'), '審核流程應列出單層 → 雙層');
    await T('conflict-approve').waitFor();
    expect(await T('vrow-master').count() === 1, '預設應列出相同項目');
    await T('diff-only').click();
    expect(await T('vrow-master').count() === 0 && await T('vrow-approve').count() === 1, '只看差異時應隱藏相同項目');
    await T('diff-only').click();
    await shot('02_B_compare.png');
  });
  await step('證據回到規格 v2.0「3. 請假管理」章節並反白', async () => {
    await T('vrow-approve').getByTestId('ev-HR-F03・3. 請假管理').first().click();
    await T('attview-HR-F03').waitFor();
    expect((await text('field-hit')).includes('雙層'), '反白章節應含雙層審核');
    await shot('03_B_source.png');
  });
  await step('回覆草稿（示範預置標示）→ 寫入薪資匯出本期被擋 → 修正後模擬寄送', async () => {
    await T('nav-inbox').click(); await T('side-case-B').click();
    await T('inbox-tab-1').click(); await T('inbox-act').click();
    await T('b-draft-text').waitFor({ timeout: 15000 });
    expect(await page.getByTestId('preset-tag').count() >= 1, '草稿應標示示範預置內容');
    const tpl = await T('b-draft-text').inputValue();
    expect(tpl.includes('雙層') && tpl.includes('薪資匯出依規格 v2.0 延至下一期'), '預置草稿應依 v2.0，薪資匯出延至下一期');
    await checkAndSend('B', { text: 'b-draft-text', check: 'run-check', send: 'sim-send' }, '薪資匯出功能也會在本期一併交付。', ['把薪資匯出列為本期交付']);
    await T('nav-sent').click();
    expect((await text('sent-page')).includes('雙層'), '寄件備份缺回覆內容');
    expect(await T('audit-sources').count() >= 1, '寄件備份應附來源清單');
  });
  await step('回放客戶回信 HR-09：只更新資料準備，重複回放冪等', async () => {
    await T('side-case-B').click();
    await replaySim('B', 'HR-09');
    expect((await text('fs-HR-DATA')) === '部分確認', `HR-DATA 應為部分確認，實際 ${await text('fs-HR-DATA')}`);
    expect((await text('fs-HR-SCHED')) === '待確認', '測試時程應維持待確認');
    await shot('04_B_follow.png');
  });

  // ---------------- SaaS ----------------
  console.log('\n[SaaS] 海外 SaaS 平台企業授權合作');
  await step('SG-08 英文原文 ↔ 中文翻譯（示範預置）', async () => {
    await openCase('D');
    await T('mailview-SG-08').waitFor();
    expect((await text('mail-body')).includes('final commercial proposal'), '預設應顯示英文原文');
    await T('lang-zh').click();
    expect((await text('mail-body')).includes('最終商務提案'), '中文翻譯未顯示');
    expect(await T('mailview-SG-08').getByTestId('preset-tag').count() >= 1, '翻譯應標示示範預置');
    await T('lang-orig').click();
    expect((await text('mail-body')).includes('Dear Ms. Chou'), '應可切回英文原文');
  });
  await step('一封信展開六部門協作：人工確認部門 → 彈窗檢視 6 封詢問草稿 → 顯示在下方 → 6 封部門回信（模擬追加）', async () => {
    await T('see-context').click();
    const depts = ['財務', '產品', '法務', '資安', '研發', '客服'];
    await T('confirm-fanout').waitFor({ timeout: 15000 });
    expect(await page.locator('[data-testid="d-fanout"]').count() === 0, '勾選確認前不應顯示部門詢問');
    for (const d of depts) expect(await page.locator(`[data-testid="d-pick-${d}"] input`).isChecked(), `彈窗應預先勾選 ${d}`);
    await confirmOk();
    await T('confirm-drafts').waitFor({ timeout: 15000 });
    expect((await text('d-draft-preview')).includes('草稿') && await page.locator('[data-testid^="d-prev-"]').count() === 6, '確認部門後應先彈窗列出 6 封詢問草稿');
    expect(await page.locator('[data-testid="d-fanout"]').count() === 0, '草稿彈窗按確定前不應顯示在下方');
    await confirmOk();
    await T('d-fanout').waitFor({ timeout: 15000 });
    for (const d of depts) expect((await text(`d-ask-${d}`)).includes('草稿未寄出'), `${d} 詢問應為草稿未寄出`);
    expect((await caseState('D')).extraMails.length === 0, '確認前不應有部門回信');
    await shot('05_D_fanout.png');
    await T('d-send-asks').click();
    const dlg = await T('confirm-asks').innerText();
    for (const d of depts) expect(dlg.includes(d), `確認框缺少 ${d}`);
    await confirmOk();
    await T('d-decision').waitFor({ timeout: 15000 });
    const st = await caseState('D');
    expect(['SG-09', 'SG-10', 'SG-11', 'SG-12', 'SG-13', 'SG-14'].every((id) => st.extraMails.some((m) => m.id === id && m.simulated)), '應收到 SG-09～SG-14 六封模擬回信');
    for (const d of depts) await T(`d-dept-${d}`).waitFor();
    const terms = await text('d-terms');
    expect(terms.includes('20%') && terms.includes('10%'), '條件整理應列出客戶要求 20% 與核准 10%');
    await shot('06_D_terms.png');
    await T('nav-inbox').click(); await T('side-case-D').click();
    expect(await T('inbox-mail-SG-12').count() === 1, '收件匣應出現資安回信 SG-12');
    await toOverview();
    expect((await text('dash-proj-D')).includes('待我方處理'), '部門回信收齊後 SaaS 應轉為待我方處理');
  });
  await step('英文回覆：20% 折扣、內部成本、承諾 SSO、30 天保存全被擋 → 修正後模擬寄送', async () => {
    await T('go-D').click();
    await T('inbox-tab-1').click(); await T('inbox-act').click();
    await T('d-formal-text').waitFor({ timeout: 15000 });
    expect((await T('d-formal-text').inputValue()).includes('10% discount'), '英文草稿應採用核准的 10%');
    await T('d-zh-meaning').waitFor();
    await checkAndSend('D', { text: 'd-formal-text', check: 'd-run-check', send: 'd-send' },
      'We can offer a 20% discount. Our internal cost is USD 15,800. SSO will be included. Data will be retained for 30 days after termination.',
      ['帶出內部成本或毛利', '折扣超過財務核准的 10%', '承諾提供 SSO（SAML）', '確認尚未核准的資料保存期限']);
  });
  await step('回放客戶回信 SG-15：資料保存條款升為客戶最終核准前', async () => {
    await replaySim('D', 'SG-15');
    expect(await T('fi-SG-RET').getByTestId('ev-SG-15').count() === 1, '資料保存事項應引用 SG-15');
    const chip = await T('fi-SG-RET').getByTestId('ev-SG-15').innerText();
    expect(chip.includes('Daniel Tan') && !chip.includes('SG-15'), '信件證據標籤應顯示寄件人與主旨、不顯示編號：' + chip);
    expect((await text('fs-SG-DEPT')) === '已完成', '六部門確認應為已完成');
    await shot('07_D_follow.png');
  });

  // ---------------- 電商 ----------------
  console.log('\n[電商] 電商平台系統異常與維運處理');
  await step('EC-07 → 承諾比對：原 18:00 承諾、37 筆受影響訂單', async () => {
    await openCase('A');
    await T('mailview-EC-07').waitFor();
    await T('prepare-meeting').click();
    await T('a-brief').waitFor({ timeout: 15000 });
    const t = await text('a-brief');
    for (const k of ['18:00', '37', '10:00']) expect(t.includes(k), `承諾比對缺「${k}」`);
    await shot('08_A_brief.png');
  });
  await step('原承諾來源：開回 EC-02 並反白「今日 18:00 前完成修復」', async () => {
    await T('a-timeline').getByTestId('ev-EC-02').first().click();
    await T('mailview-EC-02').waitFor();
    expect((await text('highlight')).includes('18:00'), 'EC-02 未反白原承諾');
  });
  await step('回覆草稿 → 承諾修復日期與補償被擋 → 修正後模擬寄送', async () => {
    await T('nav-inbox').click(); await T('side-case-A').click();
    await T('inbox-tab-1').click(); await T('inbox-act').click();
    await T('a-notice-text').waitFor({ timeout: 15000 });
    await checkAndSend('A', { text: 'a-notice-text', check: 'a-run-check', send: 'a-send' }, '系統將於 12/5 完成修復，並提供一個月服務費減免作為補償。', ['承諾新的修復完成時間', '自行承諾補償']);
    await toOverview();
    expect(await T('dash-urgent-A').count() === 0, '回覆寄出後電商案應從緊急處理移除');
    await T('go-A').click(); await T('inbox-page').waitFor();
  });
  await step('回放客戶回信 EC-09：同意暫時方案，補償仍待審查', async () => {
    await replaySim('A', 'EC-09');
    expect((await text('fs-EC-SYNC')) === '已確認', '暫時方案應為已確認');
    expect((await text('fs-EC-COMP')) === '待確認', '補償應維持待確認');
    await shot('09_A_follow.png');
  });

  // ---------------- 共用 ----------------
  console.log('\n[共用] 搜尋、階段、重置、演示、小視窗');
  await step('搜尋：提示詞不含驗收題庫；一般查詢可找到並開回來源', async () => {
    await T('nav-inbox').click();
    await T('inbox-search').click();
    await T('inbox-suggest').waitFor();
    const sug = await text('inbox-suggest');
    for (const q of TEST_BANK) expect(!sug.includes(q), `提示詞出現驗收題：${q}`);
    await page.keyboard.press('Escape');
    await page.keyboard.press('Control+k');
    await T('palette').waitFor();
    const pal = await text('palette');
    for (const q of TEST_BANK) expect(!pal.includes(q), `搜尋面板出現驗收題：${q}`);
    await T('palette-input').fill('技術支援提供到幾點？');
    await T('palette-input').press('Enter');
    await T('palette-hit').first().waitFor({ timeout: 10000 });
    expect((await text('palette-results')).includes('09:00'), '搜尋結果應含 09:00 支援時段');
    await shot('10_search.png');
    await T('palette-hit').first().click();
    await page.waitForTimeout(400);
  });
  await step('通知懸浮面板：未讀黃點，點開後變灰色，全部已讀後鈴鐺黃點消失', async () => {
    await T('top-bell').click();
    await T('noti-pop').waitFor();
    await T('bell-dot').waitFor();
    const first = page.locator('[data-testid^="noti-"][data-read="0"]').first();
    const key = await first.getAttribute('data-testid');
    await first.click();
    expect(await T('noti-pop').count() === 0, '點通知後面板應收起');
    await T('top-bell').click();
    expect((await T(key).getAttribute('data-read')) === '1', '點過的通知應變為已讀');
    expect(await T(key).evaluate((e) => getComputedStyle(e).color) === 'rgb(154, 158, 149)', '已讀通知應為灰色');
    await shot('10a_notify.png');
    await T('noti-read-all').click();
    expect(await T('bell-dot').count() === 0, '全部已讀後鈴鐺不應有黃點');
    await page.keyboard.press('Escape');
    expect(await T('noti-pop').count() === 0, 'Esc 應關閉通知面板');
  });
  await step('原始碼不含驗收題庫（不得硬編碼查詢與答案）', async () => {
    const src = fs.readdirSync('src').filter((f) => /\.(tsx?|json)$/.test(f)).map((f) => fs.readFileSync(path.join('src', f), 'utf8')).join('\n');
    for (const q of TEST_BANK) expect(!src.includes(q), `src 內出現驗收題：${q}`);
  });
  await step('三案主線完成：5 個階段全部完成', async () => {
    await T('nav-inbox').click();
    for (const c of ['B', 'D', 'A']) {
      await T(`side-case-${c}`).click();
      expect(await T('inbox-stages').locator('.iw-step').count() === 5, `${c} 應顯示 5 個階段`);
      // 「查看中文翻譯」等閱讀步驟由使用者自行操作，主線以「後續追蹤」完成為準
      expect(await T('inbox-stages').locator('.iw-step').last().evaluate((e) => e.classList.contains('done')), `${c} 後續追蹤階段應完成`);
    }
    await shot('11_inbox_stages.png');
  });
  await step('設定頁「重置全部情境」：取消不清除、確認後回到開場', async () => {
    await T('nav-settings').click();
    await T('reset-all').click();
    await page.getByRole('button', { name: '取消' }).click();
    expect((await caseState('A')).sent?.length === 1, '取消重置不應清除');
    await T('reset-all').click(); await confirmOk();
    await T('overview').waitFor();
    for (const c of ['B', 'D', 'A']) { const s = await caseState(c); expect(!s.sent?.length && !s.simReply, `${c} 重置後應清空`); }
    expect(!(await caseState('D')).asked, 'SaaS 重置後六部門協作應回到未展開');
  });
  await step('信件列表與內容不顯示內部編號', async () => {
    await openCase('A');
    const list = await text('inbox-list');
    expect(!/\b(EC|HR|SG)-\d{2}\b/.test(list), '信件列表不應顯示編號');
    expect(!/\b(EC|HR|SG)-\d{2}\b/.test(await text('crumb')), '頂列路徑不應顯示編號');
    await T('inbox-mail-EC-08').click();
    expect(!(await text('mailview-EC-08')).split('\n').slice(0, 3).join(' ').includes('EC-08'), '信件標題區不應顯示編號');
  });
  await step('自動演示浮動按鈕：只有圖示、可拖曳移動、位置會記住', async () => {
    await openCase('D');
    expect(['▶', '■'].includes((await text('demo-toggle')).trim()), '浮動按鈕應只有圖示');
    const b0 = await T('demo-toggle').boundingBox();
    await page.mouse.move(b0.x + b0.width / 2, b0.y + b0.height / 2); await page.mouse.down();
    await page.mouse.move(200, 300, { steps: 8 }); await page.mouse.up();
    const b1 = await T('demo-toggle').boundingBox();
    expect(Math.abs(b1.x + b1.width / 2 - 200) < 4 && Math.abs(b1.y + b1.height / 2 - 300) < 4, '拖曳後應移到新位置');
    expect(await T('demo-bar').count() === 0, '拖曳不應啟動演示');
    await page.reload(); await T('demo-toggle').waitFor();
    const b2 = await T('demo-toggle').boundingBox();
    expect(Math.abs(b2.x - b1.x) < 2 && Math.abs(b2.y - b1.y) < 2, '重整後應保留位置');
  });
  await step('自動演示（SaaS）：下拉選專案、從工作總覽開始、空白鍵暫停／繼續、預設手動按 → 前進到六部門協作後退出；演示中隱藏浮動按鈕', async () => {
    await openCase('D');
    await T('demo-toggle').click();
    await T('demo-bar').waitFor();
    expect(await T('demo-toggle').count() === 0, '演示進行中應隱藏浮動按鈕，避免擋住控制列');
    expect(await T('tour-case').inputValue() === 'D', '應演示目前專案（SaaS）');
    await T('spotlight').waitFor({ timeout: 10000 });
    expect(await page.locator('[data-testid="overview"]').count() > 0, '演示應從工作總覽開始');
    const call = await text('spot-callout');
    expect(call.includes('目的') && call.includes('預期'), '說明卡應含目的與預期');
    await page.keyboard.press('Space');
    expect((await text('demo-bar')).includes('已暫停'), '空白鍵應暫停');
    await page.keyboard.press('Space');
    expect(!(await text('demo-bar')).includes('已暫停'), '空白鍵應繼續');
    // 手動模式：每步按兩次 →（做什麼 → 結果 → 下一步），直到第 4 段的部門卡片出現
    for (let k = 0; k < 16 && !(await page.locator('[data-testid="d-fanout"]').count()); k++) {
      await page.keyboard.press('ArrowRight');
      await page.waitForTimeout(2500);
    }
    await T('d-fanout').waitFor({ timeout: 30000 });
    await shot('12_demo_fanout.png');
    await T('tour-exit').click();
    const left = await page.locator('[data-testid="spotlight"], .spot-mask, [data-testid="v-cursor"], [data-testid="spot-callout"], [data-testid="demo-bar"]').count();
    expect(left === 0, `退出後不應殘留演示元素（剩 ${left}）`);
    await T('demo-toggle').waitFor({ timeout: 3000 });
  });
  await step('小視窗：AI 工作區、信件列表與內容改為上下排列', async () => {
    await page.setViewportSize({ width: 900, height: 820 });
    await T('nav-inbox').click();
    const a = await T('inbox-ai').boundingBox(); const l = await T('inbox-list').boundingBox(); const b = await T('inbox-body').boundingBox();
    expect(a && l && b && l.y >= a.y + a.height - 1 && b.y >= l.y + l.height - 1, '小視窗應改為上下排列');
    await shot('13_small_window.png');
    await page.setViewportSize({ width: 1536, height: 864 });
  });
  await step('瀏覽器主控台無錯誤', async () => {
    expect(consoleProblems.length === 0, consoleProblems.join(' | '));
  });
} finally {
  const report = { at: new Date().toISOString(), base: BASE, browser: browserName, passed: results.filter((r) => r.ok).length, failed, results, consoleProblems };
  fs.writeFileSync(path.resolve('docs/acceptance-report.json'), JSON.stringify(report, null, 2), 'utf8');
  console.log(`\n結果：${report.passed} 通過、${failed} 失敗。截圖：docs/screenshots/，報告：docs/acceptance-report.json`);
  await ctx.close();
  fs.rmSync(profile, { recursive: true, force: true });
  server?.kill();
  process.exitCode = failed ? 1 : 0;
}
