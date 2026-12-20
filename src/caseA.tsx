// 電商平台系統異常與維運處理：找出原先的 18:00 修復承諾與最新進度的落差，回覆客戶時只提供已核准的暫時方案與下次更新時間。
import { PEOPLE } from './data';
import { useStore, type AState } from './store';
import type { AiTab, FollowItem, Mail } from './types';
import { Badge, EvidenceChip, Flash, inScope, ScopeEmpty, StatusBadge, useNav, useScopeFilter } from './ui';
import { lit, type Fact } from './tools';
import { CheckPanel, DraftTab, evA, evF, evM, FollowTab, LiveSummary, replySteps, summaryPayload, useReplyActions, type CaseSpec, type Rule } from './caseKit';

export { FollowList } from './caseKit';
export const A_TABS: AiTab[] = ['摘要', '脈絡', '影響', '協作', '草稿', '檢查', '跟進', '重要', '搜尋'];
export const A_NOTICE_ID = 'EC-REPLY';
const C = 'A' as const;

// ---------------- 草稿與寄送前檢查 ----------------
export function aTemplate(): string {
  return [
    '黃經理您好：',
    '',
    '關於 12/1 通報的訂單同步異常，我們原先回覆「今日 18:00 前完成修復」，但最後未能在該時間完成，造成貴司出貨延誤與客訴，非常抱歉。',
    '',
    '一、未能如期修復的原因',
    '訂單同步服務的重試機制在活動高流量下失效，需要調整架構並完整測試，無法在原訂時間內完成。受影響的訂單資料都完整保存在平台中，並未遺失，只是尚未同步到倉儲系統。',
    '',
    '二、目前的暫時處理方式',
    '自今日起，由我們的維運人員每 2 小時將未同步的訂單批次匯入倉儲系統，讓出貨先恢復；這段期間訂單同步最多會有 2 小時延遲。',
    '',
    '三、後續進度',
    '完整修復的完成時間目前尚未確定。我們會在明天（12/3）10:00 前再向您更新處理進度。',
    '',
    '四、補償',
    '補償部分需依服務合約的補償條款提出審查，審查結果確認後再另行回覆您。',
    '',
    '再次為這次的影響致歉，處理期間如有任何狀況，請隨時與我們聯繫。',
    '',
    '凌策軟體 客服',
    '蔡佳蓉',
  ].join('\n');
}

