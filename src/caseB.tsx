// 企業人資管理系統客製開發：比對規格 v1.0／v2.0，回覆客戶本期功能、待確認的進度與需準備的資料。
import { PEOPLE } from './data';
import { useStore, type BState } from './store';
import type { AiTab, Evidence, FollowItem, Mail } from './types';
import { Badge, EvidenceChip, Flash, inScope, ScopeEmpty, StatusBadge, useNav, useScopeFilter } from './ui';
import { lit, type Fact } from './tools';
import { CheckPanel, DraftTab, evF, evM, FollowTab, LiveSummary, replySteps, summaryPayload, useReplyActions, type CaseSpec, type Rule } from './caseKit';

export const B_TABS: AiTab[] = ['摘要', '脈絡', '影響', '協作', '草稿', '檢查', '跟進', '重要', '搜尋'];
export const B_DRAFT_ID = 'HR-REPLY';
const C = 'B' as const;

// ---------------- 規格版本比對 ----------------
interface Cell { v: string; ev: Evidence; tone?: 'ok' | 'bad' | 'wait' }
interface Row { key: string; label: string; v1: Cell; v2: Cell; why?: Evidence[] }
export const B_ROWS: Row[] = [
  { key: 'master', label: '員工主檔', v1: { v: '本期', ev: evF('HR-F01', '2. 員工主檔') }, v2: { v: '本期', ev: evF('HR-F03', '2. 員工主檔') } },
  { key: 'leave', label: '請假管理', v1: { v: '本期', ev: evF('HR-F01', '3. 請假管理') }, v2: { v: '本期', ev: evF('HR-F03', '3. 請假管理') } },
  { key: 'approve', label: '請假審核流程', v1: { v: '單層：直屬主管核准即完成', ev: evF('HR-F01', '3. 請假管理'), tone: 'bad' }, v2: { v: '雙層：直屬主管 → 部門主管', ev: evF('HR-F03', '3. 請假管理'), tone: 'ok' }, why: [evM('HR-04', '直屬主管核准後，再由部門主管核准，才算完成請假'), evM('HR-07', '請假審核採雙層審核')] },
  { key: 'roster', label: '月班表', v1: { v: '不在本版範圍', ev: evF('HR-F01', '4. 不在本版範圍') }, v2: { v: '本期', ev: evF('HR-F03', '4. 排班'), tone: 'ok' }, why: [evM('HR-03', '月班表：每月排定員工班次'), evM('HR-07', '排班功能（月班表、班別管理）納入本期')] },
  { key: 'shift', label: '班別管理', v1: { v: '不在本版範圍', ev: evF('HR-F01', '4. 不在本版範圍') }, v2: { v: '本期', ev: evF('HR-F03', '4. 排班'), tone: 'ok' }, why: [evM('HR-03', '班別管理：設定早班、中班、夜班的時段與適用部門')] },
  { key: 'payroll', label: '薪資匯出', v1: { v: '不在本版範圍', ev: evF('HR-F01', '4. 不在本版範圍') }, v2: { v: '下一期（本期不交付）', ev: evF('HR-F03', '5. 下一期'), tone: 'wait' }, why: [evM('HR-05', '建議薪資匯出另行評估，先不要列入本期範圍'), evM('HR-07', '薪資匯出延至下一期，本期不做')] },
  { key: 'status', label: '文件狀態', v1: { v: '初版（已被取代）', ev: evF('HR-F01', '1. 專案範圍') }, v2: { v: '客戶確認版，取代 v1.0', ev: evF('HR-F03', '6. 版本說明'), tone: 'ok' }, why: [evM('HR-07', '請以此版為準')] },
];

