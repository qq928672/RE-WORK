# 開發交接｜RE:WORK 示範工作站

> 給接手的人與 AI：先讀這份，再讀 `README.md`（功能對照表與驗收紀錄）。原始需求規格在 `docs/REWORK_Demo_建置提示詞.md`。
> 最後更新：2026-12-07。狀態：**主線功能完成、驗收 35／35 通過、可上台展示**。最新變更見 §5 第 17 項。

## 1. 這是什麼

課堂用的「AI 智慧郵件協作工作站」概念 Demo（繁體中文）。讓台下企業**模擬體驗**系統如何介入工作：讀信 → 核對證據 → 比較方案 → 準備會議／回信 → 承諾檢查 → 人工確認寄送 → 回信後只更新未結事項。全程是示範環境，沒有真的 AI 呼叫、沒有真的寄信，狀態存在瀏覽器 localStorage。

三個情境：

| 代號 | 情境 | 扮演 | 主線步數 |
| --- | --- | --- | --- |
| A | 防詐資安加購與報價簽回（D-01～D-15 共 15 封信＋15 份附件，取自「新案例」資料夾） | 江妍希（採購） | 9 |
| B | PO-261125-07 濾芯採購變更（12 封信＋12 份附件） | 鄭子芸（採購） | 7 |
| DDR5 (`D`) | 日本客戶 #142 規格／價格／交期變更（日文，簡報合成案例） | Alex Chen（AM） | 8 |

## 2. 在新電腦上啟動

```powershell
git clone https://github.com/qq928672/RE-WORK.git
cd RE-WORK
npm install
npm run dev            # http://localhost:5173（strictPort，被占用會直接失敗）
```

- Node 20 以上。原電腦的 Node 在 `C:\Program Files\nodejs`，PowerShell 有執行原則限制，所以都用 `npm.cmd` 而不是 `npm`。
- 驗收前第一次要 `npx playwright install chromium`（腳本也會退回用系統 Edge）。
- A 案資料由 `node scripts/build_case_a.mjs` 從 `新案例/` 的郵件串與附件 PDF 寫入 `src/source-data.json`（A 郵件 D-01～D-13、`aLater` 的 D-14／D-15、附件 D-F01～D-F15），並複製 PDF 到 `public/sources/`；`npm run data` 結尾也會呼叫它。
- 部署到線上（Cloudflare）：**推送到 `main` 會由 GitHub Actions 自動部署**（`.github/workflows/deploy-cloudflare.yml`，需 GitHub secret `CLOUDFLARE_API_TOKEN`、`CLOUDFLARE_ACCOUNT_ID`）；也可在 Actions 分頁手動執行。多台電腦開發時請只走這條路，避免各自 `deploy:cf` 互相覆蓋。本機手動部署：先 `npx wrangler login` 登入同一個 Cloudflare 帳號，再 `npm.cmd run deploy:cf`。補 AI 回答快取需要 `ADMIN_TOKEN`（存在 Cloudflare 上的 Worker secret，看不到原值，請自行保管）。
- `src/source-data.json` 與 `public/sources/*` 已產生好並納入版控；**不需要**上一層的原始 PDF／Excel 就能跑。只有要重跑 `npm run data` 才需要 `../企業情境/` 與 `../REWORK_Public_Product_Brief_V1.7.pdf`（未放進 repo）。

## 3. 驗證指令（每次改完都跑）

```powershell
npx tsc -b                          # 型別檢查
npm.cmd run build                   # tsc + vite build
node scripts/check_evidence.mjs     # 證據引文 193 筆，須 0 筆無法定位
node scripts/acceptance.mjs         # Playwright，自起 5174；目前 35 通過
```

驗收截圖輸出到 `docs/screenshots/`（失敗時有 `FAIL_n.png`），報告在 `docs/acceptance-report.json`。

## 4. 架構與檔案地圖

React 18 + TS + Vite 6，無路由、無後端、無 UI 套件；動畫用 Motion（`motion/react`，尊重「減少動態效果」），樣式全在一支 CSS。

