import { useEffect, useMemo, useState } from 'react';
import { lit, SourceTrace, type Fact } from './tools';
import { makeLog, useRole, useStore, type AState, type Issue, type Plan } from './store';
import type { AiTab, Evidence, FollowItem, Mail, SentItem } from './types';
import { Badge, EvidenceChip, Flash, inScope, Prio, RoleLock, ScopeEmpty, StatusBadge, useAiRun, useConfirm, useNav, useScopeFilter } from './ui';

const ev = (id: string, quote?: string, label = ''): Evidence => ({ label, ref: { kind: 'mail', id, quote } });

export const A_TABS: AiTab[] = ['摘要', '脈絡', '影響', '協作', '草稿', '檢查', '跟進', '重要', '搜尋'];

export const A_SIM_MAIL: Mail = {
  id: 'A-SIM-01', case: 'A', date: '2026/12/03', time: '11:00',
  subject: 'RE: 海苔柚香 F3｜試產封口檢查_複驗結果（模擬追加）',
  from: '品保／陳品妤', to: '上市工作小組', fromDept: '品保', fromName: '陳品妤',
  body: '量產包材 100 包複驗完成，100／100 包零漏氣，品保改為綠燈。成品驗收入庫、法規複核與印刷稿不在本次複驗範圍，請各單位依原期限回報。',
  attachments: [], page: 0, locator: '模擬追加事件 A-SIM-01（展示用定義，非原始資料）', group: '品保', simulated: true,
};

export const PLAN_LABEL: Record<Exclude<Plan, ''>, string> = { full: '12/10 全量上市', pilot: '北區 20 店／800 箱試賣', delay: '延期' };

// ---------------- 部門狀態 ----------------
export function aDepts(s: AState) {
  return [
    { dept: '研發', who: '周柏宇', status: '綠燈', text: 'F3 已選定，鹹度與柚香強度已確認；量產批仍請品保逐項放行。', ev: [ev('A-02', '盲測後選定 F3，鹹度與柚香強度已確認')] },
    { dept: '行銷', who: '許若晴', status: '綠燈', text: '媒體已排；電商／社群沿用 V2 深綠示意圖。12/4 17:00 前可免費改期或取消。', ev: [ev('A-03', '媒體可在 12/4 17:00 前免費取消或改期')] },
    s.simQA
      ? { dept: '品保', who: '陳品妤', status: '已通過', text: '100／100 包零漏氣（模擬追加 A-SIM-01）。', ev: [ev('A-SIM-01', '100／100 包零漏氣'), ev('A-11', '目前 60 包零漏氣，還有 40 包未測')] }
      : { dept: '品保', who: '陳品妤', status: '紅燈', text: '量產包材複驗 60／100 包零漏氣，40 包未測；12/3 11:00 回報完整結果。', ev: [ev('A-11', '目前 60 包零漏氣，還有 40 包未測，品保仍為紅燈'), ev('A-05', '須用量產包材抽查 100 包且零漏氣')] },
    { dept: '製造', who: '曾建宏', status: '待確認', text: '新參數快測 20 包無漏氣（快測不計入複驗）；印刷檔須 12/3 16:00 前交。', ev: [ev('A-09', '新參數快速抽測 20 包無漏氣')] },
    { dept: '設計', who: '簡以柔', status: '待確認', text: '偏向 V3；正面已改「海苔柚香風味」，背標調整後送法規複核。', ev: [ev('A-13', '背標已調整並送法規複核，我偏向採 V3')] },
    { dept: '法規', who: '蔡佩君', status: '部分確認', text: 'V2 背標已核對完成；V3 修正稿 12/3 11:45 前核對。', ev: [ev('A-08', '我可以在 12/3 11:45 前核對修正稿')] },
    { dept: '供應鏈', who: '李冠廷', status: '待確認', text: '800 箱原料與包材已備（備料≠成品入庫）；全量需 2,000 箱成品驗收入庫；追加包材到廠未確認，12/3 11:30 更新。', ev: [ev('A-06', '供應表上的綠燈是針對限店試賣的備料'), ev('A-12', '追加包材到廠時間尚未確認')] },
    { dept: '通路', who: '邱詩涵', status: '部分確認', text: '北區 20 店陳列位已保留；若改主視覺，12/4 12:00 前補電商圖與門市立牌。', ev: [ev('A-14', '北區 20 店可先保留陳列位')] },
  ];
}

export const A_HISTORY = [
  { date: '11/24', text: '保留 12/10 全量上市窗口；前提是首批供貨、品保與包裝定稿如期完成。', ev: ev('A-01', '例會保留 12/10 全量上市窗口') },
  { date: '11/25', text: '盲測後選定配方 F3。', ev: ev('A-02', '盲測後選定 F3') },
  { date: '11/27', text: '品保放行標準：量產包材抽查 100 包且零漏氣，試賣與全量都適用。', ev: ev('A-05', '須用量產包材抽查 100 包且零漏氣，試賣與全量都適用') },
  { date: '11/30', text: '保留全量窗口，新增北區 20 店／800 箱試賣與延期兩案。', ev: ev('A-07', '新增北區 20 店、800 箱限店試賣與延期兩案') },
  { date: '12/01', text: '12/3 14:00 召開 Go/No-Go，郭雅雯裁決。', ev: ev('A-10', '事業處主管郭雅雯裁決') },
];

