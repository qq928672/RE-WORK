import { useEffect, useMemo, useState } from 'react';
import { aLaterMails, attachments, mailsOf } from './data';
import type { GuideView } from './guidePanel';
import { lit, SourceTrace, type Fact } from './tools';
import { makeLog, useRole, useStore, type AState, type Issue, type Plan } from './store';
import type { AiTab, Evidence, FollowItem, Mail, SentItem } from './types';
import { Badge, EvidenceChip, Flash, inScope, Prio, RoleLock, ScopeEmpty, StatusBadge, useAiRun, useConfirm, useNav, useScopeFilter } from './ui';

// A 案：澄禾廣告平台「防詐事件模組」加購與報價簽回（合成郵件資料集 D，郵件 D-01～D-15、附件 D-F01～D-F15）
const ev = (id: string, quote?: string, label = ''): Evidence => ({ label, ref: { kind: 'mail', id, quote } });
const evF = (id: string, field: string, label = ''): Evidence => ({ label, ref: { kind: 'att', id, field } });

export const A_TABS: AiTab[] = ['摘要', '脈絡', '影響', '協作', '草稿', '檢查', '跟進', '重要', '搜尋'];

/** 採購模擬寄送簽回信後加入的 D-14，與回放的供應商用印回信 D-15 */
const laterMail = (id: string, patch: Partial<Mail>): Mail => ({ ...aLaterMails.find((m) => m.id === id)!, ...patch });
export const A_SIGN_MAIL = (): Mail => laterMail('D-14', { locator: `${aLaterMails.find((m) => m.id === 'D-14')!.locator}（本次模擬寄送後加入）` });
export const A_SIM_MAIL = (): Mail => laterMail('D-15', { simulated: true, locator: `${aLaterMails.find((m) => m.id === 'D-15')!.locator}（演示流程中回放）` });

export const PLAN_LABEL: Record<Exclude<Plan, ''>, string> = { v1: 'V1 初版 NT$280,000', v2: 'V2 修訂 NT$440,000', v3: 'V3 拆項 NT$390,000' };
const CAP = 390000; // 12/3 審核決議：首年未稅上限

/** 三版報價的金額與範圍（皆取自報價單附件） */
export const A_QUOTES: Record<Exclude<Plan, ''>, { file: string; no: string; fee: string; setup: string; total: string; scope: string; date: string }> = {
  v1: { file: 'D-F04', no: 'WA-261126 / V1', fee: 'NT$240,000', setup: 'NT$40,000', total: 'NT$280,000', scope: '20 席、人工建案、值班通知、基本處置紀錄', date: '11/26' },
  v2: { file: 'D-F07', no: 'WA-261126 / V2', fee: 'NT$360,000', setup: 'NT$80,000', total: 'NT$440,000', scope: '20 席、自動進件、值班通知、完整稽核匯出，沿用 SSO', date: '11/30' },
  v3: { file: 'D-F13', no: 'WA-261126 / V3', fee: 'NT$320,000', setup: 'NT$70,000', total: 'NT$390,000', scope: '20 席、自動進件、值班通知、稽核匯出，沿用 SSO', date: '12/04' },
};

/** 簽章狀態：待簽回 → 買方已簽回（D-14）→ 雙方用印 FINAL（D-15） */
const signState = (s: AState) => (s.simFinal ? '雙方用印 FINAL' : s.sent.length ? '買方已簽回' : '待簽回');

// ---------------- 各單位狀態 ----------------
export function aDepts(s: AState) {
  return [
    s.simFinal
      ? { dept: '供應商', who: '吳庭維', status: '已完成', text: '雙方已於 12/4 完成簽章（D-15 FINAL）；正式導入仍須通過介面測試與驗收。', ev: [evF('D-F15', '版本狀態'), evF('D-F13', '演練與上線')] }
      : s.sent.length
        ? { dept: '供應商', who: '吳庭維', status: '待回覆', text: '買方已簽回 V3（D-14），等待供應商確認收件並回傳雙方簽章版。', ev: [evF('D-F14', '版本狀態'), evF('D-F13', '有效期限')] }
        : { dept: '供應商', who: '吳庭維', status: '待簽回', text: 'V3 正式報價首年未稅 NT$390,000，有效至 12/11；確認後再請簽回。', ev: [evF('D-F13', '首年合計'), evF('D-F13', '有效期限'), ev('D-13', '確認後再請簽回')] },
    { dept: '營運主管', who: '何文川', status: '已確認', text: '12/3 核准以首年未稅 NT$390,000 為上限的拆項方案；採購核對同版金額及條件後可簽回。', ev: [evF('D-F12', '核准上限'), evF('D-F12', '延後與簽回')] },
    { dept: '財務', who: '蘇映如', status: '已確認', text: '首年未稅預算 NT$400,000，V2 超出 NT$40,000 未獲核准；保留自動進件、通知及標準稽核匯出，客製項目可延後。', ev: [evF('D-F11', '預算上限'), evF('D-F11', '拆項原則')] },
    { dept: '法務', who: '方子晴', status: '部分確認', text: '採購用語改採「支援通報受理、處置追蹤與留存紀錄」；平台是否屬一定規模業者仍待核對。', ev: [evF('D-F10', '核對用語'), evF('D-F02', '待核對')] },
    { dept: '資安', who: '宋明哲', status: '待確認', text: '驗收含自動進件、夜間提醒與通知失敗備援；匯出須含通報時間、處置時間及操作者；第一輪只用合成通報。', ev: [evF('D-F06', '驗收範圍'), evF('D-F06', '匯出欄位'), evF('D-F06', '測試資料')] },
    { dept: '廣告營運', who: '林予彤', status: '部分確認', text: '通報進入信箱到值班看到約六小時，兩筆演練缺完整交接紀錄；12/18 演練先改善進件、提醒與留痕。', ev: [evF('D-F01', '通報時效'), evF('D-F01', '改善方向')] },
    { dept: '供應商顧問', who: '鄭承諺', status: '部分確認', text: '12/18 顧問時段已保留；12/11 前須備妥測試帳號、欄位對照與兩班值班聯絡人。', ev: [ev('D-08', '顧問時段先留了'), evF('D-F08', '前置準備')] },
  ];
}

export const A_HISTORY = [
  { date: '11/25', text: '防詐流程盤點：通報進入信箱到值班看到約六小時，兩筆演練缺交接紀錄。', ev: evF('D-F01', '通報時效') },
  { date: '11/25', text: '法務初核：法規適用依平台身分判斷，是否屬一定規模業者待核對。', ev: evF('D-F02', '待核對') },
  { date: '11/26', text: '向維岸資安詢價：20 位審查員、沿用 SSO，年費與導入費分列。', ev: evF('D-F03', '採購範圍') },
  { date: '11/26', text: 'V1 報價首年 NT$280,000：人工建案，自動進件與完整稽核匯出另計。', ev: evF('D-F04', '範圍說明') },
  { date: '11/27', text: '資安驗收需求：自動進件、夜間提醒、通知失敗備援，匯出含操作者。', ev: evF('D-F06', '驗收範圍') },
  { date: '11/30', text: 'V2 報價首年 NT$440,000：完整範圍，取代 V1，尚未簽核。', ev: evF('D-F07', '版本狀態') },
  { date: '12/01', text: '法務確認採購用語：支援通報受理、處置追蹤與留存紀錄。', ev: evF('D-F10', '核對用語') },
  { date: '12/02', text: '財務覆核：預算 NT$400,000，V2 超出未獲核准，請廠商重拆。', ev: evF('D-F11', '預算上限') },
  { date: '12/03', text: '審核決議：核准首年未稅 NT$390,000 上限的拆項方案。', ev: evF('D-F12', '核准上限') },
  { date: '12/04', text: 'V3 正式報價首年 NT$390,000，待簽，有效至 12/11。', ev: evF('D-F13', '版本狀態') },
];