const A_RULES: Rule[] = [
  {
    type: '條件衝突', title: '把 12/3 10:00 的進度更新寫成修復時間', when: /10\s*[:：]\s*00|10\s*點/, hit: /修復|修好|恢復正常|完全恢復|排除/, unless: /更新/,
    detail: '處理計畫明載：12/03 10:00 是下次向客戶更新進度的時間，不是修復完成時間。', fix: '改為「明天（12/3）10:00 前更新處理進度」。',
    evidence: [evF('EC-F03', '三、進度更新'), evM('EC-08', '明天（12/3）10:00 前向客戶更新處理進度')],
  },
  {
    type: '未核准承諾', title: '承諾新的修復完成時間', when: /修復|修好|恢復正常|完全恢復|排除/, hit: /\d{1,2}\s*\/\s*\d{1,2}|\d{1,2}\s*月\s*\d{1,2}\s*日|明天|今天|今日|本週|下週|週[一二三四五六日]|\d+\s*(小時|天|個工作天)內|\d{1,2}\s*[:：]\s*\d{2}/, unless: /原先|原訂|原本|未能|尚未|未定|更新/,
    detail: '研發表示目前無法給出修復完成時間，請先不要對客戶承諾新的時間；合約也不保證固定修復時限。', fix: '改為「完整修復的完成時間目前尚未確定」，並提供下次進度更新時間。',
    evidence: [evM('EC-04', '請先不要對客戶承諾新的時間'), evF('EC-F03', '四、未確認事項'), evF('EC-F02', '第 7 條 修復時限')],
  },
  {
    type: '未核准承諾', title: '自行承諾補償', when: /補償|賠償|折抵|退款|減免|免收|回饋/, hit: /\d|提供|給予|保證|負擔|承擔|全額|免費|折抵|減免/, unless: /審查|另行|確認後|尚未|未核准|依[^。\n]*條款/,
    detail: '補償須依合約第 8 條提出申請並經雙方審查確認；目前未核准任何補償項目或金額。', fix: '改為「補償需依服務合約條款提出審查，確認後另行回覆」。',
    evidence: [evF('EC-F02', '第 8 條 補償'), evF('EC-F03', '四、未確認事項'), evM('EC-05', '補償不能先答應')],
  },
  {
    type: '條件衝突', title: '否認原先的 18:00 承諾', hit: /(未曾|沒有|並未|從未|不曾)[^。\n]*(承諾|答應|保證|說過)|(不是|並非)[^。\n]*承諾|只是(預估|初估)/,
    detail: '客服 12/1 10:40 已對客戶回覆「今日 18:00 前完成修復」，這是對外承諾；回覆時應承認未能達成並致歉。', fix: '說明原先回覆的 18:00 未能達成，並致歉。',
    evidence: [evM('EC-02', '我們會在今日 18:00 前完成修復'), evM('EC-08', '說明原時程未能達成')],
  },
  {
    type: '虛構資訊', title: '誤稱訂單資料遺失', hit: /遺失|丟失|消失|損毀/, unless: /並未|沒有|未遺失|非遺失|不會/,
    detail: '受影響訂單資料完整保存在平台資料庫，只是尚未同步到倉儲系統，並非遺失。', fix: '改為「訂單資料完整保存，並未遺失，只是尚未同步」。',
    evidence: [evM('EC-03', '這些訂單資料都還在平台資料庫中，沒有遺失'), evA('EC-F01', 'C5')],
  },
];

export const A_FACTS: Fact[] = [
  { label: '原先對客戶的修復承諾（已無法達成）', re: /今日 18:00 前完成修復/, ev: [evM('EC-02', '我們會在今日 18:00 前完成修復'), evM('EC-04', '確定無法在今日 18:00 前完成修復')], show: '原承諾 12/1 18:00' },
  { label: '通報日期', re: lit('12/1'), ev: [evM('EC-01', '前台訂單沒有即時同步到倉儲系統')] },
  { label: '異常原因：重試機制在高流量下失效', re: /重試機制/, ev: [evM('EC-04', '同步服務的重試機制在高流量下失效'), evF('EC-F03', '一、目前狀況')], show: '重試機制失效' },
  { label: '訂單資料完整、並未遺失', re: /並未遺失/, ev: [evM('EC-03', '這些訂單資料都還在平台資料庫中，沒有遺失'), evA('EC-F01', 'C5')] },
  { label: '已核准暫時方案：每 2 小時人工同步', re: /每 2 小時|2 小時延遲/, ev: [evF('EC-F03', '二、暫時方案（已核准）'), evM('EC-08', '核准提供人工同步暫時方案，今天起由維運執行')], show: '每 2 小時人工同步' },
  { label: '下次進度更新時間（不是修復時間）', re: /12\/3）10:00|12\/3/, ev: [evF('EC-F03', '三、進度更新'), evM('EC-08', '明天（12/3）10:00 前向客戶更新處理進度')], show: '12/3 10:00 更新進度' },
  { label: '修復完成時間未定', re: /尚未確定/, ev: [evF('EC-F03', '四、未確認事項')] },
  { label: '補償須依合約審查', re: /補償條款提出審查/, ev: [evF('EC-F02', '第 8 條 補償')], show: '補償：依合約審查' },
];

