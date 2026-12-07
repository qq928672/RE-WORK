---
name: rework-presentation
description: RE:WORK 簡報設計總規範。將使用者上傳的 PPT 截圖轉成高品質 HTML 簡報章節時使用（品牌色彩、字體、版面、動態、內容規則、交付方式與「先提案、核准後實作」的流程）。凡是製作或修改 RE:WORK 簡報、章節、投影片、pitch、發表會頁面都要先讀這份。
---

# RE:WORK — MASTER PRESENTATION DESIGN GUIDELINE

## TASK

Convert my uploaded PPT screenshots into a premium HTML presentation chapter for RE:WORK.

Use the supplied PPT screenshots as the source of truth for content, figures, tables, formulas and conclusions. Use the supplied RE:WORK reference screenshots as the visual design reference.

Improve visual hierarchy, layout and motion without changing the original meaning. Do not invent facts, features, statistics, financial results or competitor capabilities.

If any source text is unreadable, identify it before implementation.

## BRAND IDENTITY

Brand: RE:WORK
Product: AI 智慧郵件協作工作站
Team: TEAM 03
Tagline: Rethink the way we work.

Creative direction:
Premium Swiss editorial design × experimental typography × purposeful motion graphics.

The result should feel like a contemporary technology product launch, not a conventional corporate PowerPoint.

## COLOR SYSTEM

- Signal Lime: #C5FA78
- Carbon Black: #141614
- Paper White: #F5F6F0
- Graphite: #292E29
- Muted Grey: #AAB1A7
- Alert Red: #E53935, reserved for warnings and risks.

Use black, white and lime as the dominant palette. Maintain strong projection contrast.

## TYPOGRAPHY

- English: Inter, bold to black.
- Traditional Chinese: Noto Sans TC.
- Japanese: Noto Sans JP when required.
- No serif fonts.
- Oversized English headlines for brand expression.
- Chinese-first hierarchy for functional information and business explanations.
- Use large, bold numbers for key statistics.

At a 1920 × 1080 design baseline:
- Main headlines: 80–120px
- Chinese headlines: 42–60px
- Body information: 26–32px
- Chapter labels: 20–24px
- Sources and footnotes: 18–22px

Adjust intelligently to prevent clipping, crowding and unreadable text.

## LAYOUT SYSTEM

- 16:9 canvas.
- Consistent margins and strong grid alignment.
- Top-left: small chapter number and Traditional Chinese chapter label.
- Main headline: concise, expressive English where appropriate.
- Chinese supporting headline communicates the actual business meaning.
- Use strong hierarchy, asymmetric editorial composition and intentional whitespace.
- Select the appropriate layout for each slide: statement, comparison table, data hero, editorial columns, information flow or chapter transition.
- Alternate black and white backgrounds where appropriate. Reserve full lime backgrounds for major statements or transitions.

Do not force every slide into the same layout.

## BRAND GRAPHIC LANGUAGE

Concept: THE PRESENTATION IS AN EMAIL.

Use relevant visual elements:
- Envelope geometry
- Email threads and quotation lines
- Information routing paths
- Text-selection highlights
- Spatial layers and perspective
- The approved RE:WORK wordmark and custom colon

Use these selectively, not as repetitive decoration.

Avoid generic AI illustrations, robots, glowing brains, purple-blue gradients, glassmorphism, excessive rounded cards and meaningless particles.

## MOTION SYSTEM

- Auto-trigger entrance animations immediately on slide entry.
- Use staggered reveals completed within approximately 0.5–1.5 seconds.
- Do not require individual clicks for every bullet or item.
- Keep all important text and figures stable after the entrance.
- Use subtle continuous graphic motion during speaking pauses.
- Animate charts, workflows and diagrams meaningfully.
- No automatic slide advancement.
- No background music.
- Avoid long transitions, repetitive effects and excessive animation.
- Preserve readability throughout.

## CONTENT-SPECIFIC RULES

Market and competitor analysis:
Preserve comparison criteria, findings, pricing, limitations and sources. Make differences easy to scan.

Financial analysis:
Emphasize important figures while preserving calculation assumptions, formulas, units and data sources. Clearly distinguish estimates from verified results.

Technical presentation:
Use clear process diagrams, relationships and information flow. Do not exaggerate implemented functionality.

Never replace meaningful business information with decorative typography.

## HTML DELIVERY

- Create an independent HTML chapter.
- Fit proportionally to the available viewport at 16:9.
- Support fullscreen presentation and keyboard navigation.
- Namespace CSS and JavaScript to avoid conflicts during integration.
- Prefer local assets and offline-compatible execution.
- Preserve original product UI screenshots without recreating or distorting them.
- Use provisional page numbers until final integration.
- Keep all animations stoppable and clean up inactive timers.

## WORKFLOW & STRICT SCOPE LOCK

First present a concise slide-by-slide design proposal, including layout, content hierarchy and motion direction. Wait for my approval before implementation.

After approval, build the HTML chapter.

During revisions, modify only the explicitly requested elements. Treat all previously approved slides, content, layouts, animations, assets and functionality as locked.

No unrelated redesign, regeneration or refactoring. Preserve a restorable backup.

Before delivery, verify data accuracy, typography, clipping, navigation, fullscreen scaling, animation behavior and regressions.

Deliver the HTML file and required local assets, with a concise summary of modifications and validation results.
