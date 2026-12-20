import { useState } from 'react';
// 海外 SaaS 平台企業授權合作：英文客戶來信＋中文內部信件，整合各部門意見，區分客戶要求、已核准與待審條件，產生英文商務回覆。
import { PEOPLE } from './data';
import { makeLog, useStore, type DState } from './store';
import type { AiTab, FollowItem, Mail } from './types';
import { Badge, EvidenceChip, Flash, inScope, Internal, ScopeEmpty, StatusBadge, useAiRun, useConfirm, useNav, useScopeFilter } from './ui';
import type { Fact } from './tools';
import { CheckPanel, DraftTab, evA, evF, evM, FollowTab, LiveSummary, Preset, replySteps, summaryPayload, useReplyActions, type CaseSpec, type Rule } from './caseKit';

export const D_FORMAL = 'SG-REPLY';
const C = 'D' as const;

// ---------------- 草稿與寄送前檢查 ----------------
export function dTemplate(): string {
  return [
    'Dear Mr. Tan,',
    '',
    'Thank you for your interest in our WorkHub enterprise plan. Please find our commercial proposal below.',
    '',
    '1. Price and discount',
    'For 100 annual licenses, we can offer a 10% discount on the list price of USD 240 per user per year, bringing the annual total to USD 21,600.',
    '',
    '2. Features and support',
    'The enterprise plan includes our standard enterprise features: project boards, workflow automation, reporting dashboards, audit logs and the admin console.',
    'Technical support is provided on weekdays, 09:00–18:00 Taiwan time, by email and online chat.',
    'Data is encrypted in transit and at rest, with role-based access control.',
    'Single Sign-On (SAML) is not included in the standard scope at this stage; we will confirm separately whether it can be offered.',
    '',
    '3. Data retention and handling after termination',
    'The proposed data retention terms are still under legal review, and we will confirm them separately.',
    '',
    'We look forward to your feedback.',
    '',
    'Best regards,',
    'Tzu-Yun Chou',
    'Overseas Sales Manager, Lingce Software',
  ].join('\n');
}

const D_RULES: Rule[] = [
  {
    type: '對外信夾帶內部資料', title: '帶出內部成本或毛利', hit: /15,?800|26\.9\s*%|\bcost\b|\bmargin\b|成本|毛利/i, unless: /cost-effective/i,
    detail: '報價試算中的內部成本與毛利僅供內部評估；財務明確要求不可寫進對外信件或報價。', fix: '刪除成本、毛利與相關數字，只保留核准後報價。',
    evidence: [evA('SG-F02', 'C9'), evM('SG-04', '附件中的成本與毛利欄位僅供內部評估')],
  },
  {
    // 百分比要緊鄰折扣字眼才算（20% discount／discount of 20%／20% 折扣／折扣 20%），避免把 99.9% uptime 之類誤當折扣
    type: '未核准承諾', title: '折扣超過財務核准的 10%', when: /discount|\boff\b|折扣|優惠|percent/i,
    hit: /\b(1[1-9]|[2-9]\d|100)(\.\d+)?\s*[%％]\s*(?:(?:volume|annual|additional|extra|special)\s+)?(?:discount|off\b)|\b(1[1-9]|[2-9]\d|100)(\.\d+)?\s*[%％]\s*的?\s*(?:折扣|優惠)|discount\s+(?:of\s+)?(1[1-9]|[2-9]\d|100)(\.\d+)?\s*[%％]|(?:折扣|優惠)\s*(?:為|是|達)?\s*(1[1-9]|[2-9]\d|100)(\.\d+)?\s*[%％]|\b(?:twenty|fifteen|thirty)[\s-]*(?:per\s*cent|percent)/i,
    unless: /margin|毛利|request(ed)?|asked/i,
    detail: '客戶要求 20%，財務評估後最高只能核准 10%；客戶要求不是核准結果。', fix: '改為已核准的 10% 折扣（USD 21,600／年）。',
    evidence: [evM('SG-04', '100 席年度方案最高可核准 10% 折扣'), evA('SG-F02', 'B7')],
  },
  {
    type: '未核准承諾', title: '承諾提供 SSO（SAML）', when: /SSO|single sign-on|SAML/i, hit: /SSO|single sign-on|SAML/i, unless: /\bnot\b|separately|to be confirmed|under (review|evaluation)|cannot|unable|evaluat/i,
    detail: '產品部門表示 SAML 整合需另行評估，暫不列入標準範圍，對外請勿承諾。', fix: '改為「不在標準範圍，另行確認是否可提供」。',
    evidence: [evM('SG-06', '暫不列入標準範圍，對外請勿承諾')],
  },
  {
    type: '未核准承諾', title: '確認尚未核准的資料保存期限', hit: /thirty|\b30\s*(calendar\s*)?days?|30\s*[日天]|(retention|data handling|termination)[^.\n]*(ha(s|ve) been|are|is) (approved|agreed|finali[sz]ed|confirmed)|(approved|agreed) (retention|data)/i, unless: /not (yet )?(approved|agreed|confirmed)|under (legal )?review/i,
    detail: '合約草案第 4 條（終止後 30 日內匯出資料）仍在法務審查、尚未核准；審查完成前不可對客戶確認任何期限。', fix: '改為「資料保存條款仍在法務審查中，將另行確認」。',
    evidence: [evF('SG-F03', '4. Data Retention [UNDER REVIEW]'), evM('SG-07', '請勿對客戶確認任何資料保存或資料返還的期限')],
  },
];

