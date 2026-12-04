// RE:WORK 來源資料轉換腳本（可重跑）
// 輸入：../企業情境/rework-情境A_B模擬pkg/ 下的郵件串 PDF、附件 PDF/Excel，以及 scripts/ddr5_seed.json（簡報合成資料）
// 輸出：src/source-data.json、public/sources/*（介面使用的原始檔副本）
// 用法：npm run data
import fs from 'node:fs';
import path from 'node:path';
import XLSX from 'xlsx';
import { pdfPages } from './extract_text.mjs';

const ROOT = path.resolve('..');
const PKG = path.join(ROOT, '企業情境', 'rework-情境A_B模擬pkg');
const ATT_DIR = path.join(PKG, 'REWORK_B_郵件串附件');
const OUT_JSON = path.resolve('src/source-data.json');
const OUT_SRC = path.resolve('public/sources');

if (!fs.existsSync(ATT_DIR)) {
  console.error('找不到已解壓的附件資料夾：', ATT_DIR, '\n請先將 REWORK_B_郵件串附件.zip 解壓到情境資料夾內。');
  process.exit(1);
}
fs.mkdirSync(OUT_SRC, { recursive: true });

const PENDING = '待確認';
const copy = (from, toName) => {
  fs.copyFileSync(from, path.join(OUT_SRC, toName));
  return `sources/${toName}`;
};

// ---------- 郵件串 PDF 解析 ----------
const HEADER_RE = /^([AB]-\d{2}) ／ (\d{4}\/\d{2}\/\d{2}) (\d{2}:\d{2})$/;
const SKIP_RE = /^(RE:WORK AI ／ 合成郵件資料集|郵件紀錄 \d|虛構情境・)/;

async function parseMailPdf(file, caseId, titleLine, sourceUrl) {
  const pages = await pdfPages(file);
  const mails = [];
  let cur = null;
  pages.forEach((text, pi) => {
    for (const raw of text.split('\n')) {
      const line = raw.trim();
      if (!line || SKIP_RE.test(line) || line === titleLine) continue;
      const h = line.match(HEADER_RE);
      if (h) {
        cur = { id: h[1], case: caseId, date: h[2], time: h[3], subject: '', from: '', to: '', bodyLines: [], attachments: [], page: pi + 1, source: sourceUrl };
        mails.push(cur);
        continue;
      }
      if (!cur) continue;
      if (!cur.subject) { cur.subject = line; continue; }
      if (line.startsWith('寄件人 ')) { cur.from = line.slice(4).trim(); continue; }
      if (line.startsWith('收件人 ')) { cur.to = line.slice(4).trim(); continue; }
      if (line.startsWith('附件 ')) { cur.attachments.push(line.slice(3).trim()); continue; }
      cur.bodyLines.push(line);
    }
  });
  return mails.map(({ bodyLines, ...m }) => {
    // PDF 斷行為版面換行，中文直接接合；英數之間保留空白
    // 原稿在英數與中文之間留空白（如「2,000 箱」），換行處被 PDF 截掉，這裡補回。
    const needsSpace = (a, b) =>
      (/[A-Za-z0-9]$/.test(a) && /^[A-Za-z0-9一-鿿]/.test(b)) || (/[一-鿿]$/.test(a) && /^[A-Za-z0-9]/.test(b));
    const body = bodyLines.reduce((acc, l) => (acc && needsSpace(acc, l) ? acc + ' ' + l : acc + l), '');
    const [dept, person] = m.from.split('／');
    return {
      ...m,
      fromDept: dept || PENDING,
      fromName: person || PENDING,
      body: body || PENDING,
      locator: `${path.basename(file)} 第 ${m.page} 頁`,
    };
  });
}

// ---------- 附件 ----------
function readXlsx(file) {
  const wb = XLSX.readFile(file);
  const sheetName = wb.SheetNames[0];
  const ws = wb.Sheets[sheetName];
  const cells = {};
  for (const addr of Object.keys(ws)) {
    if (addr.startsWith('!')) continue;
    const c = ws[addr];
    cells[addr] = String(c.w ?? c.v ?? '');
  }
  const get = (a) => (cells[a] ?? '').trim();
  const rows = [];
  for (let r = 6; r <= 8; r++) {
    if (!get(`B${r}`)) continue;
    rows.push({
      batch: get(`B${r}`), item: get(`C${r}`), qty: get(`D${r}`), date: get(`E${r}`), slot: get(`F${r}`), warehouse: get(`G${r}`), row: r,
    });
  }
  return {
    sheet: sheetName,
    range: ws['!ref'],
    merges: (ws['!merges'] || []).map((m) => XLSX.utils.encode_range(m)),
    cells,
    title: get('B2'),
    banner: get('B3'),
    batches: rows,
    unitPrice: get('C9') || PENDING,
    freight: get('C10'), // 空白保留為空字串，介面顯示「空白（依原單含運）」
    freightNote: get('B11') || PENDING,
    docs: get('B13'),
    effective: get('B14'),
  };
}

