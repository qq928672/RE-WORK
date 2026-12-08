// 由 src/source-data-v2.json 產生 Cloudflare D1 的示範信件與附件段落：cloudflare/seed.sql
// 用法：node scripts/build_d1_seed.mjs
//       npx wrangler d1 execute rework --remote --file=cloudflare/seed.sql   （可重複執行，同 id 會覆寫）
// 收錄（2026-12-09 起，Demo v2）：人資 HR-01～08、海外 SaaS SG-01～08、電商 EC-01～08，共 24 封；附件 9 份。
// 不收錄：演示中模擬追加的部門回覆與客戶回信（SG-09～SG-15 等），它們不是資料中的原始來信。
// 附件段落：PDF／Word 每個章節一段（field＝章節標題）、Excel 每一列一段（cell＝B 欄位置），寫入 att_chunks。
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const data = JSON.parse(readFileSync(join(root, 'src/source-data-v2.json'), 'utf8'));

/** 內部代號 → 資料庫專案代碼（與 src/remote.ts 的 toCaseCode 相同） */
const CODE = { B: 'HR', D: 'SG', A: 'EC' };
const q = (v) => (v === null || v === undefined || v === '' ? 'null' : `'${String(v).replace(/'/g, "''")}'`);
const iso = (date, time) => `${date.replace(/\//g, '-')}T${time}:00+08:00`;

const rows = data.mails.map((m) => ({
  id: m.id, case_code: CODE[m.case], sent_at: iso(m.date, m.time), date: m.date, time: m.time, subject: m.subject, subject_zh: m.subjectZh ?? null,
  from_raw: m.from, from_dept: m.fromDept ?? null, from_name: m.fromName ?? null, to_raw: m.to ?? null, lang: m.lang ?? 'ZH',
  body: m.body, body_zh: m.bodyZh ?? null, thread_group: m.group ?? m.fromDept ?? null, stage: 'inbox', synthetic: 0, source_locator: m.locator ?? null,
}));
for (const r of rows) if (!r.case_code) throw new Error(`信件 ${r.id} 的專案代號無法對應`);

const cols = ['id', 'case_code', 'sent_at', 'date', 'time', 'subject', 'subject_zh', 'from_raw', 'from_dept', 'from_name', 'to_raw', 'lang', 'body', 'body_zh', 'thread_group', 'stage', 'synthetic', 'source_locator'];
const val = (r, c) => (c === 'synthetic' ? String(r[c]) : q(r[c]));
const sql = `-- RE:WORK 示範工作站｜Demo v2 示範信件 ${rows.length} 封（附件段落另列於下方）
-- 由 scripts/build_d1_seed.mjs 自 src/source-data-v2.json 產生，請勿手改。
insert into mails (${cols.join(', ')}) values
${rows.map((r) => `  (${cols.map((c) => val(r, c)).join(', ')})`).join(',\n')}
on conflict (id) do update set
${cols.filter((c) => c !== 'id').map((c) => `  ${c} = excluded.${c}`).join(',\n')},
  updated_at = datetime('now');
`;

// ---------- 附件段落 ----------
const atts = [];
for (const a of data.attachments) {
  const base = { att_id: a.id, case_code: CODE[a.case], file_name: a.fileName, mail_id: a.mailId ?? null };
  if (a.doc) {
    // PDF／Word：每個章節一段；章節標題即前端定位用的 field
    for (const sec of a.doc.sections) {
      const body = sec.paragraphs.join(' ');
      if (!body.trim()) continue;
      atts.push({ ...base, id: `${a.id}#${sec.heading}`, cell: null, field: sec.heading, text: `附件 ${a.id}「${a.doc.title}」｜${sec.heading}：${body}` });
    }
  }
  if (a.xlsx) {
    // Excel：第 1 列標題、第 2 列表頭，之後每列一段（A 欄項目、B 欄值、C 欄說明）
    const c = a.xlsx.cells;
    const head = ['A', 'B', 'C'].map((col) => c[`${col}2`] ?? col);
    const last = Number(a.xlsx.range.split(':')[1].replace(/\D/g, ''));
    for (let r = 3; r <= last; r++) {
      const [ka, vb, nc] = ['A', 'B', 'C'].map((col) => c[`${col}${r}`]);
      if ([ka, vb, nc].every((v) => v === undefined || String(v).trim() === '')) continue;
      const text = `${ka ?? ''}：${vb ?? '（空白）'}${nc ? `（${head[2]}：${nc}）` : ''}`;
      atts.push({ ...base, id: `${a.id}#B${r}`, cell: `B${r}`, field: null, text: `附件 ${a.id}「${c.A1 ?? a.fileName}」｜${text}` });
    }
  }
}
const acols = ['id', 'att_id', 'case_code', 'file_name', 'mail_id', 'cell', 'field', 'text'];
const attSql = `
-- 附件段落 ${atts.length} 段（整批重建）
delete from att_chunks;
insert into att_chunks (${acols.join(', ')}) values
${atts.map((r) => `  (${acols.map((col) => q(r[col])).join(', ')})`).join(',\n')};
`;
writeFileSync(join(root, 'cloudflare/seed.sql'), sql + attSql, 'utf8');
console.log(`附件段落：${atts.length} 段`, atts.reduce((o, a) => ((o[a.att_id] = (o[a.att_id] ?? 0) + 1), o), {}));

const count = rows.reduce((a, r) => ((a[r.case_code] = (a[r.case_code] ?? 0) + 1), a), {});
console.log(`已寫入 cloudflare/seed.sql：${rows.length} 封`, count, '語言', rows.reduce((a, r) => ((a[r.lang] = (a[r.lang] ?? 0) + 1), a), {}));
