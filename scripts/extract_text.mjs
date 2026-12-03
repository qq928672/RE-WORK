// 將 PDF 逐頁抽出文字（依 y 座標組行），輸出到指定資料夾，供人工檢閱與 build_data 使用。
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import fs from 'node:fs';
import path from 'node:path';

export async function pdfPages(file) {
  const data = new Uint8Array(fs.readFileSync(file));
  const doc = await getDocument({
    data,
    cMapUrl: path.resolve('node_modules/pdfjs-dist/cmaps') + '/',
    cMapPacked: true,
    standardFontDataUrl: path.resolve('node_modules/pdfjs-dist/standard_fonts') + '/',
    verbosity: 0,
  }).promise;
  const pages = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const tc = await page.getTextContent();
    const rows = new Map();
    for (const it of tc.items) {
      if (!('str' in it)) continue;
      const y = Math.round(it.transform[5] / 2) * 2;
      if (!rows.has(y)) rows.set(y, []);
      rows.get(y).push({ x: it.transform[4], s: it.str });
    }
    const lines = [...rows.entries()]
      .sort((a, b) => b[0] - a[0])
      .map(([, arr]) => arr.sort((a, b) => a.x - b.x).map((a) => a.s).join('').trimEnd())
      .filter((l) => l.trim().length);
    pages.push(lines.join('\n'));
  }
  return pages;
}

if (process.argv[1] && process.argv[1].endsWith('extract_text.mjs')) {
  const [, , outDir, ...files] = process.argv;
  fs.mkdirSync(outDir, { recursive: true });
  for (const f of files) {
    const pages = await pdfPages(f);
    const out = pages.map((p, i) => `===== PAGE ${i + 1} =====\n${p}`).join('\n\n');
    fs.writeFileSync(path.join(outDir, path.basename(f) + '.txt'), out, 'utf8');
    console.log(path.basename(f), pages.length, 'pages');
  }
}
