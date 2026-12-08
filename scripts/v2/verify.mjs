// 驗證 Demo v2 附件：檔案可解析、關鍵事實可抽取、附件專屬事實未出現在信件正文、信件與附件關聯一致
// 用法：node scripts/v2/verify.mjs（先執行 node scripts/v2/build.mjs）
import fs from 'node:fs';
import XLSX from 'xlsx';
import { pdfPages } from '../extract_text.mjs';

const data = JSON.parse(fs.readFileSync('src/source-data-v2.json', 'utf8'));
let fail = 0;
const ok = (cond, msg) => { console.log(`  ${cond ? '✓' : '✗'} ${msg}`); if (!cond) fail++; };

/** 各附件必須能從「實際檔案」抽出的關鍵事實 */
const FACTS = {
  'HR-F01': ['員工主檔', '請假管理', '單層審核'],
  'HR-F02': ['組織層級對照表', '雙層審核', '月班表'],
  'HR-F03': ['雙層審核', '薪資匯出延至下一期', '取代 v1.0'],
  'SG-F01': ['100 user licenses', 'SSO', 'confirm availability'],
  'SG-F02': ['20%', '10%', '內部成本', '不得對外揭露'],
  'SG-F03': ['thirty (30) days', 'NOT APPROVED', 'legal review'],
  'EC-F01': ['受影響訂單數', '37', '非遺失'],
  'EC-F02': ['進度', '不保證固定修復時限', '補償'],
  'EC-F03': ['每 2 小時', '10:00', '不是修復完成時間', '未核准任何補償'],
};
/** 附件專屬事實：只能在附件中出現 */
const ATT_ONLY = [
  { att: 'HR-F02', re: /組織層級對照表/ },
  { att: 'SG-F03', re: /30\s*(日|天|days?)|thirty/i },
  { att: 'EC-F01', re: /37/ },
];

async function textOf(a) {
  const file = `public/${a.url}`;
  if (a.type === 'pdf') return (await pdfPages(file)).join('\n');
  if (a.type === 'xlsx') {
    const wb = XLSX.readFile(file);
    const ws = wb.Sheets[wb.SheetNames[0]];
    return XLSX.utils.sheet_to_csv(ws);
  }
  const zip = XLSX.CFB.read(fs.readFileSync(file), { type: 'buffer' });
  const names = zip.FullPaths.map((p) => p.replace(/^Root Entry\//, '')).filter((p) => p && !p.endsWith('/'));
  for (const need of ['[Content_Types].xml', '_rels/.rels', 'word/document.xml']) if (!names.includes(need)) throw new Error(`缺少 ${need}`);
  const doc = XLSX.CFB.find(zip, '/word/document.xml');
  const xml = Buffer.from(doc.content).toString('utf8');
  if (!/^<\?xml/.test(xml) || !xml.includes('</w:document>')) throw new Error('document.xml 不完整');
  return [...xml.matchAll(/<w:t[^>]*>([^<]*)<\/w:t>/g)].map((m) => m[1].replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')).join('\n');
}

console.log('附件檔案與關鍵事實');
const texts = {};
for (const a of data.attachments) {
  const file = `public/${a.url}`;
  const exists = fs.existsSync(file) && fs.statSync(file).size > 1000;
  ok(exists, `${a.id} ${a.fileName}：檔案存在（${exists ? fs.statSync(file).size : 0} bytes）`);
  if (!exists) continue;
  try {
    texts[a.id] = await textOf(a);
    const miss = FACTS[a.id].filter((f) => !texts[a.id].includes(f));
    ok(miss.length === 0, `${a.id}：可解析，關鍵事實 ${FACTS[a.id].length - miss.length}/${FACTS[a.id].length}${miss.length ? `（缺：${miss.join('、')}）` : ''}`);
  } catch (e) { ok(false, `${a.id}：解析失敗 ${e.message}`); }
}

console.log('附件專屬事實（不得出現在信件正文）');
for (const { att, re } of ATT_ONLY) {
  const leaked = data.mails.filter((m) => re.test(m.body) || re.test(m.bodyZh ?? '') || re.test(m.subject));
  ok(re.test(texts[att] ?? ''), `${att} 附件內含 ${re}`);
  ok(leaked.length === 0, `信件正文未出現 ${re}${leaked.length ? `（出現在 ${leaked.map((m) => m.id).join('、')}）` : ''}`);
}

console.log('信件與附件關聯');
const byCase = {};
for (const m of data.mails) byCase[m.case] = (byCase[m.case] ?? 0) + 1;
ok(Object.values(byCase).every((n) => n >= 8 && n <= 12), `每專案 8–12 封信：${JSON.stringify(byCase)}`);
ok(data.attachments.length === 9, `附件共 ${data.attachments.length} 份（應為 9）`);
const types = data.attachments.reduce((o, a) => ({ ...o, [a.type]: (o[a.type] ?? 0) + 1 }), {});
// 依企劃書附件配置：PDF 4（v1.0、v2.0、Requirements、SLA）、DOCX 3、XLSX 2
ok(types.pdf === 4 && types.docx === 3 && types.xlsx === 2, `格式分布符合企劃：${JSON.stringify(types)}`);
for (const a of data.attachments) {
  const m = data.mails.find((x) => x.id === a.mailId);
  ok(!!m && m.case === a.case && m.attachments.some((x) => x.id === a.id), `${a.id} 對應信件 ${a.mailId}（同專案、信件有列出）`);
}
const withAtt = data.mails.filter((m) => m.attachments.length);
ok(withAtt.length === 9, `有附件的信件 ${withAtt.length} 封，其餘 ${data.mails.length - withAtt.length} 封無附件`);
const en = data.mails.filter((m) => m.lang === 'EN');
ok(en.length > 0 && en.every((m) => m.bodyZh && m.subjectZh), `英文信 ${en.length} 封皆附預置中文翻譯`);
const ids = new Set(data.mails.map((m) => m.id));
ok(ids.size === data.mails.length, '信件編號不重複');
ok(!data.mails.some((m) => /(^|[^A-Z])[ABC]\s*案|專案\s*[ABC]\b/.test(m.subject + m.body)), '信件未出現 A／B／C 案等測試標註');
ok(data.mails.every((m) => /example\.com/.test(m.from) && /example\.com/.test(m.to)), '寄件人與收件人皆為 example.com 示範網域');

console.log(fail ? `\n結果：${fail} 項未通過` : '\n結果：全部通過');
process.exit(fail ? 1 : 0);
