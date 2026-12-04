# 開發交接｜RE:WORK 示範工作站

> 給接手的人與 AI：先讀這份，再讀 `README.md`（功能對照表與驗收紀錄）。原始需求規格在 `docs/REWORK_Demo_建置提示詞.md`。
> 最後更新：2026-12-04。狀態：**主線功能完成、驗收 35／35 通過、可上台展示**。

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
| `src/tools.tsx` | 數值來源追蹤 `SourceTrace`、重要標註 `StarButton/ImportantTab`、語意搜尋 `SearchTab/SearchPalette`（本機概念字典＋bigram，非真模型，介面有揭露） |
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
9. 介面優化：總覽「導入成效」移到指標下方的首屏橫條；「優先收件匣」併入 AI 匯報；今日到期高度跟隨匯報、卡內捲動（兩欄不留白）；收件匣部門列壓成一行、每卡預設 4 個部門可展開。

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
- 語意搜尋是本機字典＋bigram；若要接真模型需新增後端與 API key 管理。
- `npm run lint` 近期沒有系統性跑過。
- 手機寬度（<720px）只做基本可用，未精修。

## 8. 開發環境備註（原電腦）

- Windows 11、PowerShell 5.1；路徑含中文（`Desktop\Claude 北大\rework-demo`）。
- 使用者自己在終端機跑 `npm.cmd run dev`（5173）；驗收腳本另起 5174，不會衝突。
- 上一層資料夾另有：`REWORK_Demo_建置提示詞.md`（已複製到 `docs/`）、`REWORK_Public_Product_Brief_V1.7.pdf`、`企業情境/`（原始郵件 PDF／Excel，未進 repo）。
