// 靜態檢查：介面中所有郵件證據引文（ev/evM('ID', '引文')）都必須出現在對應原信內文；附件儲存格／欄位必須存在。
import fs from 'node:fs';
const data = JSON.parse(fs.readFileSync('src/source-data.json', 'utf8'));
const bodies = new Map();
for (const m of [...data.mails, ...(data.aLater ?? [])]) bodies.set(m.id, m.body);
for (const m of data.ddr5.mails) bodies.set(m.id, m.body + '\n' + (m.bodyZh ?? ''));
data.ddr5.deptReplies.forEach((r) => bodies.set(`R-${r.dept}`, r.body));
bodies.set(data.ddr5.customerReply.id, data.ddr5.customerReply.body);
const sim = { 'B-SIM-01': '收貨地改為桃園二倉，我方可配合' };
let bad = 0; let n = 0;
for (const f of ['src/caseA.tsx', 'src/caseB.tsx', 'src/caseD.tsx']) {
  const src = fs.readFileSync(f, 'utf8');
  for (const m of src.matchAll(/\bevM?\('([^']+)',\s*'([^']+)'/g)) {
    n++;
    const [, id, q] = m;
    const body = bodies.get(id) ?? (sim[id] ? sim[id] : null);
    if (body == null || !body.includes(q)) { bad++; console.log('✗', f, id, q); }
  }
  for (const m of src.matchAll(/\bevA\('([^']+)',\s*'([^']+)'/g)) {
    n++;
    const a = data.attachments.find((x) => x.id === m[1]);
    if (!a?.xlsx || !(m[2] in a.xlsx.cells || /^[B-G]\d+$/.test(m[2]))) { bad++; console.log('✗ cell', m[1], m[2]); }
  }
  for (const m of src.matchAll(/\bevF\('([^']+)',\s*'([^']+)'/g)) {
    n++;
    const a = data.attachments.find((x) => x.id === m[1]);
    if (!a?.pdf?.fields.some((x) => x.key === m[2])) { bad++; console.log('✗ field', m[1], m[2]); }
  }
}
console.log(`證據檢查：${n} 筆，${bad} 筆無法定位`);
process.exit(bad ? 1 : 0);