interface Cond { text: string; status: string; ev: Evidence[] }
export function aPlans(): { id: Exclude<Plan, ''>; label: string; verdict: string; need: Cond[]; progress: Cond[]; risk: string }[] {
  return [
    {
      id: 'v1', label: PLAN_LABEL.v1, verdict: '不符驗收',
      need: [
        { text: '首年未稅 ≤ NT$390,000', status: '符合', ev: [evF('D-F04', '首年合計')] },
        { text: '自動進件', status: '未列入', ev: [evF('D-F04', '範圍說明')] },
        { text: '標準稽核匯出（通報時間、處置時間、操作者）', status: '未列入', ev: [evF('D-F05', '未列入'), evF('D-F06', '匯出欄位')] },
        { text: '沿用既有 SSO', status: '待確認', ev: [evF('D-F05', '待確認')] },
      ],
      progress: [{ text: '人工建案、值班通知、基本處置紀錄（可評估演練）', status: '部分確認', ev: [evF('D-F05', '已支援')] }],
      risk: '金額最低，但不含自動進件與完整稽核匯出，無法通過資安驗收。',
    },
    {
      id: 'v2', label: PLAN_LABEL.v2, verdict: '超過上限',
      need: [
        { text: '首年未稅 ≤ NT$390,000', status: '超過 NT$50,000', ev: [evF('D-F07', '首年合計'), evF('D-F12', '核准上限')] },
        { text: '自動進件、值班通知', status: '符合', ev: [evF('D-F07', '採購範圍')] },
        { text: '完整稽核匯出', status: '符合', ev: [evF('D-F07', '採購範圍')] },
        { text: '沿用既有 SSO', status: '符合', ev: [evF('D-F07', '採購範圍')] },
      ],
      progress: [{ text: '財務：超出預算 NT$40,000，未獲核准', status: '未核准', ev: [evF('D-F11', '預算上限')] }],
      risk: '範圍完整但超出預算；財務要求延後客製儀表板與歷史案件移轉後重拆。',
    },
    {
      id: 'v3', label: PLAN_LABEL.v3, verdict: '符合決議',
      need: [
        { text: '首年未稅 ≤ NT$390,000', status: '符合（等於上限）', ev: [evF('D-F13', '首年合計'), evF('D-F12', '核准上限')] },
        { text: '20 席、自動進件、值班通知', status: '符合', ev: [evF('D-F13', '採購範圍'), evF('D-F12', '保留範圍')] },
        { text: '標準稽核匯出（通報時間、處置時間、操作者）', status: '符合', ev: [evF('D-F13', '稽核匯出'), evF('D-F06', '匯出欄位')] },
        { text: '沿用既有 SSO', status: '符合', ev: [evF('D-F13', '採購範圍')] },
        { text: '客製儀表板及歷史案件移轉延後', status: '符合（另議）', ev: [evF('D-F13', '稽核匯出'), evF('D-F12', '延後與簽回')] },
      ],
      progress: [{ text: '有效至 12/11；回傳雙方簽章版後才排定正式導入', status: '待確認', ev: [evF('D-F13', '有效期限')] }],
      risk: '可簽回；但正式環境最早 2027/1/8，須通過介面測試與驗收，不能寫成已確定上線。',
    },
  ];
}

/** V3 與 12/3 審核決議逐項核對 */
export const A_MATCH = [
  { k: '首年未稅金額', rule: '上限 NT$390,000', re: evF('D-F12', '核准上限'), v3: 'NT$390,000（年費 NT$320,000＋導入 NT$70,000）', ve: evF('D-F13', '首年合計'), ok: '符合' },
  { k: '席次與功能', rule: '20 席、自動進件、值班通知', re: evF('D-F12', '保留範圍'), v3: '20 席、自動進件、值班通知', ve: evF('D-F13', '採購範圍'), ok: '符合' },
  { k: '稽核匯出', rule: '標準稽核匯出；資安要求含通報時間、處置時間、操作者', re: evF('D-F06', '匯出欄位'), v3: '含通報時間、處置時間、操作者', ve: evF('D-F13', '稽核匯出'), ok: '符合' },
  { k: 'SSO', rule: '沿用既有 SSO', re: evF('D-F12', '保留範圍'), v3: '沿用 SSO', ve: evF('D-F13', '採購範圍'), ok: '符合' },
  { k: '延後項目', rule: '客製儀表板及歷史案件移轉延後', re: evF('D-F12', '延後與簽回'), v3: '另議，不在本次範圍', ve: evF('D-F13', '稽核匯出'), ok: '符合' },
  { k: '簽回流程', rule: '主管核准後由採購簽回', re: evF('D-F11', '核准流程'), v3: '有效至 12/11；回傳雙方簽章版後才排定導入', ve: evF('D-F13', '有效期限'), ok: '待人工確認' },
];

export const A_DEADLINES = [
  { t: '12/4 09:10', what: 'V3 正式報價送達（待簽）', ev: 'D-13' },
  { t: '12/11', what: '報價有效期限；測試帳號、欄位對照、值班聯絡人備妥', ev: 'D-08' },
  { t: '12/18', what: '合成通報演練（進件、通知、留痕）', ev: 'D-08' },
  { t: '2027/1/8', what: '正式環境最早可用（須通過介面測試與驗收）', ev: 'D-07' },
];

// ---------------- 跟進事項 ----------------
export function aFollow(s: AState): FollowItem[] {
  const d = s.decision;
  const label = d.plan ? PLAN_LABEL[d.plan] : '未選版本';
  return [
    d.status === 'confirmed'
      ? { id: 'A-DEC', title: '簽回版本核准', owner: '營運主管／何文川 → 採購／江妍希', due: '12/4', priority: 'P1', status: '已確認', detail: `已確認簽回 ${label}。理由：${d.reason || '—'}`, doneWhen: '確認簽回版本與 12/3 決議一致', evidence: [evF('D-F12', '延後與簽回'), evF('D-F11', '核准流程')], changed: true }
      : { id: 'A-DEC', title: '簽回版本核准', owner: '營運主管／何文川 → 採購／江妍希', due: '12/4', priority: 'P1', status: '待確認', detail: d.status === 'draft' ? `簽回草案：${label}（尚未確認）` : '尚未記錄簽回版本。', doneWhen: '確認簽回版本與 12/3 決議一致', evidence: [evF('D-F12', '延後與簽回'), evF('D-F11', '核准流程')] },
    s.simFinal
      ? { id: 'A-SIGN', title: '回傳雙方簽章版', owner: '供應商業務／吳庭維', due: '12/11', priority: 'P1', status: '已完成', detail: 'D-15 已回傳雙方用印 FINAL 版（12/4）。', doneWhen: '收到雙方簽章版（FINAL）', evidence: [evF('D-F15', '版本狀態'), evF('D-F15', '供應商簽章')], changed: true }
      : s.sent.length
        ? { id: 'A-SIGN', title: '回傳雙方簽章版', owner: '供應商業務／吳庭維', due: '12/11', priority: 'P1', status: '待回覆', detail: '買方已簽回 V3（D-14），等待供應商確認收件並回傳雙方簽章版。', doneWhen: '收到雙方簽章版（FINAL）', evidence: [evF('D-F14', '版本狀態'), evF('D-F13', '有效期限')], changed: true }
        : { id: 'A-SIGN', title: '回傳雙方簽章版', owner: '供應商業務／吳庭維', due: '12/11', priority: 'P1', status: '等待前置', detail: '須先確認簽回版本並由採購簽回；報價有效至 12/11。', doneWhen: '收到雙方簽章版（FINAL）', evidence: [evF('D-F13', '有效期限')] },
    { id: 'A-PREP', title: '演練前置：測試帳號、欄位對照、兩班值班聯絡人', owner: '資安／宋明哲、廣告營運／林予彤', due: '12/11', priority: 'P1', status: '待確認', detail: '顧問要求 12/11 前備妥，才能進行 12/18 演練。', doneWhen: '三項前置資料交付供應商顧問', evidence: [evF('D-F08', '前置準備'), evF('D-F13', '演練與上線')] },
    { id: 'A-DRILL', title: '12/18 合成通報演練', owner: '資安／宋明哲、供應商顧問／鄭承諺', due: '12/18', priority: 'P2', status: '等待前置', detail: '以合成通報演練進件、通知與留痕；須先完成 12/11 前置準備。', doneWhen: '演練完成並留存處置紀錄', evidence: [evF('D-F08', '演練內容'), evF('D-F01', '改善方向')] },
    { id: 'A-DATA', title: '真實案件資料進入測試的內部核准', owner: '法務／方子晴、資安／宋明哲', due: '真實資料測試前', priority: 'P2', status: '待確認', detail: '第一輪只用合成通報；真實案件進入測試前須取得內部核准。', doneWhen: '取得書面內部核准', evidence: [evF('D-F06', '測試資料'), evF('D-F10', '資料使用')] },
    { id: 'A-LEGAL', title: '平台法規適用範圍', owner: '法務／方子晴', due: '待確認', priority: 'P2', status: '待確認', detail: '是否屬主管機關公告的一定規模業者仍待核對；對外不寫「滿足打詐專法」。', doneWhen: '法務書面確認適用範圍', evidence: [evF('D-F02', '待核對'), evF('D-F10', '責任範圍')] },
    { id: 'A-DEFER', title: '客製儀表板與歷史案件移轉（另議）', owner: '採購／江妍希', due: '待確認', priority: 'P3', status: '待確認', detail: '12/3 決議延後，不在 V3 範圍；日後另案報價。', doneWhen: '另案提出需求與報價', evidence: [evF('D-F12', '延後與簽回'), evF('D-F13', '稽核匯出')] },
    { id: 'A-GO', title: '正式環境上線（最早 2027/1/8）', owner: '資安／宋明哲、供應商業務／吳庭維', due: '2027/1/8 起', priority: 'P1', status: '等待前置', detail: '須通過介面測試與驗收，且收到雙方簽章版後才排定正式導入。', doneWhen: '介面測試與驗收通過後排定上線', evidence: [evF('D-F13', '演練與上線'), evF('D-F08', '正式環境')] },
  ];
}