const SIM_MAIL = (): Mail => ({
  id: 'EC-09', case: 'A', date: '2026/12/02', time: '14:10', subject: 'RE: 修復進度與補償方案詢問',
  from: `黃志偉（品悅生活電商股份有限公司）<${PEOPLE.huang.mail}>`, to: `客服／蔡佳蓉 <${PEOPLE.tsai.mail}>`, fromDept: '客戶', fromName: '黃志偉',
  body: '蔡小姐您好：\n\n收到說明。我們同意先用每 2 小時人工同步的方式讓出貨恢復，倉儲這邊會配合。\n\n請務必在明天 10:00 前更新進度；補償的部分，我們會依合約提出申請，等候貴司的審查結果。\n\n黃志偉',
  attachments: [], page: 0, locator: '模擬追加的客戶回信（演示流程中回放）', group: '客戶｜黃志偉', simulated: true,
});

export const A_SPEC: CaseSpec = {
  c: C, draftId: A_NOTICE_ID, from: '蔡佳蓉（經鄭宇辰確認）', to: '黃志偉（品悅生活電商）', subject: 'RE: 修復進度與補償方案詢問', lang: 'ZH', what: '回覆草稿（給黃志偉）',
  template: aTemplate, rules: A_RULES, facts: A_FACTS,
  required: [{ k: '致歉', re: /抱歉|致歉/ }, { k: '原承諾未達成', re: /18:00[^。\n]*未能|未能[^。\n]*18:00/ }, { k: '暫時方案', re: /每 ?2 ?小時/ }, { k: '下次更新時間', re: /10:00[^。\n]*更新/ }, { k: '補償待審查', re: /補償[^。\n]*審查/ }],
  analyze: {
    title: '比對歷史承諾與最新進度', steps: ['關聯 8 封信件與 3 份附件（事件紀錄、SLA 合約、處理計畫）', '找出對客戶的承諾：提出者、時間、原始信件', '比對研發最新進度與合約條款', '區分正式承諾、已無法達成、已核准與待確認事項'],
    view: { kind: 'brief' }, tab: '影響', input: 'EC-07 客戶追問：為何沒修好、何時恢復、補償', basis: ['EC-02', 'EC-04', 'EC-05', 'EC-06', 'EC-08', 'EC-F01', 'EC-F02', 'EC-F03'],
    changes: ['原承諾：12/1 18:00 前修復（客服蔡佳蓉，EC-02）→ 已無法達成', '已核准：每 2 小時人工同步', '12/3 10:00：進度更新時間，不是修復時間', '修復日期、補償：尚未確認，不可對外承諾'],
    toast: ['承諾比對完成：原 18:00 承諾已無法達成', '可提供已核准的暫時方案與 12/3 10:00 進度更新；修復日期與補償不可承諾。'],
  },
  draftRun: {
    steps: ['承認原 18:00 承諾未達成並致歉', '說明原因與訂單資料未遺失', '提供已核准的暫時方案與下次更新時間', '修復日期與補償：標示尚未確定、依合約審查'],
    input: 'EC-07 客戶追問＋EC-08 對外回覆原則＋處理計畫（EC-F03）', basis: ['EC-08', 'EC-F03', 'EC-F02', 'EC-03'], changes: ['建立對外草稿（未寄出）', '未承諾修復日期與補償'],
  },
  checkBasis: ['EC-02', 'EC-04', 'EC-08', 'EC-F02', 'EC-F03'],
  sendChanges: ['寫入寄件備份 1 封', '回覆客戶追問：待回覆 → 已完成', '12/3 10:00 進度更新：已排入'],
  sim: {
    mail: SIM_MAIL, title: '回放客戶回信（模擬）', steps: ['新回信歸入電商平台專案', '辨識客戶同意：每 2 小時人工同步', '客戶要求：12/3 10:00 前更新進度', '補償：客戶將依合約申請，仍待審查'],
    changes: ['暫時方案：客戶同意執行', '12/3 10:00 進度更新：客戶再次要求，維持 P1', '補償：維持待審查'],
    toast: ['客戶已回覆（模擬）', '客戶同意人工同步暫時方案；補償仍待依合約審查。'], button: '客戶回信：同意暫時方案，等候補償審查',
  },
  testIds: { editor: 'a-notice', text: 'a-notice-text', check: 'a-run-check', send: 'a-send', panel: 'a-check', issue: 'a-issue' },
};