interface Cond { text: string; status: string; ev: Evidence[] }
export function aPlans(s: AState): { id: Exclude<Plan, ''>; label: string; need: Cond[]; progress: Cond[]; risk: string }[] {
  const qa: Cond = s.simQA
    ? { text: '品保：100 包零漏氣', status: '已滿足（模擬）', ev: [ev('A-SIM-01', '100／100 包零漏氣')] }
    : { text: '品保：100 包零漏氣', status: '未滿足 60／100', ev: [ev('A-11', '目前 60 包零漏氣，還有 40 包未測')] };
  const print: Cond = { text: '印刷稿確認，12/3 16:00 交印', status: '待確認', ev: [ev('A-09', '請在 12/3 16:00 前交印刷檔')] };
  return [
    {
      id: 'full', label: PLAN_LABEL.full,
      need: [qa, { text: '2,000 箱成品驗收入庫', status: '待確認', ev: [ev('A-06', '全量上市要有 2,000 箱成品完成驗收入庫'), ev('A-12', '能否在 12/10 前完成 2,000 箱驗收')] }, print],
      progress: [{ text: '媒體已排', status: '綠燈', ev: [ev('A-03', '行銷排程維持綠燈')] }],
      risk: '追加包材暫估 12/8 到廠且尚未確認，2,000 箱能否在 12/10 前驗收入庫未知。',
    },
    {
      id: 'pilot', label: PLAN_LABEL.pilot,
      need: [qa, { text: '800 箱首批成品驗收入庫', status: '待確認', ev: [ev('A-07', '並等首批成品驗收入庫'), ev('A-12', '800 箱首批成品的預計入庫時間')] }, print],
      progress: [
        { text: '北區 20 店陳列位已保留', status: '部分確認', ev: [ev('A-14', '北區 20 店可先保留陳列位')] },
        { text: '800 箱原料及包材已備（非成品入庫）', status: '部分確認', ev: [ev('A-06', '已備足 800 箱的原料及包材')] },
      ],
      risk: '備料綠燈只代表原料包材，不等於成品入庫；入庫時間 12/3 11:30 才更新。',
    },
    {
      id: 'delay', label: PLAN_LABEL.delay,
      need: [{ text: '12/4 17:00 前通知媒體改期或取消', status: '待確認', ev: [ev('A-03', '媒體可在 12/4 17:00 前免費取消或改期')] }],
      progress: [{ text: '新上市日期、陳列位是否保留', status: '待確認（來源缺口）', ev: [] }],
      risk: '來源郵件未提供延期後的新日期與通路安排，須會中決定。',
    },
  ];
}

export const A_VISUALS = [
  { id: 'V2' as const, name: 'V2 深綠大色塊', colors: ['#1f4d2b', '#2f6b3a', '#e9efe3'], pros: ['電商頁、社群圖已在使用，文案已過稿', 'V2 背標法規核對已完成'], cons: ['與既有海苔口味接近，口味辨識弱'], ev: [ev('A-03', '電商頁和社群圖目前使用 V2 深綠色包裝示意圖'), ev('A-08', 'V2 背標文字核對已完成'), ev('A-04', '與既有海苔口味接近')] },
  { id: 'V3' as const, name: 'V3 黃綠＋柚皮圖', colors: ['#b9d332', '#f2c230', '#fbf6dc'], pros: ['口味差異明顯；設計偏好', '正面已改「海苔柚香風味」並送法規複核'], cons: ['法規 12/3 11:45 前核對修正稿', '須換掉 V2 電商圖；12/4 12:00 前補電商圖與門市立牌', '影響 12/3 16:00 交印'], ev: [ev('A-04', '口味差異較明顯'), ev('A-13', '若選 V3，行銷需要同步換掉 V2 電商圖'), ev('A-14', '請行銷在 12/4 12:00 前補交電商圖和門市立牌檔案')] },
];

export const A_AGENDA = [
  { t: '14:00–14:08', title: '核對品保、供貨、法規', items: ['品保 12/3 11:00 複驗結果（100 包零漏氣？）', '供應鏈 12/3 11:30：800 箱首批入庫時間、2,000 箱能否 12/10 前驗收', '法規 12/3 11:45：V3 修正稿核對'], ev: [ev('A-11', '預計 12/3 11:00 回報完整結果'), ev('A-12', '12/3 11:30 我會更新'), ev('A-08', '我可以在 12/3 11:45 前核對修正稿')] },
  { t: '14:08–14:16', title: '選定包裝與通路主視覺', items: ['V2 既有素材 vs V3 黃綠柚皮', '選 V3：16:00 交印、12/4 12:00 通路換圖'], ev: [ev('A-13', '會上請一併選定包裝與通路主視覺')] },
  { t: '14:16–14:24', title: '比較上市方案', items: ['12/10 全量／北區 20 店試賣／延期', '延期須 12/4 17:00 前通知媒體'], ev: [ev('A-07', '新增北區 20 店、800 箱限店試賣與延期兩案')] },
  { t: '14:24–14:30', title: '主管裁決與待辦', items: ['郭雅雯裁決方案與主視覺', '記錄負責人、期限與來源郵件'], ev: [ev('A-10', '事業處主管郭雅雯裁決')] },
];

export const A_DEADLINES = [
  { t: '12/3 11:00', what: '品保回報完整複驗結果', ev: 'A-11' },
  { t: '12/3 11:30', what: '供應鏈更新 800／2,000 箱入庫', ev: 'A-12' },
  { t: '12/3 11:45', what: '法規核對 V3 修正稿', ev: 'A-08' },
  { t: '12/3 12:00', what: '各單位會前回報', ev: 'A-10' },
  { t: '12/3 14:00', what: 'Go/No-Go 會議（30 分鐘）', ev: 'A-10' },
  { t: '12/3 16:00', what: '交印刷檔（保留本週印刷時段）', ev: 'A-09' },
  { t: '12/4 12:00', what: '改版時補電商圖與門市立牌', ev: 'A-14' },
  { t: '12/4 17:00', what: '媒體免費改期／取消期限', ev: 'A-03' },
];