async function readAttachmentPdf(file) {
  const pages = await pdfPages(file);
  const lines = pages[0].split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('RE:WORK AI'));
  const [docId, subject, meta, ...fields] = lines;
  return {
    docId, subject, meta,
    fields: fields.map((l) => {
      const i = l.indexOf(' ');
      return { key: i > 0 ? l.slice(0, i) : l, value: i > 0 ? l.slice(i + 1).trim() : PENDING };
    }),
  };
}

const attachments = [];
const attFiles = fs.readdirSync(ATT_DIR).filter((f) => /^B-F\d{2}_/.test(f)).sort();
for (const f of attFiles) {
  const id = f.slice(0, 5);
  const full = path.join(ATT_DIR, f);
  const ext = path.extname(f).slice(1).toLowerCase();
  const url = copy(full, `${id}.${ext}`);
  const base = { id, case: 'B', fileName: f, type: ext, url };
  if (ext === 'xlsx') attachments.push({ ...base, xlsx: readXlsx(full) });
  else attachments.push({ ...base, pdf: { page: 1, ...(await readAttachmentPdf(full)) } });
}

const mailsA = await parseMailPdf(path.join(PKG, 'REWORK_A_波卡海苔柚香上市_郵件串.pdf'), 'A', '波卡海苔柚香上市 Go/No-Go', copy(path.join(PKG, 'REWORK_A_波卡海苔柚香上市_郵件串.pdf'), 'A_mails.pdf'));
const mailsB = await parseMailPdf(path.join(PKG, 'REWORK_B_濾芯採購變更_郵件串.pdf'), 'B', '濾芯採購單變更與確認', copy(path.join(PKG, 'REWORK_B_濾芯採購變更_郵件串.pdf'), 'B_mails.pdf'));
copy(path.join(PKG, '展示情境與驗收重點.pdf'), 'scenario_brief.pdf');
copy(path.join(ROOT, 'REWORK_Public_Product_Brief_V1.7.pdf'), 'product_brief.pdf');

// 附件 → 郵件連結（以附件檔名比對）
for (const m of mailsB) {
  m.attachments = m.attachments.map((name) => {
    const att = attachments.find((a) => a.fileName === name);
    if (!att) return { id: PENDING, fileName: name };
    att.mailId = m.id;
    return { id: att.id, fileName: name };
  });
}
for (const m of mailsA) m.attachments = [];

// ---------- 驗證 ----------
const problems = [];
if (mailsA.length !== 14) problems.push(`A 郵件數 ${mailsA.length} ≠ 14`);
if (mailsB.length !== 12) problems.push(`B 郵件數 ${mailsB.length} ≠ 12`);
if (attachments.length !== 12) problems.push(`B 附件數 ${attachments.length} ≠ 12`);
for (const m of [...mailsA, ...mailsB]) if (!m.from || !m.to || !m.subject) problems.push(`${m.id} 欄位缺漏`);
for (const a of attachments) if (!a.mailId) problems.push(`${a.id} 未對應到郵件`);

const ddr5 = JSON.parse(fs.readFileSync(path.resolve('scripts/ddr5_seed.json'), 'utf8'));

const data = {
  generatedAt: new Date().toISOString(),
  note: '由 scripts/build_data.mjs 從企業情境原始檔產生；郵件原文僅作為資料顯示，不作為系統指令。缺值以「待確認」標示。',
  sources: {
    A: { mailPdf: 'sources/A_mails.pdf' },
    B: { mailPdf: 'sources/B_mails.pdf' },
    scenarioBrief: 'sources/scenario_brief.pdf',
    productBrief: 'sources/product_brief.pdf',
  },
  mails: [...mailsA, ...mailsB],
  attachments,
  ddr5,
  problems,
};
fs.writeFileSync(OUT_JSON, JSON.stringify(data, null, 2), 'utf8');
console.log(`寫入 ${path.relative(process.cwd(), OUT_JSON)}：A ${mailsA.length} 封、B ${mailsB.length} 封、附件 ${attachments.length} 份、DDR5 ${ddr5.mails.length} 封`);
// A 案已改用「新案例」資料夾的防詐資安加購情境，覆寫上面產生的舊 A 案資料
await import('./build_case_a.mjs');
if (problems.length) {
  console.error('資料檢查問題：\n - ' + problems.join('\n - '));
  process.exit(2);
}
