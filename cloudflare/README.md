# Cloudflare 雲端資料（D1＋Vectorize＋Workers AI）

網站開站時由 Worker 的 `/api/mails` 從 **D1** 讀取示範信件（Demo v2 三案共 24 封：HR 人資、SG 海外 SaaS、EC 電商；附件 9 份拆成 48 段存在 att_chunks）；語意搜尋由 `/api/search` 以 **Workers AI `@cf/google/embeddinggemma-2`（2026-12-06 由 bge-m3 更換；Vectorize 索引 rework-mails-g，768 維）** 產生查詢向量、在 **Vectorize** 找相近段落、再由 D1 取回原文。API 連不上或資料庫內容與目前示範資料對不上時，前端改用打包的 `src/source-data-v2.json`。

| 路徑 | 說明 |
| --- | --- |
| `wrangler.jsonc` | Worker 設定與 D1／Vectorize／AI 綁定 |
| `worker/index.ts` | API：`/api/mails`、`/api/search`、`/api/health`、`/api/admin/reindex` |
| `cloudflare/schema.sql` | D1 資料表 `mails`、`mail_chunks`、`att_chunks`、`ask_cache`（case_code 限 HR／SG／EC，lang 可為 ZH／JP／EN） |
| `cloudflare/seed.sql` | 由 `scripts/build_d1_seed.mjs` 自 `src/source-data-v2.json` 產生的信件與附件段落 |
| `src/remote.ts` | 前端載入資料、雲端搜尋、備援 |

## 第一次建立

```powershell
npx wrangler login
npx wrangler d1 create rework                      # 把輸出的 database_id 填進 wrangler.jsonc
npx wrangler vectorize create rework-mails --dimensions=1024 --metric=cosine
npx wrangler vectorize create-metadata-index rework-mails --property-name=case_code --type=string
npm.cmd run db:seed                                # 建表＋匯入信件
npx wrangler secret put ADMIN_TOKEN                # 重建索引用的管理密鑰
npm.cmd run deploy:cf                              # 建置並部署網站＋API
```

部署後建立向量索引（之後信件有改都要再跑一次）：

```powershell
curl.exe -X POST https://<你的 Worker 網址>/api/admin/reindex -H "Authorization: Bearer <ADMIN_TOKEN>"
```

## 日常

- 改了 `src/source-data-v2.json` 的信件或附件：`npm.cmd run db:seed`，再呼叫 reindex。
- 在 Cloudflare 後台 D1 主控台直接改信件內容或新增一封（`stage='inbox'`），重新整理網站即可看到；要讓語意搜尋找得到，再呼叫 reindex。
- 檢查狀態：`https://<你的 Worker 網址>/api/health`。
- 本機開發（`npm.cmd run dev`）與驗收沒有 API，會走本機備援，行為與原本相同。

## 2026-12-09 改為 Demo v2 資料（Phase 3）

舊庫的 CHECK 限制（case_code 只收 A／B／DDR5、lang 只收 ZH／JP）在 SQLite 中無法直接修改，因此做法是整庫重建：

1. 先備份：`npx wrangler d1 export rework --remote --output=<專案外路徑>.sql`
2. 取出舊段落編號（`select id from mail_chunks union all select id from att_chunks`），用 `npx wrangler vectorize delete-vectors rework-mails-g --ids <編號…>` 刪掉舊向量（reindex 只會清掉信件段落的舊向量，附件段落的舊向量不會自動清除）
3. 刪表：`drop table` ask_cache、att_chunks、mail_chunks、mails
4. `npm.cmd run db:seed`（建表加匯入），再呼叫 reindex
5. 檢查 `/api/health`：D1 應為 24 封、149 段信件段落、48 段附件段落；Vectorize 應為 197 個向量（向量刪除與寫入是非同步處理，約需 1～2 分鐘）

問答快取（ask_cache）在重建時一併清空，舊題目的已查核答案不再適用。