| 檔案 | 內容 |
| --- | --- |
| `src/App.tsx` | 外框：側欄、Topbar（Ctrl+K 搜尋）、各頁：總覽、收件匣（專案卡片）、草稿、寄件備份（稽核包）、專案、跟進、設定 |
| `src/Workspace.tsx` | 三欄工作區：郵件列表（依部門分組）／中欄（原信、附件、部門對話窗 ThreadView、草稿）／AI 工作區分頁；上方 `GuideBar` 情境進度＋「▶ 自動演示」 |
| `src/caseA.tsx` `caseB.tsx` `caseD.tsx` | 各情境的 AI 面板、動作 hooks（`useAActions` 等）、步驟定義 `aGuide/bGuide/dGuide`、跟進 `aFollow…`、數值來源 `aFacts/bFacts/dFacts` |
| `src/tour.tsx` | **自動演示引擎**（見 §6），也匯出 `ACTORS`（每步由 AI／人／模擬完成） |
| `src/tools.tsx` | 數值來源追蹤 `SourceTrace`、重要標註 `StarButton/ImportantTab`、語意搜尋 `SearchTab/SearchPalette`（雲端語意搜尋 `useCloudSearch`，失敗時改用本機概念字典＋bigram；AI 回答 `useCloudAsk/AiAnswer` 只讀快取） |
| `src/insights.tsx` | 總覽的今日到期 `DueList`（導入成效已移除） |
| `src/store.tsx` | 全域狀態（Context）：A/B/D 案狀態、toast、星號與備註、檢視身分 role（介面已移除切換，固定「承辦」）、減少動態效果；localStorage 持久化 |
| `src/ui.tsx` | `useNav`（頁面／中欄／分頁導航、`openEvidence`）、確認視窗 `useConfirm`、`Internal`／`RoleLock`（角色遮蔽）、反白元件 |
| `src/types.ts` `data.ts` `source-data.json` | 型別、資料存取、由原始檔抽出的郵件／附件資料 |
| `src/styles.css` | 全部樣式（顏色 token 在 `:root`；淺色側欄＋白色頂列＋萊姆綠強調色；AI 工作區 `.col-ai` 以區域變數覆寫成深色面板） |
| `src/icons.tsx` | 介面線條圖示（inline SVG） |
| `scripts/acceptance.mjs` | 端到端驗收（以 `data-testid` 操作） |

### 重要慣例
- **所有 AI 結論都要有證據**：`ev/evM('ID','原文引句')`、`evA('ID','儲存格')`、`evF('ID','欄位')`；`check_evidence.mjs` 會靜態驗證引句真的存在。新增文字結論時請一起加證據，否則驗收會掛。
- localStorage key：`rework.demo.v2.caseA`（A 案換情境後改版）、`rework.demo.v1.caseB|caseDDR5|nav|stars|starNotes|role|reduceMotion`。改狀態結構時要考慮舊資料（設定頁有「重置全部情境」）。
- `CenterView` 種類：`mail | att | brief | compare | draft | thread{group}`；AI 分頁：`摘要 脈絡 影響 協作 草稿 檢查 跟進 重要 搜尋`。
- 測試全靠 `data-testid`，改 UI 時保留既有 testid。
- 人工決定（裁決、寄送）一律走 `useConfirm` 確認視窗；（檢視身分切換已自介面移除，以下邏輯保留備用）檢視身分「財務／外部」時草稿唯讀、不能寄送，外部看不到內部上限等資訊。
- 示範日固定為 12/4（`insights.tsx` 的 `TODAY=1204`；A 案換成防詐情境後由 12/3 改為 12/4）。
- z-index：toast 50、AI 處理動畫 55、確認視窗 60、聚光燈遮罩 45／說明卡 46（確認視窗時 85）、演示控制列 60、Ctrl+K 80、虛擬游標 95。

## 5. 已完成的功能（依開發順序）

