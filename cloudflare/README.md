# Cloudflare 雲端資料（D1＋Vectorize＋Workers AI）

網站開站時由 Worker 的 `/api/mails` 從 **D1** 讀取模擬信件（33 封，不含附件）；語意搜尋由 `/api/search` 以 **Workers AI `@cf/google/embeddinggemma-2`（2026-12-06 由 bge-m3 更換；Vectorize 索引 rework-mails-g，768 維）** 產生查詢向量、在 **Vectorize** 找相近段落、再由 D1 取回原文。API 連不上時前端自動改用打包的 `src/source-data.json`，頂列標示「本機備援資料」。

| 路徑 | 說明 |
| --- | --- |
| `wrangler.jsonc` | Worker 設定與 D1／Vectorize／AI 綁定 |
| `worker/index.ts` | API：`/api/mails`、`/api/search`、`/api/health`、`/api/admin/reindex` |
| `cloudflare/schema.sql` | D1 資料表 `mails`、`mail_chunks` |
| `cloudflare/seed.sql` | 由 `scripts/build_d1_seed.mjs` 產生的信件資料 |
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

- 改了 `src/source-data.json` 的信件：`npm.cmd run db:seed`，再呼叫 reindex。
- 在 Cloudflare 後台 D1 主控台直接改信件內容或新增一封（`stage='inbox'`），重新整理網站即可看到；要讓語意搜尋找得到，再呼叫 reindex。
- 檢查狀態：`https://<你的 Worker 網址>/api/health`。
- 本機開發（`npm.cmd run dev`）與驗收沒有 API，會走本機備援，行為與原本相同。