// ---------------- 動作 ----------------
export function useAActions() {
  const { A, setA, notify } = useStore();
  const { setCenter, setTab } = useNav();
  const run = useAiRun();
  const confirm = useConfirm();

  const prepare = () =>
    run({
      title: '簽回前核對',
      steps: ['讀取 D-01～D-13 共 13 封郵件與 13 份附件', '整理 V1 → V2 → V3 報價版本沿革', '抽取財務、法務、資安與主管意見', '逐項比對 V3 與 12/3 審核決議', '產生一頁簽回前核對摘要'],
      onDone: () => {
        const log = makeLog('簽回前核對：產生核對摘要', 'D-13 V3 正式報價（待簽）', ['D-01～D-13', 'D-F01～D-F13'], ['建立簽回前核對摘要（一頁）', 'V3 首年 NT$390,000 與 12/3 核准上限逐項比對', '正式導入與上線條件保留「待確認」']);
        setA((s) => ({ ...s, briefReady: true, log: s.briefReady ? s.log : [...s.log, log] }));
        setCenter('A', { kind: 'brief' });
        setTab('A', '摘要');
        notify({ tone: 'ok', title: '簽回前核對摘要已產生', body: '已整理 13 封郵件與附件：版本沿革、各單位意見、V3 與 12/3 決議逐項核對。', caseId: 'A', log });
      },
    });

  const saveDraft = (plan: Plan, reason: string) => {
    if (!plan) { notify({ tone: 'warn', title: '請先選擇要簽回的報價版本' }); return; }
    const log = makeLog('儲存簽回草案', `${PLAN_LABEL[plan]}；理由：${reason || '（未填）'}`, ['D-11', 'D-12', 'D-13'], ['簽回狀態：未決定 → 簽回草案', '雙方用印、正式導入：維持待確認']);
    setA((s) => ({ ...s, decision: { plan, reason, status: 'draft', savedAt: log.at }, log: [...s.log, log] }));
    notify({ tone: 'info', title: '簽回草案已儲存', body: '尚未確認；重新整理後仍會保留。', caseId: 'A', log });
  };

  const confirmDecision = async () => {
    const d = A.decision;
    if (d.status !== 'draft' || !d.plan) return;
    const ok = await confirm({
      title: '確認簽回版本',
      body: (<>
        <p>將記錄簽回 <b>{PLAN_LABEL[d.plan]}</b>（{A_QUOTES[d.plan].no}）。</p>
        {d.plan !== 'v3' && <p className="risk">⚠ 此版本與 12/3 審核決議（首年未稅 NT$390,000 上限的拆項方案）不一致，寄出前的承諾檢查會擋下。</p>}
        <p className="muted">這是示範環境的模擬核准；簽回後仍須等供應商回傳雙方簽章版，正式導入另待介面測試與驗收。</p>
      </>),
      ok: '確認簽回版本', testId: 'confirm-decision',
    });
    if (!ok) return;
    const log = makeLog('確認簽回版本', PLAN_LABEL[d.plan], ['D-12', 'D-F12'], ['簽回狀態：簽回草案 → 簽回版本已確認', '雙方用印：等待採購簽回', '正式導入：仍為等待前置（介面測試、驗收）']);
    setA((s) => ({ ...s, decision: { ...s.decision, status: 'confirmed', confirmedAt: log.at }, log: [...s.log, log] }));
    notify({ tone: 'ok', title: '簽回版本已確認', body: '下一步：產生給供應商的簽回信。', caseId: 'A', log });
  };

  const reopen = () => setA((s) => ({ ...s, decision: { ...s.decision, status: 'draft' } }));

  const simQA = () => {
    if (A.simFinal) {
      notify({ tone: 'info', title: 'D-15 已回放過', body: '重複回放同一回信，狀態維持原狀。', caseId: 'A' });
      return;
    }
    if (!A.sent.length) {
      notify({ tone: 'warn', title: '請先模擬寄出簽回信', body: '供應商要收到買方簽回版（D-14）後，才會回傳雙方用印版。', caseId: 'A' });
      return;
    }
    run({
      title: '回放 D-15 供應商用印回信',
      steps: ['新回信歸入專案：供應商｜維岸資安', '比對附件 D-F15：雙方已於 12/4 完成簽章', '只更新有證據的事項：回傳雙方簽章版', '保留演練、資料核准、法規與上線事項'],
      onDone: () => {
        const log = makeLog('回放模擬事件 D-15', 'D-15 供應商回信：雙方用印版（D-F15 FINAL）', ['D-15', 'D-F15', 'D-F13'], ['回傳雙方簽章版：待回覆 → 已完成', '12/11 前置準備、12/18 演練、真實資料核准、法規適用：維持原狀態', '正式環境上線：仍為等待前置（介面測試與驗收）']);
        setA((s) => (s.simFinal ? s : { ...s, simFinal: true, extraMails: [...s.extraMails, A_SIM_MAIL()], log: [...s.log, log] }));
        setTab('A', '跟進');
        notify({ tone: 'ok', title: '雙方用印版已回傳（回放）', body: '只關閉簽章一項；演練前置、資料核准與上線繼續追蹤。', caseId: 'A', log });
      },
    });
  };

  const createNotice = () => {
    if (A.decision.status !== 'confirmed') { notify({ tone: 'warn', title: '請先確認簽回版本', body: '簽回信要寫入已確認的版本與條件。' }); return; }
    if (A.notice.created) { setCenter('A', { kind: 'draft', id: A_NOTICE_ID }); setTab('A', '檢查'); return; }
    run({
      title: '產生簽回信',
      steps: ['讀取已確認的簽回版本與理由', '逐項比對報價單條件：金額、範圍、延後項目', '待辦事項帶出負責人與期限', '保留「正式導入尚未排定」與合成資料限制'],
      onDone: () => {
        const n = A_MAIL_ITEMS.length;
        const log = makeLog('產生簽回信', `${PLAN_LABEL[A.decision.plan as Exclude<Plan, ''>]}＋${n} 項待辦`, ['D-F08', 'D-F10', 'D-F12', 'D-F13'], [`列出待辦 ${n} 項（負責人、期限）`, '正式導入：寫明收到雙方簽章版後再排定']);
        setA((s) => ({ ...s, notice: { created: true, text: aNoticeTemplate(s), edited: false }, check: null, log: [...s.log, log] }));
        setCenter('A', { kind: 'draft', id: A_NOTICE_ID });
        setTab('A', '檢查');
        notify({ tone: 'ok', title: '簽回信草稿已建立', body: `已列出確認條件與 ${n} 項待辦（負責人、期限）。`, caseId: 'A', log });
      },
    });
  };

  const checkNotice = () => run({
    title: '寄送前承諾檢查（簽回信）',
    steps: ['比對簽回信與報價單、12/3 決議', '檢查法規用語、上線日期與資料使用承諾', '檢查是否揭露內部預算'],
    onDone: () => {
      const text = A.notice.text;
      const issues = checkA(text, A);
      const log = makeLog('承諾檢查（簽回信）', `草稿 ${text.length} 字`, ['D-F06', 'D-F10', 'D-F12', 'D-F13'], issues.length ? issues.map((i) => `${i.title}（「${i.match}」）`) : ['無警示，可模擬寄送']);
      setA((s) => ({ ...s, check: { text, at: log.at, issues }, log: [...s.log, log] }));
      setTab('A', '檢查');
      notify({ tone: issues.length ? 'block' : 'ok', title: issues.length ? `承諾檢查：${issues.length} 項警示` : '承諾檢查通過', body: issues.length ? '已停用模擬寄送。' : '可由人員確認模擬寄送。', caseId: 'A', log });
    },
  });

  const sendNotice = async () => {
    const ok = await confirm({ title: '確認模擬寄送簽回信', body: <><p>收件人：供應商業務／吳庭維 &lt;sales@weian.example&gt;</p><p>附件：D-F14_報價單_V3_買方簽回.pdf</p><pre className="pre-preview">{A.notice.text}</pre><p className="muted">示範環境：只寫入本機寄件備份。</p></>, ok: '確認模擬寄送', testId: 'confirm-send-a' });
    if (!ok) return;
    const log = makeLog('模擬寄送簽回信', '人工確認寄送', ['承諾檢查通過'], ['寫入寄件備份 1 封（D-14）', '回傳雙方簽章版：等待前置 → 待回覆']);
    const item: SentItem = { id: `SENT-A-${Date.now()}`, case: 'A', at: log.at, to: '供應商業務／吳庭維', subject: 'RE re:澄禾｜防詐事件模組加購詢價_V3已簽回', body: A.notice.text, note: '已通過承諾檢查的簽回信（附件 D-F14 買方簽回版）' };
    setA((s) => ({ ...s, sent: [...s.sent, item], extraMails: s.extraMails.some((m) => m.id === 'D-14') ? s.extraMails : [...s.extraMails, A_SIGN_MAIL()], log: [...s.log, log] }));
    setTab('A', '跟進');
    notify({ tone: 'ok', title: '簽回信已模擬寄送', body: '下一步可回放供應商用印回信 D-15。', caseId: 'A', log });
  };

  return { prepare, saveDraft, confirmDecision, reopen, simQA, createNotice, checkNotice, sendNotice };
}