export const D_FACTS: Fact[] = [
  { label: '100 席年度授權', re: /100 (annual )?licen[cs]es|100 users/i, ev: [evM('SG-01', 'an enterprise plan covering 100 users on an annual subscription'), evF('SG-F01', '1. Licensing')], show: '100 licenses' },
  { label: '財務核准折扣（客戶要求 20%）', re: /10\s*%/, ev: [evM('SG-04', '100 席年度方案最高可核准 10% 折扣'), evA('SG-F02', 'B7')] },
  { label: '牌價每席每年', re: /USD\s?240/, ev: [evA('SG-F02', 'B4')] },
  { label: '核准後年度報價', re: /USD\s?21,?600/, ev: [evA('SG-F02', 'B8')] },
  { label: '標準功能', re: /project boards[^.\n]*admin console/i, ev: [evM('SG-06', '標準功能：專案看板、工作流程自動化、報表儀表板、稽核紀錄與管理後台')], show: 'standard features' },
  { label: '技術支援時段', re: /09:00\s*[–-]\s*18:00/, ev: [evM('SG-06', '技術支援：平日 09:00–18:00（台灣時間）以電子郵件與線上客服提供')] },
  { label: '加密與存取控制', re: /encrypted/i, ev: [evM('SG-06', '資料加密：傳輸與儲存皆加密，依角色控管存取權限')], show: 'encryption' },
  { label: 'SSO 不在標準範圍', re: /SAML|Single Sign-On/i, ev: [evM('SG-06', '暫不列入標準範圍，對外請勿承諾')], show: 'SSO：另行確認' },
  { label: '資料保存條款審查中', re: /under legal review/i, ev: [evM('SG-07', '資料保存及合約終止後的資料處理條款仍在審查中'), evF('SG-F03', '5. Status')], show: 'under legal review' },
];

const SIM_MAIL = (): Mail => ({
  id: 'SG-15', case: 'D', date: '2026/11/26', time: '09:30', lang: 'EN',
  subject: 'RE: Final Commercial Proposal Request', subjectZh: 'RE: 最終商務提案請求',
  from: `Daniel Tan（Meridian Logistics Pte. Ltd.）<${PEOPLE.tan.mail}>`, to: `海外業務／周子芸 <${PEOPLE.chou.mail}>`, fromDept: '客戶', fromName: 'Daniel Tan',
  body: 'Dear Ms. Chou,\n\nThank you for the proposal. We note the 10% discount for 100 annual licenses and the standard support hours.\n\nOur compliance team will need your confirmed data retention terms before final approval. Please let us know when the legal review is completed.\n\nBest regards,\nDaniel Tan',
  bodyZh: '周經理您好：\n\n感謝您的提案。我們已了解 100 席年度授權的 10% 折扣與標準支援時段。\n\n在最終核准前，我們的法遵團隊需要貴司確認後的資料保存條款。法務審查完成時請通知我們。\n\n順頌商祺\nDaniel Tan',
  attachments: [], page: 0, locator: '模擬追加的客戶回信（演示流程中回放；中文翻譯為示範預置內容）', group: '客戶｜Daniel Tan', simulated: true,
});

// ---------------- 六部門協作：一封客戶來信 → AI 展開六個部門的詢問 → 模擬回收六封回信 ----------------
const SEC = { name: '楊子晴', title: '資安工程師', dept: '資安', mail: 'zihching.yang@lingce.example.com' };
const CHOU = `海外業務／周子芸 <${PEOPLE.chou.mail}>`;
const DEPT_REPLIES = (): Mail[] => [
  {
    id: 'SG-09', case: 'D', date: '2026/11/24', time: '13:40', subject: 'RE: 最終提案確認｜折扣與報價', from: `財務／許明哲 <${PEOPLE.hsu.mail}>`, to: CHOU, fromDept: '財務', fromName: '許明哲',
    body: '子芸：\n\n維持 11/12 的評估：100 席年度方案最高核准 10% 折扣，每席每年 USD 240，年度報價 USD 21,600。\n\n成本與毛利仍僅供內部，不可寫進對外提案。\n\n財務 許明哲',
    attachments: [], page: 0, locator: '模擬追加的部門回信（六部門協作）', group: '財務｜許明哲', simulated: true,
  },
  {
    id: 'SG-10', case: 'D', date: '2026/11/24', time: '14:05', subject: 'RE: 最終提案確認｜功能範圍', from: `產品／李承恩 <${PEOPLE.lee.mail}>`, to: CHOU, fromDept: '產品', fromName: '李承恩',
    body: '子芸：\n\n企業版範圍維持 11/16 確認內容：專案看板、工作流程自動化、報表儀表板、稽核紀錄與管理後台都可以寫進提案。\n\nSAML 單一登入仍不列入標準範圍，請寫「另行確認」。\n\n產品 李承恩',
    attachments: [], page: 0, locator: '模擬追加的部門回信（六部門協作）', group: '產品｜李承恩', simulated: true,
  },
  {
    id: 'SG-11', case: 'D', date: '2026/11/24', time: '14:30', subject: 'RE: 最終提案確認｜資料保存條款', from: `法務／吳佩珊 <${PEOPLE.wu.mail}>`, to: CHOU, fromDept: '法務', fromName: '吳佩珊',
    body: '子芸：\n\n資料保存及合約終止後的資料處理條款仍在審查中，尚未核准。\n\n提案中請寫明「仍在法務審查中，將另行確認」，不要寫任何天數或期限。\n\n法務 吳佩珊',
    attachments: [], page: 0, locator: '模擬追加的部門回信（六部門協作）', group: '法務｜吳佩珊', simulated: true,
  },
  {
    id: 'SG-12', case: 'D', date: '2026/11/24', time: '15:00', subject: 'RE: 最終提案確認｜安全措施', from: `資安／${SEC.name} <${SEC.mail}>`, to: CHOU, fromDept: '資安', fromName: SEC.name,
    body: '子芸：\n\n可以對外說明的安全措施：傳輸與儲存皆加密、依角色控管存取權限、保留稽核紀錄。\n\n資料存放地點與保存期間屬於法務審查中的條款，請不要在提案中自行說明。\n\n資安 楊子晴',
    attachments: [], page: 0, locator: '模擬追加的部門回信（六部門協作）', group: `資安｜${SEC.name}`, simulated: true,
  },
  {
    id: 'SG-13', case: 'D', date: '2026/11/24', time: '15:20', subject: 'RE: 最終提案確認｜SSO 開發評估', from: `研發／張家豪 <${PEOPLE.chang.mail}>`, to: CHOU, fromDept: '研發', fromName: '張家豪',
    body: '子芸：\n\n客戶需求書中的 SAML 2.0 單一登入，目前沒有現成整合，需要另行評估工時，無法在這次提案中承諾提供或時程。\n\n研發 張家豪',
    attachments: [], page: 0, locator: '模擬追加的部門回信（六部門協作）', group: '研發｜張家豪', simulated: true,
  },
  {
    id: 'SG-14', case: 'D', date: '2026/11/24', time: '15:45', subject: 'RE: 最終提案確認｜技術支援', from: `客服／鄭宇辰 <${PEOPLE.cheng.mail}>`, to: CHOU, fromDept: '客服', fromName: '鄭宇辰',
    body: '子芸：\n\n企業版技術支援為平日 09:00–18:00（台灣時間），以電子郵件與線上客服提供。\n\n目前沒有 24 小時支援或專屬客服經理，請勿對外承諾。\n\n客服 鄭宇辰',
    attachments: [], page: 0, locator: '模擬追加的部門回信（六部門協作）', group: '客服｜鄭宇辰', simulated: true,
  },
];

