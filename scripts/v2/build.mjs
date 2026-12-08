// 產生 Demo v2 示範資料：9 份實際附件（PDF／DOCX／XLSX）與 src/source-data-v2.json
// 用法：node scripts/v2/build.mjs
// PDF 由 Playwright（Chromium）列印 HTML（中文用新細明體：微軟正黑體嵌入後抽字會變成康熙部首，影響搜尋索引）；DOCX 以 OOXML＋ZIP 組成；XLSX 用 xlsx 套件。不需額外套件。
import fs from 'node:fs';
import zlib from 'node:zlib';
import path from 'node:path';
import XLSX from 'xlsx';
import { chromium } from 'playwright';
import { ATTACHMENTS, MAILS, PEOPLE, PROJECTS, grp, who } from './content.mjs';

const OUT = path.resolve('public/sources/v2');
fs.mkdirSync(OUT, { recursive: true });
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const ext = (a) => a.type;
const fileOf = (a) => `${a.id}.${ext(a)}`;

// ---------- PDF ----------
function pdfHtml(a) {
  const font = a.lang === 'EN' ? "'Segoe UI', Arial, sans-serif" : "PMingLiU, MingLiU, serif";
  return `<!DOCTYPE html><html lang="${a.lang === 'EN' ? 'en' : 'zh-Hant'}"><head><meta charset="utf-8"><title>${esc(a.title)}</title>
<style>
  @page { size: A4; margin: 22mm 20mm; }
  body { font-family: ${font}; color: #1d1f1c; font-size: 11pt; line-height: 1.65; }
  h1 { font-size: 17pt; margin: 0 0 6px; }
  .meta { color: #5b6057; font-size: 9pt; border-bottom: 1.5px solid #1d1f1c; padding-bottom: 8px; margin-bottom: 14px; }
  h2 { font-size: 12pt; margin: 16px 0 4px; }
  p { margin: 2px 0; }
  .foot { margin-top: 28px; color: #8a8f85; font-size: 8pt; }
</style></head><body>
<h1>${esc(a.title)}</h1>
<div class="meta">${esc(a.meta)}</div>
${a.sections.map((s) => `<h2>${esc(s.heading)}</h2>${s.paragraphs.map((p) => `<p>${esc(p)}</p>`).join('')}`).join('\n')}
<div class="foot">${a.lang === 'EN' ? 'Fictional demo document – RE:WORK' : '虛構示範文件｜RE:WORK'}</div>
</body></html>`;
}

// ---------- DOCX ----------
function docxBuffer(a) {
  const run = (t, { bold = false, size = 22, color } = {}) =>
    `<w:r><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:eastAsia="Microsoft JhengHei"/>${bold ? '<w:b/>' : ''}${color ? `<w:color w:val="${color}"/>` : ''}<w:sz w:val="${size}"/></w:rPr><w:t xml:space="preserve">${esc(t)}</w:t></w:r>`;
  const para = (inner, after = 80) => `<w:p><w:pPr><w:spacing w:after="${after}"/></w:pPr>${inner}</w:p>`;
  const body = [
    para(run(a.title, { bold: true, size: 32 }), 120),
    para(run(a.meta, { size: 18, color: '5B6057' }), 240),
    ...a.sections.flatMap((s) => [para(run(s.heading, { bold: true, size: 24 }), 60), ...s.paragraphs.map((p) => para(run(p)))]),
    para(run(a.lang === 'EN' ? 'Fictional demo document – RE:WORK' : '虛構示範文件｜RE:WORK', { size: 16, color: '8A8F85' }), 0),
  ].join('');
  const files = {
    '[Content_Types].xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>`,
    '_rels/.rels': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>`,
    'docProps/core.xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>${esc(a.title)}</dc:title><dc:creator>RE:WORK Demo</dc:creator></cp:coreProperties>`,
    'word/document.xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1260" w:right="1134" w:bottom="1260" w:left="1134" w:header="567" w:footer="567" w:gutter="0"/></w:sectPr></w:body></w:document>`,
  };
  return zipFiles(Object.entries(files).map(([name, xml]) => [name, Buffer.from(xml, 'utf8')]));
}

