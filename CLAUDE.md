# CLAUDE.md

接手開發前先讀 `HANDOFF.md`（目前進度、架構、慣例、踩過的坑），功能對照與驗收紀錄在 `README.md`，原始需求在 `docs/REWORK_Demo_建置提示詞.md`。

- 介面與文件一律使用繁體中文。
- 改完必跑：`npx tsc -b`、`node scripts/check_evidence.mjs`、`node scripts/acceptance.mjs`（目前 35 通過）。
- 保留既有 `data-testid`；新增 AI 結論要附證據引用（`ev/evM/evA/evF`）。
- Windows PowerShell 下用 `npm.cmd`。

## 修改範圍
- 只修改使用者明確指出的地方；其他介面、樣式、文案、功能與資料一律不動。
- 不順手重構、不調整未提及的排版或配色、不改名稱與 `data-testid`。
- 若修改必然影響其他地方（例如共用元件、共用樣式），先說明影響範圍並詢問，再動手。
- 發現其他值得改的問題，只在回覆中提出建議，不直接修改。