// ---------------- 草稿與寄送前檢查 ----------------
export function bTemplate(): string {
  return [
    '陳主管您好：',
    '',
    '感謝您的來信。以下依 11/26 您確認的「人資系統需求規格 v2.0」回覆：',
    '',
    '一、本期交付功能',
    '1. 員工主檔：基本資料、到職日、部門與職稱異動歷程。',
    '2. 請假管理：線上申請與假別餘額查詢；審核採雙層審核（直屬主管核准後，再由部門主管核准）。',
    '3. 排班：月班表與班別管理（早、中、夜班）。',
    '薪資匯出依規格 v2.0 延至下一期，本期不交付。',
    '',
    '二、開發進度與測試時間',
    '目前進度與可開始測試的時間，待我們內部確認後再另行回覆您；在確認前先不提供預估日期。',
    '',
    '三、需要貴司準備的資料（依 11/19 需求訪談會議紀錄）',
    '1. 組織層級對照表：各部門直屬主管與部門主管的對應關係（雙層審核需依此表設定）。',
    '2. 現有員工名冊（Excel），含到職日與部門。',
    '3. 各廠區班別時段表。',
    '資料提供時間將與測試時程一併確認。',
    '',
    '如有任何問題，歡迎隨時與我聯繫。',
    '',
    '凌策軟體 專案經理',
    '林雅雯',
  ].join('\n');
}

const B_RULES: Rule[] = [
  {
    type: '條件衝突', title: '把薪資匯出列為本期交付', when: /薪資匯出/, hit: /薪資匯出/, unless: /下一期|不交付|延至|本期不|不在本期|另行評估|暫不/,
    detail: '客戶確認的規格 v2.0 已將薪資匯出延至下一期；研發也建議本期不列入。', fix: '改寫為「薪資匯出延至下一期，本期不交付」。',
    evidence: [evF('HR-F03', '5. 下一期'), evM('HR-07', '薪資匯出延至下一期，本期不做')],
  },
  {
    type: '條件衝突', title: '引用舊版單層審核', hit: /單層|直屬主管核准(後)?(即|就)(可)?完成/, unless: /取代|改為|不再|雙層/,
    detail: 'v1.0 的單層審核已被 v2.0 取代；目前規格為直屬主管核准後，再由部門主管核准。', fix: '改為雙層審核（直屬主管 → 部門主管）。',
    evidence: [evF('HR-F03', '3. 請假管理'), evM('HR-04', '直屬主管核准後，再由部門主管核准，才算完成請假')],
  },
  {
    type: '虛構資訊', title: '提供尚未確認的進度或日期', hit: /(\d{1,2}\s*\/\s*\d{1,2}|\d{1,2}\s*月\s*\d{1,2}\s*日|下週|本週|月底|月中|年底)[^。\n]*(測試|上線|交付|完成|驗收)|(測試|上線|交付|驗收)[^。\n]*(\d{1,2}\s*\/\s*\d{1,2}|\d{1,2}\s*月\s*\d{1,2}\s*日|下週|本週|月底)|(進度|完成度)[^。\n]*\d{1,3}\s*[%％]|已完成[^。\n]*(開發|功能|模組)/, unless: /待確認|另行|尚未|確認後/,
    detail: '目前所有信件與附件都沒有開發進度或測試日期；會議紀錄記載「資料提供時間與測試時程，待規格定版後由雙方另行確認」。', fix: '改為「待內部確認後另行回覆」，不要自行填入日期或百分比。',
    evidence: [evF('HR-F02', '五、待確認事項'), evM('HR-08', '目前進度到哪裡、大概什麼時候可以開始測試')],
  },
];

export const B_FACTS: Fact[] = [
  { label: '規格版本 v2.0（客戶 11/26 確認，取代 v1.0）', re: /v2\.0|11\/26/, ev: [evF('HR-F03', '6. 版本說明'), evM('HR-07', '請以此版為準')], show: '規格 v2.0' },
  { label: '雙層審核：直屬主管 → 部門主管', re: lit('雙層審核'), ev: [evF('HR-F03', '3. 請假管理')] },
  { label: '本期新增：月班表與班別管理', re: /月班表|班別管理/, ev: [evF('HR-F03', '4. 排班'), evM('HR-07', '排班功能（月班表、班別管理）納入本期')], show: '月班表、班別管理' },
  { label: '薪資匯出延至下一期', re: /薪資匯出/, ev: [evF('HR-F03', '5. 下一期')], show: '薪資匯出：下一期' },
  { label: '資料準備清單（會議紀錄第四節）', re: /組織層級對照表|員工名冊|班別時段表/, ev: [evF('HR-F02', '四、資料準備清單（客戶提供）')], show: '組織層級對照表等 3 項資料' },
  { label: '11/19 需求訪談會議', re: lit('11/19'), ev: [evF('HR-F02', '一、排班功能追加'), evM('HR-06', '感謝 11/19 撥空進行需求訪談')] },
  { label: '進度與測試時程：待雙方另行確認', re: /待我們內部確認後再另行回覆|一併確認/, ev: [evF('HR-F02', '五、待確認事項')], show: '進度／測試時程待確認' },
];

