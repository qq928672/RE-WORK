// 由 src/source-data.json 產生 Cloudflare D1 的模擬信件與附件段落：cloudflare/seed.sql
// 用法：node scripts/build_d1_seed.mjs
//       npx wrangler d1 execute rework --remote --file=cloudflare/seed.sql   （可重複執行，同 id 會覆寫）
// 收錄：A 案 D-01～D-15（D-14／D-15 為模擬寄送後回放）、B 案 B-01～B-12、DDR5 #038～#142 與客戶回信 #151。
// 附件（2026-12-06 起）：PDF 每個欄位一段、Excel 每一列一段，寫入 att_chunks。
// 不收錄：DDR5 內部部門回覆／收件確認／錯誤草稿（屬於演示中產生的回覆與草稿，非來信）。
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const data = JSON.parse(readFileSync(join(root, 'src/source-data.json'), 'utf8'));

const q = (v) => (v === null || v === undefined || v === '' ? 'null' : `'${String(v).replace(/'/g, "''")}'`);
const iso = (date, time) => `${date.replace(/\//g, '-')}T${time}:00+08:00`;

/** 與 src/data.ts 的 groupOf 相同 */
function groupOf(m) {
  if (m.group) return m.group;
  if (m.case === 'B') {
    if (m.fromDept.startsWith('供應商') || m.to.startsWith('供應商')) return '供應商｜何文珊';
    if (m.fromDept === '採購') return '採購｜內部確認';
    return m.fromDept;
  }
  return m.fromDept;
}

const rows = [];
const ab = (m, stage) => rows.push({
  id: m.id, case_code: m.case, sent_at: iso(m.date, m.time), date: m.date, time: m.time, subject: m.subject, subject_zh: null,
  from_raw: m.from, from_dept: m.fromDept, from_name: m.fromName, to_raw: m.to, lang: 'ZH', body: m.body, body_zh: null,
  thread_group: groupOf(m), stage, synthetic: 0, source_locator: m.locator,
});
for (const m of data.mails) ab(m, 'inbox');
for (const m of data.aLater) ab(m, 'after_send');

const d = data.ddr5;
const person = (from) => (from.includes('<') ? { name: from.replace(/<.+>/, '').trim(), dept: from.match(/<(.+)>/)[1] } : null);
for (const m of d.mails) {
  const p = person(m.from);
  rows.push({
    id: m.id, case_code: 'DDR5', sent_at: iso(m.date, m.time), date: m.date, time: m.time, subject: m.subject, subject_zh: m.subjectZh,
    from_raw: m.from, from_dept: p ? p.dept : m.group, from_name: p ? p.name : null, to_raw: m.to, lang: m.lang ?? 'ZH',
    body: m.body, body_zh: m.bodyZh, thread_group: m.group, stage: 'inbox', synthetic: m.synthetic ? 1 : 0,
    source_locator: `產品簡報 V1.7 第 ${m.page} 頁`,
  });
}
{
  const m = d.customerReply;
  const p = person(m.from);
  rows.push({
    id: m.id, case_code: 'DDR5', sent_at: iso(m.date, m.time), date: m.date, time: m.time, subject: m.subject, subject_zh: null,
    from_raw: m.from, from_dept: p?.dept ?? null, from_name: p?.name ?? null, to_raw: m.to, lang: 'JP',
    body: m.body, body_zh: m.zh, thread_group: p?.name ?? null, stage: 'after_send', synthetic: 1, source_locator: null,
  });
}

