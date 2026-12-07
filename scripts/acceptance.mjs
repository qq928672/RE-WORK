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
const openTab = async (t) => { await T(`tab-${t}`).click(); };

try {
  console.log(`驗收目標：${BASE}（獨立設定 ${profile}）`);
  await page.goto(BASE);
  await T('overview').waitFor();

  console.log('\n[共用] 總覽與重置');
  await step('總覽（V15）：郵件概況、待辦與協作、專案狀態、緊急處理、專案進度', async () => {
    await T('nav-settings').click(); await T('reset-all').click(); await confirmOk();
    await T('overview').waitFor();
    for (const id of ['dash-mail', 'dash-todo', 'dash-projects', 'dash-source', 'dash-proj-A', 'dash-proj-B', 'dash-proj-D']) await T(id).waitFor();
    expect(await T('scenario-progress').count() === 0, '總覽不應再顯示情境進度卡');
    expect(await T('impact-summary').count() === 0 && await T('impact-card').count() === 0, '總覽不應再顯示導入成效');
    expect(await T('role-select').count() === 0, '頂列不應再顯示檢視身分');
    expect((await text('dash-mail')).includes('所有信件'), '郵件概況缺少信件總數');
    expect((await text('dash-mine')).startsWith('03') && (await text('dash-others')).startsWith('00'), '重置後應為待我方 03、待他方 00');
    await T('dash-urgent-A').waitFor();
    await T('dash-filter-others').click();
    expect(await T('dash-proj-A').count() === 0, '篩選「待他方處理」時不應顯示 A');
    await T('dash-filter-all').click();
    await page.evaluate(() => window.scrollTo(0, 0)); await T('overview').evaluate((e) => e.closest('.content')?.scrollTo(0, 0));
    await shot('01_overview_p4.png');
  });

  // ---------------- A ----------------
  console.log('\n[A] 防詐資安加購與報價簽回');
  await step('D-13 → 簽回前核對 → 一頁核對摘要', async () => {
    await T('go-A').click();
    await T('mailview-D-13').waitFor();
    await T('prepare-meeting').click();
    await T('a-brief').waitFor({ timeout: 10000 });
    const t = await text('a-brief');
    for (const k of ['WA-261126', 'NT$390,000', 'NT$440,000', 'NT$280,000', '上限 NT$390,000', '不符驗收', '超過上限', '符合決議', '12/11', '12/18', '2027/1/8', '滿足打詐專法']) expect(t.includes(k), `摘要缺少「${k}」`);
    expect(await T('a-match').locator('tbody tr').count() === 6, '逐項核對應有 6 列');
    await shot('02_A_brief.png');
  });
  await step('由摘要跳回 D-F12 決議附件並反白 NT$390,000 上限', async () => {
    await T('a-brief').getByTestId('ev-D-F12・核准上限').first().click();
    await T('attview-D-F12').waitFor();
    const hl = await text('field-hit');
    expect(hl.includes('NT$390,000'), '反白欄位不含 NT$390,000：' + hl);
    await shot('03_A_D-F12_highlight.png');
  });
  await step('收件匣專案卡片 → 部門對話窗', async () => {
    await T('nav-inbox').click();
    await T('inbox-grp-A-財務').click();
    await T('thread-財務').waitFor();
    await T('bubble-D-11').waitFor();
    await T('thread-summary').waitFor();
    expect(await T('thread-unreplied').count() === 1, '對話窗應標示待回覆');
    expect(await page.locator('.actor-tag').count() >= 9, '步驟條應標示 AI／人工');
    await shot('03a_A_thread.png');
    // 情境進度可收合成一列，讓下方三欄更高
    await T('guide-fold').click();
    expect(await T('step-1').count() === 0 && await T('guide-go').count() === 1, '收合後應只剩一列（保留下一步）');
    await T('guide-fold').click();
    expect(await T('step-1').count() === 1, '展開後應恢復步驟列');
    await T('bubble-open-D-11').click();
    await T('mailview-D-11').waitFor();
  });
  await step('段落標註＋備註：反白 D-11 一段文字 → 「重要」分頁可開回', async () => {
    await page.evaluate(() => {
      const el = document.querySelector('[data-testid="mail-body"]');
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      let node; while ((node = walker.nextNode())) { const i = node.textContent.indexOf('請廠商重拆一次'); if (i >= 0) { const r = document.createRange(); r.setStart(node, i); r.setEnd(node, i + 7); const s = getSelection(); s.removeAllRanges(); s.addRange(r); return; } }
    });
    await T('star-selection').click();
    await openTab('重要');
    await page.getByTestId('important-tab').getByText('段落').first().waitFor();
    await T('imp-note').first().fill('簽回前確認 V3 已拆項');
    await page.reload(); await openTab('重要');
    expect((await T('imp-note').first().inputValue()).includes('拆項'), '備註重整後應保留');
    await page.getByTestId('important-tab').locator('.imp-main').first().click();
    expect((await text('highlight')).includes('請廠商重拆一次'), '開回時應反白標註段落');
    await openTab('摘要');
  });
  await step('切換分析範圍「部門對話」，點證據跳轉後仍保留範圍', async () => {
    await T('grp-資安').locator('button').first().click();
    await T('scope-group').click();
    await T('scope-group-summary').waitFor();
    await T('scope-group-summary').locator('.ev').first().click();
    expect(await T('scope-group').evaluate((e) => e.classList.contains('on')), '跳轉後分析範圍未保留');
    await T('scope-group-summary').waitFor();
    // 其他分頁也要依部門對話篩選；作業型分頁則標示以整體專案分析
    await openTab('脈絡');
    await T('scope-filter-note').waitFor();
    const ctx = await text('a-context');
    expect(ctx.includes('驗收範圍') && !ctx.includes('報價版本') && !ctx.includes('目前簽回'), '部門對話範圍的脈絡應只列資安相關列：' + ctx.slice(0, 80));
    await openTab('跟進');
    const fl = await text('follow-A');
    expect(fl.includes('真實案件資料') && !fl.includes('回傳雙方簽章版'), '部門對話範圍的跟進應只列資安相關事項');
    await openTab('影響');
    await T('scope-project-only').waitFor();
    expect(await T('scope-group').isDisabled(), '作業型分頁應停用部門對話範圍');
    await openTab('摘要');
    await T('scope-group-summary').waitFor();
    await T('scope-project').click();
  });
  await step('影響：比較 V1／V2／V3 與 12/3 決議', async () => {
    await openTab('影響');
    for (const id of ['plan-v1', 'plan-v2', 'plan-v3']) await T(id).waitFor();
    expect((await text('plan-v1')).includes('不符驗收'), 'V1 應判定不符驗收');
    expect((await text('plan-v2')).includes('超過 NT$50,000'), 'V2 應標示超過上限 NT$50,000');
    expect((await text('plan-v3')).includes('符合決議'), 'V3 應判定符合決議');
  });
  await step('記錄簽回草案 → 重整後保留 → 確認簽回版本', async () => {
    await openTab('草稿');
    await T('pick-plan-v3').check();
    await T('decision-reason').fill('V3 首年 NT$390,000 符合 12/3 決議；客製項目另議。');
    await T('save-decision').click();
    expect((await text('a-decision-status')).includes('簽回草案'), '未顯示簽回草案');
    await page.reload(); await T('tab-草稿').click();
    expect((await text('a-decision-status')).includes('簽回草案'), '重整後簽回草案遺失');
    expect((await T('decision-reason').inputValue()).includes('12/3 決議'), '重整後理由遺失');
    await T('confirm-decision-btn').click(); await confirmOk();
    const st = await text('a-decision-status');
    expect(st.includes('簽回版本已確認') && st.includes('待簽回') && st.includes('待確認'), '簽回或用印狀態錯誤：' + st);
  });
  await step('簽回信：AI 列出條件與待辦 → 錯誤宣稱被擋 → 修正後模擬寄送', async () => {
    await openTab('草稿');
    await T('a-create-notice').click();
    await T('a-notice-text').waitFor({ timeout: 10000 });
    const tpl = await T('a-notice-text').inputValue();
    for (const k of ['【已確認】', 'NT$390,000', '【待辦', '回傳雙方簽章版', '12/11', '最早 2027/1/8', '合成通報']) expect(tpl.includes(k), `簽回信缺「${k}」`);
    expect(!tpl.includes('預算'), '對外簽回信不應出現內部預算');
    await T('a-notice-text').fill(tpl + '\n補充：本模組滿足打詐專法，1/8 正式上線。');
    await T('a-run-check').click();
    await page.waitForFunction(() => document.querySelectorAll('[data-testid="a-issue"]').length === 2, null, { timeout: 10000 });
    expect(await T('a-send').isDisabled(), '有警示時不可寄送');
    await shot('04a_A_notice_check.png');
    await page.getByRole('button', { name: '還原 AI 草稿' }).click();
    await T('a-run-check').click();
    await page.waitForFunction(() => !document.querySelector('[data-testid="a-send"]')?.disabled, null, { timeout: 10000 });
    await T('a-send').click(); await confirmOk();
    await T('nav-sent').click();
    expect((await text('sent-page')).includes('已簽回'), '寄件備份缺簽回信');
    await page.getByText('V3已簽回', { exact: false }).first().waitFor();
    await T('nav-inbox').click(); await T('inbox-card-A').waitFor(); await shot('00_inbox_cards.png'); await T('inbox-mail-D-14').click();
  });
  await step('回放 D-15：雙方用印完成，其他事項與簽回決定保留', async () => {
    await openTab('跟進');
    await T('sim-qa').click();
    await page.waitForFunction(() => document.querySelector('[data-testid="fs-A-SIGN"]')?.textContent?.includes('已完成'), null, { timeout: 10000 });
    expect((await text('fs-A-PREP')) === '待確認', '演練前置應維持待確認');
    expect((await text('fs-A-DRILL')) === '等待前置', '12/18 演練應維持等待前置');
    expect((await text('fs-A-DATA')) === '待確認', '真實資料核准應維持待確認');
    expect((await text('fs-A-GO')) === '等待前置', '正式上線應維持等待前置');
    expect((await text('fs-A-DEC')) === '已確認', '簽回決定應保留');
    await T('log-panel').locator('.logpanel-head').click();
    expect((await text('log-panel')).includes('D-15'), '處理紀錄缺 D-15');
    await shot('04_A_follow_after_sim.png');
  });
  await step('重複回放 D-15 具冪等性', async () => {
    await T('sim-qa').click();
    await page.waitForTimeout(300);
    const logs = await page.locator('.log-entry .log-title b', { hasText: '回放模擬事件 D-15' }).count();
    expect(logs === 1, `處理紀錄重複 ${logs} 筆`);
    expect(await inboxCount('D-15') === 1, 'D-15 在收件匣重複');
    await T('side-case-A').click().catch(() => {});
    await page.getByText('D-13', { exact: true }).first().click().catch(() => {});
  });
  await step('摘要／脈絡同步反映簽回與用印', async () => {
    await openTab('摘要');
    const s = await text('a-summary');
    expect(s.includes('雙方用印') && s.includes('簽回版本已確認'), '摘要未同步');
    await openTab('脈絡');
    const c = await text('a-context');
    expect(c.includes('簽回版本已確認') && c.includes('FINAL'), '脈絡未同步');
  });

  // ---------------- B ----------------
  console.log('\n[B] PO-261125-07 濾芯採購變更');
  await step('B-10 → 版本比對（Q2／R2 只看差異）', async () => {
    await toOverview(); await T('go-B').click();
    await T('mailview-B-10').waitFor();
    await T('compare-versions').click();
    await T('b-compare').waitFor({ timeout: 10000 });
    await T('ver-a').selectOption('Q2'); await T('ver-b').selectOption('R2');
    await T('diff-only').check();
    await T('vrow-b1wh').waitFor(); await T('vrow-freight').waitFor();
    expect(await T('vrow-b1date').count() === 0, '只顯示差異時不應出現相同的到貨日期');
    expect((await text('fee-diff')).includes('1,100'), '差額不是 NT$1,100');
    await shot('05_B_compare.png');
  });
  await step('證據跳到 B-F06／B-F08 的 G6、C10 與 B-F07 第 1 頁', async () => {
    await T('conflict-wh').getByTestId('ev-B-F06 G6').click();
    expect((await text('cell-hit')).includes('桃園一倉'), 'B-F06 G6 應為桃園一倉');
    await T('nav-inbox').click(); await T('inbox-mail-B-10').click();
    await T('tab-影響').click();
    await T('b-impact').getByTestId('ev-B-F06 C10').click();
    expect((await text('cell-hit')).includes('3,600'), 'B-F06 C10 應為 3,600');
    await T('b-impact').getByTestId('ev-B-F08 G6').click();
    expect((await text('cell-hit')).includes('桃園二倉'), 'B-F08 G6 應為桃園二倉');
    await T('b-impact').getByTestId('ev-B-F07・加急物流費').click();
    expect((await text('field-hit')).includes('NT$2,500'), 'B-F07 第 1 頁應含 NT$2,500');
    await shot('06_B_F07_page1.png');
    await T('open-origin-mail').click();
    await T('mailview-B-07').waitFor();
    await T('open-att-B-F07').waitFor();
  });
  await step('B-F08 C10 空白（依原單含運）', async () => {
    await T('att-B-F08').click();
    await T('attview-B-F08').waitFor();
    // 附件清單可收起：收起後只保留目前開啟的附件，展開恢復全部
    await T('att-toggle').click();
    expect(await T('att-B-F01').count() === 0 && await T('att-B-F08').count() === 1, '收起附件後應只保留目前附件');
    await T('att-toggle').click();
    expect(await T('att-B-F01').count() === 1, '展開附件後應恢復全部');
    await T('tab-影響').click();
    await page.locator('[data-testid="b-impact"]').waitFor();
    await T('nav-inbox').click(); await T('inbox-mail-B-10').click();
    await T('compare-versions').click(); await T('b-compare').waitFor({ timeout: 10000 });
    await T('vrow-freight').getByTestId('ev-B-F08 C10').click();
    expect((await text('cell-hit')).includes('空白'), 'B-F08 C10 應為空白');
  });
  const BAD = '同意依 Q2 更新工單，接受 NT$3,600，內部上限 NT$2,500';
  await step('產生回覆草稿 → 改成過度承諾＋內部上限 → 重整後保留', async () => {
    await T('mail-B-10').click({ timeout: 2000 }).catch(async () => { await T('grp-供應商｜何文珊').locator('button').first().click(); });
    await T('draft-reply').click();
    await T('b-draft-text').waitFor({ timeout: 10000 });
    const tpl = await T('b-draft-text').inputValue();
    expect(tpl.includes('桃園二倉') && !tpl.includes('2,500'), 'AI 草稿應含桃園二倉且不含內部上限');
    await T('b-draft-text').fill(BAD);
    await page.reload();
    await T('b-draft-text').waitFor();
    expect((await T('b-draft-text').inputValue()) === BAD, '重整後草稿編輯遺失');
  });
  await step('承諾檢查顯示兩種警示，且無法模擬寄送', async () => {
    await T('run-check').click();
    await T('issue-未核准承諾').first().waitFor({ timeout: 10000 });
    await T('issue-內部資訊外洩').waitFor();
    expect(await T('sim-send').isDisabled(), '有警示時模擬寄送應停用');
    await shot('07_B_check_p14.png');
  });
  await step('修正後未重查不可寄；重查通過後確認模擬寄送', async () => {
    await page.getByRole('button', { name: '還原 AI 草稿' }).click();
    expect(await T('sim-send').isDisabled(), '修改後未重查應停用');
    await T('run-check').click();
    await page.waitForFunction(() => document.querySelector('[data-testid="draft-check-state"]')?.textContent?.includes('檢查通過'), null, { timeout: 10000 });
    expect(!(await T('sim-send').isDisabled()), '通過後應可寄送');
    await T('b-draft-text').press('End'); await T('b-draft-text').type(' ');
    expect(await T('sim-send').isDisabled(), '檢查通過後再修改應停用');
    await T('run-check').click();
    await page.waitForFunction(() => document.querySelector('[data-testid="draft-check-state"]')?.textContent?.includes('檢查通過'), null, { timeout: 10000 });
    await T('sim-send').click(); await confirmOk();
    await T('nav-sent').click();
    const sent = await text('sent-page');
    expect(sent.includes('桃園二倉') && !sent.includes('2,500') && sent.includes('何文珊'), '寄件備份內容不正確');
    await T('export-audit').waitFor();
    expect((await T('audit-sources').count()) >= 1, '寄件備份應附來源清單（稽核包）');
    await shot('08_B_sent.png');
  });
  await step('回放 B-SIM-01：只更新第 1 批倉別，R0 仍有效；重複回放冪等', async () => {
    await T('nav-projects').click(); await page.getByRole('button', { name: '進入工作區' }).nth(1).click();
    await openTab('跟進');
    await T('sim-supplier').click();
    await page.waitForFunction(() => document.querySelector('[data-testid="fs-B-WH"]')?.textContent?.includes('已確認'), null, { timeout: 10000 });
    for (const [id, v] of [['fs-B-TERMS', '待回覆'], ['fs-B-FEE', '待回覆'], ['fs-B-FIN', '等待前置'], ['fs-B-SIGN', '等待前置'], ['fs-B-PO', '等待前置'], ['fs-B-R0', '有效']]) expect((await text(id)) === v, `${id} 應為 ${v}，實際 ${await text(id)}`);
    await shot('09_B_follow_p15.png');
    await T('sim-supplier').click(); await page.waitForTimeout(300);
    expect(await inboxCount('B-SIM-01') === 1, 'B-SIM-01 重複');
  });
  await step('檢查通過後仍逐項列出數值來源，且可點回原檔', async () => {
    await T('nav-projects').click(); await page.getByRole('button', { name: '進入工作區' }).nth(1).click();
    await openTab('檢查');
    await T('source-trace').waitFor();
    const n = await T('trace-row').count();
    expect(n >= 8, `可追蹤數值應 ≥ 8，實際 ${n}`);
    expect((await text('source-trace')).includes('NT$3,600'), '應列出 NT$3,600 的來源');
    expect(await T('trace-untraced').count() === 0, 'AI 草稿不應有無來源數值');
    await shot('09a_B_trace.png');
    await T('source-trace').getByTestId('src-B-F06 C10').click();
    await T('attview-B-F06').waitFor();
    await T('cell-hit').waitFor();
  });
  await step('重要標註：附件加星 → 「重要」分頁可隨時開回', async () => {
    await T('star-att:B-F06').click();
    await openTab('重要');
    await T('imp-B-F06').waitFor();
    await T('mail-B-10').click({ timeout: 2000 }).catch(async () => { await T('grp-供應商｜何文珊').locator('button').first().click(); await T('bubble-open-B-10').click(); });
    await T('imp-B-F06').locator('button').first().click();
    await T('attview-B-F06').waitFor();
  });
  await step('語意搜尋：用描述找到資訊（情境提示詞）', async () => {
    await openTab('搜尋');
    await page.getByTestId('search-example').filter({ hasText: '供應商要多收多少運費' }).click();
    await T('search-hit').first().waitFor();
    const top = await T('search-results').innerText();
    expect(/3,?600|運費|加急/.test(top), '搜尋結果應含加急運費資訊');
    await shot('09b_B_search.png');
    await T('search-input').fill('第一批要送到哪個倉庫');
    await T('search-run').click();
    await page.waitForFunction(() => document.querySelector('[data-testid="search-results"]')?.textContent?.includes('倉'), null, { timeout: 5000 });
    await T('search-hit').first().click();
  });
  await step('Ctrl+K 跨專案搜尋 → 直接開到 DDR5 原文', async () => {
    await page.keyboard.press('Control+k');
    await T('palette-input').fill('客戶想要多少折扣');
    await T('palette-input').press('Enter');
    await T('palette-hit').first().waitFor();
    expect((await T('palette-results').innerText()).includes('DDR5'), '跨專案搜尋應找到 DDR5');
    expect(await T('value-conflict').count() === 0, '客戶尚未改口時不應出現數值衝突提示');
    await shot('09d_palette.png');
    await T('palette-hit').filter({ hasText: 'DDR5' }).first().click();
    expect((await text('crumb')).includes('JP-DDR5'), '應切到 DDR5 專案');
  });

  // ---------------- DDR5 ----------------
  console.log('\n[DDR5] 共用能力驗收');
  await step('#142 日文原信／中文翻譯切換與 4 項要求摘要', async () => {
    await toOverview(); await T('go-D').click();
    await T('mailview-#142').waitFor();
    expect((await text('mail-body')).includes('いつも大変お世話'), '預設應為日文原信');
    await shot('10_D_142_JP_p6.png');
    await T('lang-zh').click();
    expect((await text('mail-body')).includes('一直以來承蒙照顧'), '中文翻譯未顯示');
    const s = await text('d-summary');
    for (const k of ['8%', '64GB / 6400', '盡量降低', '12/23 → 12/18']) expect(s.includes(k), `摘要缺 ${k}`);
    // 新版面：商務摘要的歷史脈絡與協作進度卡、郵件列表依優先程度篩選
    for (const k of ['#065', '#038', '#112', '#137']) expect(s.includes(k), `摘要歷史脈絡缺 ${k}`);
    expect((await text('d-collab-card')).includes('/ 6'), '協作進度卡應顯示 N / 6');
    // 篩選有離場動畫，等卡片數穩定再判斷
    await T('ml-filter-特急').click();
    await page.waitForFunction(() => document.querySelectorAll('.mcard').length === 1, null, { timeout: 4000 }).catch(() => {});
    expect(await page.locator('.mcard').count() === 1, '篩選「特急」應只剩入口來信');
    await T('ml-filter-全部').click();
    await page.waitForFunction(() => document.querySelectorAll('.mcard').length >= 5, null, { timeout: 4000 }).catch(() => {});
    expect(await page.locator('.mcard').count() >= 5, '切回「全部」應恢復全部卡片');
  });
  await step('歷史脈絡：點證據回到 #065', async () => {
    await openTab('脈絡');
    await T('d-context').getByTestId('ev-#065').first().click();
    await T('mailview-#065').waitFor();
    expect((await text('highlight')).includes('JPY 20,000'), '#065 未反白');
  });
  await step('商務影響：固定匯率試算 −NT$296 萬，可調整', async () => {
    await openTab('影響');
    expect((await text('fx-twd')).includes('1,200 萬'), '原訂單換算錯誤');
    expect((await text('fx-total')).includes('296 萬'), '毛利差應為 −NT$296 萬');
    await T('fx-disc').fill('3');
    expect((await text('fx-total')).includes('236 萬'), '3% 時應為 −NT$236 萬');
    await T('fx-disc').fill('8');
  });
  await step('協作：6 部門缺口 → 7 封草稿 → 部門回信 4／6', async () => {
    await openTab('協作');
    await T('d-create-drafts').click();
    await T('d-draft').waitFor({ timeout: 10000 });
    expect(await page.locator('[data-testid^="d-draft-D-"]').count() === 7, '應有 7 封草稿');
    await T('d-draft-text').fill((await T('d-draft-text').inputValue()) + '\n（人工補充：請一併提供 MOQ）');
    await shot('11_D_drafts_p11.png');
    await openTab('協作');
    await T('d-sim-replies').click(); await confirmOk();
    await page.waitForFunction(() => document.querySelector('[data-testid="d-collab"]')?.textContent?.includes('4 / 6'), null, { timeout: 10000 });
    expect((await text('d-dept-qa')).includes('待回覆') && (await text('d-dept-rd')).includes('等待客戶'), '部門狀態錯誤');
    await shot('12_D_replies_p12.png');
  });
  await step('決策：中文決策對應日文草稿；人工改寫 8%／1,000 本／12/18 觸發 3 項衝突', async () => {
    await openTab('草稿');
    expect((await text('d-zh-meaning')).includes('原規格 3%'), '中文決策錯誤');
    await T('d-open-formal').click();
    expect((await T('d-formal-text').inputValue()).includes('3％のお値引き'), '日文草稿未同步');
    await T('d-bad-draft').click();
    await T('d-run-check').click();
    await page.waitForFunction(() => document.querySelectorAll('[data-testid="d-issue"]').length === 3, null, { timeout: 10000 });
    await shot('13_D_check_p14.png');
    await page.getByRole('button', { name: '返回草稿修正（依決策重產）' }).click();
    await T('d-run-check').click();
    await page.waitForFunction(() => !document.querySelector('[data-testid="d-send"]')?.disabled, null, { timeout: 10000 });
    await T('d-send').click(); await confirmOk();
  });
  await step('跟進：客戶接受 3% 只關閉折扣事項', async () => {
    await T('d-sim-customer').click();
    await page.waitForFunction(() => document.querySelector('[data-testid="fs-D-DISC"]')?.textContent?.includes('已確認'), null, { timeout: 10000 });
    for (const id of ['fs-D-SPEC', 'fs-D-SUP', 'fs-D-PRICE', 'fs-D-QA', 'fs-D-ETA']) expect((await text(id)) !== '已確認', `${id} 不應被關閉`);
    await shot('14_D_follow_p15.png');
  });
  await step('語意搜尋：客戶改口後標示最新數值與已取代，並提示折扣有新舊兩個數值', async () => {
    await openTab('搜尋');
    await page.getByTestId('search-example').filter({ hasText: '客戶想要多少折扣' }).click();
    await T('value-conflict').waitFor({ timeout: 5000 });
    const vc = await text('value-conflict');
    expect(vc.includes('8%') && vc.includes('3%') && vc.includes('#151・最新'), '衝突提示應列出 8% → 3%（#151 最新）：' + vc);
    const hits = await T('search-hit').allInnerTexts();
    const iNew = hits.findIndex((h) => h.includes('#151'));
    const iOld = hits.findIndex((h) => h.includes('已被 #151 取代'));
    expect(iNew >= 0 && iOld >= 0 && iNew < iOld, `最新 #151 應排在已取代的 #142 前（${iNew} / ${iOld}）`);
    await shot('14a_D_search_conflict.png');
    await T('vc-step-#151').click();
    await T('mailview-#151').waitFor();
  });

  // ---------------- 重置、小視窗 ----------------
  console.log('\n[共用] 重置與小視窗');
  await step('單案重置（B）不影響 A', async () => {
    await T('side-case-B').click();
    await T('reset-case').click(); await confirmOk();
    await T('mailview-B-10').waitFor();
    expect(await inboxCount('B-SIM-01') === 0, 'B 重置後仍有 B-SIM-01');
    expect(await inboxCount('D-15') === 1, 'A 的 D-15 不應被清除');
    await T('inbox-mail-D-15').click();
    await openTab('跟進');
    expect((await text('fs-A-SIGN')) === '已完成', 'A 不應被 B 重置影響');
  });
  await step('設定頁「重置全部情境」可重演兩案', async () => {
    await T('nav-settings').click();
    await T('reset-all').click();
    await page.getByRole('button', { name: '取消' }).click();
    await toOverview(); await T('go-A').click(); await openTab('跟進');
    expect((await text('fs-A-SIGN')) === '已完成', '取消重置不應清除');
    await T('nav-settings').click(); await T('reset-all').click(); await confirmOk();
    await T('overview').waitFor();
    await T('go-A').click(); await openTab('跟進');
    expect((await text('fs-A-SIGN')) === '等待前置', '重置後 A 簽章狀態應回到等待前置');
  });
  await step('自動演示：聚光燈、虛擬游標、說明卡、暫停／繼續／上一步／下一步／退出', async () => {
    await T('side-case-B').click().catch(async () => { await toOverview(); await T('go-B').click(); });
    await T('demo-toggle').click();
    await T('demo-bar').waitFor();
    // 聚光燈先捲動並框住「版本比對」，虛擬游標移到按鈕上，說明卡含目前動作／目的／預期
    await T('spotlight').waitFor();
    await page.waitForFunction(() => document.querySelector('[data-testid="spot-now"]')?.textContent?.includes('版本比對'), null, { timeout: 6000 });
    await T('v-cursor').waitFor();
    const call = await text('spot-callout');
    expect(call.includes('目的') && call.includes('預期'), '說明卡應含目的與預期');
    await page.waitForTimeout(900);
    const box = await T('spotlight').boundingBox(); const btn = await T('compare-versions').boundingBox();
    expect(box && btn && box.x <= btn.x + 1 && box.y <= btn.y + 1 && box.x + box.width >= btn.x + btn.width - 1 && box.y + box.height >= btn.y + btn.height - 1, '聚光燈應框住「版本比對」按鈕');
    expect(await page.locator('.spot-mask').count() === 1, '應有半透明遮罩');
    await shot('16a_spotlight_target.png');
    // 暫停：停留不前進；繼續：自動點擊並完成版本比對
    await T('tour-pause').click();
    expect((await text('demo-bar')).includes('已暫停'), '應顯示已暫停');
    await page.waitForTimeout(2500);
    expect(await T('b-compare').count() === 0, '暫停時不應執行操作');
    await T('tour-resume').click();
    await T('b-compare').waitFor({ timeout: 20000 });
    await page.waitForFunction(() => document.querySelector('[data-testid="spot-callout"]')?.textContent?.includes('結果'), null, { timeout: 20000 });
    await shot('16b_spotlight_result.png');
    // 下一步：跳過停留，前進到「回到附件來源」並自動打開儲存格
    await T('tour-next').click();
    await T('cell-hit').waitFor({ timeout: 20000 });
    await page.waitForFunction(() => document.querySelector('[data-testid="demo-bar"]')?.textContent?.includes('產生回覆草稿'), null, { timeout: 20000 });
    // 上一步：回看上一步結果（不重做）
    await T('tour-prev').click();
    await page.waitForFunction(() => document.querySelector('[data-testid="spot-callout"]')?.textContent?.includes('回看'), null, { timeout: 6000 });
    expect((await text('demo-bar')).includes('3/7'), '上一步應回到第 3 步');
    await T('spot-toggle').click();
    expect(await T('spotlight').count() === 0 && await page.locator('.spot-mask').count() === 0, '關閉聚光燈後遮罩應消失');
    await T('spot-toggle').click();
    await shot('16_demo_mode.png');
    // 控制列可拖曳移動，雙擊把手回到底部
    const b0 = await T('demo-bar').boundingBox(); const g = await T('tour-grip').boundingBox();
    await page.mouse.move(g.x + g.width / 2, g.y + g.height / 2); await page.mouse.down();
    await page.mouse.move(g.x + 40, 140, { steps: 8 }); await page.mouse.up();
    const b1 = await T('demo-bar').boundingBox();
    expect(b1.y < b0.y - 200, `拖曳後控制列應移到上方（${Math.round(b0.y)} → ${Math.round(b1.y)}）`);
    expect((await text('demo-bar')).includes('3/7'), '拖曳不應影響演示進度');
    await T('tour-grip').dblclick(); await page.waitForTimeout(500);
    const b2 = await T('demo-bar').boundingBox();
    expect(Math.abs(b2.y - b0.y) < 4, `雙擊把手應回到底部（${Math.round(b0.y)} vs ${Math.round(b2.y)}）`);
    // 收起控制列：只剩小膠囊（含進度），按 H 或點膠囊展開；通知可暫時隱藏
    await T('tour-hide').click();
    expect(await T('tour-prev').count() === 0 && await T('tour-show').count() === 1, '收起後應只剩小膠囊');
    expect((await text('tour-show')).includes('3/7'), '小膠囊應顯示進度');
    await shot('16c_demo_mini.png');
    await page.keyboard.press('h');
    expect(await T('tour-prev').count() === 1, '按 H 應展開控制列');
    await T('tour-hide').click(); await T('tour-show').click();
    expect(await T('tour-prev').count() === 1, '點小膠囊應展開控制列');
    await T('toast-toggle').click();
    expect(await page.locator('.toasts').evaluate((e) => getComputedStyle(e).display) === 'none', '關閉通知後右下角通知應隱藏');
    await T('toast-toggle').click();
    expect(await page.locator('.toasts').evaluate((e) => getComputedStyle(e).display) !== 'none', '開啟通知後應恢復顯示');
    // 逐步模式：按繼續只做一步，停在結果等講者按下一步
    await T('step-mode').click();
    await T('tour-resume').click();
    await page.waitForFunction(() => document.querySelector('[data-testid="demo-bar"]')?.textContent?.includes('按 ⏭ 下一步'), null, { timeout: 30000 });
    const s1 = await text('demo-bar'); await page.waitForTimeout(3500);
    expect((await text('demo-bar')) === s1, '逐步模式下不應自動前進');
    await T('step-mode').click();
    // 退出：遮罩、光暈、游標、說明卡、控制列全部移除
    await T('tour-exit').click();
    const left = await page.locator('[data-testid="spotlight"], .spot-mask, [data-testid="v-cursor"], [data-testid="spot-callout"], [data-testid="demo-bar"], .click-ripple').count();
    expect(left === 0, `退出後不應殘留演示元素（剩 ${left}）`);
  });
  await step('小視窗欄位切換', async () => {
    await page.setViewportSize({ width: 900, height: 820 });
    await T('pane-ai').click();
    expect(await T('ai-panel').isVisible() && !(await T('mail-list').isVisible()), 'AI 欄未切換');
    await T('pane-list').click();
    expect(await T('mail-list').isVisible(), '列表欄未切換');
    await shot('15_small_window.png');
    await page.setViewportSize({ width: 1536, height: 864 });
  });
  await step('瀏覽器主控台無錯誤、證據引文皆可定位', async () => {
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