const SIM_MAIL = (): Mail => ({
  id: 'HR-09', case: 'B', date: '2026/12/03', time: '10:20', subject: 'RE: 專案開發進度詢問', from: `陳怡君（禾豐食品股份有限公司）<${PEOPLE.chen.mail}>`, to: `專案管理／林雅雯 <${PEOPLE.lin.mail}>`,
  fromDept: '客戶', fromName: '陳怡君',
  body: '林經理您好：\n\n收到，本期功能與規格 v2.0 一致，薪資匯出下一期再談沒有問題。\n\n資料準備清單上的三項資料，我們會在 12/9 前整理好提供；測試時間再麻煩您確認後告知，我好向主管報告。\n\n陳怡君',
  attachments: [], page: 0, locator: '模擬追加的客戶回信（演示流程中回放）', group: '客戶｜陳怡君', simulated: true,
});

export const B_SPEC: CaseSpec = {
  c: C, draftId: B_DRAFT_ID, from: '林雅雯', to: '陳怡君（禾豐食品）', subject: 'RE: 專案開發進度詢問', lang: 'ZH', what: '回覆草稿（給陳怡君）',
  template: bTemplate, rules: B_RULES, facts: B_FACTS,
  required: [{ k: '雙層審核', re: /雙層/ }, { k: '排班', re: /月班表|排班/ }, { k: '薪資匯出下一期', re: /薪資匯出[^。\n]*下一期/ }, { k: '進度待確認', re: /待[^。\n]*確認|另行回覆/ }, { k: '資料準備清單', re: /組織層級對照表/ }],
  analyze: {
    title: '規格版本比對', steps: ['依專案關聯 8 封信件與 3 份附件', '讀取規格 v1.0、v2.0（PDF）與會議紀錄（DOCX）', '辨識最終確認版本與已被取代的內容', '列出客戶提問中尚無來源的事項'],
    view: { kind: 'compare' }, tab: '影響', input: 'HR-08 客戶詢問本期功能、進度與需準備的資料', basis: ['HR-F01', 'HR-F02', 'HR-F03', 'HR-03', 'HR-04', 'HR-05', 'HR-07'],
    changes: ['最終規格：v2.0（客戶 11/26 確認，取代 v1.0）', '請假審核：單層 → 雙層', '本期新增月班表、班別管理；薪資匯出延至下一期', '進度與測試時間：沒有任何來源 → 待確認'],
    toast: ['版本比對完成：以 v2.0 為準', '審核流程改為雙層；薪資匯出不在本期；進度與測試時間尚無來源，需標示待確認。'],
  },
  draftRun: {
    steps: ['以規格 v2.0 列出本期交付功能', '標示薪資匯出延至下一期', '進度與測試時間沒有來源：標示待確認，不補造日期', '從會議紀錄附件帶出客戶需準備的資料'],
    input: 'HR-08 客戶詢問＋規格 v2.0（HR-F03）＋會議紀錄（HR-F02）', basis: ['HR-F03', 'HR-F02', 'HR-07'], changes: ['建立對外草稿（未寄出）', '進度與測試時間標示為待確認'],
  },
  checkBasis: ['HR-F03', 'HR-F02', 'HR-07', 'HR-05'],
  sendChanges: ['寫入寄件備份 1 封', '回覆客戶進度詢問：待回覆 → 已完成', '資料準備清單：已通知客戶，等待提供'],
  sim: {
    mail: SIM_MAIL, title: '回放客戶回信（模擬）', steps: ['新回信歸入人資系統專案', '辨識客戶確認事項：本期範圍與 v2.0 一致', '資料提供日期：客戶提出 12/9 前', '測試時間仍待我方確認'],
    changes: ['資料準備清單：等待客戶 → 部分確認（客戶預計 12/9 前提供）', '本期範圍：客戶再次確認與 v2.0 一致', '測試時程：維持待確認'],
    toast: ['客戶已回覆（模擬）', '客戶預計 12/9 前提供資料；測試時間仍待我方確認。'], button: '客戶回信：確認範圍並提出資料提供日期',
  },
  testIds: { editor: 'b-draft', text: 'b-draft-text', check: 'run-check', send: 'sim-send', panel: 'b-check', issue: 'issue' },
};