// ---------------- 簽回信（寄給供應商） ----------------
export const A_NOTICE_ID = 'A-NOTICE';
/** 寫進簽回信「待辦」的事項（對外相關） */
const A_MAIL_ITEMS = ['A-SIGN', 'A-PREP', 'A-DRILL', 'A-GO'];
export function aNoticeTemplate(s: AState): string {
  const p = (s.decision.plan || 'v3') as Exclude<Plan, ''>;
  const q = A_QUOTES[p];
  const items = aFollow(s).filter((f) => A_MAIL_ITEMS.includes(f.id));
  return [
    '吳先生您好：',
    '',
    `報價單 ${q.no} 已完成內部核准，買方簽回版請見附件${p === 'v3' ? '（D-F14，簽署人 何文川）' : ''}。`,
    '依審核決議核對同版金額及條件如下：',
    '',
    '【已確認】',
    `・首年未稅 ${q.total}（年費 ${q.fee}＋一次性導入費 ${q.setup}）`,
    `・採購範圍：${q.scope}`,
    ...(p === 'v3' ? ['・稽核匯出含通報時間、處置時間、操作者', '・客製儀表板及歷史案件移轉不在本次範圍，另議'] : []),
    '',
    '【待辦，請協助確認】',
    ...items.map((f) => `・${f.title}｜負責 ${f.owner}｜期限 ${f.due}`),
    '',
    '正式導入：收到雙方簽章版後再排定；正式環境最早 2027/1/8，須通過介面測試與驗收。',
    '演練與測試一律使用合成通報；真實案件資料須另經內部核准。',
    '',
    '江妍希　採購',
  ].join('\n');
}

/** 簽回信中的金額、範圍與每個事項 → 來源附件 */
export function aFacts(s: AState): Fact[] {
  const p = (s.decision.plan || 'v3') as Exclude<Plan, ''>;
  const q = A_QUOTES[p];
  const facts: Fact[] = [
    { label: '報價編號', re: lit(q.no), ev: [evF(q.file, '報價編號')] },
    { label: '首年合計（未稅）', re: lit(q.total), ev: [evF(q.file, '首年合計'), evF('D-F12', '核准上限')] },
    { label: '年費', re: lit(q.fee), ev: [evF(q.file, '年費')] },
    { label: '一次性導入費', re: lit(q.setup), ev: [evF(q.file, '一次性導入費')] },
    { label: '採購範圍', re: lit(q.scope), ev: [evF(q.file, '採購範圍'), evF('D-F12', '保留範圍')] },
    { label: '正式環境最早日期', re: /最早 2027\/1\/8/, ev: [evF('D-F13', '演練與上線'), evF('D-F08', '正式環境')] },
    { label: '合成通報／真實資料核准', re: /真實案件資料須另經內部核准/, ev: [evF('D-F06', '測試資料'), evF('D-F10', '資料使用')] },
  ];
  for (const f of aFollow(s)) {
    if (!A_MAIL_ITEMS.includes(f.id)) continue;
    facts.push({ label: `${f.status}｜${f.owner}｜期限 ${f.due}`, re: new RegExp(`${lit(f.title).source}[^\\n]*`), show: f.title, ev: f.evidence });
  }
  return facts;
}