const cols = ['id', 'case_code', 'sent_at', 'date', 'time', 'subject', 'subject_zh', 'from_raw', 'from_dept', 'from_name', 'to_raw', 'lang', 'body', 'body_zh', 'thread_group', 'stage', 'synthetic', 'source_locator'];
const val = (r, c) => (c === 'synthetic' ? String(r[c]) : q(r[c]));
const sql = `-- RE:WORK 示範工作站｜模擬信件 ${rows.length} 封（不含附件）
-- 由 scripts/build_d1_seed.mjs 自 src/source-data.json 產生，請勿手改。
insert into mails (${cols.join(', ')}) values
${rows.map((r) => `  (${cols.map((c) => val(r, c)).join(', ')})`).join(',\n')}
on conflict (id) do update set
${cols.filter((c) => c !== 'id').map((c) => `  ${c} = excluded.${c}`).join(',\n')},
  updated_at = datetime('now');
`;
// ---------- 附件段落 ----------
const atts = [];
for (const a of data.attachments) {
  const base = { att_id: a.id, case_code: a.case, file_name: a.fileName, mail_id: a.mailId ?? null };
  if (a.pdf) {
    const subj = a.pdf.subject;
    for (const f of a.pdf.fields) atts.push({ ...base, id: `${a.id}#${f.key}`, cell: null, field: f.key, text: `附件 ${a.id}「${subj}」｜${f.key}：${f.value}` });
  }
  if (a.xlsx) {
    const c = a.xlsx.cells;
    const parts = (a.xlsx.banner ?? '').split('｜');
    const ver = parts.length >= 4 ? `${parts[2]}（${parts[3]}）` : a.xlsx.title;
    const rowsOf = [...new Set(Object.keys(c).map((k) => Number(k.slice(1))))].sort((x, y) => x - y);
    const head = Object.fromEntries('BCDEFG'.split('').map((col) => [col, c[`${col}5`]]));
    for (const r of rowsOf) {
      if (r <= 5) continue; // 標題、橫幅、表頭
      const vals = 'BCDEFG'.split('').map((col) => [col, c[`${col}${r}`]]).filter(([, v]) => v !== undefined && String(v).trim() !== '');
      if (!vals.length) continue;
      const uniq = [...new Set(vals.map(([, v]) => v))];
      let text; let cell;
      if (vals.length === 1 && vals[0][0] === 'B') { text = `${vals[0][1]}：（空白）`; cell = `C${r}`; } // 只有標題、值留空（例：R2 加急運費空白＝含運）
      else if (uniq.length === 1) { text = uniq[0]; cell = `B${r}`; } // 合併列：整列同一段文字
      else if (head.B === '批次' && /^\d+$/.test(String(c[`B${r}`] ?? ''))) {
        // 補上口語說法（首批／第一批、倉別），讓「第一批送哪個倉庫」這類問法也能找到這一列
        const n = c[`B${r}`]; const alias = n === '1' ? '（首批、第一批）' : n === '2' ? '（第二批）' : '';
        const label = (h) => (h === '收貨地' ? '收貨地（倉別）' : h);
        text = `第 ${n} 批${alias}：` + vals.slice(1).map(([col, v]) => `${label(head[col])} ${v}`).join('、'); cell = `B${r}`;
      } else { text = `${vals[0][1]}：${vals.slice(1).map(([, v]) => v).join('、')}`; cell = vals[1][0] + r; }
      atts.push({ ...base, id: `${a.id}#${cell}`, cell, field: null, text: `附件 ${a.id}「${ver}」｜${text}` });
    }
  }
}
const acols = ['id', 'att_id', 'case_code', 'file_name', 'mail_id', 'cell', 'field', 'text'];
const attSql = `
-- 附件段落 ${atts.length} 段（整批重建）
delete from att_chunks;
insert into att_chunks (${acols.join(', ')}) values
${atts.map((r) => `  (${acols.map((c) => q(r[c])).join(', ')})`).join(',\n')};
`;
writeFileSync(join(root, 'cloudflare/seed.sql'), sql + attSql, 'utf8');
console.log(`附件段落：${atts.length} 段`);

const count = rows.reduce((a, r) => ((a[r.case_code] = (a[r.case_code] ?? 0) + 1), a), {});
console.log(`已寫入 cloudflare/seed.sql：${rows.length} 封`, count);