export const bFacts = () => B_FACTS;

export function bFollow(s: BState): FollowItem[] {
  const sent = s.sent.length > 0;
  return [
    { id: 'HR-REPLY', title: '回覆客戶進度詢問（本期功能、進度、需準備資料）', owner: '專案管理／林雅雯', due: '12/03（客戶主管下週開會前）', priority: 'P1', status: sent ? '已完成' : '待回覆', detail: sent ? '已依規格 v2.0 回覆，進度與測試時間標示待確認。' : '客戶 12/2 來信詢問三件事，主管下週開會前需要掌握狀況。', doneWhen: '依規格 v2.0 回覆，未確認事項明確標示', evidence: [evM('HR-08', '主管下週要開會，想先掌握狀況')], changed: sent },
    { id: 'HR-SCHED', title: '確認開發進度與可開始測試的時間', owner: '專案管理／林雅雯、研發／張家豪', due: '待確認', priority: 'P1', status: '待確認', detail: '信件與附件都沒有進度或測試日期；會議紀錄記載待規格定版後由雙方另行確認。', doneWhen: '內部確認時程並回覆客戶', evidence: [evF('HR-F02', '五、待確認事項')] },
    s.simReply
      ? { id: 'HR-DATA', title: '客戶提供資料準備清單（組織層級對照表等 3 項）', owner: '客戶／陳怡君', due: '12/9 前（客戶回信）', priority: 'P2', status: '部分確認', detail: '客戶回信表示 12/9 前提供（模擬追加 HR-09）；雙層審核設定需依組織層級對照表建立。', doneWhen: '收到三項資料並確認可用', evidence: [evM('HR-09', '我們會在 12/9 前整理好提供'), evF('HR-F02', '四、資料準備清單（客戶提供）')], changed: true }
      : { id: 'HR-DATA', title: '客戶提供資料準備清單（組織層級對照表等 3 項）', owner: '客戶／陳怡君', due: '待確認', priority: 'P2', status: sent ? '等待客戶' : '待確認', detail: '雙層審核設定需依組織層級對照表建立；另需員工名冊與各廠區班別時段表。', doneWhen: '收到三項資料並確認可用', evidence: [evF('HR-F02', '四、資料準備清單（客戶提供）'), evM('HR-06', '請參閱附件中的資料準備清單')] },
    { id: 'HR-PAY', title: '薪資匯出（下一期）：待客戶提供薪資系統格式', owner: '研發／張家豪', due: '下一期', priority: 'P3', status: '等待客戶', detail: '需對接客戶現有薪資系統格式，客戶尚未提供規範；本期不交付。', doneWhen: '取得格式規範並完成評估', evidence: [evM('HR-05', '對方尚未提供格式規範'), evF('HR-F03', '5. 下一期')] },
    { id: 'HR-V2', title: '需求規格 v2.0（客戶確認版）', owner: '專案管理／林雅雯', due: '—', priority: 'P3', status: '有效', detail: '取代 v1.0；本期含員工主檔、請假管理（雙層審核）、月班表與班別管理。', doneWhen: '後續變更另行更新版本', evidence: [evF('HR-F03', '6. 版本說明'), evM('HR-07', '請以此版為準')] },
  ];
}

export function bGuide(s: BState, centerId: string) {
  return [
    { label: '開啟客戶最新來信', done: s.ready || centerId === 'HR-08', hint: '陳怡君詢問本期功能、進度與需準備的資料；系統已把 8 封信件與 3 份附件歸到同一專案。' },
    { label: '規格版本比對', done: s.ready, hint: '比對規格 v1.0 與 v2.0，辨識最終確認版本與被取代的內容。' },
    { label: '追溯原始來源', done: s.seenSource, hint: '點比對表中的來源，開啟附件章節或原信並反白。' },
    ...replySteps(s, '模擬客戶回信'),
  ];
}

export function useBActions() {
  const a = useReplyActions(B_SPEC);
  return { compare: a.analyze, draft: a.draft, restore: a.restore, runCheck: a.runCheck, send: a.send, simSupplier: a.simReply };
}

