# Semantic Vector Search — Animated Explainer (RE:WORK style)

> 已依 RE:WORK 簡報規範（`.claude/skills/rework-presentation/SKILL.md`）改寫視覺方向，並依專案實際資料校正數字。
> 數據來源：Cloudflare 線上版 `/api/search`（2026-12-07 實測，DDR5 專案）與 `cloudflare/seed.sql`。

## Objective
Create a 45–50 second animated explainer for the RE:WORK AI email workspace, showing how multilingual semantic vector search finds the right email passages. Use only the real data below. The audience is non-technical: every stage must be understandable without reading code.

## Brand & Visual Direction (RE:WORK — overrides any generic tech look)
- Brand: RE:WORK — AI 智慧郵件協作工作站. Tagline: "Rethink the way we work."
- Style: premium Swiss editorial design × experimental typography × purposeful motion graphics. A product launch, not a corporate slideshow.
- Colors (use only these):
  - Signal Lime #C5FA78 — highlight, the query and the best match
  - Carbon Black #141614 — main background
  - Paper White #F5F6F0 — text and light scenes
  - Graphite #292E29 — cards and panels
  - Muted Grey #AAB1A7 — secondary text, unrelated points
  - Alert Red #E53935 — reserved for warnings only (not used in this video)
- Typography: Inter (bold to black) for English; Noto Sans TC for Traditional Chinese; Noto Sans JP for Japanese. No serif fonts. Oversized English headlines, Chinese-first supporting lines, large bold numbers for statistics.
- Layout: 16:9, consistent margins, strong grid, asymmetric editorial composition, generous whitespace. Top-left: chapter number "03" and label "語意搜尋". Top-right: RE:WORK wordmark.
- Brand graphic language — "the presentation is an email": envelope geometry, email thread and quotation lines, information routing paths, text-selection highlights (lime marker behind text), spatial layers.
- Motion: purposeful, staggered reveals; each scene's entrance completes within about 0.5–1.5 seconds; text stays stable and readable after it appears; subtle continuous motion only during pauses; no long transitions.
- Do NOT use: navy or purple-blue gradients, glassmorphism, glowing neon, generic AI illustrations, robots, glowing brains, holograms, random particles, excessive rounded cards.

## Video Specifications
- 16:9, 1920 × 1080, 30 FPS, 45–50 seconds, no music.
- English technical labels; email excerpts stay in their original Traditional Chinese and Japanese.
- All text sharp and readable.

## Scene 1 — Email Chunking (0–10 s)
- A stack of email envelopes representing the database: **33 emails** (plus their attachments).
- Zoom into **Email #142** (Japanese customer email with its Traditional Chinese translation).
- Lime text-selection highlight on the Chinese sentence:
  「能否將日本倉庫入庫日由 12/23 提前至 12/18？」
- The email splits into paragraph cards that line up in an orderly grid (structured processing, not random fragmentation).
- Animated statistics (exact):
  - **33 emails → 62 email chunks**
  - **+ 127 attachment chunks (PDF fields, spreadsheet rows)**
  - **= 189 chunks in total**
- Title: "Step 01 — Chunking" / 「把信件與附件切成段落」

## Scene 2 — Text-to-Vector Embedding (10–22 s)
- Cards flow along a routing path into a module labeled **"EmbeddingGemma 2"** (Google, running on Cloudflare Workers AI).
- Each card becomes a small point. Label: **"768-dimensional vectors"**.
- Reveal a 2D meaning map with clusters:
  - Warehouse delivery date — lime
  - Discount & pricing — Paper White outline
  - Other topics — Muted Grey
- The Japanese and Chinese versions of the #142 delivery-date sentence land next to each other in the same cluster.
- Persistent disclaimer (always visible in this scene and the next two): **"Illustrative 2D map of 768-dimensional vectors"** / 「示意圖：實際向量為 768 維」
- Vectors are stored in **Vectorize** (vector index) — show a small label on the map frame.
- Title: "Step 02 — Embedding" / 「不同語言、相近意思，向量就靠得近」

## Scene 3 — Query Embedding (22–32 s)
- A search bar; type the query:
  "Can the warehouse delivery date be moved earlier?"
- Lime highlight on "warehouse delivery date" and "moved earlier".
- The query goes through the same EmbeddingGemma 2 module and becomes a lime point (the only solid lime point on screen).
- It moves into the map and settles inside the delivery-date cluster, not the pricing cluster. Unrelated points dim.
- Title: "Step 03 — Query" / 「提問也轉成向量，比的是意思」

## Scene 4 — Similarity Search, then Original Text Retrieval (32–44 s)
Two clearly separate steps:
1. **Similarity search in Vectorize**: three lines connect the query point to its three nearest points. Show ranked result IDs with scores.
2. **Original text from Cloudflare D1**: the three IDs are sent to a database labeled **"Cloudflare D1"**, which returns the original paragraphs.

Result cards (exact data — do not change):
| Rank | Score | Email | Language | Original text |
|---|---|---|---|---|
| 01 | 0.82 | #142 | Traditional Chinese | 能否將日本倉庫入庫日由 12/23 提前至 12/18？ |
| 02 | 0.75 | #142 | Japanese | 弊社の生産計画に合わせ、日本国内倉庫への入庫日を 12 月 23 日から 12 月 18 日へ前倒しすることは可能でしょうか。 |
| 03 | 0.74 | #112 | Traditional Chinese | 如需提前，需重新評估分批出貨、通關與加急方案。 |

- Label scores as **"cosine similarity"**; never show them as percentages or confidence.
- Rank 01 card gets a lime outline.
- Footer: "Actual query results — 2026-12-07 · RE:WORK demo environment (simulated data)"
- Title: "Step 04 — Retrieval" / 「先找出最相近的段落，再取回原文」

## Final Scene — Key Takeaway (44–50 s)
- Centered: English → meaning → 中文 / 日本語
- Headline (Inter, oversized): "Search by meaning, not keywords."
- Subline: "Ask in English. Find the Chinese and Japanese emails."
- Chinese line: 「英文提問，也能找到中文與日文信件，因為比對的是語意，而不只是字面。」
- End with a lime envelope sealing, then fade out. RE:WORK wordmark.

## Data Accuracy Rules
- Exact numbers: 33 emails, 62 email chunks, 127 attachment chunks, 189 total chunks, 768 dimensions, scores 0.82 / 0.75 / 0.74, email IDs #142 and #112.
- Use only the three excerpts above; do not invent other email text, emails, or results.
- The 2D map is illustrative and must be labeled as such.
- Keep embedding (EmbeddingGemma 2), similarity search (Vectorize) and original-text retrieval (Cloudflare D1) visually distinct.
- This is a demo environment with simulated data; do not imply real customers.

## Negative Prompt
Navy or purple-blue gradients, glassmorphism, neon glow, cyberpunk, robots, holograms, random numbers, chaotic particles, fabricated email content, distorted or blurry text, cluttered dashboards, percentages for similarity scores, watermarks.