1. 依 `REWORK_Demo_建置提示詞.md` 建出 A、B、DDR5 三條主線＋驗收腳本。
2. 總覽拿掉「情境進度」卡。
3. 收件匣改為**專案卡片＋依部門分組**；點部門進入**部門對話窗**（聊天泡泡、摘要、待回覆標示）。
4. 承諾檢查面板加**數值來源追蹤**（每個數字列出來源檔與位置，可點回原檔；未追溯數字會標出）。
5. **重要標註**（整封信／選取段落／附件／儲存格，可加備註，AI 面板「★ 重要」分頁集中查看）。
6. **語意搜尋**（每案附情境提示詞）＋ **Ctrl+K 跨專案搜尋**。
7. 資深主管審查後一次補上 10 項：檢視身分（承辦／財務／主管／外部）遮蔽與唯讀、步驟標示 AI／人／模擬、導入成效對照、今日到期清單、部門對話摘要、寄件備份來源清單與「匯出稽核包」（列印）、儲存格可點選定位等。
8. **自動演示模式＋聚光燈**（專業 SaaS 產品導覽風格），見 §6。
11. **介面改版（依附圖）**：淺色側欄（圖示＋計數、Motion 滑動選取）、白色頂列（全域搜尋、示範環境、通知鈴、使用者）；郵件列表改為「全部／特急／緊急／代辦／追蹤」篩選＋優先卡片（優先程度由該單位未結跟進事項的 P1／P2 推得，入口來信為特急）；原信改為頭像寄件列、JP／ZH 切換、附件列；AI 工作區改深色面板，DDR5 摘要改為 4 項商務要求＋歷史脈絡＋協作進度卡。自動演示沿用既有 `data-testid`，全流程驗收通過。
12. **A 案換成防詐資安加購與報價簽回**（2026-12-04，來源 `新案例/`）：扮演採購江妍希，入口 D-13 V3 待簽報價；流程為簽回前核對 → 核對 D-F12 決議 → 比較 V1／V2／V3 → 簽回草案 → 確認簽回版本 → 產生給供應商的簽回信 → 承諾檢查（打詐專法用語、上線日期、真實資料、延後項目、金額上限、內部預算外洩、雙方簽章）→ 模擬寄送（加入 D-14）→ 回放 D-15 雙方用印。附件 PDF 可在左欄附件清單與證據晶片開啟並反白欄位；`AttachmentView`、附件清單與語意搜尋的附件索引改為依附件所屬案別（B 行為不變）。
10. 依需求移除總覽「導入成效」（摘要＋明細）與頂列「檢視身分」切換；驗收改為確認兩者不顯示，共 34 項。
13. **雲端資料庫與語意搜尋**（2026-12-05）：模擬信件 33 封（不含附件）放在 Cloudflare D1，開站由 Worker `/api/mails` 讀取；語意搜尋多一個「雲端語意搜尋」區塊（Workers AI bge-m3 → Vectorize → D1）；頂列顯示資料來源。開發伺服器與驗收不連 API、走本機備援。線上版 https://rework-demo.qq928076.workers.dev ，設定與部署見 `cloudflare/README.md`。
14. **搜尋問答（真正的 LLM）**（2026-12-06）：Worker `/api/ask` 先用語意搜尋取 6 段，再交給 Workers AI `@cf/openai/gpt-oss-20b` 只依這些段落回答；伺服器查核「引用編號都在取回段落中」與「回答中的數字都出現在被引用原文」，不通過就不顯示回答。前端在搜尋面板與搜尋分頁最上方顯示「AI 回答」，引用可點回原信。模型是 12/6 實測 GLM-4.7-flash、Qwen3.8、Llama 3.3 70B 後選定。另：Playwright 已升到 1.65（舊版不相容 Node 26）。
15. **附件放進資料庫**（2026-12-06）：D1 新增 `att_chunks` 表（`cloudflare/schema.sql`），`scripts/build_d1_seed.mjs` 把附件拆成 127 段寫進 `seed.sql`（PDF 每個欄位一段、Excel 每列一段；批次列加「首批、第一批」別名以利檢索）。`/api/reindex` 一併嵌入附件段落（Vectorize 共 189 向量＝信件 62＋附件 127）。問答改為取 8 段，並以 `withVersions` 補上其他版本同一儲存格／欄位，讓 AI 分版列出差異；`max_tokens` 1600（太小時 gpt-oss 會回空白）。向量 id 規則：含 `#` 且不在開頭者為附件（DDR5 信件段落 id 以 `#` 開頭）。引用附件時可直接開到該儲存格／欄位。
9. 介面優化：總覽「導入成效」移到指標下方的首屏橫條；「優先收件匣」併入 AI 匯報；今日到期高度跟隨匯報、卡內捲動（兩欄不留白）；收件匣部門列壓成一行、每卡預設 4 個部門可展開。
16. **已查核答案與向量模型更換**（2026-12-06）：
   - `/api/ask` 先讀 D1 `ask_cache`（預設題的已查核答案，畫面標「✓ 已查核，存放於實際資料庫當中」，約 0.4 秒），加 `live=1` 才現場生成；答案框有「現場重新生成」鈕，現場生成超過 10 秒先請使用者看搜尋結果。寫入用 `POST /api/admin/ask-cache`（需 ADMIN_TOKEN，伺服器查核通過才存）；存入前另逐題人工核對內容。目前 13 題（「財務最多能核准幾 % 折扣？」與「高階 1,000 支能不能如期供貨？」未存，見下）。
   - 向量模型由 bge-m3（中國 BAAI）換成 Google `@cf/google/embeddinggemma-2`（Apache 2.0，768 維），索引改為 `rework-mails-g`（舊 `rework-mails` 保留可回退）。查詢與段落需加官方前綴（見 `embed()`）。新模型對極短客套句分數偏高，搜尋與問答都排除 `lowInfo` 短句。
   - C 案搜尋頁新增「跨語言實測」3 顆按鈕（`data-testid="search-xlang"`）。
   - 已知限制：財務「原規格最高 3%」的回信（R-fin）只在前端模擬，不在 D1；問「財務最多能核准幾 % 折扣？」時模型可能把客戶接受的 3% 誤當財務上限，且數字查核擋不下。
   - 測試中文查詢請用 node（UTF-8），Git Bash 的 curl 會以 Big5 送出造成亂碼。