export const aFacts = () => A_FACTS;

export function aFollow(s: AState): FollowItem[] {
  const sent = s.sent.length > 0;
  return [
    { id: 'EC-REPLY', title: '回覆客戶追問（原因、恢復時間、補償）', owner: '客服／蔡佳蓉', due: '12/02（客戶 09:15 來信）', priority: 'P1', status: sent ? '已完成' : '待回覆', detail: sent ? '已致歉並說明暫時方案與 12/3 10:00 進度更新；未承諾修復日期與補償。' : '客戶追問為何未在 18:00 修好、何時恢復、補償；出貨延誤已影響客訴。', doneWhen: '依 EC-08 原則回覆，經主管確認後寄出', evidence: [evM('EC-07', '為什麼沒有在原先承諾的時間修好'), evM('EC-08', '佳蓉回覆客戶時請先致歉')], changed: sent },
    { id: 'EC-UPDATE', title: '向客戶更新處理進度', owner: '客服／蔡佳蓉', due: '12/03 10:00 前', priority: 'P1', status: s.simReply ? '等待前置' : '待確認', detail: s.simReply ? '客戶回信要求務必在 12/3 10:00 前更新（模擬追加 EC-09）。這是進度更新時間，不是修復完成時間。' : '這是進度更新時間，不是修復完成時間。', doneWhen: '12/3 10:00 前寄出進度更新', evidence: [evF('EC-F03', '三、進度更新'), ...(s.simReply ? [evM('EC-09', '請務必在明天 10:00 前更新進度')] : [])], changed: s.simReply },
    { id: 'EC-SYNC', title: '每 2 小時人工同步未同步訂單', owner: '維運／何俊宏', due: '根因修復前持續', priority: 'P2', status: s.simReply ? '已確認' : '有效', detail: s.simReply ? '客戶已同意，倉儲配合（模擬追加 EC-09）。' : '已核准，今天起由維運執行；延遲最多 2 小時。', doneWhen: '根因修復完成後停止', evidence: [evF('EC-F03', '二、暫時方案（已核准）'), ...(s.simReply ? [evM('EC-09', '我們同意先用每 2 小時人工同步的方式讓出貨恢復')] : [])], changed: s.simReply },
    { id: 'EC-FIX', title: '根因修復：重試機制與架構調整', owner: '研發／劉冠廷', due: '待確認（修復日期未定）', priority: 'P1', status: '待確認', detail: '需調整架構並完整測試；目前無法給出修復完成時間。', doneWhen: '修復完成並經測試', evidence: [evM('EC-04', '目前還無法給出修復完成時間'), evF('EC-F03', '四、未確認事項')] },
    { id: 'EC-COMP', title: '補償申請審查', owner: '客服主管／鄭宇辰', due: '待確認', priority: 'P2', status: '待確認', detail: '須依合約第 8 條提出並經雙方審查；目前未核准任何補償。', doneWhen: '審查完成並回覆客戶', evidence: [evF('EC-F02', '第 8 條 補償'), evF('EC-F03', '四、未確認事項')] },
  ];
}

export function aGuide(s: AState, centerId: string) {
  return [
    { label: '開啟客戶追問信件', done: s.ready || centerId === 'EC-07', hint: '黃志偉追問：為何沒在 18:00 修好、何時恢復、補償。' },
    { label: '比對歷史承諾與最新進度', done: s.ready, hint: '找出原承諾的提出者與來源，對照研發進度、合約與處理計畫。' },
    { label: '回到原承諾來源', done: s.seenPromise, hint: '點「原承諾」來源，開啟 12/1 10:40 客服回信並反白。' },
    ...replySteps(s, '模擬客戶回信'),
  ];
}

export function useAActions() {
  const a = useReplyActions(A_SPEC);
  return { prepare: a.analyze, createNotice: a.draft, restore: a.restore, checkNotice: a.runCheck, sendNotice: a.send, simQA: a.simReply };
}