// ---------------- 跟進事項 ----------------
export function aFollow(s: AState): FollowItem[] {
  const d = s.decision;
  const decided = d.status === 'confirmed';
  return [
    s.simQA
      ? { id: 'A-QA', title: '品保量產包材複驗 100 包零漏氣', owner: '品保／陳品妤', due: '12/3 11:00', priority: 'P1', status: '已完成', detail: '100／100 包零漏氣（A-SIM-01 模擬追加）。A-09 的 20 包快測不計入。', doneWhen: '100 包零漏氣書面回報', evidence: [ev('A-SIM-01', '100／100 包零漏氣')], changed: true }
      : { id: 'A-QA', title: '品保量產包材複驗 100 包零漏氣', owner: '品保／陳品妤', due: '12/3 11:00', priority: 'P1', status: '紅燈', detail: '目前 60／100 包零漏氣，40 包未測。A-09 的 20 包快測不計入複驗。', doneWhen: '100 包零漏氣書面回報', evidence: [ev('A-11', '目前 60 包零漏氣，還有 40 包未測'), ev('A-05', '須用量產包材抽查 100 包且零漏氣')] },
    { id: 'A-SC', title: '成品驗收入庫時程（800 箱試賣／2,000 箱全量）', owner: '供應鏈／李冠廷', due: '12/3 11:30', priority: 'P1', status: '待回覆', detail: '800 箱為原料包材備料，成品尚未驗收入庫；追加包材到廠未確認。', doneWhen: '書面回報首批 800 箱入庫時間，及 2,000 箱能否於 12/10 前驗收入庫', evidence: [ev('A-06', '已備足 800 箱的原料及包材'), ev('A-12', '追加包材到廠時間尚未確認')] },
    { id: 'A-REG', title: 'V3 法規修正稿複核', owner: '法規／蔡佩君', due: '12/3 11:45', priority: 'P1', status: '待確認', detail: 'V3 已改「海苔柚香風味」並送複核；V2 背標已核完。', doneWhen: '法規書面確認 V3 正面與背標、過敏原字級', evidence: [ev('A-08', '我可以在 12/3 11:45 前核對修正稿'), ev('A-13', '背標已調整並送法規複核')] },
    { id: 'A-RPT', title: '各單位會前回報', owner: '上市工作小組', due: '12/3 12:00', priority: 'P2', status: '待回覆', detail: '會議邀請要求各單位當日 12:00 前回報。', doneWhen: '各單位回報最新狀態', evidence: [ev('A-10', '各單位當日 12:00 前回報')] },
    decided
      ? { id: 'A-DEC', title: '主管裁決（方案與包裝主視覺）', owner: '事業處主管／郭雅雯', due: '12/3 14:30', priority: 'P1', status: '已確認', detail: `模擬裁決：${PLAN_LABEL[d.plan as Exclude<Plan, ''>]}＋${d.visual}。理由：${d.reason || '—'}`, doneWhen: '會議記錄主管裁決', evidence: [ev('A-10', '事業處主管郭雅雯裁決')], changed: true }
      : { id: 'A-DEC', title: '主管裁決（方案與包裝主視覺）', owner: '事業處主管／郭雅雯', due: '12/3 14:30', priority: 'P1', status: d.status === 'draft' ? '待確認' : '待確認', detail: d.status === 'draft' ? `裁決草案：${d.plan ? PLAN_LABEL[d.plan as Exclude<Plan, ''>] : '未選方案'}＋${d.visual || '未選視覺'}（尚未確認）` : '尚未記錄裁決。', doneWhen: '會議記錄主管裁決', evidence: [ev('A-10', '事業處主管郭雅雯裁決')] },
    { id: 'A-PRT', title: '印刷檔交印', owner: '設計／簡以柔、製造／曾建宏', due: '12/3 16:00', priority: 'P1', status: '等待前置', detail: d.visual ? `依裁決主視覺 ${d.visual} 定稿後交印。` : '需先選定包裝主視覺。', doneWhen: '印刷檔交付製造，保留本週印刷時段', evidence: [ev('A-09', '請在 12/3 16:00 前交印刷檔')] },
    { id: 'A-CH', title: '通路換圖（若主視覺改版）', owner: '行銷／許若晴 → 通路／邱詩涵', due: '12/4 12:00', priority: 'P2', status: '待確認', detail: d.visual === 'V3' ? '已選 V3：行銷須換掉 V2 電商圖並補門市立牌。' : d.visual === 'V2' ? '選 V2 沿用既有素材；仍待通路確認無需換圖。' : '視主視覺裁決而定。', doneWhen: '電商圖與門市立牌檔案交付通路', evidence: [ev('A-14', '請行銷在 12/4 12:00 前補交電商圖和門市立牌檔案'), ev('A-13', '若選 V3，行銷需要同步換掉 V2 電商圖')] },
    { id: 'A-MED', title: '媒體改期／取消（若延期或縮小範圍）', owner: '行銷／許若晴', due: '12/4 17:00', priority: 'P3', status: '待確認', detail: d.plan === 'delay' ? '已選延期：須在期限前通知媒體。' : '依方案決定是否需調整。', doneWhen: '媒體確認改期或維持', evidence: [ev('A-03', '媒體可在 12/4 17:00 前免費取消或改期')] },
    { id: 'A-GO', title: '正式放行', owner: '郭雅雯／林怡安', due: '待確認', priority: 'P1', status: '等待前置', detail: '模擬裁決不等於正式放行；品保、成品入庫、法規與印刷稿均需有書面證據。', doneWhen: '品保、成品驗收入庫、法規與印刷稿皆有完成證據後正式放行', evidence: [ev('A-01', '最終日期等 Go/No-Go 裁決後再對通路確認')] },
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
      title: '準備會議',
      steps: ['讀取 A-01～A-14 共 14 封郵件', '抽取歷次決議與 8 個部門最新狀態', '比對三個上市方案的放行條件', '排出 30 分鐘議程與當日期限', '產生一頁會前決策摘要'],
      onDone: () => {
        const log = makeLog('準備會議：產生會前決策摘要', 'A-10 會議邀請（12/3 14:00–14:30）', ['A-01～A-14'], ['建立會前決策摘要（一頁）', '品保 A-11 紅燈 60／100 列為首要核對', '三方案放行條件皆保留「待確認」']);
        setA((s) => ({ ...s, briefReady: true, log: s.briefReady ? s.log : [...s.log, log] }));
        setCenter('A', { kind: 'brief' });
        setTab('A', '摘要');
        notify({ tone: 'ok', title: '會前決策摘要已產生', body: '已整理 14 封郵件：歷次決議、8 部門狀態、三方案條件與議程。', caseId: 'A', log });
      },
    });

  const saveDraft = (plan: Plan, visual: '' | 'V2' | 'V3', reason: string) => {
    if (!plan || !visual) { notify({ tone: 'warn', title: '請先選擇上市方案與包裝主視覺' }); return; }
    const log = makeLog('儲存裁決草案', `${PLAN_LABEL[plan as Exclude<Plan, ''>]}＋${visual}；理由：${reason || '（未填）'}`, ['A-10', 'A-11', 'A-12', 'A-13'], ['裁決狀態：未裁決 → 裁決草案', '正式放行：維持待確認']);
    setA((s) => ({ ...s, decision: { plan, visual, reason, status: 'draft', savedAt: log.at }, log: [...s.log, log] }));
    notify({ tone: 'info', title: '裁決草案已儲存', body: '尚未確認；重新整理後仍會保留。', caseId: 'A', log });
  };

  const confirmDecision = async () => {
    const d = A.decision;
    if (d.status !== 'draft') return;
    const ok = await confirm({
      title: '確認模擬裁決',
      body: (<><p>將記錄主管裁決：<b>{PLAN_LABEL[d.plan as Exclude<Plan, ''>]}</b>，主視覺 <b>{d.visual}</b>。</p><p className="muted">這是示範環境的模擬裁決，不等於正式放行；品保、入庫、法規與印刷稿仍持續追蹤。</p></>),
      ok: '確認模擬裁決', testId: 'confirm-decision',
    });
    if (!ok) return;
    const log = makeLog('確認模擬裁決', `${PLAN_LABEL[d.plan as Exclude<Plan, ''>]}＋${d.visual}`, ['A-10'], ['裁決狀態：裁決草案 → 模擬裁決已確認', '正式放行：仍為等待前置（品保、入庫、法規、印刷稿）']);
    setA((s) => ({ ...s, decision: { ...s.decision, status: 'confirmed', confirmedAt: log.at }, log: [...s.log, log] }));
    notify({ tone: 'ok', title: '模擬裁決已確認', body: '摘要與脈絡已更新；正式放行仍待確認。', caseId: 'A', log });
  };

  const reopen = () => setA((s) => ({ ...s, decision: { ...s.decision, status: 'draft' } }));

  const simQA = () => {
    if (A.simQA) {
      notify({ tone: 'info', title: 'A-SIM-01 已回放過', body: '重複回放同一回信，狀態維持原狀。', caseId: 'A' });
      return;
    }
    run({
      title: '回放 A-SIM-01 品保複驗回信',
      steps: ['新回信歸入專案：品保／陳品妤', '比對證據：100／100 包零漏氣', '只更新有證據的事項：品保複驗', '保留其他未解事項與裁決紀錄'],
      onDone: () => {
        const log = makeLog('回放模擬事件 A-SIM-01', 'A-SIM-01 品保回信（模擬追加）：100／100 包零漏氣', ['A-SIM-01', 'A-05', 'A-11'], ['品保複驗：紅燈 60／100 → 已完成 100／100', '成品驗收入庫、法規複核、印刷稿：維持原狀態', '正式放行：仍為等待前置', A.decision.status === 'confirmed' ? '既有模擬裁決：保留' : '裁決狀態：未變更']);
        setA((s) => (s.simQA ? s : { ...s, simQA: true, extraMails: [...s.extraMails, A_SIM_MAIL], log: [...s.log, log] }));
        setTab('A', '跟進');
        notify({ tone: 'ok', title: '品保複驗通過（模擬）', body: '只更新品保一項；成品入庫、法規、印刷稿與正式放行繼續追蹤。', caseId: 'A', log });
      },
    });
  };
  const createNotice = () => {
    if (A.decision.status !== 'confirmed') { notify({ tone: 'warn', title: '請先確認模擬裁決', body: '通知信要寫入已確認的裁決內容。' }); return; }
    if (A.notice.created) { setCenter('A', { kind: 'draft', id: A_NOTICE_ID }); setTab('A', '檢查'); return; }
    run({
      title: '產生會後通知信',
      steps: ['讀取模擬裁決與理由', '逐項比對證據：自動判定已確認／待確認', '待確認事項帶出負責人與期限', '保留「正式放行尚未成立」'],
      onDone: () => {
        const open = aFollow(A).filter((f) => !['已完成', '已確認'].includes(f.status));
        const log = makeLog('產生會後通知信', '模擬裁決＋9 項跟進事項', ['A-05', 'A-06', 'A-08', 'A-09', 'A-11', 'A-12', 'A-14'], [`自動判定待確認 ${open.length} 項，列入通知信`, '正式放行：寫明尚未成立']);
        setA((s) => ({ ...s, notice: { created: true, text: aNoticeTemplate(s), edited: false }, check: null, log: [...s.log, log] }));
        setCenter('A', { kind: 'draft', id: A_NOTICE_ID });
        setTab('A', '檢查');
        notify({ tone: 'ok', title: '會後通知信草稿已建立', body: `AI 判定 ${open.length} 項仍待確認，已列負責人與期限。`, caseId: 'A', log });
      },
    });
  };

  const checkNotice = () => run({
    title: '寄送前承諾檢查（會後通知信）',
    steps: ['比對通知信與各部門最新證據', '檢查是否宣稱尚未成立的放行條件'],
    onDone: () => {
      const text = A.notice.text;
      const issues = checkA(text, A);
      const log = makeLog('承諾檢查（會後通知信）', `草稿 ${text.length} 字`, ['A-01', 'A-06', 'A-08', 'A-11', 'A-12'], issues.length ? issues.map((i) => `${i.title}（「${i.match}」）`) : ['無警示，可模擬寄送']);
      setA((s) => ({ ...s, check: { text, at: log.at, issues }, log: [...s.log, log] }));
      setTab('A', '檢查');
      notify({ tone: issues.length ? 'block' : 'ok', title: issues.length ? `承諾檢查：${issues.length} 項警示` : '承諾檢查通過', body: issues.length ? '已停用模擬寄送。' : '可由人員確認模擬寄送。', caseId: 'A', log });
    },
  });

  const sendNotice = async () => {
    const ok = await confirm({ title: '確認模擬寄送會後通知信', body: <><p>收件人：上市工作小組、事業處主管郭雅雯</p><pre className="pre-preview">{A.notice.text}</pre><p className="muted">示範環境：只寫入本機寄件備份。</p></>, ok: '確認模擬寄送', testId: 'confirm-send-a' });
    if (!ok) return;
    const log = makeLog('模擬寄送會後通知信', '人工確認寄送', ['承諾檢查通過'], ['寫入寄件備份 1 封', '待確認事項：已通知負責人，等待書面回覆']);
    const item: SentItem = { id: `SENT-A-${Date.now()}`, case: 'A', at: log.at, to: '上市工作小組、事業處主管', subject: 'RE: ［會議紀錄］12/3 波卡海苔柚香上市 Go/No-Go｜裁決與待確認事項', body: A.notice.text, note: '已通過承諾檢查的會後通知信' };
    setA((s) => ({ ...s, sent: [...s.sent, item], log: [...s.log, log] }));
    setTab('A', '跟進');
    notify({ tone: 'ok', title: '會後通知信已模擬寄送', body: '下一步可回放品保回信 A-SIM-01。', caseId: 'A', log });
  };

  return { prepare, saveDraft, confirmDecision, reopen, simQA, createNotice, checkNotice, sendNotice };
}