const money = (s: string) => Number(s.replace(/[^\d]/g, ''));
export function checkA(text: string, s: AState): Issue[] {
  const out: Issue[] = [];
  const NEG = /(不|未|尚未|待|另議|延後|須|需|最早|通過)/;
  if (s.decision.plan && s.decision.plan !== 'v3') {
    out.push({ type: '條件衝突', title: '簽回版本與 12/3 決議不符', detail: '12/3 審核決議核准的是首年未稅 NT$390,000 上限的拆項方案（V3）。', match: A_QUOTES[s.decision.plan].no, fix: '退回簽回草案，改選 V3 拆項版。', evidence: [evF('D-F12', '核准上限'), evF('D-F13', '首年合計')] });
  }
  for (const line of text.split(/[。\n]/)) {
    const law = line.match(/(滿足|符合|遵循|合乎)[^，。\n]{0,4}(打詐專法|詐欺犯罪危害防制條例|法規要求)/);
    if (law) out.push({ type: '未核准承諾', title: '採購用語宣稱滿足打詐專法', detail: '法務確認版只採「支援通報受理、處置追蹤與留存紀錄」；平台法規適用範圍仍由法務確認。', match: law[0], fix: '改為「支援通報受理、處置追蹤與留存紀錄」。', evidence: [evF('D-F10', '核對用語'), evF('D-F09', '採購用語')] });
    const go = line.match(/(1\/8|2027\/1\/8)[^，。\n]{0,6}(正式上線|上線|啟用)|(確定|保證|如期)[^，。\n]{0,6}(上線|導入)/);
    if (go && !/(最早|須|需|待|通過)/.test(line)) out.push({ type: '未核准承諾', title: '正式上線日期尚未確定', detail: '正式環境最早 2027/1/8，須通過介面測試與驗收；收到雙方簽章版後才排定導入。', match: go[0], fix: '改為「正式環境最早 2027/1/8，須通過介面測試與驗收」。', evidence: [evF('D-F13', '演練與上線'), evF('D-F08', '正式環境')] });
    const real = line.match(/真實(案件|通報)[^，。\n]{0,10}(測試|演練|使用|匯入)/);
    if (real && !/(核准|不|未|合成)/.test(line)) out.push({ type: '未核准承諾', title: '真實案件資料尚未核准使用', detail: '第一輪以合成通報測試；真實案件進入測試前須取得內部核准。', match: real[0], fix: '改為「演練與測試使用合成通報，真實案件資料須另經內部核准」。', evidence: [evF('D-F06', '測試資料'), evF('D-F10', '資料使用')] });
    const extra = line.match(/(含|包含|納入|加做)[^，。\n]{0,6}(客製儀表板|歷史案件移轉)/);
    if (extra && !NEG.test(line.slice(extra.index! + extra[0].length))) out.push({ type: '條件衝突', title: '延後項目寫成本次範圍', detail: '12/3 決議：客製儀表板及歷史案件移轉延後，V3 標示另議。', match: extra[0], fix: '改為「客製儀表板及歷史案件移轉不在本次範圍，另議」。', evidence: [evF('D-F12', '延後與簽回'), evF('D-F13', '稽核匯出')] });
    const amt = line.match(/首年[^，。\n]{0,6}(NT\$\s?[\d,]+)/);
    if (amt && money(amt[1]) > CAP) out.push({ type: '條件衝突', title: '首年金額超過核准上限', detail: `12/3 決議核准上限為首年未稅 NT$390,000；草稿寫的是 ${amt[1]}。`, match: amt[0], fix: '改依 V3 金額（首年未稅 NT$390,000）。', evidence: [evF('D-F12', '核准上限'), evF('D-F11', '預算上限')] });
    const leak = line.match(/(核准上限|預算上限|內部預算|財務預算|預算 ?NT\$)/);
    if (leak) out.push({ type: '內部資訊外洩', title: '對外信揭露內部預算', detail: '財務預算與核准上限是內部資訊，不應寫進給供應商的簽回信。', match: leak[0], fix: '刪除預算與上限，只寫報價單上的金額與條件。', evidence: [evF('D-F11', '預算上限'), evF('D-F12', '核准上限')] });
    const both = line.match(/(雙方已(完成)?(簽章|用印)|已完成雙方簽章|正式導入已排定)/);
    if (both && !s.simFinal) out.push({ type: '未核准承諾', title: '雙方簽章尚未完成', detail: '目前只有買方簽回；供應商回傳雙方簽章版後才排定正式導入。', match: both[0], fix: '改為「請確認收件並回傳雙方簽章版」。', evidence: [evF('D-F14', '版本狀態'), evF('D-F13', '有效期限')] });
  }
  return out.filter((x, i, a) => a.findIndex((y) => y.title === x.title) === i);
}

export function aGuide(s: AState, centerId: string) {
  return [
    { label: '開啟 D-13 V3 報價', done: s.briefReady || centerId === 'D-13', hint: '系統把 13 封往來信依單位歸組；D-13 是供應商送來的 V3 正式報價，也是這次簽回的入口。' },
    { label: '簽回前核對', done: s.briefReady, hint: '按「簽回前核對」：AI 讀完 13 封信與附件，整理版本沿革並逐項比對 V3 與 12/3 決議。' },
    { label: '核對 D-F12 決議原文', done: s.seenDecision, hint: '點 12/3 決議證據 D-F12：附件反白「NT$390,000 為上限」，確認摘要有憑有據。' },
    { label: '比較三版報價', done: s.seenPlans, hint: '「影響」分頁並排 V1／V2／V3：金額、範圍、是否符合預算與資安驗收。' },
    { label: '儲存簽回草案', done: s.decision.status !== 'none', hint: '「草稿」分頁選擇要簽回的報價版本、填理由後儲存草案。' },
    { label: '確認簽回版本', done: s.decision.status === 'confirmed', hint: '人工確認後才可簽回；雙方用印與正式導入仍持續追蹤。' },
    { label: '產生簽回信', done: s.notice.created, hint: 'AI 依決議與報價單列出已確認條件與待辦（負責人／期限），產生給供應商的簽回信。' },
    { label: '檢查並模擬寄信', done: s.sent.length > 0, hint: '承諾檢查擋下「滿足打詐專法」「1/8 正式上線」等未經確認的說法，也防止內部預算外洩；通過後才可模擬寄送。' },
    { label: '回放 D-15 用印回信', done: s.simFinal, hint: '模擬供應商回傳雙方用印版：只關閉簽章一項，演練、資料核准與上線繼續追蹤。' },
  ];
}