// ---------------- 畫面 ----------------
type Kind = '正式承諾' | '已無法達成' | '已核准' | '待確認' | '合約條款';
const TONE: Record<Kind, string> = { 正式承諾: 'neutral', 已無法達成: 'bad', 已核准: 'ok', 待確認: 'wait', 合約條款: 'neutral' };
const TIMELINE: { t: string; who: string; what: string; kind: Kind; ev: ReturnType<typeof evM>[] }[] = [
  { t: '12/01 10:40', who: '客服 蔡佳蓉 → 客戶', what: '「今日 18:00 前完成修復」', kind: '正式承諾', ev: [evM('EC-02', '我們會在今日 18:00 前完成修復')] },
  { t: '12/01 14:20', who: '研發 劉冠廷', what: '訊息佇列積壓；訂單資料未遺失，只是尚未同步', kind: '待確認', ev: [evM('EC-03', '這些訂單資料都還在平台資料庫中，沒有遺失'), evA('EC-F01', 'B5')] },
  { t: '12/01 17:10', who: '研發 劉冠廷', what: '確定無法在 18:00 前修復；無法給出新時間', kind: '已無法達成', ev: [evM('EC-04', '確定無法在今日 18:00 前完成修復'), evM('EC-04', '請先不要對客戶承諾新的時間')] },
  { t: '12/01 17:40', who: '客服主管 鄭宇辰', what: '合約：須持續更新進度；不保證修復時限；補償須審查', kind: '合約條款', ev: [evM('EC-05', '補償不能先答應'), evF('EC-F02', '第 6 條 進度更新義務'), evF('EC-F02', '第 7 條 修復時限')] },
  { t: '12/01 18:30', who: '維運 何俊宏', what: '提出每 2 小時人工同步（需客戶同意）', kind: '待確認', ev: [evM('EC-06', '由維運每 2 小時把未同步的訂單批次匯入倉儲系統')] },
  { t: '12/02 11:00', who: '客服主管 鄭宇辰', what: '核准暫時方案；12/3 10:00 前更新進度；修復時間與補償不可承諾', kind: '已核准', ev: [evM('EC-08', '核准提供人工同步暫時方案，今天起由維運執行'), evF('EC-F03', '三、進度更新')] },
];