// ---------------- 會後通知信（AI 自動判定已確認／待確認） ----------------
export const A_NOTICE_ID = 'A-NOTICE';
export function aNoticeTemplate(s: AState): string {
  const d = s.decision;
  const items = aFollow(s);
  const done = items.filter((f) => ['已完成', '已確認'].includes(f.status) && f.id !== 'A-DEC');
  const open = items.filter((f) => !['已完成', '已確認'].includes(f.status));
  return [
    '各位好：',
    '',
    `12/3 Go/No-Go 會議已記錄主管裁決（模擬）：${d.plan ? PLAN_LABEL[d.plan as Exclude<Plan, ''>] : '（未選方案）'}，包裝與通路主視覺採 ${d.visual || '（未選）'}。`,
    d.reason ? `裁決理由：${d.reason}` : '',
    '',
    '【已確認】',
    ...(done.length ? done.map((f) => `・${f.title}：${f.detail}`) : ['・（目前無已完成的放行條件）']),
    '',
    '【待確認，請負責人依期限書面回覆】',
    ...open.filter((f) => f.id !== 'A-GO').map((f) => `・${f.title}｜負責 ${f.owner}｜期限 ${f.due}`),
    '',
    '正式放行尚未成立：須品保、成品驗收入庫、法規與印刷稿皆有書面確認後，另行通知。',
    '',
    '林怡安　產品',
  ].filter((l, i, arr) => !(l === '' && arr[i - 1] === '')).join('\n');
}