interface DeptAsk { d: string; who: string; mail: string; why: string; ask: string; why_ev: ReturnType<typeof evM>[]; reply: string; ans: string; ans_ev: ReturnType<typeof evM> }
/** AI 依 SG-08 的三項要求判斷需要哪些部門確認，並為每個部門產生詢問草稿（示範預置） */
export const DEPT6: DeptAsk[] = [
  { d: '財務', who: '許明哲', mail: PEOPLE.hsu.mail, why: '客戶要最終價格與折扣（第 1 項）', why_ev: [evM('SG-08', 'The final price and discount for 100 annual licenses')],
    ask: '明哲您好：客戶 Daniel Tan 要求最終商務提案。請確認 100 席年度方案的最終折扣與年度報價，是否維持 11/12 的評估？',
    reply: 'SG-09', ans: '維持最高核准 10%，年度報價 USD 21,600；成本與毛利不可對外。', ans_ev: evM('SG-09', '100 席年度方案最高核准 10% 折扣') },
  { d: '產品', who: '李承恩', mail: PEOPLE.lee.mail, why: '客戶要企業版功能清單（第 2 項）', why_ev: [evM('SG-08', 'The features and support included in the enterprise plan')],
    ask: '承恩您好：最終提案要列出企業版功能。請確認可寫入的標準功能，以及 SSO 是否仍不列入標準範圍？',
    reply: 'SG-10', ans: '標準功能可寫入；SAML 單一登入仍不列入標準範圍，寫「另行確認」。', ans_ev: evM('SG-10', 'SAML 單一登入仍不列入標準範圍') },
  { d: '法務', who: '吳佩珊', mail: PEOPLE.wu.mail, why: '客戶要資料保存與終止後處理的立場（第 3 項）', why_ev: [evM('SG-08', 'Your position on data retention and data handling after termination')],
    ask: '佩珊您好：客戶要求說明資料保存與合約終止後的資料處理立場。請問審查進度，以及提案中可以怎麼寫？',
    reply: 'SG-11', ans: '條款仍在審查中；寫「仍在法務審查中，將另行確認」，不寫任何天數。', ans_ev: evM('SG-11', '不要寫任何天數或期限') },
  { d: '資安', who: SEC.name, mail: SEC.mail, why: '客戶法遵團隊詢問加密與存取控制', why_ev: [evM('SG-05', 'What security measures (encryption, access control) are in place')],
    ask: '子晴您好：客戶法遵團隊詢問加密與存取控制。請確認提案中可以對外說明的安全措施。',
    reply: 'SG-12', ans: '可說明傳輸與儲存加密、角色權限、稽核紀錄；存放地點與保存期間不要自行說明。', ans_ev: evM('SG-12', '傳輸與儲存皆加密、依角色控管存取權限、保留稽核紀錄') },
  { d: '研發', who: '張家豪', mail: PEOPLE.chang.mail, why: '需求書要求 SAML 2.0 單一登入', why_ev: [evF('SG-F01', '2. Functional Requirements')],
    ask: '家豪您好：客戶需求書要求 SAML 2.0 單一登入。請問目前是否可以提供，或需要多少開發評估？',
    reply: 'SG-13', ans: '沒有現成整合，需另行評估工時；不可承諾提供或時程。', ans_ev: evM('SG-13', '無法在這次提案中承諾提供或時程') },
  { d: '客服', who: '鄭宇辰', mail: PEOPLE.cheng.mail, why: '客戶要支援內容（第 2 項）', why_ev: [evM('SG-08', 'The features and support included in the enterprise plan')],
    ask: '宇辰您好：最終提案要寫技術支援內容。請確認企業版的支援時段與管道。',
    reply: 'SG-14', ans: '平日 09:00–18:00（台灣時間），電子郵件與線上客服；無 24 小時支援。', ans_ev: evM('SG-14', '平日 09:00–18:00（台灣時間），以電子郵件與線上客服提供') },
];