/** 中欄：承諾比對 */
export function MeetingBrief() {
  const act = useAActions();
  return (
    <div className="compare vc" data-testid="a-brief">
      <div className="eyebrow">承諾比對｜品悅生活電商 訂單同步異常</div>
      <h2 className="vc-title">原先答應了什麼？現在可以說什麼？</h2>
      <div className="vc-verdict" data-testid="vc-verdict">
        <span className="vc-x" aria-hidden="true">✕</span>
        <div className="vc-v-t">原 18:00 修復承諾已無法達成 <em>不可承諾新的修復時間與補償</em></div>
        <div className="vc-v-s">客服 12/1 10:40 對客戶承諾 <b>18:00 前修復</b>，研發 17:10 確認無法達成。可提供：<b>已核准的每 2 小時人工同步</b>、<b>12/3 10:00 前更新進度</b>（不是修復時間）。</div>
        <div className="vc-v-src">依據 <EvidenceChip c={C} ev={evM('EC-02', '我們會在今日 18:00 前完成修復')} /><EvidenceChip c={C} ev={evM('EC-04', '確定無法在今日 18:00 前完成修復')} /><EvidenceChip c={C} ev={evF('EC-F03', '三、進度更新')} /></div>
        <div className="vc-v-act"><button className="vc-go" onClick={act.createNotice} data-testid="a-create-notice">產生回覆草稿 →</button></div>
      </div>
      <div className="vc-sec"><h3>承諾與進度時間軸</h3><small>點來源可開啟原信或附件</small></div>
      <ol className="pt-line" data-testid="a-timeline">
        {TIMELINE.map((x, i) => (
          <li key={i} className={`pt-${TONE[x.kind]}`} data-testid={`pt-${i}`}>
            <div className="pt-t"><b>{x.t}</b><span className="small muted">{x.who}</span><Badge tone={TONE[x.kind]}>{x.kind}</Badge></div>
            <div>{x.what}</div>
            <div className="evs">{x.ev.map((e, k) => <EvidenceChip key={k} c={C} ev={e} />)}</div>
          </li>
        ))}
      </ol>
      <div className="vc-sec"><h3>客戶三個問題，可以怎麼回</h3></div>
      <table className="vc-tbl wrap" data-testid="a-answers">
        <thead><tr><th className="vc-lab">客戶問題</th><th>可以回覆</th><th>不可以</th><th className="vc-lab">來源</th></tr></thead>
        <tbody>
          <tr><td className="vc-lab">為何沒在 18:00 修好</td><td>承認原時程未達成並致歉；說明重試機制失效、需調整架構</td><td>否認曾承諾 18:00</td><td className="vc-src-cell"><EvidenceChip c={C} ev={evM('EC-08', '說明原時程未能達成')} /></td></tr>
          <tr><td className="vc-lab">何時完全恢復</td><td>修復時間尚未確定；暫時方案每 2 小時人工同步；12/3 10:00 前更新進度</td><td>把 12/3 10:00 說成修復時間；自訂修復日期</td><td className="vc-src-cell"><EvidenceChip c={C} ev={evF('EC-F03', '四、未確認事項')} /></td></tr>
          <tr><td className="vc-lab">補償</td><td>依合約補償條款提出審查，確認後另行回覆</td><td>先答應補償或提出金額</td><td className="vc-src-cell"><EvidenceChip c={C} ev={evF('EC-F02', '第 8 條 補償')} /></td></tr>
        </tbody>
      </table>
      <div className="vc-sec"><h3>受影響範圍</h3><small>事件紀錄試算表</small></div>
      <div className="kv"><span>受影響訂單</span><b>37 筆未同步至倉儲系統（訂單資料完整，非遺失）</b> <EvidenceChip c={C} ev={evA('EC-F01', 'B5')} /><EvidenceChip c={C} ev={evA('EC-F01', 'C5')} /></div>
      <div className="kv"><span>影響範圍</span><b>出貨延遲；未影響付款與訂單資料</b> <EvidenceChip c={C} ev={evA('EC-F01', 'C8')} /></div>
    </div>
  );
}