// ---------------- 畫面元件 ----------------
export function DeptBoard({ s, compact }: { s: AState; compact?: boolean }) {
  return (
    <table className={`tbl ${compact ? 'compact' : ''}`} data-testid="a-dept-board">
      <thead><tr><th>單位</th><th>狀態</th><th>最新進展</th><th>來源</th></tr></thead>
      <tbody>
        {aDepts(s).map((d) => (
          <tr key={d.dept} className={d.status === '紅燈' ? 'row-bad' : ''}>
            <td><b>{d.dept}</b><div className="muted small">{d.who}</div></td>
            <td><Flash value={d.status}><StatusBadge s={d.status} testId={`a-dept-${d.dept}`} /></Flash></td>
            <td>{d.text}</td>
            <td className="evs">{d.ev.map((e, i) => <EvidenceChip key={i} c="A" ev={e} />)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function PlanCompare({ s }: { s: AState }) {
  const sel = s.decision.plan;
  return (
    <div className="plans" data-testid="a-plans">
      {aPlans().map((p) => {
        const q = A_QUOTES[p.id];
        return (
          <div key={p.id} className={`plan ${sel === p.id ? 'selected' : ''}`} data-testid={`plan-${p.id}`}>
            <div className="plan-head">
              <b>{p.label}</b>
              <StatusBadge s={p.verdict} />
            </div>
            <div className="small muted">{q.no}・報價日 {q.date}・年費 {q.fee}＋導入 {q.setup} <EvidenceChip c="A" ev={evF(q.file, '首年合計')} /></div>
            <div className="plan-sec">與 12/3 決議比對</div>
            <ul className="conds">
              {p.need.map((c) => (
                <li key={c.text}>
                  <span>{c.text}</span>
                  <Flash value={c.status}><StatusBadge s={c.status} /></Flash>
                  <span className="evs">{c.ev.map((e, i) => <EvidenceChip key={i} c="A" ev={e} />)}</span>
                </li>
              ))}
            </ul>
            <div className="plan-sec">其他進展</div>
            <ul className="conds">
              {p.progress.map((c) => (
                <li key={c.text}><span>{c.text}</span><StatusBadge s={c.status} /><span className="evs">{c.ev.map((e, i) => <EvidenceChip key={i} c="A" ev={e} />)}</span></li>
              ))}
            </ul>
            <p className="risk">⚠ {p.risk}</p>
            {sel === p.id && <div className="plan-flag">{s.decision.status === 'confirmed' ? '已確認簽回此版' : '簽回草案選此版'}</div>}
          </div>
        );
      })}
    </div>
  );
}

function DecisionStatus({ s }: { s: AState }) {
  const d = s.decision;
  const label = d.status === 'confirmed' ? '簽回版本已確認' : d.status === 'draft' ? '簽回草案（未確認）' : '尚未決定';
  return (
    <div className={`decision-status ${d.status}`} data-testid="a-decision-status">
      <div><span className="muted">簽回版本</span> <Flash value={d.status}><Badge>{label}</Badge></Flash></div>
      {d.status !== 'none' && d.plan && <div><b>{PLAN_LABEL[d.plan]}</b>{d.reason && <span className="muted">｜{d.reason}</span>}</div>}
      <div><span className="muted">雙方用印</span> <Flash value={signState(s)}><Badge tone={s.simFinal ? 'ok' : 'wait'}>{s.simFinal ? '已完成（FINAL）' : s.sent.length ? '待供應商回傳' : '待簽回'}</Badge></Flash></div>
      <div><span className="muted">正式導入</span> <Badge tone="wait">待確認</Badge></div>
    </div>
  );
}

/** 中欄：一頁簽回前核對摘要（可列印 A4） */
export function MeetingBrief() {
  const { A } = useStore();
  const { setTab } = useNav();
  const open = aFollow(A).filter((f) => !['已完成', '已確認'].includes(f.status) && f.id !== 'A-DEC');
  return (
    <div className="brief print-area" data-testid="a-brief">
      <div className="brief-head">
        <div>
          <div className="eyebrow">簽回前核對摘要｜RE:WORK 依 D-01～D-13 與附件整理</div>
          <h2>防詐事件模組加購｜V3 報價簽回</h2>
          <div className="meta">報價編號 WA-261126・供應商 維岸資安 吳庭維・採購 江妍希・12/3 核准 何文川 <EvidenceChip c="A" ev={evF('D-F13', '報價編號')} /></div>
        </div>
        <button className="btn no-print" onClick={() => window.print()} data-testid="print-brief">列印 A4</button>
      </div>
      <DecisionStatus s={A} />
      <section>
        <h4>一、V3 與 12/3 審核決議逐項核對</h4>
        <table className="tbl compact" data-testid="a-match">
          <thead><tr><th>項目</th><th>12/3 決議／要求</th><th>V3 待簽版</th><th>結果</th></tr></thead>
          <tbody>
            {A_MATCH.map((r) => (
              <tr key={r.k}>
                <td><b>{r.k}</b></td>
                <td>{r.rule} <EvidenceChip c="A" ev={r.re} /></td>
                <td>{r.v3} <EvidenceChip c="A" ev={r.ve} /></td>
                <td><StatusBadge s={r.ok} /></td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="small muted">廠商在 V2 階段提到「滿足打詐專法」，法務確認版只採「支援通報受理、處置追蹤與留存紀錄」，簽回信不得沿用前者。</p>
      </section>
      <section>
        <h4>二、三版報價 <button className="link no-print" onClick={() => setTab('A', '影響')}>在 AI 工作區比較 →</button></h4>
        <table className="tbl compact">
          <thead><tr><th>版本</th><th>首年未稅</th><th>範圍</th><th>判定</th></tr></thead>
          <tbody>
            {aPlans().map((p) => (
              <tr key={p.id} className={A.decision.plan === p.id ? 'row-sel' : ''}>
                <td><b>{A_QUOTES[p.id].no}</b><div className="muted small">報價日 {A_QUOTES[p.id].date}</div></td>
                <td>{A_QUOTES[p.id].total} <EvidenceChip c="A" ev={evF(A_QUOTES[p.id].file, '首年合計')} /></td>
                <td>{A_QUOTES[p.id].scope}</td>
                <td><StatusBadge s={p.verdict} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <section>
        <h4>三、版本沿革</h4>
        <ul className="timeline">{A_HISTORY.map((h, i) => <li key={i}><b>{h.date}</b> {h.text} <EvidenceChip c="A" ev={h.ev} /></li>)}</ul>
      </section>
      <section>
        <h4>四、各單位最新狀態</h4>
        <DeptBoard s={A} compact />
      </section>
      <section>
        <h4>五、期限</h4>
        <div className="deadlines">{A_DEADLINES.map((d) => <div key={d.t} className="dl"><b>{d.t}</b><span>{d.what}</span><EvidenceChip c="A" ev={ev(d.ev)} /></div>)}</div>
      </section>
      <section>
        <h4>六、簽回後仍待辦（{open.length} 項）</h4>
        <ul className="timeline">{open.map((f) => <li key={f.id}><b>{f.due}</b> {f.title}・{f.owner} <StatusBadge s={f.status} /></li>)}</ul>
      </section>
    </div>
  );
}

export function DecisionForm() {
  const { A } = useStore();
  const act = useAActions();
  const [plan, setPlan] = useState<Plan>(A.decision.plan);
  const [reason, setReason] = useState(A.decision.reason);
  const locked = A.decision.status === 'confirmed';
  const PICK: Record<Exclude<Plan, ''>, string> = { v1: 'V1 NT$280,000（人工建案，未含自動進件）', v2: 'V2 NT$440,000（超出預算）', v3: 'V3 NT$390,000（拆項版・待簽）' };
  return (
    <div className="card" data-testid="a-decision-form">
      <h4>記錄簽回版本</h4>
      <DecisionStatus s={A} />
      <fieldset disabled={locked}>
        <legend>要簽回的報價版本</legend>
        {(['v1', 'v2', 'v3'] as const).map((p) => (
          <label key={p} className="radio"><input type="radio" name="plan" checked={plan === p} onChange={() => setPlan(p)} data-testid={`pick-plan-${p}`} /> {PICK[p]}</label>
        ))}
      </fieldset>
      <label className="field">簽回理由
        <textarea rows={3} value={reason} disabled={locked} onChange={(e) => setReason(e.target.value)} placeholder="例：V3 首年 NT$390,000 符合 12/3 決議，保留自動進件、通知與標準稽核匯出；客製項目另議。" data-testid="decision-reason" />
      </label>
      <div className="row gap">
        {!locked && <button className="btn" onClick={() => act.saveDraft(plan, reason)} data-testid="save-decision">儲存簽回草案</button>}
        {!locked && <button className="btn primary" disabled={A.decision.status !== 'draft'} onClick={act.confirmDecision} data-testid="confirm-decision-btn">確認簽回版本</button>}
        {locked && !A.sent.length && <button className="btn" onClick={act.reopen}>修改版本（退回草案）</button>}
      </div>
      <p className="small muted">簽回草案與雙方用印使用不同狀態：確認簽回版本後，仍須等供應商回傳雙方簽章版；正式導入另待介面測試與驗收。</p>
    </div>
  );
}

export function FollowList({ items: all, c }: { items: FollowItem[]; c: 'A' | 'B' | 'D' }) {
  // AI 工作區選「部門對話」時，只列出證據出自該對話的事項
  const sf = useScopeFilter();
  const items = all.filter((it) => inScope(sf, it.evidence));
  return (
    <div className="follow" data-testid={`follow-${c}`}>
      {!items.length && <ScopeEmpty what="相關的跟進事項" />}
      {items.map((it) => (
        <div key={it.id} className={`fi ${it.changed ? 'changed' : ''}`} data-testid={`fi-${it.id}`}>
          <div className="fi-head"><Prio p={it.priority} /><b>{it.title}</b><Flash value={it.status}><StatusBadge s={it.status} testId={`fs-${it.id}`} /></Flash></div>
          <div className="fi-meta"><span>負責 {it.owner}</span><span>期限 {it.due}</span></div>
          <div className="fi-detail">{it.detail}</div>
          <div className="fi-done">完成條件：{it.doneWhen}</div>
          <div className="evs">{it.evidence.map((e, i) => <EvidenceChip key={i} c={c} ev={e} />)}</div>
        </div>
      ))}
    </div>
  );
}

/** 中欄：簽回信草稿 */
export function ANoticeEditor() {
  const { A, setA } = useStore();
  const act = useAActions();
  const sent = A.sent.length > 0;
  const stale = !!A.check && A.check.text !== A.notice.text;
  const { edit } = useRole();
  const canSend = !!A.check && !stale && !A.check.issues.length && !sent && edit;
  if (!A.notice.created) return <p className="muted pad">尚未產生簽回信。請先確認簽回版本，再到「草稿」分頁按「產生簽回信」。</p>;
  return (
    <div className="draft-editor" data-testid="a-notice">
      <RoleLock />
      <div className="eyebrow">草稿｜簽回信・{sent ? '已模擬寄出' : '尚未寄出'}</div>
      <h2>RE re:澄禾｜防詐事件模組加購詢價_V3已簽回</h2>
      <div className="mail-meta"><b>江妍希 → 供應商業務／吳庭維</b><span className="muted">附件 D-F14_報價單_V3_買方簽回.pdf・AI 已依報價單與 12/3 決議列出條件</span></div>
      <div className="row between small">
        <span>編輯草稿 ZH {A.notice.edited && <Badge tone="wait">人工修改</Badge>}</span>
        <span>{!A.check ? <Badge tone="wait">尚未檢查</Badge> : stale ? <Badge tone="wait">內容已修改，需重新檢查</Badge> : A.check.issues.length ? <Badge tone="bad">{A.check.issues.length} 項警示</Badge> : <Badge tone="ok">檢查通過</Badge>}</span>
      </div>
      <textarea className="draft-text" value={A.notice.text} readOnly={sent || !edit} data-testid="a-notice-text"
        onChange={(e) => { const v = e.target.value; setA((s) => ({ ...s, notice: { ...s.notice, text: v, edited: true } })); }} />
      <div className="row gap">
        <button className="btn" onClick={act.checkNotice} disabled={sent} data-testid="a-run-check">{A.check ? '重新檢查' : '承諾檢查'}</button>
        <button className="btn primary" onClick={act.sendNotice} disabled={!canSend} data-testid="a-send">確認模擬寄送</button>
        <button className="btn ghost" disabled={sent} onClick={() => setA((s) => ({ ...s, notice: { ...s.notice, text: aNoticeTemplate(s), edited: false } }))}>還原 AI 草稿</button>
      </div>
      {!canSend && !sent && <p className="small muted">模擬寄送停用中：{!A.check ? '尚未執行承諾檢查。' : stale ? '檢查後內容又被修改，請重新檢查。' : '仍有警示未修正。'}</p>}
    </div>
  );
}

function ACheckPanel() {
  const { A } = useStore();
  const act = useAActions();
  const stale = !!A.check && A.check.text !== A.notice.text;
  const facts = useMemo(() => aFacts(A), [A]);
  if (!A.notice.created) return <div><p className="muted">確認簽回版本後，AI 會產生給供應商的簽回信，並在寄出前檢查是否把「尚未確認」寫成「已確認」、是否揭露內部預算。</p><button className="btn primary wide" onClick={act.createNotice} disabled={A.decision.status !== 'confirmed'} data-testid="a-create-notice-2">產生簽回信 →</button></div>;
  return (
    <div data-testid="a-check">
      <h4>AI 檢查｜{A.check ? (A.check.issues.length ? `${A.check.issues.length} 項警示` : '無警示') : '尚未檢查'}</h4>
      {stale && <div className="note warn">簽回信在檢查後被修改，結果已失效；請重新檢查。</div>}
      {A.check?.issues.map((i, n) => (
        <div key={i.title} className="issue" data-testid="a-issue">
          <div className="issue-h"><span className="issue-n">{String(n + 1).padStart(2, '0')}</span><b>{i.title}</b> <Badge tone="bad">{i.type}</Badge></div>
          <div>草稿：「<mark>{i.match}</mark>」</div>
          <div className="small">{i.detail}</div>
          <div className="small fix">修正方向：{i.fix}</div>
          <div className="evs">{i.evidence.map((e, k) => <EvidenceChip key={k} c="A" ev={e} />)}</div>
        </div>
      ))}
      {A.check && !A.check.issues.length && !stale && <div className="note ok">未把待確認事項寫成已確認，也未揭露內部預算；可由人員確認模擬寄送。</div>}
      <div className="row gap"><button className="btn primary" onClick={act.checkNotice} disabled={A.sent.length > 0}>{A.check ? '重新檢查' : '執行承諾檢查'}</button><button className="btn" onClick={act.createNotice}>開啟簽回信</button></div>
      <SourceTrace c="A" text={A.notice.text} facts={facts} />
    </div>
  );
}

function APlansTab() {
  const { A, setA } = useStore();
  useEffect(() => { setA((s) => (s.seenPlans ? s : { ...s, seenPlans: true })); }, [setA]);
  return (<div><h4>三版報價｜與 12/3 審核決議比較</h4><PlanCompare s={A} /></div>);
}

export function AAiPanel({ tab, scopeGroup, groupMails }: { tab: AiTab; scopeGroup: string | null; groupMails: Mail[] }) {
  const { A } = useStore();
  const sf = useScopeFilter();
  const act = useAActions();
  const { setCenter } = useNav();
  const follow = aFollow(A);
  const open = follow.filter((f) => !['已完成', '已確認'].includes(f.status)).length;

  if (tab === '摘要') {
    if (scopeGroup) {
      const d = aDepts(A).find((x) => x.dept === scopeGroup || scopeGroup.startsWith(x.dept));
      return (
        <div data-testid="scope-group-summary">
          <h4>部門對話｜{scopeGroup}</h4>
          {d ? <p><StatusBadge s={d.status} /> {d.text} {d.ev.slice(0, 1).map((e, i) => <EvidenceChip key={i} c="A" ev={e} />)}</p> : <p className="muted">此組為專案發起人往來，請見整體專案摘要。</p>}
          <ul className="mini-thread">{groupMails.map((m) => <li key={m.id}><EvidenceChip c="A" ev={ev(m.id)} /> {m.date.slice(5)} {m.body.slice(0, 42)}{m.body.length > 42 ? '…' : ''}</li>)}</ul>
        </div>
      );
    }
    return (
      <div data-testid="a-summary">
        <h4>AI 摘要｜簽回前狀態</h4>
        <p>V3 正式報價首年未稅 <b>NT$390,000</b>（年費 NT$320,000＋導入 NT$70,000），等於 12/3 核准上限；保留 20 席、自動進件、值班通知、標準稽核匯出並沿用 SSO，客製儀表板與歷史案件移轉另議。報價有效至 12/11，<b>{A.simFinal ? '雙方用印 FINAL 已回傳（回放）' : A.sent.length ? '買方已簽回，待供應商回傳雙方簽章版' : '尚待簽回'}</b>。</p>
        <DecisionStatus s={A} />
        <div className="kv"><span>未結事項</span><b data-testid="a-open-count"><Flash value={open}>{open}</Flash> 項</b></div>
        <div className="kv"><span>簽章狀態</span><b><StatusBadge s={signState(A)} /></b> <EvidenceChip c="A" ev={A.simFinal ? evF('D-F15', '版本狀態') : A.sent.length ? evF('D-F14', '版本狀態') : evF('D-F13', '版本狀態')} /></div>
        {!A.briefReady
          ? <button className="btn primary wide" onClick={act.prepare} data-testid="prepare-meeting-ai">簽回前核對 →</button>
          : <button className="btn wide" onClick={() => setCenter('A', { kind: 'brief' })}>開啟簽回前核對摘要</button>}
      </div>
    );
  }
  if (tab === '脈絡') {
    const allRows = [
      { k: '報價版本', a: 'V1 NT$280,000 → V2 NT$440,000（取代 V1）', ae: evF('D-F07', '版本狀態'), b: A.simFinal ? 'V3 NT$390,000 雙方用印 FINAL' : A.sent.length ? 'V3 NT$390,000 買方已簽回' : 'V3 NT$390,000 待簽，有效至 12/11', be: A.simFinal ? evF('D-F15', '版本狀態') : A.sent.length ? evF('D-F14', '版本狀態') : evF('D-F13', '版本狀態') },
      { k: '預算', a: '首年未稅預算 NT$400,000，V2 超出未核准', ae: evF('D-F11', '預算上限'), b: '12/3 核准 NT$390,000 上限的拆項方案', be: evF('D-F12', '核准上限') },
      { k: '驗收範圍', a: '自動進件、夜間提醒、通知失敗備援', ae: evF('D-F06', '驗收範圍'), b: 'V3 含標準稽核匯出（通報時間、處置時間、操作者）', be: evF('D-F13', '稽核匯出') },
      { k: '採購用語', a: '廠商稱「滿足打詐專法」', ae: evF('D-F09', '採購用語'), b: '改採「支援通報受理、處置追蹤與留存紀錄」', be: evF('D-F10', '核對用語') },
      { k: '演練與上線', a: '12/18 內部演練日', ae: evF('D-F02', '演練與選型'), b: '12/11 前備妥前置；正式環境最早 2027/1/8', be: evF('D-F08', '前置準備') },
    ];
    const rows = allRows.filter((r) => inScope(sf, [r.ae, r.be]));
    return (
      <div data-testid="a-context">
        <h4>歷史共識與最新狀態</h4>
        {!rows.length ? <ScopeEmpty what="歷史共識或狀態變化" /> : <table className="tbl compact"><thead><tr><th>項目</th><th>既有共識</th><th>最新狀態</th></tr></thead>
          <tbody>{rows.map((r) => <tr key={r.k}><td><b>{r.k}</b></td><td>{r.a} <EvidenceChip c="A" ev={r.ae} /></td><td>{r.b} <EvidenceChip c="A" ev={r.be} /></td></tr>)}</tbody>
        </table>}
        {!sf && <><h4>目前簽回</h4>
        <DecisionStatus s={A} /></>}
      </div>
    );
  }
  if (tab === '影響') return <APlansTab />;
  if (tab === '協作') return (<div><h4>各單位最新狀態</h4><DeptBoard s={A} /></div>);
  if (tab === '草稿') {
    return (
      <div>
        <DecisionForm key={A.decision.status + A.decision.savedAt} />
        <div className="card" style={{ marginTop: 10 }} data-testid="a-notice-card">
          <div className="row between"><b>簽回信（給供應商）</b>{A.sent.length ? <Badge tone="ok">已模擬寄出</Badge> : A.notice.created ? <Badge tone="wait">草稿未寄出</Badge> : <Badge tone="neutral">未建立</Badge>}</div>
          <p className="small">AI 依確認的版本與報價單，列出已確認條件與待辦（負責人／期限），附上買方簽回版寄給供應商。</p>
          <button className="btn primary wide" disabled={A.decision.status !== 'confirmed'} onClick={act.createNotice} data-testid="a-create-notice">{A.notice.created ? '開啟簽回信' : '產生簽回信 →'}</button>
          {A.decision.status !== 'confirmed' && <p className="small muted">需先確認簽回版本。</p>}
        </div>
      </div>
    );
  }
  if (tab === '檢查') return <ACheckPanel />;
  return (
    <div>
      <div className="row between"><h4>跟進事項｜{sf ? follow.filter((f) => inScope(sf, f.evidence) && !['已完成', '已確認'].includes(f.status)).length : open} 項未結</h4></div>
      <div className="sim-box">
        <div><Badge tone="sim">模擬回放</Badge> <b>D-15</b> 供應商 12/4 14:10 回信：雙方用印 FINAL 版</div>
        <button className="btn primary" onClick={act.simQA} data-testid="sim-qa">{A.simFinal ? '回放 D-15 用印回信（已回放）' : '回放 D-15 用印回信'}</button>
      </div>
      <FollowList items={follow} c="A" />
    </div>
  );
}

// ---------------- 情境進度面板（新版） ----------------
const A_CLOSED = ['已確認', '已完成', '有效'];
/** 進度面板的階段、每步成果、關鍵指標與完成總結；數字皆由目前狀態與資料計算 */
export function aGuideView(s: AState): GuideView {
  const mails = mailsOf('A');
  const groups = new Set(mails.map((m) => m.group)).size;
  const atts = attachments.filter((a) => a.case === 'A' && a.mailId && mails.some((m) => m.id === a.mailId)).length;
  const plan = s.decision.plan ? PLAN_LABEL[s.decision.plan].split(' ')[0] : '';
  const follow = aFollow(s);
  const open = follow.filter((f) => !A_CLOSED.includes(f.status)).length;
  const issues = s.check?.issues.length;
  const offPlan = s.decision.plan && s.decision.plan !== 'v3';
  return {
    title: 'A 防詐模組報價簽回',
    phases: [{ name: '讀懂與核對', size: 4 }, { name: '決策與起草', size: 3 }, { name: '把關與寄出', size: 2 }],
    shorts: ['開啟 D-13', '簽回前核對', '核對決議', '比對差異', '儲存簽回', '確認簽回', '產生簽回信', '檢查寄信', '回放 D-15'],
    outcomes: [
      `${mails.length} 封信依 ${groups} 個單位歸組`,
      '一頁摘要・V3 對決議逐項核對',
      '上限 NT$390,000 原文已核對',
      'V1 不符驗收・V2 超限・V3 符合',
      `草案：${plan || '—'}（未確認）`,
      `已確認簽回 ${plan}`,
      `列出 ${A_MAIL_ITEMS.length} 項待辦附負責人`,
      '檢查通過・已寄出 D-14',
      '雙方用印・其餘持續追蹤',
    ],
    detail: [
      { ai: `把 ${mails.length} 封往來信依單位歸組，標出 D-13 是這次簽回的入口。`, you: '開啟 D-13，確認供應商送來的是 V3 正式報價。' },
      { ai: `讀完 ${mails.length} 封信與附件，整理版本沿革，逐項比對 V3 與 12/3 決議。`, you: '按「簽回前核對」，看一頁摘要的結論。' },
      { ai: '把摘要中的金額上限連回決議原文 D-F12，並反白該句。', you: '點證據，親自確認「NT$390,000 為上限」。' },
      { ai: '並排 V1／V2／V3 的金額、範圍與資安驗收符合度。', you: '比較三版，判斷哪一版符合決議。' },
      { ai: '帶入所選版本的金額與條件，保留尚未確認的事項。', you: '選擇要簽回的版本、填寫理由後儲存草案。' },
      { ai: '標出與決議不一致之處；簽回後仍追蹤用印與正式導入。', you: '由你按下確認，才算核准簽回版本。' },
      { ai: `依決議與報價單列出已確認條件與 ${A_MAIL_ITEMS.length} 項待辦（負責人／期限）。`, you: '檢查簽回信內容，必要時修改。' },
      { ai: '擋下「滿足打詐專法」「1/8 正式上線」等未確認說法，也防止內部預算外洩。', you: '檢查通過後，由你確認模擬寄送。' },
      { ai: '只關閉「回傳雙方簽章版」，演練、資料核准與上線繼續追蹤。', you: '看還有哪些事項未結、下一步找誰。' },
    ],
    kpis: [
      (s.seenPlans || s.briefReady)
        ? { label: '不符決議的報價', value: '2', unit: '版', tone: s.decision.status === 'confirmed' && !offPlan ? 'good' : 'warn' }
        : { label: '不符決議的報價', idle: '核對後顯示' },
      issues === undefined ? { label: '寄出前風險承諾', idle: '檢查後顯示' } : { label: '寄出前風險承諾', value: String(issues), unit: '項', tone: issues ? 'warn' : 'good' },
      { label: '未結跟進事項', value: String(open), unit: '項', tone: s.simFinal ? 'good' : 'plain' },
    ],
    summary: {
      headline: '雙方用印完成・其餘持續追蹤',
      stats: [
        { value: `${mails.length}＋${atts}`, label: '封往來' },
        { value: '3', label: '版報價比對' },
        { value: String(A_MAIL_ITEMS.length), label: '項待辦附註' },
        { value: `${follow.length - open}/${follow.length}`, label: '跟進已結案' },
      ],
    },
  };
}
