// 靜態檢查：介面中所有郵件證據引文（evM('ID', '引文')）都必須出現在對應原信內文（原文或中文翻譯）；
// 附件儲存格（evA）必須存在於試算表、附件章節（evF）必須是 PDF／DOCX 的章節標題。
// 資料來源：src/source-data-v2.json（Demo v2）＋各案演示流程中回放的模擬回信。
import fs from 'node:fs';
const data = JSON.parse(fs.readFileSync('src/source-data-v2.json', 'utf8'));
const FILES = ['src/caseA.tsx', 'src/caseB.tsx', 'src/caseD.tsx', 'src/Workspace.tsx', 'src/tour.tsx'];
const bodies = new Map();
for (const m of data.mails) bodies.set(m.id, `${m.subject}\n${m.subjectZh ?? ''}\n${m.body}\n${m.bodyZh ?? ''}`);
// 模擬回信：寫在各案程式中（SIM_MAIL），一併納入
const unq = (s) => s.replace(/\\n/g, '\n').replace(/\\'/g, "'");
for (const f of FILES) {
  const src = fs.readFileSync(f, 'utf8');
  for (const m of src.matchAll(/id: '([A-Z]+-\d+)', case: '[ABD]'[\s\S]*?body: '((?:[^'\\]|\\.)*)'(?:,\s*bodyZh: '((?:[^'\\]|\\.)*)')?/g)) {
    if (!bodies.has(m[1])) bodies.set(m[1], unq(m[2]) + '\n' + unq(m[3] ?? ''));
  }
}
let bad = 0; let n = 0;
for (const f of FILES) {
  const src = fs.readFileSync(f, 'utf8');
  for (const m of src.matchAll(/\bevM\('([^']+)',\s*'([^']+)'/g)) {
    n++;
    const body = bodies.get(m[1]);
    if (body == null || !body.includes(m[2])) { bad++; console.log('✗ mail', f, m[1], m[2]); }
  }
  for (const m of src.matchAll(/\bevA\('([^']+)',\s*'([^']+)'/g)) {
    n++;
    const a = data.attachments.find((x) => x.id === m[1]);
    if (!a?.xlsx || !(m[2] in a.xlsx.cells)) { bad++; console.log('✗ cell', f, m[1], m[2]); }
  }
  for (const m of src.matchAll(/\bevF\('([^']+)',\s*'([^']+)'/g)) {
    n++;
    const a = data.attachments.find((x) => x.id === m[1]);
    if (!a?.doc?.sections.some((s) => s.heading === m[2])) { bad++; console.log('✗ field', f, m[1], m[2]); }
  }
  // 導覽與演示中直接開啟的引文、章節（openEvidence／setCenter）
  for (const m of src.matchAll(/kind: 'mail', id: '([A-Z]+-\d+)', quote: '([^']+)'/g)) {
    n++;
    if (!bodies.get(m[1])?.includes(m[2])) { bad++; console.log('✗ quote', f, m[1], m[2]); }
  }
  for (const m of src.matchAll(/kind: 'att', id: '([A-Z]+-F\d+)', field: '([^']+)'/g)) {
    n++;
    const a = data.attachments.find((x) => x.id === m[1]);
    if (!a?.doc?.sections.some((s) => s.heading === m[2])) { bad++; console.log('✗ field', f, m[1], m[2]); }
  }
}
console.log(`證據檢查：${n} 筆，${bad} 筆無法定位`);
process.exit(bad ? 1 : 0);
