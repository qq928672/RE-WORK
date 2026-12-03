# CLAUDE.md

接手開發前先讀 `HANDOFF.md`（目前進度、架構、慣例、踩過的坑），功能對照與驗收紀錄在 `README.md`，原始需求在 `docs/REWORK_Demo_建置提示詞.md`。

- 介面與文件一律使用繁體中文。
- 改完必跑：`npx tsc -b`、`node scripts/check_evidence.mjs`、`node scripts/acceptance.mjs`（目前 34 通過）。
- 保留既有 `data-testid`；新增 AI 結論要附證據引用（`ev/evM/evA/evF`）。
- Windows PowerShell 下用 `npm.cmd`。
