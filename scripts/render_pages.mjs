// 將 PDF 指定頁渲染成 PNG（供畫面比對）。用法：node scripts/render_pages.mjs <pdf> <outDir> <pages...>
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { createCanvas } from '@napi-rs/canvas';
import fs from 'node:fs';
import path from 'node:path';

const [, , file, outDir, ...pageArgs] = process.argv;
fs.mkdirSync(outDir, { recursive: true });
const doc = await getDocument({
  data: new Uint8Array(fs.readFileSync(file)),
  cMapUrl: path.resolve('node_modules/pdfjs-dist/cmaps') + '/',
  cMapPacked: true,
  standardFontDataUrl: path.resolve('node_modules/pdfjs-dist/standard_fonts') + '/',
  verbosity: 0,
}).promise;
const pages = pageArgs.length ? pageArgs.map(Number) : [...Array(doc.numPages).keys()].map((i) => i + 1);
for (const n of pages) {
  const page = await doc.getPage(n);
  const vp = page.getViewport({ scale: 1.6 });
  const canvas = createCanvas(Math.ceil(vp.width), Math.ceil(vp.height));
  const ctx = canvas.getContext('2d');
  await page.render({ canvasContext: ctx, viewport: vp }).promise;
  const out = path.join(outDir, `p${String(n).padStart(2, '0')}.png`);
  fs.writeFileSync(out, canvas.toBuffer('image/png'));
  console.log(out);
}