/** 會後通知信中的方案、主視覺與每個事項 → 來源郵件 */
export function aFacts(s: AState): Fact[] {
  const facts: Fact[] = [
    { label: '會議時間與裁決人', re: /12\/3 Go\/No-Go/, ev: [ev('A-10', '事業處主管郭雅雯裁決')] },
    ...(Object.values(PLAN_LABEL) as string[]).map((p) => ({ label: '上市方案（來源：方案提出信）', re: lit(p), ev: [ev('A-07', '新增北區 20 店、800 箱限店試賣與延期兩案')] })),
    ...A_VISUALS.map((v) => ({ label: `包裝主視覺 ${v.name}`, re: new RegExp(`${v.id}(?![^\\n]*法規)`), ev: v.ev.slice(0, 2) })),
  ];
  for (const f of aFollow(s)) {
    if (!f.evidence.length || f.id === 'A-DEC') continue;
    facts.push({ label: `${f.status}｜${f.owner}｜期限 ${f.due}`, re: new RegExp(`${lit(f.title).source}[^\\n]*`), show: f.title, ev: f.evidence });
  }
  return facts;
}

export function checkA(text: string, s: AState): Issue[] {
  const out: Issue[] = [];
  const NEGA = /(尚未|未|待|不|另行|須|需)[^，。\n]{0,6}$/;
  for (const line of text.split(/[。\n]/)) {
    const go = line.match(/(正式放行|已放行|確定上市|確定全量上市)/);
    if (go && !NEGA.test(line.slice(0, go.index)) && !/尚未成立|待|另行/.test(line)) {
      out.push({ type: '未核准承諾', title: '宣稱已正式放行', detail: '模擬裁決不等於正式放行；品保、入庫、法規、印刷稿仍待書面確認。', match: go[0], fix: '改為「正式放行尚未成立，條件齊備後另行通知」。', evidence: [ev('A-01', '最終日期等 Go/No-Go 裁決後再對通路確認')] });
    }
    const qa = line.match(/品保[^，。]{0,6}(已通過|已完成|綠燈|通過)/);
    if (qa && !s.simQA && !/(尚未|未|待)/.test(line)) {
      out.push({ type: '未核准承諾', title: '品保尚未通過', detail: '目前只有 60／100 包零漏氣，仍為紅燈。', match: qa[0], fix: '改列入「待確認」，期限 12/3 11:00。', evidence: [ev('A-11', '目前 60 包零漏氣，還有 40 包未測，品保仍為紅燈')] });
    }
    const wh = line.match(/(2,000|800)\s*箱[^，。]{0,8}(已入庫|已完成驗收|入庫完成|已到齊)/);
    if (wh) {
      out.push({ type: '未核准承諾', title: '成品入庫尚未確認', detail: '800 箱只是原料包材備料；成品入庫時間 12/3 11:30 才更新。', match: wh[0], fix: '改列入「待確認」，負責 供應鏈／李冠廷。', evidence: [ev('A-06', '已備足 800 箱的原料及包材'), ev('A-12', '追加包材到廠時間尚未確認')] });
    }
    const reg = line.match(/V3[^，。]{0,10}(法規已核准|已核准|已通過法規|法規通過)/);
    if (reg) {
      out.push({ type: '未核准承諾', title: 'V3 法規複核尚未完成', detail: '法規 12/3 11:45 前才核對修正稿。', match: reg[0], fix: '改列入「待確認」，負責 法規／蔡佩君。', evidence: [ev('A-08', '我可以在 12/3 11:45 前核對修正稿')] });
    }
  }
  return out.filter((x, i, a) => a.findIndex((y) => y.title === x.title) === i);
}

export function aGuide(s: AState, centerId: string) {
  return [
    { label: '開啟 A-10 會議邀請', done: s.briefReady || centerId === 'A-10', hint: '系統把 14 封往來信依部門歸組，A-10 是這次會議的入口。' },
    { label: '準備會議', done: s.briefReady, hint: '按「準備會議」：AI 讀完 14 封信，產生可帶進會議的一頁摘要。' },
    { label: '核對 A-11 原文', done: s.seenA11, hint: '點品保證據 A-11：原信反白 60／100，確認摘要不是憑空生成。' },
    { label: '比較三方案', done: s.seenPlans, hint: '「影響」分頁並排全量／試賣／延期的放行條件。' },
    { label: '儲存裁決草案', done: s.decision.status !== 'none', hint: '「草稿」分頁選方案與主視覺、填理由後儲存草案。' },
    { label: '確認模擬裁決', done: s.decision.status === 'confirmed', hint: '人工確認後才記錄裁決；正式放行仍保留待確認。' },
    { label: '會後通知信', done: s.notice.created, hint: 'AI 依裁決與證據自動判定「已確認／待確認」事項，產生給工作小組的通知信。' },
    { label: '檢查並模擬寄信', done: s.sent.length > 0, hint: '承諾檢查擋下「已正式放行」「品保已通過」等未經證實的說法；通過後才可模擬寄送。' },
    { label: '回放 A-SIM-01', done: s.simQA, hint: '模擬品保回信：只更新品保，其他事項繼續追蹤。' },
  ];
}