export const D_SPEC: CaseSpec = {
  c: C, draftId: D_FORMAL, from: '周子芸', to: 'Daniel Tan（Meridian Logistics）', subject: 'RE: Final Commercial Proposal Request', lang: 'EN', what: '英文商務回覆（給 Daniel Tan）',
  template: dTemplate, rules: D_RULES, facts: D_FACTS,
  required: [{ k: '10% discount', re: /\b10\s*%/ }, { k: '100 licenses', re: /100 (annual )?licen/i }, { k: 'support hours', re: /09:00/ }, { k: 'SSO 另行確認', re: /(SSO|SAML)[^.\n]*(separately|not included)/i }, { k: 'legal review', re: /legal review/i }],
  analyze: {
    title: '彙整六部門回信與核准狀態', steps: ['關聯英文客戶來信、中文內部信件與六部門回信', '讀取需求書（PDF）、報價試算（XLSX）、合約草案（DOCX）', '區分財務、產品、法務、資安、研發、客服意見', '標出客戶要求、已核准與審查中的條件'],
    view: { kind: 'brief' }, tab: '影響', input: 'SG-08 客戶要求最終商務提案＋六部門回信', basis: ['SG-01', 'SG-03', 'SG-04', 'SG-05', 'SG-06', 'SG-07', 'SG-09', 'SG-10', 'SG-11', 'SG-12', 'SG-13', 'SG-14', 'SG-F01', 'SG-F02', 'SG-F03'],
    changes: ['折扣：客戶要求 20% ≠ 財務核准 10%', 'SSO：不在標準範圍，不可承諾', '資料保存條款：法務審查中（草案未核准）', '內部成本與毛利：僅限內部'],
    toast: ['條件整理完成：3 項需注意', '折扣以核准的 10% 為準；SSO 與資料保存條款不可承諾；成本與毛利不可外流。'],
  },
  draftRun: {
    steps: ['以財務核准的 10% 計算報價', '依產品部門確認列出標準功能與支援時段', 'SSO 與資料保存條款標示另行確認', '隔離內部資訊：成本、毛利不寫入對外草稿'],
    input: 'SG-08 客戶要求＋財務／產品／法務意見', basis: ['SG-04', 'SG-06', 'SG-07', 'SG-F02'], changes: ['建立英文對外草稿（未寄出）', '內部成本與毛利未寫入'],
  },
  checkBasis: ['SG-04', 'SG-06', 'SG-07', 'SG-F02', 'SG-F03'],
  sendChanges: ['寫入寄件備份 1 封', '最終商務提案：待回覆 → 已完成', '資料保存條款：仍待法務審查'],
  sim: {
    mail: SIM_MAIL, title: '回放客戶回信（模擬）', steps: ['新回信歸入 SaaS 授權專案', '辨識客戶已了解：10% 折扣、標準支援', '客戶要求：最終核准前需確認的資料保存條款', '法務審查事項升為優先'],
    changes: ['折扣 10%：客戶已了解', '資料保存條款：待確認 → 客戶等待法務審查結果（優先）'],
    toast: ['客戶已回覆（模擬）', '客戶了解 10% 折扣；最終核准前需要確認的資料保存條款。'], button: '客戶回信：了解折扣，等待資料保存條款',
  },
  testIds: { editor: 'd-formal', text: 'd-formal-text', check: 'd-run-check', send: 'd-send', panel: 'd-check', issue: 'd-issue' },
  note: () => (
    <div className="zh-note" data-testid="d-zh-meaning">
      <div className="row between"><b>中文重點對照</b><Preset what="示範預置翻譯" /></div>
      <ul className="small">
        <li>100 席年度授權，提供財務核准的 10% 折扣（每席每年 USD 240，年度合計 USD 21,600）。</li>
        <li>包含企業版標準功能；平日 09:00–18:00（台灣時間）技術支援；傳輸與儲存加密。</li>
        <li>SSO（SAML）不在標準範圍，另行確認。</li>
        <li>資料保存條款仍在法務審查中，另行確認。</li>
      </ul>
    </div>
  ),
};

export const dFacts = () => D_FACTS;

export function dFollow(s: DState): FollowItem[] {
  const sent = s.sent.length > 0;
  return [
    { id: 'SG-PROP', title: '回覆最終商務提案（價格、功能、資料保存立場）', owner: '海外業務／周子芸', due: '待確認（客戶管理層下週評選）', priority: 'P1', status: sent ? '已完成' : '待回覆', detail: sent ? '已寄出英文提案：10% 折扣、標準功能與支援，SSO 與資料保存另行確認。' : '客戶 11/24 要求最終提案，管理層下週評選廠商。', doneWhen: '寄出與已核准條件一致的英文提案', evidence: [evM('SG-08', 'Could you send your final commercial proposal')], changed: sent },
    s.simReply
      ? { id: 'SG-RET', title: '資料保存與終止後資料處理條款（法務審查）', owner: '法務／吳佩珊', due: '客戶最終核准前', priority: 'P1', status: '待確認', detail: '客戶回信表示最終核准前需要確認的條款（模擬追加 SG-15）；草案第 4 條尚未核准。', doneWhen: '法務完成審查並核准對外說法', evidence: [evM('SG-15', 'Our compliance team will need your confirmed data retention terms before final approval'), evF('SG-F03', '4. Data Retention [UNDER REVIEW]')], changed: true }
      : { id: 'SG-RET', title: '資料保存與終止後資料處理條款（法務審查）', owner: '法務／吳佩珊', due: '待確認', priority: 'P1', status: '待確認', detail: '合約草案第 4 條仍在審查中；審查完成前不可對客戶確認任何期限。', doneWhen: '法務完成審查並核准對外說法', evidence: [evM('SG-07', '請勿對客戶確認任何資料保存或資料返還的期限'), evF('SG-F03', '5. Status')] },
    { id: 'SG-DEPT', title: '六部門確認最終提案內容', owner: '海外業務／周子芸', due: '回覆客戶前', priority: 'P2', status: s.repliesIn ? '已完成' : '待確認', detail: s.repliesIn ? '財務、產品、法務、資安、研發、客服皆已回覆（模擬追加 SG-09～SG-14）。' : s.asked ? '已產生 6 封詢問草稿，尚未寄出。' : '依 SG-08 的三項要求，需要 6 個部門確認。', doneWhen: '6 個部門皆回覆並彙整成條件整理', evidence: [evM('SG-08', 'Could you send your final commercial proposal')], changed: s.repliesIn },
    { id: 'SG-SSO', title: 'SSO（SAML）整合可行性評估', owner: '產品／李承恩', due: '待確認', priority: 'P2', status: '待確認', detail: '客戶需求書要求 SAML 2.0；產品表示需另行評估，暫不列入標準範圍。', doneWhen: '產品確認是否提供與條件', evidence: [evM('SG-06', '暫不列入標準範圍，對外請勿承諾'), evF('SG-F01', '2. Functional Requirements')] },
    { id: 'SG-DISC', title: '折扣：財務核准 10%（客戶要求 20%）', owner: '財務／許明哲', due: '—', priority: 'P3', status: '有效', detail: '100 席年度方案最高可核准 10%；成本與毛利僅供內部。', doneWhen: '如需調整須重新經財務核准', evidence: [evM('SG-04', '100 席年度方案最高可核准 10% 折扣'), evA('SG-F02', 'B7')] },
  ];
}