17. **最穩定的搜尋做法與簡報流程圖改版**（2026-12-07，已部署，版本 `819062fc`）：
   - **決定：語意搜尋為主，AI 回答只用已查核快取，不現場生成。** 前端呼叫 `/api/ask` 一律帶 `cache=only`；伺服器有快取就回，沒有就回 `{ uncached: true }`、不叫模型。沒有快取的問題只顯示搜尋結果（不顯示 AI 區塊，查詢中也不顯示「正在閱讀」以免閃爍）。快取只比對完全相同的題目，展示時用點選預設題。
   - 搜尋畫面拿掉技術資訊：AI 回答下方的模型／段數／產生時間／秒數與「現場重新生成」按鈕、雲端失敗或未連線的說明（含英文錯誤原文）、Ctrl+K 的「N 段資料・理解為…・Esc 關閉」。保留「✓ 已查核」。專案「搜尋」分頁的「搜尋範圍…」、雲端結果下方的耗時列、非快取題失敗時的錯誤訊息**沒有拿掉**（使用者未要求）。
   - Worker `askLive`：gpt-oss 偶爾推理過長、把 1600 token 用完（`finish_reason=length`）而正式回答空白；現在空白時自動以 `reasoning_effort: 'low'` 重試一次（前端已不現場生成，只在 `live=1` 或管理用快取產生時用到）。
   - 原文／翻譯切換修正（`Workspace.tsx`）：從搜尋結果點進有反白引文的信時，原本會強制顯示引文所在語言、使用者按「原始郵件 JP」切不過去；改為使用者手動切換後以其選擇為準，換信或換引文時重設。
   - **模型比較（12/7 實測，8 題各 2 次，未含中國來源模型）**：gpt-oss-20b 13/16 通過、中位 3.5 秒、最慢約 10 秒（維持採用）；gpt-oss-120b 14/16 但最慢 20 秒；Llama 4 Scout 16/16 但中位 6 秒且回答偏長；Llama 3.3 70B 最快（1.8 秒）但較常回「資料不足」；Gemma 4 26B 太慢且會空白；Mistral Small 3.1 幾乎都過不了數字查核。調低推理程度會變快但回答品質下降（會混入其他專案資料）。
   - **Workers AI 免費額度很小**：每天 10,000 neurons（約 250 次 AI 回答；語意搜尋也會用一點），UTC 00:00（台灣 08:00）重置。12/7 大量測試用光額度，線上語意搜尋暫時失效（會自動改用本機比對）。展示前不要大量打 `/api/ask` 或 `/api/search`；若要壓測或補快取請避開展示日，或升級 Workers Paid。
   - DDR5 預設題「財務最多能核准幾 % 折扣？」「高階 1,000 支能不能如期供貨？」仍無快取（點了只有搜尋結果）。
   - 簡報 `docs/presentation/tech-architecture.html` 03-1「系統流程」由四道泳道改為流程圖：開始／結束、9 步方框、3 個判斷菱形（通過？未通過→退回起草；寄出？取消→改草稿；新要求？是→重新歸組）、虛線回頭箭頭、圖例；副標改為「檢查未通過或對方提出新要求，就回到前面重做」。樣式以 `.rwt-s1` 範圍限定（第 3 頁也有 `.rwt-legend`）。備份 `backup/tech-architecture.v14-before-flowchart.html`。
   - 新增 `docs/presentation/semantic-search-video-prompt.md`：語意搜尋動畫影片提示詞（已改成 RE:WORK 風格並校正數據：33 封信→62 段＋127 段附件＝189 段、相似度 0.82／0.75／0.74 為 12/7 英文查詢實測、Vectorize 做相似度比對、D1 取原文）。動畫本身尚未製作。
   - `.claude/launch.json` 新增 `rework-demo-live-api`（5174，`VITE_API_BASE` 指向線上 API），可在本機看連線上資料庫時的畫面。

