-- RE:WORK 示範工作站｜Cloudflare D1 資料表（SQLite）
-- 建立：npx wrangler d1 execute rework --remote --file=cloudflare/schema.sql
-- 2026-12-09 起改收 Demo v2 三案（HR 人資、SG 海外 SaaS、EC 電商）；SQLite 無法修改既有 CHECK，舊庫需先刪表再建（見 cloudflare/README.md）

create table if not exists mails (
  id             text primary key,                 -- 信件編號：HR-01、SG-01、EC-01
  case_code      text not null check (case_code in ('HR', 'SG', 'EC')),
  sent_at        text not null,                    -- ISO 時間（台北 +08:00），排序用
  date           text not null,                    -- 介面顯示用 2026/11/25
  time           text not null,                    -- 介面顯示用 09:15
  subject        text not null,
  subject_zh     text,                             -- 外文信（英文／日文）的中文主旨
  from_raw       text not null,
  from_dept      text,
  from_name      text,
  to_raw         text,
  lang           text not null default 'ZH' check (lang in ('ZH', 'JP', 'EN')),
  body           text not null,
  body_zh        text,                             -- 外文信（英文／日文）的中文翻譯
  thread_group   text,                             -- 介面上的部門／對話分組
  stage          text not null default 'inbox' check (stage in ('inbox', 'after_send')),
                                                   -- inbox：開場即在收件匣；after_send：模擬寄送後才回放
  synthetic      integer not null default 0,       -- 1＝簡報合成或示範補寫
  source_locator text,                             -- 原始檔位置
  updated_at     text not null default (datetime('now'))
);
create index if not exists mails_case_sent_idx on mails (case_code, sent_at);

-- 語意搜尋用段落（由 Worker 的 /api/admin/reindex 依 mails 重建，向量存在 Vectorize，id 相同）
create table if not exists mail_chunks (
  id      text primary key,                        -- <信件編號>:<序號>
  mail_id text not null references mails (id) on delete cascade,
  seq     integer not null,
  text    text not null
);
create index if not exists mail_chunks_mail_idx on mail_chunks (mail_id);

-- 附件段落（2026-12-06 起收錄）：PDF 每個欄位一段、Excel 每一列一段；由 seed.sql 寫入，向量由 /api/admin/reindex 建立（Vectorize id 相同）
create table if not exists att_chunks (
  id        text primary key,                      -- <附件編號>#<儲存格或章節>，例：SG-F02#B7、HR-F03#3. 請假管理
  att_id    text not null,                         -- 附件編號：D-F12、B-F06
  case_code text not null check (case_code in ('HR', 'SG', 'EC')),
  file_name text not null,
  mail_id   text,                                  -- 隨附的信件
  cell      text,                                  -- Excel 儲存格（點引用時反白）
  field     text,                                  -- PDF／Word 章節標題（點引用時反白）
  text      text not null
);
create index if not exists att_chunks_case_idx on att_chunks (case_code);

-- 已查核回答（2026-12-06 起）：預設題由 gpt-oss-20b 產生、通過伺服器查核（引用存在、數字出自原文）後才寫入；
-- /api/ask 預設先讀這裡（畫面標「已查核，存放於實際資料庫當中」），加 live=1 才現場重新生成
create table if not exists ask_cache (
  q          text not null,
  case_code  text not null default '',            -- HR／SG／EC；空字串＝跨專案
  payload    text not null,                       -- 查核通過的完整回答 JSON（回答、引用段落、耗時）
  created_at text not null,                       -- 產生時間（台北）
  primary key (q, case_code)
);

-- 專案摘要快取（2026-12-09 起）：/api/summary 依「該案信件＋前端送來的目前進度」產生、通過查核（引用存在、數字出自原文）才寫入；
-- key＝輸入內容的 SHA-256，只有完全相同的進度才會讀到同一份摘要；「重新產生」會以新結果覆寫
create table if not exists summary_cache (
  key        text primary key,
  case_code  text not null,                       -- HR／SG／EC
  stage      text not null default '',            -- 進度代號（顯示與查詢用）
  payload    text not null,                       -- 查核通過的完整摘要 JSON（摘要、引用、耗時）
  created_at text not null                        -- 產生時間（台北）
);