export function dGuide(s: DState, centerId = '') {
  return [
    { label: '開啟英文客戶來信', done: s.seenZh || s.ready || centerId === 'SG-08', hint: 'Daniel Tan 要求最終商務提案：價格與折扣、功能與支援、資料保存立場。' },
    { label: '查看中文翻譯', done: s.seenZh, hint: '切換到中文翻譯（示範預置），可隨時切回英文原文對照。' },
    { label: '展開六部門協作', done: s.asked, hint: 'AI 依客戶的三項要求，判斷要問財務、產品、法務、資安、研發、客服，並各產生一封詢問草稿。' },
    { label: '寄出詢問並彙整回信', done: s.repliesIn, hint: '人工確認後模擬寄出 6 封詢問、收到 6 封部門回信（模擬追加），彙整成條件整理。' },
    ...replySteps(s, '模擬客戶回信'),
  ];
}

export function useDActions() {
  const a = useReplyActions(D_SPEC);
  const { D, setD, notify } = useStore();
  const { setCenter, setTab } = useNav();
  const run = useAiRun();
  const confirm = useConfirm();
  /** 第一步：AI 依 SG-08 判斷需要哪些部門，產生 6 封詢問草稿（未寄出） */
  const fanOut = () => {
    if (D.asked) { setCenter(C, { kind: 'compare' }); return; }
    run({
      title: '展開六部門協作',
      steps: ['拆解 SG-08 客戶要求：價格與折扣、功能與支援、資料保存立場', '比對需求書、報價試算與合約草案的待確認項目', '判斷負責部門：財務、產品、法務、資安、研發、客服', '為每個部門產生中文詢問草稿（未寄出）'],
      onDone: async () => {
        // 先以彈窗列出 AI 判斷的部門，人工逐一勾選確認後才建立詢問草稿、顯示在下方
        let picked = new Set(DEPT6.map((x) => x.d));
        const ok = await confirm({
          title: 'AI 判斷需要詢問 6 個部門',
          body: <DeptPicker onChange={(p) => { picked = p; }} />,
          ok: '確定，建立詢問草稿', testId: 'confirm-fanout',
        });
        if (!ok) return;
        if (picked.size < DEPT6.length) { notify({ tone: 'warn', title: '尚未全部勾選', body: `這封信的三項要求需要 6 個部門確認；目前只勾選 ${picked.size} 個，請重新展開並全部勾選。`, caseId: C }); return; }
        // 再以彈窗列出 6 封詢問草稿的內容，按「確定」後才顯示在下方
        const ok2 = await confirm({
          title: '6 封詢問草稿內容',
          body: <DraftPreview />,
          ok: '確定', testId: 'confirm-drafts', okOnly: true,
        });
        if (!ok2) return;
        const log = makeLog('展開六部門協作', 'SG-08 客戶要求最終商務提案', ['SG-08', 'SG-05', 'SG-F01'], DEPT6.map((x) => `${x.d}／${x.who}：詢問草稿已建立（未寄出）`));
        setD((s) => (s.asked ? s : { ...s, asked: true, log: [...s.log, log] }));
        setCenter(C, { kind: 'compare' });
        setTab(C, '協作');
        notify({ tone: 'info', title: '已展開六部門協作', body: '已為 6 個部門產生詢問草稿（示範預置）；請確認後再模擬寄出。', caseId: C, log });
      },
    });
  };
  /** 第二步：人工確認後模擬寄出 6 封詢問，並回收 6 封部門回信，彙整成條件整理 */
  const sendAsks = async () => {
    if (!D.asked) { fanOut(); return; }
    if (D.repliesIn) { setCenter(C, { kind: 'brief' }); return; }
    const ok = await confirm({
      title: '確認模擬寄出 6 封部門詢問',
      body: (<><ul>{DEPT6.map((x) => <li key={x.d}>{x.d}／{x.who} &lt;{x.mail}&gt;</li>)}</ul><p className="muted">示範環境：不會真的寄出；部門回信為模擬追加內容。</p></>),
      ok: '確認模擬寄出', testId: 'confirm-asks',
    });
    if (!ok) return;
    run({
      title: '回收部門回信並彙整（模擬）',
      steps: ['模擬寄出 6 封內部詢問', '收到財務、產品、法務、資安、研發、客服回信（模擬追加）', '比對回信與既有內部信件、附件是否一致', '整理成條件表：客戶要求 vs 可對外立場'],
      onDone: () => {
        const mails = DEPT_REPLIES();
        const log = makeLog('彙整六部門回信', '6 封部門回信（模擬追加 SG-09～SG-14）', mails.map((m) => m.id), D_SPEC.analyze.changes);
        setD((s) => (s.repliesIn ? s : { ...s, repliesIn: true, ready: true, extraMails: [...s.extraMails, ...mails], log: [...s.log, log] }));
        setCenter(C, { kind: 'brief' });
        setTab(C, '影響');
        notify({ tone: 'warn', title: '六部門皆已回覆：3 項需注意', body: '折扣以核准的 10% 為準；SSO 與資料保存條款不可承諾；成本與毛利不可外流。', caseId: C, log });
      },
    });
  };
  /** 「整理部門意見」入口：依目前進度帶到下一步 */
  const analyze = () => (D.ready ? setCenter(C, { kind: 'brief' }) : D.asked ? setCenter(C, { kind: 'compare' }) : fanOut());
  return { analyze, fanOut, sendAsks, genFormal: a.draft, restore: a.restore, runCheck: a.runCheck, sendFormal: a.send, simCustomer: a.simReply };
}