## 6. 自動演示引擎（`src/tour.tsx`）重點

- 在 `GuideBar` 按「▶ 自動演示」掛載 `<Tour>`；用 `createPortal` 渲染到 `document.body`。
- 每案 `script()` 定義步驟 → 多個 op：`sel`（依序找第一個可見元件）、`do: click | type | select | confirm`、`run`（找不到元件時的後備動作）、`prefer`、`skipIf`；每步有 `result` 選擇器作為完成後的聚焦區。
- 節奏：說明（聚光燈＋游標移到第一個元件，1.5 秒）→ 逐一操作（游標移動、點擊波紋、逐字輸入、假下拉選單動畫、確認視窗停留 1.7 秒、等 AI 動畫結束）→ 等該步 `done` → 結果聚焦 2.6 秒。速度倍率：慢 1.6／標準 1／快 0.6。
- 控制：暫停／繼續（空白鍵）、下一步（→，播放中＝跳過停留；停止中＝只跑一步）、上一步（←，回看上一步結果）、重新演示（重置此情境後以新 key 重新掛載）、聚光燈開關、退出（Esc，清掉所有覆蓋層）。
- 新增步驟時：在 `script()` 對應位置加 op，並在 `EXPECT` 補一句預期結果；`ACTORS` 與 `aGuide/bGuide/dGuide` 的步數要一致。

### 踩過的坑（別再踩）
- **React StrictMode 會掛載兩次**：迴圈用 token 物件控制（`running.current` 存 token，取消後允許重啟），不要改回 boolean。
- **超大 `box-shadow`（9999px）做遮罩在 App 內建瀏覽器不顯示** → 改用 SVG mask（`.spot-mask` + `#spot-cut`）。
- **`opacity:0` 起始的 fill-mode 動畫**在背景分頁可能停在第一格 → 遮罩不要用進場動畫。
- **fadeUp 動畫會覆蓋 inline `transform`** → 說明卡定位只用 left/top，不要用 translate。
- **小視窗（≤1180px）三欄變分頁**，目標可能在隱藏欄 → `reveal()` 會自動切到目標所在欄位。
- 背景（隱藏）的瀏覽器分頁會節流 rAF 與計時，演示看起來會卡；實際展示時視窗要在前景。

## 7. 可能的下一步（尚未做）

- 演示引擎目前只覆蓋三條主線；收件匣、總覽、搜尋、重要標註等頁面還沒有導覽腳本。
- 補上 DDR5 兩個預設題的 AI 回答快取（需 AI 額度與 ADMIN_TOKEN）。
- 語意搜尋動畫（簡報或影片），提示詞見 `docs/presentation/semantic-search-video-prompt.md`。
- `npm run lint` 近期沒有系統性跑過。
- 手機寬度（<720px）只做基本可用，未精修。

## 8. 開發環境備註（原電腦）

- Windows 11、PowerShell 5.1；路徑含中文（`Desktop\Claude 北大\rework-demo`）。
- 使用者自己在終端機跑 `npm.cmd run dev`（5173）；驗收腳本另起 5174，不會衝突。
- 上一層資料夾另有：`REWORK_Demo_建置提示詞.md`（已複製到 `docs/`）、`REWORK_Public_Product_Brief_V1.7.pdf`、`企業情境/`（原始郵件 PDF／Excel，未進 repo）。