/** 最小 ZIP 寫入（deflate），供 DOCX 使用 */
function zipFiles(entries) {
  const locals = []; const centrals = []; let offset = 0;
  for (const [name, data] of entries) {
    const n = Buffer.from(name, 'utf8'); const comp = zlib.deflateRawSync(data); const crc = zlib.crc32(data);
    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(0x0800, 6); lh.writeUInt16LE(8, 8);
    lh.writeUInt16LE(0, 10); lh.writeUInt16LE(0x5b21, 12); lh.writeUInt32LE(crc, 14); lh.writeUInt32LE(comp.length, 18); lh.writeUInt32LE(data.length, 22);
    lh.writeUInt16LE(n.length, 26); lh.writeUInt16LE(0, 28);
    const ch = Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(0x0800, 8); ch.writeUInt16LE(8, 10);
    ch.writeUInt16LE(0, 12); ch.writeUInt16LE(0x5b21, 14); ch.writeUInt32LE(crc, 16); ch.writeUInt32LE(comp.length, 20); ch.writeUInt32LE(data.length, 24);
    ch.writeUInt16LE(n.length, 28); ch.writeUInt32LE(offset, 42);
    locals.push(lh, n, comp); centrals.push(ch, n);
    offset += 30 + n.length + comp.length;
  }
  const cd = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(entries.length, 8); end.writeUInt16LE(entries.length, 10); end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, cd, end]);
}

// ---------- XLSX ----------
function xlsxCells(rows) {
  const cells = {};
  rows.forEach((r, i) => r.forEach((v, j) => { if (v !== '' && v != null) cells[XLSX.utils.encode_cell({ r: i, c: j })] = String(v); }));
  return cells;
}
function writeXlsx(a, file) {
  const ws = XLSX.utils.aoa_to_sheet(a.rows);
  ws['!merges'] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: 2 } }];
  ws['!cols'] = [{ wch: 26 }, { wch: 30 }, { wch: 40 }];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, a.sheet);
  XLSX.writeFile(wb, file);
}

// ---------- 產生 ----------
const browser = await chromium.launch();
const page = await browser.newPage();
for (const a of ATTACHMENTS) {
  const file = path.join(OUT, fileOf(a));
  if (a.type === 'pdf') { await page.setContent(pdfHtml(a), { waitUntil: 'load' }); await page.pdf({ path: file, format: 'A4', printBackground: true }); }
  else if (a.type === 'docx') fs.writeFileSync(file, docxBuffer(a));
  else writeXlsx(a, file);
  console.log(`附件 ${a.id} → ${path.relative(process.cwd(), file)}（${fs.statSync(file).size} bytes）`);
}
await browser.close();

// ---------- JSON ----------
const mails = MAILS.map((m) => {
  const p = PEOPLE[m.from];
  return {
    id: m.id, case: m.case, date: m.date, time: m.time, subject: m.subject, ...(m.subjectZh ? { subjectZh: m.subjectZh } : {}),
    from: who(m.from), to: m.to.map(who).join('、'), fromDept: p.org ? '客戶' : p.dept, fromName: p.name,
    body: m.body, ...(m.bodyZh ? { bodyZh: m.bodyZh } : {}), ...(m.lang ? { lang: m.lang } : {}),
    attachments: (m.attachments ?? []).map((id) => ({ id, fileName: ATTACHMENTS.find((a) => a.id === id).fileName })),
    page: 0, locator: `示範資料 v2｜${m.id}`, group: grp(m.from),
  };
});
const attachments = ATTACHMENTS.map((a) => ({
  id: a.id, case: a.case, mailId: a.mailId, type: a.type, fileName: a.fileName, url: `sources/v2/${fileOf(a)}`, ...(a.lang ? { lang: a.lang } : {}),
  ...(a.type === 'xlsx'
    ? { xlsx: { sheet: a.sheet, range: XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: a.rows.length - 1, c: 2 } }), merges: ['A1:C1'], cells: xlsxCells(a.rows) } }
    : { doc: { title: a.title, meta: a.meta, sections: a.sections } }),
}));
const out = {
  generatedAt: new Date().toISOString(),
  note: '虛構示範資料（Demo v2，依 REWORK_Demo企劃書_v1.1）；英文信的中文翻譯為示範預置內容。',
  projects: PROJECTS,
  people: PEOPLE,
  mails,
  attachments,
};
fs.writeFileSync('src/source-data-v2.json', JSON.stringify(out, null, 2) + '\n');
console.log(`資料檔 src/source-data-v2.json：信件 ${mails.length} 封、附件 ${attachments.length} 份`);