export function AAiPanel({ tab, scopeGroup, groupMails }: { tab: AiTab; scopeGroup: string | null; groupMails: Mail[] }) {
  const { A } = useStore();
  const sf = useScopeFilter();
  const act = useAActions();
  const { setCenter } = useNav();
  if (tab === '摘要') {
    if (scopeGroup) {
      return (
        <div data-testid="scope-group-summary">
          <h4>對話｜{scopeGroup}</h4>
          <ul className="mini-thread">{groupMails.map((m) => <li key={m.id}><EvidenceChip c={C} ev={evM(m.id)} /> <span className="small muted">{m.subject}</span><div>{m.body}</div></li>)}</ul>
        </div>
      );
    }
    return (
      <div data-testid="a-summary">
        <LiveSummary c={C} title="專案摘要｜承諾與進度" payload={summaryPayload(A, aFollow(A), { analyzed: '承諾比對' })} fallback={<p>12/1 雙 12 預熱活動開跑後，品悅生活電商的訂單未同步到倉儲系統。客服當天承諾 <b>18:00 前修復</b>，但研發確認無法達成、也無法給出新時間。主管已核准每 2 小時人工同步，並將於 <b>12/3 10:00 前更新進度</b>；修復日期與補償尚未確認。</p>} />
        <details className="kv-fold"><summary>承諾重點（5）</summary>
        <div className="kv"><span>原承諾</span><b>12/1 18:00 前修復 <Badge tone="bad">已無法達成</Badge></b> <EvidenceChip c={C} ev={evM('EC-02', '我們會在今日 18:00 前完成修復')} /></div>
        <div className="kv"><span>暫時方案</span><b>每 2 小時人工同步 <Badge tone="ok">已核准</Badge></b> <EvidenceChip c={C} ev={evF('EC-F03', '二、暫時方案（已核准）')} /></div>
        <div className="kv"><span>12/3 10:00</span><b>進度更新時間（不是修復時間）</b> <EvidenceChip c={C} ev={evF('EC-F03', '三、進度更新')} /></div>
        <div className="kv"><span>修復日期／補償</span><b><Badge tone="wait">待確認</Badge> 不可對外承諾</b> <EvidenceChip c={C} ev={evF('EC-F03', '四、未確認事項')} /></div>
        <div className="kv"><span>回覆狀態</span><b><Flash value={A.sent.length}>{A.sent.length ? <Badge tone="ok">已模擬寄出</Badge> : A.draft.created ? <Badge tone="wait">草稿未寄出</Badge> : <Badge tone="wait">尚未產生草稿</Badge>}</Flash></b></div>
        </details>
        <div className="row gap">
          <button className="btn primary" onClick={act.prepare} data-testid="prepare-meeting-ai">承諾比對 →</button>
          <button className="btn" onClick={act.createNotice} data-testid="draft-ai">產生回覆草稿 →</button>
        </div>
      </div>
    );
  }
  if (tab === '脈絡') {
    const line = TIMELINE.filter((l) => inScope(sf, l.ev));
    return (
      <div data-testid="a-context">
        <h4>承諾與進度時間軸</h4>
        {!line.length && <ScopeEmpty what="承諾或進度紀錄" />}
        <ol className="lineage">{line.map((l, i) => <li key={i}><span className="vtag">{l.kind}</span><b>{l.t}</b> {l.who}：{l.what}<div className="evs">{l.ev.map((e, k) => <EvidenceChip key={k} c={C} ev={e} />)}</div></li>)}</ol>
      </div>
    );
  }
  if (tab === '影響' || tab === '協作') {
    const rows = [
      { who: '客服／蔡佳蓉', s: '已無法達成', t: '12/1 對客戶承諾 18:00 前修復。', e: [evM('EC-02', '我們會在今日 18:00 前完成修復')] },
      { who: '研發／劉冠廷', s: '待確認', t: '需調整架構並完整測試；修復時間未定，勿承諾新時間。', e: [evM('EC-04', '請先不要對客戶承諾新的時間')] },
      { who: '維運／何俊宏', s: '已確認', t: '每 2 小時人工同步，延遲最多 2 小時。', e: [evM('EC-06', '由維運每 2 小時把未同步的訂單批次匯入倉儲系統')] },
      { who: '客服主管／鄭宇辰', s: '已確認', t: '核准暫時方案；12/3 10:00 前更新；修復時間與補償不可承諾。', e: [evM('EC-08', '修復完成時間尚未確定，補償尚待依合約審查，兩者都不可對外承諾')] },
    ];
    return (
      <div data-testid="a-impact">
        <h4>各方立場</h4>
        {rows.map((r) => <div key={r.who} className="collab"><div className="row between"><b>{r.who}</b><StatusBadge s={r.s} /></div><div className="small">{r.t}</div><div className="evs">{r.e.map((e, k) => <EvidenceChip key={k} c={C} ev={e} />)}</div></div>)}
        <button className="btn wide" onClick={() => (A.ready ? setCenter(C, { kind: 'brief' }) : act.prepare())}>開啟承諾比對</button>
      </div>
    );
  }
  if (tab === '草稿') return <DraftTab spec={A_SPEC} summary="致歉並說明原時程未達成；提供已核准的人工同步與 12/3 10:00 進度更新；修復日期與補償不承諾。" />;
  if (tab === '檢查') return <CheckPanel spec={A_SPEC} />;
  return <FollowTab spec={A_SPEC} follow={aFollow(A)} />;
}