// ---------------- 畫面元件 ----------------
export function DeptBoard({ s, compact }: { s: AState; compact?: boolean }) {
  return (
    <table className={`tbl ${compact ? 'compact' : ''}`} data-testid="a-dept-board">
      <thead><tr><th>部門</th><th>狀態</th><th>最新進展</th><th>來源</th></tr></thead>
      <tbody>
        {aDepts(s).map((d) => (
          <tr key={d.dept} className={d.status === '紅燈' ? 'row-bad' : ''}>
            <td><b>{d.dept}</b><div className="muted small">{d.who}</div></td>
            <td><Flash value={d.status}><StatusBadge s={d.status} testId={`a-dept-${d.dept}`} /></Flash></td>
            <td>{d.text}</td>
            <td className="evs">{d.ev.map((e) => <EvidenceChip key={e.ref.id + (e.ref.kind === 'mail' ? e.ref.quote : '')} c="A" ev={e} />)}</td>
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
      {aPlans(s).map((p) => (
        <div key={p.id} className={`plan ${sel === p.id ? 'selected' : ''}`} data-testid={`plan-${p.id}`}>
          <div className="plan-head">
            <b>{p.label}</b>
            <Badge tone="wait">待確認</Badge>
          </div>
          <div className="plan-sec">放行條件</div>
          <ul className="conds">
            {p.need.map((c) => (
              <li key={c.text}>
                <span>{c.text}</span>
                <Flash value={c.status}><StatusBadge s={c.status} /></Flash>
                <span className="evs">{c.ev.map((e) => <EvidenceChip key={e.ref.id + c.text} c="A" ev={e} />)}</span>
              </li>
            ))}
          </ul>
          <div className="plan-sec">已有進展</div>
          <ul className="conds">
            {p.progress.map((c) => (
              <li key={c.text}><span>{c.text}</span><StatusBadge s={c.status} /><span className="evs">{c.ev.map((e) => <EvidenceChip key={e.ref.id + c.text} c="A" ev={e} />)}</span></li>
            ))}
          </ul>
          <p className="risk">⚠ {p.risk}</p>
          {sel === p.id && <div className="plan-flag">{s.decision.status === 'confirmed' ? '已記錄模擬裁決' : '裁決草案選案'}</div>}
        </div>
      ))}
    </div>
  );
}

export function VisualCompare({ s }: { s: AState }) {
  return (
    <div className="visuals">
      {A_VISUALS.map((v) => (
        <div key={v.id} className={`visual ${s.decision.visual === v.id ? 'selected' : ''}`} data-testid={`visual-${v.id}`}>
          <div className="pack" style={{ background: `linear-gradient(135deg, ${v.colors[0]} 0 55%, ${v.colors[1]} 55% 100%)` }}>
            <span style={{ background: v.colors[2] }}>波卡 海苔柚香</span>
            {v.id === 'V3' && <i className="peel" />}
          </div>
          <div>
            <b>{v.name}</b>
            <ul className="pc">{v.pros.map((x) => <li key={x} className="pro">＋ {x}</li>)}{v.cons.map((x) => <li key={x} className="con">－ {x}</li>)}</ul>
            <div className="evs">{v.ev.map((e) => <EvidenceChip key={e.ref.id + v.id} c="A" ev={e} />)}</div>
          </div>
        </div>
      ))}
      <p className="muted small">V3 已送法規複核，放行前保留「待確認」。換圖影響：12/3 16:00 交印、12/4 12:00 通路換圖。</p>
    </div>
  );
}

function DecisionStatus({ s }: { s: AState }) {
  const d = s.decision;
  const label = d.status === 'confirmed' ? '模擬裁決已確認' : d.status === 'draft' ? '裁決草案（未確認）' : '尚未裁決';
  return (
    <div className={`decision-status ${d.status}`} data-testid="a-decision-status">
      <div><span className="muted">會議裁決</span> <Flash value={d.status}><Badge>{label}</Badge></Flash></div>
      {d.status !== 'none' && <div><b>{PLAN_LABEL[d.plan as Exclude<Plan, ''>]}</b>・主視覺 <b>{d.visual}</b>{d.reason && <span className="muted">｜{d.reason}</span>}</div>}
      <div><span className="muted">正式放行</span> <Badge tone="wait">待確認</Badge></div>
    </div>
  );
}

/** 中欄：一頁會前決策摘要（可列印 A4） */
export function MeetingBrief() {
  const { A } = useStore();
  const { setTab } = useNav();
  return (
    <div className="brief print-area" data-testid="a-brief">
      <div className="brief-head">
        <div>
          <div className="eyebrow">會前決策摘要｜RE:WORK 依 A-01～A-14 整理</div>
          <h2>波卡海苔柚香上市 Go/No-Go</h2>
          <div className="meta">12/3 14:00–14:30（台北時間）・視訊「波卡新品上市」・主持 林怡安・裁決 郭雅雯 <EvidenceChip c="A" ev={ev('A-10', '12/3 14:00–14:30，台北時間')} /></div>
        </div>
        <button className="btn no-print" onClick={() => window.print()} data-testid="print-brief">列印 A4</button>
      </div>
      <DecisionStatus s={A} />
      <section>
        <h4>一、歷次決議</h4>
        <ul className="timeline">{A_HISTORY.map((h) => <li key={h.date}><b>{h.date}</b> {h.text} <EvidenceChip c="A" ev={h.ev} /></li>)}</ul>
      </section>
      <section>
        <h4>二、各部門最新狀態</h4>
        <DeptBoard s={A} compact />
      </section>
      <section>
        <h4>三、上市方案放行條件 <button className="link no-print" onClick={() => setTab('A', '影響')}>在 AI 工作區比較 →</button></h4>
        <table className="tbl compact">
          <thead><tr><th>方案</th><th>放行條件</th><th>狀態</th></tr></thead>
          <tbody>
            {aPlans(A).map((p) => (
              <tr key={p.id} className={A.decision.plan === p.id ? 'row-sel' : ''}>
                <td><b>{p.label}</b></td>
                <td>{p.need.map((c) => <div key={c.text}>{c.text}：<StatusBadge s={c.status} /></div>)}</td>
                <td><Badge tone="wait">待確認</Badge></td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="small muted">品保條件：量產包材 100 包零漏氣；A-09 的 20 包快測不計入複驗。A-06 的 800 箱為原料包材備料，與成品驗收入庫分開計算。</p>
      </section>
      <section>
        <h4>四、包裝與通路主視覺</h4>
        <VisualCompare s={A} />
      </section>
      <section>
        <h4>五、30 分鐘議程</h4>
        <ol className="agenda">
          {A_AGENDA.map((a) => (
            <li key={a.t}><span className="agenda-t">{a.t}</span><div><b>{a.title}</b><ul>{a.items.map((i) => <li key={i}>{i}</li>)}</ul><div className="evs">{a.ev.map((e) => <EvidenceChip key={a.t + e.ref.id} c="A" ev={e} />)}</div></div></li>
          ))}
        </ol>
      </section>
      <section>
        <h4>六、期限</h4>
        <div className="deadlines">{A_DEADLINES.map((d) => <div key={d.t} className="dl"><b>{d.t}</b><span>{d.what}</span><EvidenceChip c="A" ev={ev(d.ev)} /></div>)}</div>
      </section>
    </div>
  );
}

export function DecisionForm() {
  const { A } = useStore();
  const act = useAActions();
  const [plan, setPlan] = useState<Plan>(A.decision.plan);
  const [visual, setVisual] = useState<'' | 'V2' | 'V3'>(A.decision.visual);
  const [reason, setReason] = useState(A.decision.reason);
  const locked = A.decision.status === 'confirmed';
  return (
    <div className="card" data-testid="a-decision-form">
      <h4>記錄會議裁決</h4>
      <DecisionStatus s={A} />
      <fieldset disabled={locked}>
        <legend>上市方案</legend>
        {(['full', 'pilot', 'delay'] as const).map((p) => (
          <label key={p} className="radio"><input type="radio" name="plan" checked={plan === p} onChange={() => setPlan(p)} data-testid={`pick-plan-${p}`} /> {PLAN_LABEL[p]}</label>
        ))}
      </fieldset>
      <fieldset disabled={locked}>
        <legend>包裝與通路主視覺</legend>
        {(['V2', 'V3'] as const).map((v) => (
          <label key={v} className="radio"><input type="radio" name="visual" checked={visual === v} onChange={() => setVisual(v)} data-testid={`pick-visual-${v}`} /> {v === 'V2' ? 'V2 深綠（既有素材）' : 'V3 黃綠柚皮（法規複核中）'}</label>
        ))}
      </fieldset>
      <label className="field">裁決理由
        <textarea rows={3} value={reason} disabled={locked} onChange={(e) => setReason(e.target.value)} placeholder="例：品保未完成 100 包前不全量；先北區試賣，主視覺採 V3。" data-testid="decision-reason" />
      </label>
      <div className="row gap">
        {!locked && <button className="btn" onClick={() => act.saveDraft(plan, visual, reason)} data-testid="save-decision">儲存裁決草案</button>}
        {!locked && <button className="btn primary" disabled={A.decision.status !== 'draft'} onClick={act.confirmDecision} data-testid="confirm-decision-btn">確認模擬裁決</button>}
        {locked && <button className="btn" onClick={act.reopen}>修改裁決（退回草案）</button>}
      </div>
      <p className="small muted">裁決草案與正式放行使用不同狀態：確認模擬裁決後，正式放行仍需品保、成品入庫、法規與印刷稿的完成證據。</p>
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

/** 中欄：會後通知信草稿 */
export function ANoticeEditor() {
  const { A, setA } = useStore();
  const act = useAActions();
  const sent = A.sent.length > 0;
  const stale = !!A.check && A.check.text !== A.notice.text;
  const { edit } = useRole();
  const canSend = !!A.check && !stale && !A.check.issues.length && !sent && edit;
  if (!A.notice.created) return <p className="muted pad">尚未產生通知信。請先確認模擬裁決，再到「草稿」分頁按「產生會後通知信」。</p>;
  return (
    <div className="draft-editor" data-testid="a-notice">
      <RoleLock />
      <div className="eyebrow">草稿｜會後通知信・{sent ? '已模擬寄出' : '尚未寄出'}</div>
      <h2>RE: ［會議紀錄］12/3 波卡海苔柚香上市 Go/No-Go｜裁決與待確認事項</h2>
      <div className="mail-meta"><b>林怡安 → 上市工作小組、郭雅雯</b><span className="muted">AI 已依證據自動判定「已確認／待確認」</span></div>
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
  if (!A.notice.created) return <div><p className="muted">確認模擬裁決後，AI 會產生會後通知信，並在寄出前檢查是否把「尚未確認」寫成「已確認」。</p><button className="btn primary wide" onClick={act.createNotice} disabled={A.decision.status !== 'confirmed'} data-testid="a-create-notice-2">產生會後通知信 →</button></div>;
  return (
    <div data-testid="a-check">
      <h4>AI 檢查｜{A.check ? (A.check.issues.length ? `${A.check.issues.length} 項警示` : '無警示') : '尚未檢查'}</h4>
      {stale && <div className="note warn">通知信在檢查後被修改，結果已失效；請重新檢查。</div>}
      {A.check?.issues.map((i, n) => (
        <div key={i.title} className="issue" data-testid="a-issue">
          <div className="issue-h"><span className="issue-n">{String(n + 1).padStart(2, '0')}</span><b>{i.title}</b></div>
          <div>草稿：「<mark>{i.match}</mark>」</div>
          <div className="small">{i.detail}</div>
          <div className="small fix">修正方向：{i.fix}</div>
          <div className="evs">{i.evidence.map((e, k) => <EvidenceChip key={k} c="A" ev={e} />)}</div>
        </div>
      ))}
      {A.check && !A.check.issues.length && !stale && <div className="note ok">未把待確認事項寫成已確認；可由人員確認模擬寄送。</div>}
      <div className="row gap"><button className="btn primary" onClick={act.checkNotice} disabled={A.sent.length > 0}>{A.check ? '重新檢查' : '執行承諾檢查'}</button><button className="btn" onClick={act.createNotice}>開啟通知信</button></div>
      <SourceTrace c="A" text={A.notice.text} facts={facts} />
    </div>
  );
}

function APlansTab() {
  const { A, setA } = useStore();
  useEffect(() => { setA((s) => (s.seenPlans ? s : { ...s, seenPlans: true })); }, [setA]);
  return (<div><h4>三個上市方案｜放行條件比較</h4><PlanCompare s={A} /><h4>包裝主視覺 V2／V3</h4><VisualCompare s={A} /></div>);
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
      const d = aDepts(A).find((x) => x.dept === scopeGroup);
      return (
        <div data-testid="scope-group-summary">
          <h4>部門對話｜{scopeGroup}</h4>
          {d ? <p><StatusBadge s={d.status} /> {d.text}</p> : <p className="muted">此組為專案發起人往來，請見整體專案摘要。</p>}
          <ul className="mini-thread">{groupMails.map((m) => <li key={m.id}><EvidenceChip c="A" ev={ev(m.id)} /> {m.date.slice(5)} {m.body.slice(0, 42)}…</li>)}</ul>
        </div>
      );
    }
    return (
      <div data-testid="a-summary">
        <h4>AI 摘要｜會前狀態</h4>
        <p>12/3 14:00 Go/No-Go，需在三方案與兩版主視覺間裁決。研發 F3、媒體排程、北區陳列位已有進展；<b>品保{A.simQA ? '已 100／100 通過（模擬）' : '仍紅燈 60／100'}</b>，成品入庫與 V3 法規複核待回報。</p>
        <DecisionStatus s={A} />
        <div className="kv"><span>未結事項</span><b data-testid="a-open-count"><Flash value={open}>{open}</Flash> 項</b></div>
        <div className="kv"><span>品保複驗</span><b><StatusBadge s={A.simQA ? '已完成 100／100' : '紅燈 60／100'} /></b> <EvidenceChip c="A" ev={ev('A-11', '目前 60 包零漏氣，還有 40 包未測，品保仍為紅燈')} /></div>
        {!A.briefReady
          ? <button className="btn primary wide" onClick={act.prepare} data-testid="prepare-meeting-ai">準備會議 →</button>
          : <button className="btn wide" onClick={() => setCenter('A', { kind: 'brief' })}>開啟會前決策摘要</button>}
      </div>
    );
  }
  if (tab === '脈絡') {
    const allRows = [
      { k: '上市窗口', a: '12/10 全量窗口保留（前提：供貨、品保、包裝）', ae: ev('A-01', '例會保留 12/10 全量上市窗口'), b: '新增北區 20 店／800 箱試賣與延期兩案', be: ev('A-07', '新增北區 20 店、800 箱限店試賣與延期兩案') },
      { k: '品保', a: '100 包零漏氣才放行', ae: ev('A-05', '須用量產包材抽查 100 包且零漏氣'), b: A.simQA ? '100／100 零漏氣（模擬）' : '60／100 零漏氣，仍紅燈', be: A.simQA ? ev('A-SIM-01', '100／100 包零漏氣') : ev('A-11', '目前 60 包零漏氣，還有 40 包未測') },
      { k: '供貨', a: '800 箱備料綠燈（限店試賣）', ae: ev('A-06', '供應表上的綠燈是針對限店試賣的備料'), b: '追加包材到廠未確認，11:30 更新', be: ev('A-12', '追加包材到廠時間尚未確認') },
      { k: '包裝', a: 'V2 深綠素材已用於電商／社群', ae: ev('A-03', '電商頁和社群圖目前使用 V2 深綠色包裝示意圖'), b: '設計偏向 V3，請會上選定', be: ev('A-13', '我偏向採 V3') },
      { k: '法規', a: 'V2 背標核對完成', ae: ev('A-08', 'V2 背標文字核對已完成'), b: 'V3 修正稿送複核（11:45）', be: ev('A-13', '背標已調整並送法規複核') },
    ];
    const rows = allRows.filter((r) => inScope(sf, [r.ae, r.be]));
    return (
      <div data-testid="a-context">
        <h4>歷史共識與最新狀態</h4>
        {!rows.length ? <ScopeEmpty what="歷史共識或狀態變化" /> : <table className="tbl compact"><thead><tr><th>項目</th><th>既有共識</th><th>最新狀態</th></tr></thead>
          <tbody>{rows.map((r) => <tr key={r.k}><td><b>{r.k}</b></td><td>{r.a} <EvidenceChip c="A" ev={r.ae} /></td><td>{r.b} <EvidenceChip c="A" ev={r.be} /></td></tr>)}</tbody>
        </table>}
        {!sf && <><h4>目前裁決</h4>
        <DecisionStatus s={A} /></>}
      </div>
    );
  }
  if (tab === '影響') return <APlansTab />;
  if (tab === '協作') return (<div><h4>8 個部門最新狀態</h4><DeptBoard s={A} /></div>);
  if (tab === '草稿') {
    return (
      <div>
        <DecisionForm key={A.decision.status + A.decision.savedAt} />
        <div className="card" style={{ marginTop: 10 }} data-testid="a-notice-card">
          <div className="row between"><b>會後通知信</b>{A.sent.length ? <Badge tone="ok">已模擬寄出</Badge> : A.notice.created ? <Badge tone="wait">草稿未寄出</Badge> : <Badge tone="neutral">未建立</Badge>}</div>
          <p className="small">AI 依裁決與各部門證據，自動把事項分成「已確認」與「待確認（負責人／期限）」，寄給工作小組與主管。</p>
          <button className="btn primary wide" disabled={A.decision.status !== 'confirmed'} onClick={act.createNotice} data-testid="a-create-notice">{A.notice.created ? '開啟通知信' : '產生會後通知信 →'}</button>
          {A.decision.status !== 'confirmed' && <p className="small muted">需先確認模擬裁決。</p>}
        </div>
      </div>
    );
  }
  if (tab === '檢查') return <ACheckPanel />;
  return (
    <div>
      <div className="row between"><h4>跟進事項｜{sf ? follow.filter((f) => inScope(sf, f.evidence) && !['已完成', '已確認'].includes(f.status)).length : open} 項未結</h4></div>
      <div className="sim-box">
        <div><Badge tone="sim">模擬追加</Badge> <b>A-SIM-01</b> 品保 12/3 11:00 回信：100／100 包零漏氣</div>
        <button className="btn primary" onClick={act.simQA} data-testid="sim-qa">{A.simQA ? '模擬品保複驗通過（已回放）' : '模擬品保複驗通過'}</button>
      </div>
      <FollowList items={follow} c="A" />
    </div>
  );
}