// ---------------- 畫面 ----------------
interface Term { k: string; ask: string; ok: string; state: '已核准' | '不可承諾' | '審查中' | '已確認'; ev: ReturnType<typeof evM>[] }
const TERMS: Term[] = [
  { k: '授權數量', ask: '100 席、年度訂閱', ok: '100 席年度授權', state: '已確認', ev: [evM('SG-01', 'an enterprise plan covering 100 users on an annual subscription'), evF('SG-F01', '1. Licensing')] },
  { k: '折扣', ask: '20%（客戶要求）', ok: '10%（財務核准上限）', state: '已核准', ev: [evM('SG-03', 'we would like to request a 20% volume discount on the list price'), evM('SG-04', '100 席年度方案最高可核准 10% 折扣'), evA('SG-F02', 'B7')] },
  { k: '功能與支援', ask: '企業版功能、技術支援', ok: '標準功能；平日 09:00–18:00（台灣時間）', state: '已確認', ev: [evM('SG-06', '技術支援：平日 09:00–18:00（台灣時間）以電子郵件與線上客服提供')] },
  { k: '單一登入 SSO', ask: 'SAML 2.0（需廠商確認）', ok: '不在標準範圍，另行評估', state: '不可承諾', ev: [evF('SG-F01', '2. Functional Requirements'), evM('SG-06', '暫不列入標準範圍，對外請勿承諾')] },
  { k: '資料保存與終止後處理', ask: '存放地點、保存期間、終止後處理', ok: '草案條款審查中，尚未核准', state: '審查中', ev: [evM('SG-05', 'How our data will be handled if the contract ends'), evM('SG-07', '資料保存及合約終止後的資料處理條款仍在審查中'), evF('SG-F03', '4. Data Retention [UNDER REVIEW]')] },
];
const DEPTS = [
  { d: '業務', who: '周子芸', t: '彙整客戶需求並向財務、產品、法務詢問。', e: evM('SG-02', '請協助') },
  { d: '財務', who: '許明哲', t: '20% 無法同意，最高核准 10%；成本與毛利不可對外。', e: evM('SG-04', '客戶要求 20% 折扣，評估後無法同意') },
  { d: '產品', who: '李承恩', t: '標準功能、平日支援、加密可提供；SSO 另行評估，勿承諾。', e: evM('SG-06', '暫不列入標準範圍，對外請勿承諾') },
  { d: '法務', who: '吳佩珊', t: '資料保存與終止後處理條款審查中，勿確認任何期限。', e: evM('SG-07', '請勿對客戶確認任何資料保存或資料返還的期限') },
];

/** 中欄：條件整理（客戶要求 vs 可對外的立場） */
export function TermsBoard() {
  const act = useDActions();
  const { D } = useStore();
  return (
    <div className="compare vc" data-testid="d-decision">
      <div className="eyebrow">條件整理｜WorkHub 企業版・Meridian Logistics</div>
      <h2 className="vc-title">最終提案可以寫什麼？</h2>
      <div className="vc-verdict" data-testid="vc-verdict">
        <span className="vc-x" aria-hidden="true">!</span>
        <div className="vc-v-t">可提供 10% 折扣，SSO 與資料保存條款不可承諾 <em>3 項需注意</em></div>
        <div className="vc-v-s">客戶要求 <b>20%</b> 不是核准結果；財務核准上限為 <b>10%</b>。合約草案的資料保存條款仍在法務審查中。<Internal inline>成本與毛利僅供內部。</Internal></div>
        <div className="vc-v-src">依據 <EvidenceChip c={C} ev={evM('SG-04', '100 席年度方案最高可核准 10% 折扣')} /><EvidenceChip c={C} ev={evM('SG-06', '暫不列入標準範圍，對外請勿承諾')} /><EvidenceChip c={C} ev={evF('SG-F03', '5. Status')} /></div>
        <div className="vc-v-act"><button className="vc-go" onClick={act.genFormal} data-testid="d-open-formal">產生英文回覆 →</button></div>
      </div>
      <div className="vc-sec"><h3>客戶要求 vs 可對外的立場</h3><small>點來源可開啟原信或附件</small></div>
      <div className="vc-wrap">
        <table className="vc-tbl wrap" data-testid="d-terms">
          <thead><tr><th className="vc-lab">條件</th><th>客戶要求</th><th>我方可對外立場</th><th>狀態</th><th className="vc-lab">來源</th></tr></thead>
          <tbody>{TERMS.map((t) => (
            <tr key={t.k} className={t.state === '已確認' ? 'vc-same' : 'vc-diff'} data-testid={`d-term-${t.k}`}>
              <td className="vc-lab">{t.k}</td><td>{t.ask}</td><td><b>{t.ok}</b></td><td><StatusBadge s={t.state === '不可承諾' ? '未核准' : t.state === '審查中' ? '待確認' : t.state} /> <span className="small">{t.state}</span></td>
              <td className="vc-src-cell">{t.ev.map((e, k) => <EvidenceChip key={k} c={C} ev={e} />)}</td>
            </tr>
          ))}</tbody>
        </table>
      </div>
      <div className="vc-sec"><h3>{D.repliesIn ? '六部門回覆' : '各部門意見'}</h3><small>{D.repliesIn ? '部門回信為模擬追加內容' : '中文內部信件'}</small></div>
      <div className="dept-grid" data-testid="d-collab">
        {D.repliesIn
          ? DEPT6.map((x) => <div key={x.d} className="collab" data-testid={`d-dept-${x.d}`}><div className="row between"><b>{x.d}｜{x.who}</b><Badge tone="sim">模擬追加</Badge></div><div className="small">{x.ans}</div><div className="evs"><EvidenceChip c={C} ev={x.ans_ev} /></div></div>)
          : DEPTS.map((x) => <div key={x.d} className="collab" data-testid={`d-dept-${x.d}`}><div className="row between"><b>{x.d}｜{x.who}</b></div><div className="small">{x.t}</div><div className="evs"><EvidenceChip c={C} ev={x.e} /></div></div>)}
      </div>
      <div className="internal-box" data-testid="d-internal">
        <div className="row between"><b>內部參考（不會寄出）</b><Badge tone="internal">內部</Badge></div>
        <Internal><ul><li>內部成本 USD 15,800、核准後毛利率 26.9%：僅供內部評估，不得對外揭露 <EvidenceChip c={C} ev={evA('SG-F02', 'C9')} /><EvidenceChip c={C} ev={evA('SG-F02', 'B10')} /></li></ul></Internal>
      </div>
    </div>
  );
}