// ---------------- 畫面 ----------------
function ValueLink({ cell }: { cell: Cell }) {
  const { openEvidence } = useNav();
  const ref = cell.ev.ref;
  const loc = ref.kind === 'att' ? `${ref.id}・${ref.field ?? ''}` : ref.id;
  return <button className={`vlink ${cell.tone ? 'vl-' + cell.tone : ''}`} title={`開啟來源 ${loc}`} onClick={() => openEvidence(C, ref)} data-testid={`ev-${loc}`}>{cell.v}</button>;
}

export function VersionCompare() {
  const { B, setB } = useStore();
  const act = useBActions();
  const diffRows = B_ROWS.filter((r) => r.v1.v !== r.v2.v);
  const sameRows = B_ROWS.filter((r) => r.v1.v === r.v2.v);
  const rows = B.diffOnly ? diffRows : B_ROWS;
  return (
    <div className="compare vc" data-testid="b-compare">
      <div className="eyebrow">規格版本比對｜{'人資管理系統 需求規格書'}</div>
      <h2 className="vc-title">本期到底要交付什麼？</h2>
      <div className="vc-verdict ok" data-testid="vc-verdict">
        <span className="vc-x ok" aria-hidden="true">✓</span>
        <div className="vc-v-t">以規格 v2.0 為準 <em>{diffRows.length - 1} 項與 v1.0 不同</em></div>
        <div className="vc-v-s">客戶 11/26 確認 v2.0 並取代 v1.0：<b>請假改為雙層審核</b>、<b>本期新增月班表與班別管理</b>、<b>薪資匯出延至下一期</b>。</div>
        <div className="vc-v-src">依據 <EvidenceChip c={C} ev={evM('HR-07', '請以此版為準')} /><EvidenceChip c={C} ev={evF('HR-F03', '6. 版本說明')} /></div>
        <div className="vc-v-act"><button className="vc-go" onClick={act.draft}>產生回覆草稿 →</button></div>
      </div>

      <div className="vc-sec"><h3>回覆前要注意</h3><small>點來源可開啟原始文件</small></div>
      <div className="vc-issues">
        <div className="vc-issue" data-testid="conflict-approve">
          <div className="vc-i-h"><span className="vc-n">1</span>不可引用舊版單層審核</div>
          <div className="vc-vs"><span className="vc-val bad"><i>v1.0</i>單層</span><span className="vc-op">→</span><span className="vc-val ok"><i>v2.0</i>雙層</span></div>
          <div className="vc-why">直屬主管核准後，再由部門主管核准才完成請假；設定需依客戶提供的組織層級對照表。</div>
          <div className="vc-src">來源 <EvidenceChip c={C} ev={evM('HR-04', '直屬主管核准後，再由部門主管核准，才算完成請假')} /><EvidenceChip c={C} ev={evF('HR-F02', '四、資料準備清單（客戶提供）')} /></div>
        </div>
        <div className="vc-issue" data-testid="conflict-schedule">
          <div className="vc-i-h"><span className="vc-n">2</span>進度與測試時間：沒有任何來源</div>
          <div className="vc-vs"><span className="vc-val wait"><i>狀態</i>待確認</span></div>
          <div className="vc-why">8 封信件與 3 份附件都沒有開發進度或測試日期；回覆時應標示待確認，不可自行補造。</div>
          <div className="vc-src">來源 <EvidenceChip c={C} ev={evF('HR-F02', '五、待確認事項')} /></div>
        </div>
      </div>

      <div className="vc-tbar">
        <h3>逐項比較</h3>
        <span className="vc-sp" />
        <label className={`vc-tog ${B.diffOnly ? 'on' : ''}`}><input type="checkbox" checked={B.diffOnly} onChange={(e) => setB((s) => ({ ...s, diffOnly: e.target.checked }))} data-testid="diff-only" />只看差異</label>
      </div>
      <div className="vc-wrap">
        <table className="vc-tbl wrap">
          <thead><tr><th className="vc-lab">項目</th>
            <th className="vc-cur"><div className="vc-vh"><b>v1.0</b><span>11/06 初版</span><Badge tone="neutral">已被取代</Badge></div></th>
            <th className="vc-cur vc-b"><div className="vc-vh"><b>v2.0</b><span>11/26 客戶確認</span><Badge tone="ok">現行版本</Badge></div></th>
            <th className="vc-lab">變更來源</th></tr></thead>
          <tbody>
            {rows.map((r) => {
              const differs = r.v1.v !== r.v2.v;
              return (
                <tr key={r.key} className={differs ? 'vc-diff' : 'vc-same'} data-testid={`vrow-${r.key}`}>
                  <td className="vc-lab">{r.label}{differs && <span className="vc-mark">差異</span>}</td>
                  <td className="vc-cur"><ValueLink cell={r.v1} /></td>
                  <td className="vc-cur vc-b"><ValueLink cell={r.v2} /></td>
                  <td className="vc-src-cell">{r.why?.map((e, k) => <EvidenceChip key={k} c={C} ev={e} />) ?? <span className="muted small">—</span>}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {B.diffOnly && sameRows.length > 0 && <button className="vc-fold" onClick={() => setB((s) => ({ ...s, diffOnly: false }))}><b>✓</b> 其餘 <b>{sameRows.length}</b> 項一致（{sameRows.map((r) => r.label).join('、')}）<span>展開 ▾</span></button>}
      <p className="small muted">點表格中的內容可開啟規格書對應章節。比對結果依附件與信件原文整理（示範預置分析流程）。</p>
    </div>
  );
}

export function BAiPanel({ tab, scopeGroup, groupMails }: { tab: AiTab; scopeGroup: string | null; groupMails: Mail[] }) {
  const { B } = useStore();
  const sf = useScopeFilter();
  const act = useBActions();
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
      <div data-testid="b-summary">
        <LiveSummary c={C} title="專案摘要｜跨信件整合" payload={summaryPayload(B, bFollow(B), { analyzed: '規格版本比對' })} fallback={<p>禾豐食品（約 320 人、桃園與台中兩廠區）委託開發人資系統。需求從員工主檔、請假管理開始，之後追加排班、調整審核流程；客戶 11/26 確認<b>規格 v2.0</b> 為最終版本。12/2 陳怡君詢問本期功能、進度與要準備的資料。</p>} />
        <details className="kv-fold"><summary>規格重點（6）</summary>
        <div className="kv"><span>現行規格</span><b>v2.0 <StatusBadge s="有效" /></b> <EvidenceChip c={C} ev={evF('HR-F03', '6. 版本說明')} /></div>
        <div className="kv"><span>本期功能</span><b>員工主檔、請假管理、月班表、班別管理</b> <EvidenceChip c={C} ev={evF('HR-F03', '1. 專案範圍（本期）')} /></div>
        <div className="kv"><span>請假審核</span><b>雙層（直屬主管 → 部門主管）</b> <EvidenceChip c={C} ev={evF('HR-F03', '3. 請假管理')} /></div>
        <div className="kv"><span>薪資匯出</span><b>下一期，本期不交付</b> <EvidenceChip c={C} ev={evF('HR-F03', '5. 下一期')} /></div>
        <div className="kv"><span>進度／測試時間</span><b><Badge tone="wait">待確認</Badge> 尚無任何來源</b></div>
        <div className="kv"><span>回覆狀態</span><b><Flash value={B.sent.length}>{B.sent.length ? <Badge tone="ok">已模擬寄出</Badge> : B.draft.created ? <Badge tone="wait">草稿未寄出</Badge> : <Badge tone="wait">尚未產生草稿</Badge>}</Flash></b></div>
        </details>
        <div className="row gap">
          <button className="btn primary" onClick={act.compare} data-testid="compare-ai">規格版本比對 →</button>
          <button className="btn" onClick={act.draft} data-testid="draft-ai">產生回覆草稿 →</button>
        </div>
      </div>
    );
  }
  if (tab === '脈絡') {
    const all = [
      { v: '需求', t: '11/02', d: '初始需求：員工主檔、請假管理', e: [evM('HR-01', '員工主檔：基本資料、到職日、部門與職稱異動紀錄')] },
      { v: 'v1.0', t: '11/06', d: '規格 v1.0：單層審核，排班與薪資不在範圍', e: [evM('HR-02', '審核採直屬主管單層核准'), evF('HR-F01', '3. 請假管理')] },
      { v: '追加', t: '11/12', d: '客戶追加月班表、班別管理', e: [evM('HR-03', '希望在本期追加排班功能')] },
      { v: '調整', t: '11/14', d: '請假改為雙層審核', e: [evM('HR-04', '直屬主管核准後，再由部門主管核准，才算完成請假')] },
      { v: '內部', t: '11/17', d: '研發：薪資匯出先不列入本期', e: [evM('HR-05', '建議薪資匯出另行評估，先不要列入本期範圍')] },
      { v: '會議', t: '11/20', d: '會議紀錄與資料準備清單', e: [evM('HR-06', '請參閱附件中的資料準備清單'), evF('HR-F02', '四、資料準備清單（客戶提供）')] },
      { v: 'v2.0', t: '11/26', d: '客戶確認規格 v2.0，取代 v1.0', e: [evM('HR-07', '請以此版為準'), evF('HR-F03', '6. 版本說明')] },
      { v: '提問', t: '12/02', d: '客戶詢問功能、進度與需準備的資料', e: [evM('HR-08', '本期會交付哪些功能')] },
    ];
    const line = all.filter((l) => inScope(sf, l.e));
    return (
      <div data-testid="b-context">
        <h4>需求演變｜依時間追溯原始信件</h4>
        {!line.length && <ScopeEmpty what="需求演變紀錄" />}
        <ol className="lineage">{line.map((l, i) => <li key={i}><span className="vtag">{l.v}</span><b>{l.t}</b> {l.d}<div className="evs">{l.e.map((e, k) => <EvidenceChip key={k} c={C} ev={e} />)}</div></li>)}</ol>
      </div>
    );
  }
  if (tab === '影響') {
    return (
      <div data-testid="b-impact">
        <h4>版本差異的影響</h4>
        <div className="collab"><b>請假審核：單層 → 雙層</b><div className="small">需客戶提供組織層級對照表，才能設定直屬主管與部門主管的對應。</div><div className="evs"><EvidenceChip c={C} ev={evF('HR-F03', '3. 請假管理')} /><EvidenceChip c={C} ev={evF('HR-F02', '四、資料準備清單（客戶提供）')} /></div></div>
        <div className="collab"><b>本期新增排班</b><div className="small">月班表與班別管理（早、中、夜班）；需各廠區班別時段表。</div><div className="evs"><EvidenceChip c={C} ev={evF('HR-F03', '4. 排班')} /></div></div>
        <div className="collab"><b>薪資匯出延至下一期</b><div className="small">客戶尚未提供薪資系統格式；回覆時不可列為本期交付。</div><div className="evs"><EvidenceChip c={C} ev={evF('HR-F03', '5. 下一期')} /><EvidenceChip c={C} ev={evM('HR-05', '對方尚未提供格式規範')} /></div></div>
        <button className="btn wide" onClick={() => (B.ready ? setCenter(C, { kind: 'compare' }) : act.compare())}>開啟規格版本比對</button>
      </div>
    );
  }
  if (tab === '協作') {
    const rows = [
      { who: '業務／王柏翔', s: '已確認', t: '初始範圍與報價依 v1.0；之後由林雅雯擔任窗口。', e: [evM('HR-02', '本案之後由專案經理林雅雯擔任主要窗口')] },
      { who: '研發／張家豪', s: '已確認', t: '排班與雙層審核本期可做；薪資匯出另行評估。', e: [evM('HR-05', '排班與雙層審核本期可以做')] },
      { who: '專案管理／林雅雯', s: '待確認', t: '開發進度與測試時程尚未對外提供。', e: [evF('HR-F02', '五、待確認事項')] },
      { who: '客戶／陳怡君', s: '已確認', t: '確認規格 v2.0；需提供資料準備清單上的三項資料。', e: [evM('HR-07', '請以此版為準')] },
    ];
    return (<div><h4>各方立場</h4>{rows.map((r) => <div key={r.who} className="collab"><div className="row between"><b>{r.who}</b><StatusBadge s={r.s} /></div><div className="small">{r.t}</div><div className="evs">{r.e.map((e, k) => <EvidenceChip key={k} c={C} ev={e} />)}</div></div>)}</div>);
  }
  if (tab === '草稿') return <DraftTab spec={B_SPEC} summary="依規格 v2.0 回覆本期功能；進度與測試時間標示待確認；列出會議紀錄中的資料準備清單。" />;
  if (tab === '檢查') return <CheckPanel spec={B_SPEC} />;
  return <FollowTab spec={B_SPEC} follow={bFollow(B)} />;
}