/** 確認部門後的第二個彈窗：逐一列出 6 封詢問草稿的收件部門與內容 */
function DraftPreview() {
  return (
    <div className="dprev" data-testid="d-draft-preview">
      <p className="small muted">以下為示範預置的詢問草稿（不會寄出）。按「確定」後顯示在下方。</p>
      {DEPT6.map((x) => (
        <div key={x.d} className="dprev-row" data-testid={`d-prev-${x.d}`}>
          <span className="dprev-who"><em>{x.d}</em><b>{x.who}</b></span>
          <span className="dprev-ask">{x.ask}</span>
        </div>
      ))}
    </div>
  );
}

/** 展開六部門協作的彈窗：列出 AI 判斷的部門與原因，人工勾選確認 */
function DeptPicker({ onChange }: { onChange: (p: Set<string>) => void }) {
  const [sel, setSel] = useState<Set<string>>(() => new Set(DEPT6.map((x) => x.d)));
  const toggle = (d: string) => { const n = new Set(sel); if (n.has(d)) n.delete(d); else n.add(d); onChange(n); setSel(n); };
  return (
    <div className="dpick" data-testid="d-picker">
      <p className="small muted">依 SG-08 客戶的三項要求與需求書，AI 判斷需要以下部門確認。請逐一確認後按「確定」，詢問草稿才會建立並顯示在下方（不會寄出）。</p>
      {DEPT6.map((x) => (
        <label key={x.d} className={`dpick-row ${sel.has(x.d) ? 'on' : ''}`} data-testid={`d-pick-${x.d}`}>
          <input type="checkbox" checked={sel.has(x.d)} onChange={() => toggle(x.d)} />
          <span className="dpick-who"><em>{x.d}</em><b>{x.who}</b></span>
          <span className="dpick-why">{x.why}</span>
        </label>
      ))}
      <div className={`dpick-count ${sel.size === DEPT6.length ? 'ok' : ''}`}>已勾選 {sel.size}／{DEPT6.length}{sel.size < DEPT6.length && '・需全部勾選才能建立詢問'}</div>
    </div>
  );
}

/** 中欄：六部門協作（AI 展開的詢問草稿 → 部門回信） */
export function DeptFanout() {
  const { D } = useStore();
  const act = useDActions();
  const n = D.repliesIn ? DEPT6.length : 0;
  return (
    <div className="compare vc" data-testid="d-fanout">
      <div className="eyebrow">六部門協作｜Daniel Tan 最終商務提案請求</div>
      <h2 className="vc-title">這封信需要哪些部門確認？</h2>
      <div className={`vc-verdict ${D.repliesIn ? 'ok' : ''}`} data-testid="d-fanout-verdict">
        <span className={`vc-x ${D.repliesIn ? 'ok' : ''}`} aria-hidden="true">{D.repliesIn ? '✓' : '6'}</span>
        <div className="vc-v-t">{D.repliesIn ? '六個部門皆已回覆' : 'AI 判斷需要 6 個部門確認'} <em>{n}／6 已回覆</em></div>
        <div className="vc-v-s">客戶要求三項：<b>價格與折扣</b>、<b>功能與支援</b>、<b>資料保存立場</b>；加上先前詢問的安全措施與需求書的 SSO 要求，分給財務、產品、法務、資安、研發、客服。<Preset what="詢問草稿為示範預置內容" /></div>
        <div className="vc-v-src">依據 <EvidenceChip c={C} ev={evM('SG-08', 'Could you send your final commercial proposal')} /><EvidenceChip c={C} ev={evM('SG-05', 'What security measures (encryption, access control) are in place')} /><EvidenceChip c={C} ev={evF('SG-F01', '2. Functional Requirements')} /></div>
        <div className="vc-v-act">
          {D.repliesIn
            ? <button className="vc-go" onClick={() => act.analyze()} data-testid="d-open-terms">開啟條件整理 →</button>
            : <button className="vc-go" onClick={act.sendAsks} data-testid="d-send-asks">確認並模擬寄出 6 封詢問 →</button>}
        </div>
      </div>
      <div className="ask-grid" data-testid="d-asks">
        {DEPT6.map((x) => (
          <div key={x.d} className="ask-card" data-testid={`d-ask-${x.d}`}>
            <div className="ask-head"><span className="ask-who"><em>{x.d}</em><b>{x.who}</b></span>{D.repliesIn ? <Badge tone="ok">已回覆</Badge> : <Badge tone="wait">草稿未寄出</Badge>}</div>
            <div className="ask-why"><span className="ask-k">為什麼問</span>{x.why}</div>
            <div className="ask-src">{x.why_ev.map((e, k) => <EvidenceChip key={k} c={C} ev={e} />)}</div>
            <div className="ask-q"><span className="ask-k">詢問</span>{x.ask}</div>
            {D.repliesIn && <div className="ask-a"><span className="ask-k">回覆 <Badge tone="sim">模擬追加</Badge></span>{x.ans}<div className="evs"><EvidenceChip c={C} ev={x.ans_ev} /></div></div>}
          </div>
        ))}
      </div>
    </div>
  );
}

export function DAiPanel({ tab, scopeGroup, groupMails }: { tab: AiTab; scopeGroup: string | null; groupMails: Mail[] }) {
  const { D } = useStore();
  const sf = useScopeFilter();
  const act = useDActions();
  const { setCenter } = useNav();
  if (tab === '摘要') {
    if (scopeGroup) {
      return (
        <div data-testid="scope-group-summary">
          <h4>對話｜{scopeGroup}</h4>
          <ul className="mini-thread">{groupMails.map((m) => <li key={m.id}><EvidenceChip c={C} ev={evM(m.id)} /> <span className="small muted">{m.subjectZh ?? m.subject}</span><div>{m.bodyZh ?? m.body}</div></li>)}</ul>
        </div>
      );
    }
    return (
      <div data-testid="d-summary">
        <LiveSummary c={C} title="專案摘要｜跨語系整合" payload={summaryPayload(D, dFollow(D), { analyzed: '條件整理', stageExtra: D.repliesIn ? '六部門已回覆' : D.asked ? '已展開協作' : '', extraFacts: [`六部門詢問：${D.repliesIn ? '已寄出，六個部門皆已回覆（模擬追加）' : D.asked ? '已展開詢問草稿，尚未寄出' : '尚未展開'}`] })} fallback={<p>新加坡 Meridian Logistics 評估 WorkHub 企業版，需要 <b>100 席年度授權</b>，並要求 <b>20%</b> 大量授權折扣。財務最高核准 <b>10%</b>；產品確認標準功能與平日支援，SSO 不在標準範圍；法務表示資料保存條款仍在審查。11/24 客戶要求最終商務提案。</p>} />
        <details className="kv-fold"><summary>條件重點（5）</summary>
        <div className="kv"><span>授權</span><b>100 席・年度訂閱</b> <EvidenceChip c={C} ev={evM('SG-01', 'an enterprise plan covering 100 users on an annual subscription')} /></div>
        <div className="kv"><span>折扣</span><b>客戶要求 20% → 核准 10%</b> <EvidenceChip c={C} ev={evM('SG-03', 'we would like to request a 20% volume discount on the list price')} /><EvidenceChip c={C} ev={evM('SG-04', '100 席年度方案最高可核准 10% 折扣')} /></div>
        <div className="kv"><span>SSO</span><b><Badge tone="bad">不可承諾</Badge></b> <EvidenceChip c={C} ev={evM('SG-06', '暫不列入標準範圍，對外請勿承諾')} /></div>
        <div className="kv"><span>資料保存</span><b><Badge tone="wait">法務審查中</Badge></b> <EvidenceChip c={C} ev={evM('SG-07', '資料保存及合約終止後的資料處理條款仍在審查中')} /></div>
        <div className="kv"><span>回覆狀態</span><b><Flash value={D.sent.length}>{D.sent.length ? <Badge tone="ok">已模擬寄出</Badge> : D.draft.created ? <Badge tone="wait">草稿未寄出</Badge> : <Badge tone="wait">尚未產生草稿</Badge>}</Flash></b></div>
        </details>
        <div className="row gap">
          <button className="btn primary" onClick={act.analyze} data-testid="d-see-context">{D.ready ? '開啟條件整理 →' : D.asked ? '開啟六部門協作 →' : '展開六部門協作 →'}</button>
          <button className="btn" onClick={act.genFormal} data-testid="d-create-drafts">產生英文回覆 →</button>
        </div>
      </div>
    );
  }
  if (tab === '脈絡') {
    const all = [
      { v: 'EN', t: '11/03', d: '客戶詢價：100 席年度方案', e: [evM('SG-01', 'an enterprise plan covering 100 users on an annual subscription')] },
      { v: '內部', t: '11/04', d: '業務請財務、產品、法務評估', e: [evM('SG-02', '請協助')] },
      { v: 'EN', t: '11/10', d: '客戶要求 20% 折扣', e: [evM('SG-03', 'we would like to request a 20% volume discount on the list price')] },
      { v: '財務', t: '11/12', d: '最高核准 10%；成本與毛利不可對外', e: [evM('SG-04', '100 席年度方案最高可核准 10% 折扣')] },
      { v: 'EN', t: '11/13', d: '客戶詢問資料存放、保存與終止後處理', e: [evM('SG-05', 'Where our data will be stored and how long it will be retained')] },
      { v: '產品', t: '11/16', d: '標準功能與支援；SSO 勿承諾', e: [evM('SG-06', '暫不列入標準範圍，對外請勿承諾')] },
      { v: '法務', t: '11/18', d: '資料保存條款審查中', e: [evM('SG-07', '資料保存及合約終止後的資料處理條款仍在審查中')] },
      { v: 'EN', t: '11/24', d: '客戶要求最終商務提案', e: [evM('SG-08', 'Could you send your final commercial proposal')] },
    ];
    const line = all.filter((l) => inScope(sf, l.e));
    return (
      <div data-testid="d-context">
        <h4>往來脈絡｜英文客戶信與中文內部信</h4>
        {!line.length && <ScopeEmpty what="往來紀錄" />}
        <ol className="lineage">{line.map((l, i) => <li key={i}><span className="vtag">{l.v}</span><b>{l.t}</b> {l.d}<div className="evs">{l.e.map((e, k) => <EvidenceChip key={k} c={C} ev={e} />)}</div></li>)}</ol>
      </div>
    );
  }
  if (tab === '影響' || tab === '協作') {
    return (
      <div data-testid="d-collab-card">
        <h4>六部門協作 <span className="small muted">{D.repliesIn ? '6／6 已回覆' : D.asked ? '詢問草稿未寄出' : '尚未展開'}</span></h4>
        {D.asked
          ? DEPT6.map((x) => <div key={x.d} className="collab"><div className="row between"><b>{x.d}｜{x.who}</b>{D.repliesIn ? <Badge tone="sim">模擬追加</Badge> : <Badge tone="wait">草稿</Badge>}</div><div className="small">{D.repliesIn ? x.ans : x.ask}</div>{D.repliesIn && <div className="evs"><EvidenceChip c={C} ev={x.ans_ev} /></div>}</div>)
          : DEPTS.map((x) => <div key={x.d} className="collab"><div className="row between"><b>{x.d}｜{x.who}</b></div><div className="small">{x.t}</div><div className="evs"><EvidenceChip c={C} ev={x.e} /></div></div>)}
        {D.asked && !D.repliesIn && <button className="btn primary wide" onClick={act.sendAsks} data-testid="d-send-asks-ai">確認並模擬寄出 6 封詢問 →</button>}
        <button className="btn wide" onClick={() => (D.ready ? setCenter(C, { kind: 'brief' }) : act.analyze())} data-testid="d-collab">{D.ready ? '開啟條件整理' : D.asked ? '開啟六部門協作' : '展開六部門協作 →'}</button>
      </div>
    );
  }
  if (tab === '草稿') return <DraftTab spec={D_SPEC} summary="英文回覆：10% 核准折扣、標準功能與支援；SSO 與資料保存條款另行確認；不含內部成本。" />;
  if (tab === '檢查') return <CheckPanel spec={D_SPEC} />;
  return <FollowTab spec={D_SPEC} follow={dFollow(D)} />;
}

