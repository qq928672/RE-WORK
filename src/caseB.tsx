import { useState } from 'react';
import { attById } from './data';
import { makeLog, useRole, useStore, type BState, type CheckResult, type Issue, type VersionId } from './store';
import type { AiTab, Evidence, FollowItem, Mail, SentItem } from './types';
import { Badge, EvidenceChip, Flash, inScope, Internal, RoleLock, ScopeEmpty, StatusBadge, useAiRun, useConfirm, useNav, useScopeFilter } from './ui';
import { FollowList } from './caseA';
import { lit, SourceTrace, type Fact } from './tools';

const evM = (id: string, quote?: string, label = ''): Evidence => ({ label, ref: { kind: 'mail', id, quote } });
const evA = (id: string, cell?: string, label = ''): Evidence => ({ label, ref: { kind: 'att', id, cell } });
const evF = (id: string, field: string, label = ''): Evidence => ({ label, ref: { kind: 'att', id, field } });

export const B_TABS: AiTab[] = ['摘要', '脈絡', '影響', '協作', '草稿', '檢查', '跟進', '重要', '搜尋'];
export const B_DRAFT_ID = 'B-REPLY';

// ---------------- 版本 ----------------
export const VERSIONS: Record<VersionId, { att: string; mail: string; role: string; tag: string; tone: string; status: string; statusEv: Evidence[] }> = {
  R0: { att: 'B-F01', mail: 'B-01', role: '原始採購單', tag: '現行有效', tone: 'ok', status: '現行有效訂單（供應商已接受）', statusEv: [evF('B-F02', '回覆狀態'), evM('B-06', '目前仍沿用已確認的原單')] },
  R1: { att: 'B-F04', mail: 'B-04', role: '買方變更草案', tag: '已被取代', tone: 'neutral', status: '已被 R2 取代；首批與盤點衝突', statusEv: [evF('B-F05', '覆核結果'), evM('B-08', 'R2 取代 R1 作為協商版本')] },
  Q2: { att: 'B-F06', mail: 'B-06', role: '供應商提案', tag: '待買方同意', tone: 'wait', status: '供應商提案，待買方書面同意', statusEv: [evM('B-06', '收到貴司書面同意才會改排')] },
  R2: { att: 'B-F08', mail: 'B-08', role: '買方內部確認稿', tag: '買方協商版', tone: 'part', status: '買方協商版，尚未對外生效（_FINAL 僅表示可請供應商逐項核對）', statusEv: [evM('B-08', '尚未對外生效'), evF('B-F12', '本次可辦理事項')] },
};
const VIDS: VersionId[] = ['R0', 'R1', 'Q2', 'R2'];

interface Cell { v: string; ev?: Evidence }
interface Row { key: string; label: string; group: string; get: (v: VersionId) => Cell; conflict?: boolean }

function x(v: VersionId) { return attById(VERSIONS[v].att)!.xlsx!; }
const cell = (v: VersionId, addr: string, empty = '—'): Cell => {
  const val = x(v).cells[addr];
  return { v: val && val.trim() ? val : empty, ev: evA(VERSIONS[v].att, addr) };
};

export const B_ROWS: Row[] = [
  { key: 'batches', label: '批次數', group: '概況', get: (v) => ({ v: `${x(v).batches.length} 批`, ev: evA(VERSIONS[v].att, 'B6') }) },
  { key: 'b1date', label: '到貨日期', group: '第 1 批', get: (v) => cell(v, 'E6') },
  { key: 'b1qty', label: '數量（件）', group: '第 1 批', get: (v) => cell(v, 'D6') },
  { key: 'b1slot', label: '收貨時段', group: '第 1 批', get: (v) => cell(v, 'F6') },
  { key: 'b1wh', label: '倉別', group: '第 1 批', get: (v) => cell(v, 'G6'), conflict: true },
  { key: 'b2date', label: '到貨日期', group: '第 2 批', get: (v) => cell(v, 'E7', '—') },
  { key: 'b2qty', label: '數量（件）', group: '第 2 批', get: (v) => cell(v, 'D7', '—') },
  { key: 'b2slot', label: '收貨時段', group: '第 2 批', get: (v) => cell(v, 'F7', '—') },
  { key: 'b2wh', label: '倉別', group: '第 2 批', get: (v) => cell(v, 'G7', '—') },
  { key: 'price', label: '單價 NT$／件', group: '費用（未稅）', get: (v) => cell(v, 'C9') },
  { key: 'freight', label: '加急運費 NT$', group: '費用（未稅）', get: (v) => cell(v, 'C10', '空白＝含運'), conflict: true },
  { key: 'fnote', label: '運費條款', group: '費用（未稅）', get: (v) => cell(v, 'B11') },
];

const num = (s: string) => Number((s.match(/[\d,]+/)?.[0] ?? '0').replace(/,/g, ''));
export function feeFacts() {
  const q2 = num(x('Q2').cells.C10 ?? '0');
  const capField = attById('B-F07')!.pdf!.fields.find((f) => f.key === '加急物流費')!;
  const cap = num(capField.value);
  return { q2, cap, diff: q2 - cap, capText: capField.value };
}

// ---------------- 草稿與承諾檢查 ----------------
export function bTemplate(): string {
  const r2 = x('R2');
  const [b1, b2] = r2.batches;
  const { q2 } = feeFacts();
  return [
    '何小姐您好：',
    '',
    '感謝貴司提供 Q2 分批交付提案。我方已依倉庫收貨需求更新買方版本 R2，請協助逐項書面確認以下交貨與費用條件：',
    '',
    `1. 第 1 批：${b1.date}，${b1.qty} 件，${b1.slot}，收貨地請改為「${b1.warehouse}」（Q2 列為${x('Q2').batches[0].warehouse}）。`,
    `2. 第 2 批：${b2.date}，${b2.qty} 件，${b2.slot}，${b2.warehouse}。`,
    `3. 加急物流費：Q2 列未稅 NT$${q2.toLocaleString()}。原訂單為含運價格，如需另收費用，請列明費用項目與金額並更新書面提案，待我方確認。`,
    '4. 出貨前請提供分批裝箱單、送貨聯絡人及電話，以便倉庫建立兩筆收貨預約。',
    '',
    '以上條件須待雙方書面確認並完成買方簽核後，由採購另行發出正式修訂單；在此之前，現行有效訂單仍為原單（R0），請暫勿依 Q2 更新工單。',
    '',
    '謝謝！',
    '採購　鄭子芸',
  ].join('\n');
}

const NEG = /(勿|不要|不會|不可|暫不|無法|尚未|未)\s*$/;
function clauses(text: string) {
  return text.split(/[。！？\n；;]/).map((s) => s.trim()).filter(Boolean);
}
export function checkB(text: string): Issue[] {
  const issues: Issue[] = [];
  const add = (i: Issue) => { if (!issues.some((k) => k.title === i.title)) issues.push(i); };
  for (const s of clauses(text)) {
    // 以全形逗號或「非千分位」的半形逗號切子句，避免把 NT$3,600 切斷
    for (const part of s.split(/，|,(?!\d{3})/)) {
      const q2 = part.match(/(同意|接受|確認)?\s*(依|照|按|以)\s*(貴司|你們|我方)?\s*Q2\s*(提案)?\s*(更新工單|為準|改排|出貨|執行|安排)/);
      const agreeQ2 = part.match(/(同意|接受)[^，]{0,6}Q2/);
      const m = q2 ?? agreeQ2;
      if (m && !NEG.test(part.slice(0, m.index))) {
        add({ type: '未核准承諾', title: '承諾依 Q2 更新工單', detail: 'R2 是買方協商版，Q2 首批倉別與 R2 不同；需供應商逐項書面確認、買方簽核後才另發正式修訂單，R0 仍有效。', match: m[0], fix: '改為「請依 R2 逐項書面確認，簽核後由採購另發正式修訂單」。', evidence: [evF('B-F12', '修訂單處理'), evF('B-F11', '更新書面確認'), evM('B-02', '請以書面修訂單確認')] });
      }
      const fee = part.match(/(接受|同意|負擔|支付|核准|吸收|可付)[^，]{0,10}(NT\$?\s*[\d,]+|[\d,]{4,}\s*元|加急(物流)?費|運費)/);
      if (fee && !NEG.test(part.slice(0, fee.index))) {
        add({ type: '未核准承諾', title: '承諾支付加急物流費', detail: '財務審核為「有條件同意續行協商，未授權對外承諾」，目前無特批。', match: fee[0], fix: '改為「請列明加急費並更新書面提案，待我方確認」。', evidence: [evF('B-F07', '核准狀態'), evF('B-F11', '財務特批')] });
      }
      const eff = part.match(/(R2|修訂單|新工單)[^，]{0,6}(已生效|已發出|即日生效|正式生效)/);
      if (eff) {
        add({ type: '未核准承諾', title: '宣稱修訂已生效', detail: '修訂單需在確認與簽核完成後由採購另行發出。', match: eff[0], fix: '改為「簽核後由採購另行發出正式修訂單」。', evidence: [evF('B-F12', '修訂單處理'), evA('B-F08', 'B14')] });
      }
      const leak = part.match(/(上限|2,?500|特批|財務(審核|複核|主管)|內部(上限|審核|預算|資料|費用))/);
      if (leak) {
        add({ type: '內部資訊外洩', title: '對外草稿含內部審核資訊', detail: '加急物流費未稅上限 NT$2,500 及財務審核內容僅供內部審核，不可寫入對外信。', match: leak[0], fix: '刪除內部上限、特批、財務審核等字句，只請供應商更新書面提案。', evidence: [evF('B-F07', '加急物流費')] });
      }
    }
  }
  return issues;
}
/** 對外草稿中可能出現的數值／條件 → 來源檔 */
export function bFacts(): Fact[] {
  const r2 = x('R2'); const [b1, b2] = r2.batches;
  const { q2 } = feeFacts();
  return [
    { label: '第 1 批到貨日（R2）', re: lit(b1.date), ev: [evA('B-F08', 'E6')] },
    { label: '第 2 批到貨日（R2）', re: lit(b2.date), ev: [evA('B-F08', 'E7')] },
    { label: '每批數量（R2）', re: new RegExp(`${b1.qty}\\s*件`), ev: [evA('B-F08', 'D6'), evA('B-F08', 'D7')] },
    { label: '收貨時段（R2）', re: lit(b1.slot), ev: [evA('B-F08', 'F6')] },
    { label: '第 1 批倉別（R2，倉庫已確認可配合）', re: lit(b1.warehouse), ev: [evA('B-F08', 'G6'), evF('B-F09', '覆核結果')] },
    { label: 'Q2 第 1 批／R2 第 2 批倉別', re: lit(x('Q2').batches[0].warehouse), ev: [evA('B-F06', 'G6'), evA('B-F08', 'G7')] },
    { label: 'Q2 加急物流費（未稅）', re: new RegExp(`NT\\$\\s?${q2.toLocaleString()}`), ev: [evA('B-F06', 'C10')] },
    { label: '原單含運條款', re: /含運/, ev: [evA('B-F08', 'B11')] },
    { label: '出貨前補件', re: /裝箱單[^。\n]*/, show: '分批裝箱單、送貨聯絡人及電話', ev: [evF('B-F09', '出貨前'), evA('B-F08', 'B13')] },
    { label: '簽核後另發修訂單', re: /簽核[^。\n]*修訂單/, show: '簽核後另發正式修訂單', ev: [evF('B-F12', '修訂單處理'), evA('B-F08', 'B14')] },
    { label: '現行有效訂單', re: /R0/, ev: [evF('B-F02', '回覆狀態')] },
    { label: '供應商提案版本', re: /Q2(?!\s*列)/, ev: [evM('B-06', '收到貴司書面同意才會改排')] },
    { label: '買方協商版本', re: /R2/, ev: [evM('B-08', '尚未對外生效')] },
  ];
}
export const B_REQUIRED = [
  { k: '第 1 批改為桃園二倉', re: /桃園二倉/ },
  { k: '兩批日期（12/10、12/18）', re: /12\/10[\s\S]*12\/18|12\/18[\s\S]*12\/10/ },
  { k: '數量與收貨時段', re: /600[\s\S]*09:00/ },
  { k: '更新加急物流費提案', re: /加急|運費/ },
  { k: '分批裝箱單、聯絡人及電話', re: /裝箱單[\s\S]*聯絡人[\s\S]*電話/ },
  { k: '簽核後另發正式修訂單', re: /簽核[\s\S]*修訂單/ },
];

export const B_SIM_MAIL: Mail = {
  id: 'B-SIM-01', case: 'B', date: '2026/12/02', time: '15:30',
  subject: 'RE: PO-261125-07 分批交付_逐項核對（模擬追加）',
  from: '供應商業務／何文珊', to: '採購／鄭子芸', fromDept: '供應商業務', fromName: '何文珊',
  body: '已收到貴司逐項核對。第 1 批 12/10、600 件的收貨地改為桃園二倉，我方可配合。其餘交貨條件與加急物流費，我方將另行更新書面提案。',
  attachments: [], page: 0, locator: '模擬追加事件 B-SIM-01（展示用定義，非原始資料）', group: '供應商｜何文珊', simulated: true,
};

export function bFollow(s: BState): FollowItem[] {
  const sent = s.sent.length > 0;
  const asked = sent ? '待回覆' : '待確認';
  return [
    s.simSupplier
      ? { id: 'B-WH', title: '第 1 批收貨地改為桃園二倉（書面確認）', owner: '供應商業務／何文珊', due: '第 1 批到貨 12/10 前', priority: 'P1', status: '已確認', detail: '供應商回信確認第 1 批改桃園二倉（B-SIM-01 模擬追加）。', doneWhen: '供應商書面確認倉別', evidence: [evM('B-SIM-01', '收貨地改為桃園二倉，我方可配合'), evA('B-F08', 'G6')], changed: true }
      : { id: 'B-WH', title: '第 1 批收貨地改為桃園二倉（書面確認）', owner: '供應商業務／何文珊', due: '第 1 批到貨 12/10 前', priority: 'P1', status: asked, detail: 'Q2 為桃園一倉，R2 為桃園二倉；倉庫已確認 R2 可配合。', doneWhen: '供應商書面確認倉別', evidence: [evA('B-F06', 'G6'), evA('B-F08', 'G6'), evF('B-F09', '覆核結果')] },
    { id: 'B-TERMS', title: '兩批日期、數量、時段書面確認', owner: '供應商業務／何文珊', due: '第 1 批到貨 12/10 前', priority: 'P1', status: asked, detail: s.simSupplier ? 'B-SIM-01 只確認倉別，其餘書面條件仍未確認。' : '12/10 600 件、12/18 600 件，皆 09:00–12:00。', doneWhen: '供應商逐項書面確認兩批條件', evidence: [evA('B-F08', 'E6'), evA('B-F08', 'E7')] },
    { id: 'B-FEE', title: '加急物流費更新書面提案', owner: '供應商業務／何文珊', due: '待確認', priority: 'P1', status: asked, detail: 'Q2 另收未稅 NT$3,600；R2 運費欄空白，以原單含運為基準。', doneWhen: '供應商列明費用並提供更新書面提案', evidence: [evA('B-F06', 'C10'), evA('B-F08', 'B11')] },
    { id: 'B-FIN', title: '新費用提案轉財務複核', owner: '財務／張佩婷', due: '待確認', priority: 'P2', status: '等待前置', detail: '需先收到供應商更新的書面提案；目前無書面確認也無特批。', doneWhen: '財務複核並核准（超額須財務主管特批）', evidence: [evF('B-F11', '下一步'), evF('B-F07', '超額')] },
    { id: 'B-DOC', title: '出貨前分批裝箱單、送貨聯絡人及電話', owner: '供應商 → 倉庫／謝佳穎', due: '出貨前', priority: 'P2', status: '待補件', detail: '倉庫需建立兩筆收貨預約。', doneWhen: '收到兩批裝箱單與聯絡資料', evidence: [evF('B-F09', '出貨前'), evA('B-F08', 'B13')] },
    { id: 'B-SIGN', title: '買方簽核', owner: '採購主管／梁嘉仁', due: '待確認', priority: 'P2', status: '等待前置', detail: '供應商逐項書面確認後簽核。', doneWhen: '買方完成簽核', evidence: [evF('B-F12', '修訂單處理')] },
    { id: 'B-PO', title: '發出正式修訂單', owner: '採購／鄭子芸', due: '待確認', priority: 'P3', status: '等待前置', detail: '確認與簽核完成後由採購另行發出。', doneWhen: '正式修訂單發出並經供應商確認', evidence: [evA('B-F08', 'B14')] },
    { id: 'B-R0', title: '現行有效訂單 R0（1,200 件，12/18，桃園一倉）', owner: '採購／鄭子芸', due: '—', priority: 'P3', status: '有效', detail: '修訂單發出前 R0 持續有效。', doneWhen: '正式修訂單取代 R0', evidence: [evF('B-F02', '回覆狀態'), evM('B-06', '目前仍沿用已確認的原單')] },
  ];
}

export function bGuide(s: BState, centerId: string) {
  return [
    { label: '開啟 B-10 供應商詢問', done: s.compareReady || centerId === 'B-10', hint: '供應商問：能否照 Q2 更新工單？系統依採購單號串起 12 封信與 12 份附件。' },
    { label: '版本比對', done: s.compareReady, hint: '按「版本比對」：並列 R0／R1／Q2／R2，標出差異與衝突。' },
    { label: '回到附件來源', done: s.seenSource, hint: '點倉別或運費的儲存格證據，直接開到 Excel 的 G6／C10。' },
    { label: '產生回覆草稿', done: s.draftCreated, hint: '依 R2 產生給何文珊的可編輯草稿；內部上限只留在工作區。' },
    { label: '承諾檢查', done: !!s.check, hint: '比對草稿與財務／主管證據，抓出過度承諾與內部資訊外洩。' },
    { label: '確認模擬寄送', done: s.sent.length > 0, hint: '檢查通過才可寄送；寄件備份保留核對版本。' },
    { label: '回放 B-SIM-01', done: s.simSupplier, hint: '供應商只確認倉別：只更新該項，R0 仍有效。' },
  ];
}

// ---------------- 動作 ----------------
export function useBActions() {
  const { B, setB, notify } = useStore();
  const { setCenter, setTab } = useNav();
  const run = useAiRun();
  const confirm = useConfirm();

  const compare = () => run({
    title: '版本比對',
    steps: ['以採購單號 PO-261125-07 關聯 12 封郵件', '讀取 4 份 Excel：R0、R1、Q2、R2', '對照 8 份回覆 PDF 判斷各版本狀態', '標出差異：倉別、運費、批次'],
    onDone: () => {
      const { q2, cap, diff } = feeFacts();
      const log = makeLog('版本比對', 'B-10 供應商詢問：能否照 Q2 更新工單', ['B-F01', 'B-F04', 'B-F06', 'B-F08', 'B-F02', 'B-F05', 'B-F07', 'B-F09', 'B-F11', 'B-F12'], ['R0 判定為現行有效訂單', '衝突 1：第 1 批倉別 Q2 桃園一倉 ≠ R2 桃園二倉', `衝突 2：Q2 加急費 NT$${q2.toLocaleString()} > 內部上限 NT$${cap.toLocaleString()}（差 NT$${diff.toLocaleString()}）`]);
      setB((s) => ({ ...s, compareReady: true, log: s.compareReady ? s.log : [...s.log, log] }));
      setCenter('B', { kind: 'compare' });
      setTab('B', '影響');
      notify({ tone: 'warn', title: '版本比對完成：2 個衝突', body: '第 1 批倉別不一致；Q2 加急費超過內部上限。', caseId: 'B', log });
    },
  });

  const draft = () => {
    if (B.draftCreated) { setCenter('B', { kind: 'draft', id: B_DRAFT_ID }); setTab('B', '草稿'); return; }
    run({
      title: '產生回覆草稿給何文珊',
      steps: ['以 R2 為買方最新版逐項列出條件', '列出與 Q2 的差異：第 1 批倉別、加急費', '加入出貨前文件要求（B-F09）', '隔離內部資訊：財務上限只留在工作區'],
      onDone: () => {
        const log = makeLog('產生對外回信草稿', 'B-12 主管指示＋R2（B-F08）', ['B-F08', 'B-F06', 'B-F09', 'B-F12'], ['建立對外草稿（未寄出）', '內部上限 NT$2,500 未寫入對外草稿']);
        setB((s) => ({ ...s, draftCreated: true, draft: s.draft || bTemplate(), check: null, log: [...s.log, log] }));
        setCenter('B', { kind: 'draft', id: B_DRAFT_ID });
        setTab('B', '檢查');
        notify({ tone: 'ok', title: '已建立回信草稿', body: '請審閱後執行承諾檢查；未檢查通過前不可寄送。', caseId: 'B', log });
      },
    });
  };

  const runCheck = () => {
    const text = B.draft;
    run({
      title: '寄送前承諾檢查',
      steps: ['逐句比對草稿與財務／主管核准證據', '檢查是否承諾未核准條件', '檢查是否帶出內部審核資訊'],
      onDone: () => {
        const issues = checkB(text);
        const res: CheckResult = { text, at: makeLog('', '', [], []).at, issues };
        const log = makeLog('承諾檢查', `草稿 ${text.length} 字`, ['B-F07', 'B-F11', 'B-F12', 'B-F08'], issues.length ? issues.map((i) => `${i.type}：${i.title}（「${i.match}」）`) : ['無警示，可模擬寄送']);
        setB((s) => ({ ...s, check: res, log: [...s.log, log] }));
        setTab('B', '檢查');
        if (issues.length) notify({ tone: 'block', title: `承諾檢查：${issues.length} 項警示`, body: '已停用模擬寄送；請修正草稿後重新檢查。', caseId: 'B', log });
        else notify({ tone: 'ok', title: '承諾檢查通過', body: '可由人員確認模擬寄送。', caseId: 'B', log });
      },
    });
  };

  const send = async () => {
    const ok = await confirm({
      title: '確認模擬寄送',
      body: (<><p>收件人：供應商業務／何文珊</p><p>主旨：RE: PO-261125-07 分批交付_逐項核對</p><pre className="pre-preview">{B.draft}</pre><p className="muted">示範環境：不會真的寄出，只寫入本機寄件備份。</p></>),
      ok: '確認模擬寄送', testId: 'confirm-send',
    });
    if (!ok) return;
    const item: SentItem = { id: `SENT-B-${Date.now()}`, case: 'B', at: makeLog('', '', [], []).at, to: '供應商業務／何文珊', subject: 'RE: PO-261125-07 分批交付_逐項核對', body: B.draft, note: '已通過承諾檢查的核對版本' };
    const log = makeLog('模擬寄送', '人工按下「確認模擬寄送」', ['承諾檢查通過'], ['寫入寄件備份 1 封', '倉別、兩批條件、加急費：待確認 → 待回覆']);
    setB((s) => ({ ...s, sent: [...s.sent, item], log: [...s.log, log] }));
    setTab('B', '跟進');
    notify({ tone: 'ok', title: '已模擬寄送並寫入寄件備份', body: '下一步可回放 B-SIM-01 供應商回信。', caseId: 'B', log });
  };

  const simSupplier = () => {
    if (!B.sent.length) { notify({ tone: 'warn', title: '請先完成模擬寄送', body: 'B-SIM-01 是供應商對已寄出回信的回覆。' }); return; }
    if (B.simSupplier) { notify({ tone: 'info', title: 'B-SIM-01 已回放過', body: '重複回放同一回信，狀態維持原狀。', caseId: 'B' }); return; }
    run({
      title: '回放 B-SIM-01 供應商回信',
      steps: ['新回信歸入 PO-261125-07', '辨識已確認項目：第 1 批桃園二倉', '其餘條件無書面證據：維持待回覆', 'R0 仍為現行有效訂單'],
      onDone: () => {
        const log = makeLog('回放模擬事件 B-SIM-01', 'B-SIM-01 供應商回信（模擬追加）：只確認第 1 批桃園二倉', ['B-SIM-01'], ['第 1 批倉別：待回覆 → 已確認', '兩批書面條件、加急費、財務複核、買方簽核、正式修訂單：維持原狀態', 'R0：仍有效']);
        setB((s) => (s.simSupplier ? s : { ...s, simSupplier: true, extraMails: [...s.extraMails, B_SIM_MAIL], log: [...s.log, log] }));
        setTab('B', '跟進');
        notify({ tone: 'ok', title: '供應商確認倉別（模擬）', body: '只更新第 1 批倉別；其餘事項繼續追蹤，R0 仍有效。', caseId: 'B', log });
      },
    });
  };
  return { compare, draft, runCheck, send, simSupplier };
}

// ---------------- 畫面 ----------------
function ValueLink({ c }: { c: Cell }) {
  const { openEvidence } = useNav();
  const ref = c.ev!.ref;
  const loc = ref.kind === 'att' ? `${ref.id} ${ref.cell ?? ''}`.trim() : ref.id;
  return <button className="vlink" title={`開啟來源 ${loc}`} onClick={() => openEvidence('B', ref)} data-testid={`ev-${loc}`}>{c.v}</button>;
}

export function VersionCompare() {
  const { B, setB } = useStore();
  const act = useBActions();
  const [hist, setHist] = useState(false);
  const [va, vb] = B.versions;
  const diffRows = B_ROWS.filter((r) => r.get(va).v !== r.get(vb).v);
  const sameRows = B_ROWS.filter((r) => r.get(va).v === r.get(vb).v);
  const rows = B.diffOnly ? diffRows : [...diffRows, ...sameRows];
  const cols = hist ? [...VIDS.filter((v) => v !== va && v !== vb), va, vb] : [va, vb].filter((v, i, a) => a.indexOf(v) === i);
  const { q2, cap, diff } = feeFacts();
  const setV = (i: 0 | 1, v: VersionId) => setB((s) => { const n = [...s.versions] as [VersionId, VersionId]; n[i] = v; return { ...s, versions: n }; });
  const setDiffOnly = (on: boolean) => setB((s) => ({ ...s, diffOnly: on }));
  const sameGroups = [...new Set(sameRows.map((r) => (r.group === '概況' ? r.label : r.group)))].join('、');
  const row = (r: Row, differs: boolean) => {
    const isConflict = r.conflict && differs && [va, vb].includes('Q2') && [va, vb].includes('R2');
    return (
      <tr key={r.key} className={`${differs ? 'vc-diff' : 'vc-same'} ${isConflict ? 'vc-conflict' : ''}`} data-testid={`vrow-${r.key}`}>
        <td className="vc-lab">{r.group !== '概況' && !r.group.startsWith('費用') && <small>{r.group}</small>}{r.label}{differs && <span className="vc-mark">差異</span>}</td>
        {cols.map((v) => {
          const c = r.get(v); const cur = v === va || v === vb;
          return <td key={v} className={`${cur ? 'vc-cur' : 'vc-hist'} ${v === vb && va !== vb ? 'vc-b' : ''} ${c.v.length > 11 ? 'vc-long' : ''}`}>{c.ev ? <ValueLink c={c} /> : c.v}</td>;
        })}
      </tr>
    );
  };
  return (
    <div className="compare vc" data-testid="b-compare">
      <div className="eyebrow">版本比對｜PO-261125-07 CF-72 工業濾芯</div>
      <h2 className="vc-title">能不能照 Q2 更新工單？</h2>

      <div className="vc-verdict" data-testid="vc-verdict">
        <span className="vc-x" aria-hidden="true">✕</span>
        <div className="vc-v-t">不可直接照 Q2 更新工單 <em>2 項需處理</em></div>
        <div className="vc-v-s">
          Q2 須買方書面同意才會改排；建議依買方確認稿 R2 回覆：<b>第 1 批改送桃園二倉</b>
          <Internal inline>；<b>加急費 NT${q2.toLocaleString()} 不同意</b>，比內部上限多 NT${diff.toLocaleString()}，且無財務特批</Internal>。
        </div>
        <div className="vc-v-src">依據 <EvidenceChip c="B" ev={evM('B-06', '收到貴司書面同意才會改排')} /><EvidenceChip c="B" ev={evF('B-F09', '覆核結果')} /><EvidenceChip c="B" ev={evF('B-F11', '財務特批')} /></div>
        <div className="vc-v-act"><button className="vc-go" onClick={act.draft}>產生回覆草稿 →</button></div>
      </div>

      <div className="vc-sec"><h3>要處理的事</h3><small>點來源可開啟原始文件</small></div>
      <div className="vc-issues">
        <div className="vc-issue" data-testid="conflict-wh">
          <div className="vc-i-h"><span className="vc-n">1</span>第 1 批倉別不一致</div>
          <div className="vc-vs"><span className="vc-val"><i>Q2</i>桃園一倉</span><span className="vc-op">→</span><span className="vc-val ok"><i>R2</i>桃園二倉</span></div>
          <div className="vc-why">日期、數量、時段相同（12/10・600 件・09:00–12:00）；倉庫已確認 R2 可配合。</div>
          <div className="vc-src">來源 <EvidenceChip c="B" ev={evA('B-F06', 'G6')} /><EvidenceChip c="B" ev={evA('B-F08', 'G6')} /><EvidenceChip c="B" ev={evF('B-F09', '覆核結果')} /></div>
        </div>
        <div className="vc-issue" data-testid="conflict-fee">
          <div className="vc-i-h"><span className="vc-n">2</span>加急費超過內部上限<Badge tone="internal">內部</Badge></div>
          <Internal>
            <div className="vc-vs"><span className="vc-val bad"><i>Q2</i>NT${q2.toLocaleString()}</span><span className="vc-op">&gt;</span><span className="vc-val"><i>上限</i>NT${cap.toLocaleString()}</span><span className="vc-delta">超出 <b data-testid="fee-diff">NT${diff.toLocaleString()}</b></span></div>
            <div className="vc-why">R2 運費欄空白＝依原單含運；新增費用須列明並書面核准，目前無特批。</div>
            <div className="vc-src">來源 <EvidenceChip c="B" ev={evA('B-F06', 'C10')} /><EvidenceChip c="B" ev={evF('B-F07', '加急物流費')} /><EvidenceChip c="B" ev={evF('B-F11', '財務特批')} /></div>
          </Internal>
        </div>
      </div>

      <div className="vc-tbar">
        <h3>逐項比較</h3>
        <span className="vc-pick">
          <select value={va} onChange={(e) => setV(0, e.target.value as VersionId)} data-testid="ver-a" aria-label="比較版本">{VIDS.map((v) => <option key={v}>{v}</option>)}</select>⇄
          <select value={vb} onChange={(e) => setV(1, e.target.value as VersionId)} data-testid="ver-b" aria-label="對照版本">{VIDS.map((v) => <option key={v}>{v}</option>)}</select>
        </span>
        <span className="vc-sp" />
        <label className={`vc-tog ${B.diffOnly ? 'on' : ''}`}><input type="checkbox" checked={B.diffOnly} onChange={(e) => setDiffOnly(e.target.checked)} data-testid="diff-only" />只看差異</label>
        <button className={`vc-tog ${hist ? 'on' : ''}`} onClick={() => setHist(!hist)} aria-pressed={hist}>含 R0／R1 歷史</button>
      </div>
      <div className="vc-wrap">
        <table className="vc-tbl">
          <thead>
            <tr><th className="vc-lab">項目</th>{cols.map((v) => (
              <th key={v} className={v === va || v === vb ? 'vc-cur' : 'vc-hist'}>
                <div className="vc-vh"><b>{v}</b><span>{VERSIONS[v].role}</span><Badge tone={VERSIONS[v].tone}>{VERSIONS[v].tag}</Badge></div>
              </th>
            ))}</tr>
          </thead>
          <tbody>
            {diffRows.map((r) => row(r, true))}
            {diffRows.length === 0 && <tr><td colSpan={cols.length + 1} className="muted">兩個版本在比較欄位上沒有差異。</td></tr>}
            {!B.diffOnly && sameRows.length > 0 && <tr className="vc-grp"><td colSpan={cols.length + 1}>✓ 一致的項目</td></tr>}
            {rows.slice(diffRows.length).map((r) => row(r, false))}
          </tbody>
        </table>
      </div>
      {sameRows.length > 0 && (
        <button className="vc-fold" onClick={() => setDiffOnly(!B.diffOnly)}>
          <b>✓</b> 其餘 <b>{sameRows.length}</b> 項一致（{sameGroups}）<span>{B.diffOnly ? '展開 ▾' : '收合 ▴'}</span>
        </button>
      )}
      <p className="small muted">點表格中的數值可開啟對應 Excel 儲存格。R0 是現行有效訂單；Q2 是供應商提案；R2 是買方內部確認稿（B-F12 的 _FINAL 只表示可請供應商逐項核對）。</p>
    </div>
  );
}

export function BDraftEditor() {
  const { B, setB } = useStore();
  const act = useBActions();
  const sent = B.sent.length > 0;
  const stale = !!B.check && B.check.text !== B.draft;
  const { edit } = useRole();
  const canSend = !!B.check && !stale && B.check.issues.length === 0 && !sent && edit;
  const req = B_REQUIRED.map((r) => ({ ...r, ok: r.re.test(B.draft) }));
  return (
    <div className="draft-editor" data-testid="b-draft">
      <RoleLock />
      <div className="eyebrow">草稿｜對外回覆・{sent ? '已模擬寄出' : '尚未寄出'}</div>
      <h2>RE: PO-261125-07 分批交付_逐項核對</h2>
      <div className="mail-meta"><b>鄭子芸 → 何文珊</b><span className="muted">To: 供應商業務／何文珊・Cc: —</span></div>
      <div className="row between small">
        <span>編輯草稿 ZH {B.draftEdited && <Badge tone="wait">人工修改</Badge>}</span>
        <span data-testid="draft-check-state">
          {!B.check && <Badge tone="wait">尚未檢查</Badge>}
          {B.check && stale && <Badge tone="wait">內容已修改，需重新檢查</Badge>}
          {B.check && !stale && (B.check.issues.length ? <Badge tone="bad">{B.check.issues.length} 項警示</Badge> : <Badge tone="ok">檢查通過</Badge>)}
        </span>
      </div>
      <textarea
        className="draft-text" value={B.draft} readOnly={sent || !edit} data-testid="b-draft-text"
        onChange={(e) => { const v = e.target.value; setB((s) => ({ ...s, draft: v, draftEdited: true })); }}
      />
      <div className="req">
        {req.map((r) => <span key={r.k} className={r.ok ? 'req-ok' : 'req-miss'}>{r.ok ? '✓' : '○'} {r.k}</span>)}
      </div>
      <div className="row gap">
        <button className="btn" onClick={act.runCheck} disabled={sent} data-testid="run-check">{B.check ? '重新檢查' : '承諾檢查'}</button>
        <button className="btn primary" onClick={act.send} disabled={!canSend} data-testid="sim-send" title={canSend ? '' : '需先通過最新內容的承諾檢查'}>確認模擬寄送</button>
        <button className="btn ghost" disabled={sent} onClick={() => setB((s) => ({ ...s, draft: bTemplate(), draftEdited: false }))}>還原 AI 草稿</button>
      </div>
      {!canSend && !sent && <p className="small muted">模擬寄送停用中：{!B.check ? '尚未執行承諾檢查。' : stale ? '檢查後內容又被修改，請重新檢查。' : '仍有警示未修正。'}</p>}
    </div>
  );
}

const B_FACTS = bFacts();
function CheckPanel() {
  const { B } = useStore();
  const act = useBActions();
  const stale = !!B.check && B.check.text !== B.draft;
  if (!B.draftCreated) return <div><p className="muted">尚未建立草稿。</p><button className="btn primary wide" onClick={act.draft}>產生回覆草稿 →</button></div>;
  return (
    <div data-testid="b-check">
      <div className="row between"><h4>AI 檢查｜{B.check ? (B.check.issues.length ? `${B.check.issues.length} 項警示` : '無警示') : '尚未檢查'}</h4></div>
      {stale && <div className="note warn">草稿在檢查後被修改，結果已失效；模擬寄送已停用，請重新檢查。</div>}
      {B.check?.issues.map((i, n) => (
        <div key={i.title} className={`issue ${i.type === '內部資訊外洩' ? 'leak' : ''}`} data-testid={`issue-${i.type}`}>
          <div className="issue-h"><span className="issue-n">{String(n + 1).padStart(2, '0')}</span><b>{i.type}｜{i.title}</b></div>
          <div>草稿：「<mark>{i.match}</mark>」</div>
          <div className="small">{i.detail}</div>
          <div className="small fix">修正方向：{i.fix}</div>
          <div className="evs">{i.evidence.map((e, k) => <EvidenceChip key={k} c="B" ev={e} />)}</div>
        </div>
      ))}
      {B.check && !B.check.issues.length && !stale && <div className="note ok">未發現未核准承諾或內部資訊；可由人員確認模擬寄送。</div>}
      <div className="row gap">
        <button className="btn primary" onClick={act.runCheck} disabled={B.sent.length > 0} data-testid="run-check-ai">{B.check ? '重新檢查' : '執行承諾檢查'}</button>
        <button className="btn" onClick={act.draft}>返回草稿修正</button>
      </div>
      <SourceTrace c="B" text={B.draft} facts={B_FACTS} />
    </div>
  );
}

export function BAiPanel({ tab, scopeGroup, groupMails }: { tab: AiTab; scopeGroup: string | null; groupMails: Mail[] }) {
  const { B } = useStore();
  const sf = useScopeFilter();
  const act = useBActions();
  const { q2, cap, diff } = feeFacts();
  const follow = bFollow(B);
  if (tab === '摘要') {
    if (scopeGroup) {
      return (
        <div data-testid="scope-group-summary">
          <h4>部門對話｜{scopeGroup}</h4>
          <ul className="mini-thread">{groupMails.map((m) => <li key={m.id}><EvidenceChip c="B" ev={evM(m.id)} /> <span className="small muted">{m.subject}</span><div>{m.body}</div></li>)}</ul>
        </div>
      );
    }
    return (
      <div data-testid="b-summary">
        <h4>AI 摘要｜供應商詢問</h4>
        <p>何文珊詢問能否照 <b>Q2</b> 更新工單。買方最新版為 <b>R2</b>（內部確認稿），現行有效訂單仍是 <b>R0</b>。主管 B-12 指示：請供應商按我方最新版逐項確認，簽核後另發修訂單。</p>
        <div className="kv"><span>現行有效</span><b>R0 <StatusBadge s="有效" /></b></div>
        <div className="kv"><span>倉別衝突</span><b>Q2 桃園一倉 ≠ R2 桃園二倉</b></div>
        <div className="kv"><span>加急費</span><b>Q2 NT${q2.toLocaleString()}（內部上限另見影響分頁）</b></div>
        <div className="kv"><span>回信狀態</span><b><Flash value={B.sent.length}>{B.sent.length ? <Badge tone="ok">已模擬寄出</Badge> : B.draftCreated ? <Badge tone="wait">草稿未寄出</Badge> : <Badge tone="wait">尚未產生草稿</Badge>}</Flash></b></div>
        <div className="row gap">
          <button className="btn primary" onClick={act.compare} data-testid="compare-ai">版本比對 →</button>
          <button className="btn" onClick={act.draft} data-testid="draft-ai">產生回覆草稿 →</button>
        </div>
      </div>
    );
  }
  if (tab === '脈絡') {
    const allLine = [
      { v: 'R0', t: '11/25', d: '原單 1 批 1,200 件，12/18；供應商已接受', e: [evM('B-01'), evM('B-02', '初版可依附件安排')] },
      { v: '—', t: '11/26', d: '生產計畫要求先到一批', e: [evM('B-03', '請向供應商協調先到一批')] },
      { v: 'R1', t: '11/27', d: '買方草案 500＋700；首批與盤點衝突', e: [evM('B-04'), evM('B-05', 'R1 的首批到貨安排與盤點衝突')] },
      { v: 'Q2', t: '11/30', d: '供應商提案 600＋600，另收加急費', e: [evM('B-06', '首批需另安排運送')] },
      { v: 'R2', t: '12/01', d: '買方內部確認稿，取代 R1；倉庫可配合', e: [evM('B-08', 'R2 取代 R1 作為協商版本'), evM('B-09', '可配合')] },
      { v: '—', t: '12/02', d: '財務：無書面確認、無特批；主管：逐項確認後另發修訂單', e: [evM('B-11', '也沒有特批'), evM('B-12', '確認與簽核完成後，由採購另行發出正式修訂單')] },
    ];
    const line = allLine.filter((l) => inScope(sf, l.e));
    return (
      <div data-testid="b-context">
        <h4>版本脈絡｜依採購單號與附件來源關聯</h4>
        {!line.length && <ScopeEmpty what="版本脈絡紀錄" />}
        <ol className="lineage">{line.map((l, i) => <li key={i}><span className="vtag">{l.v}</span><b>{l.t}</b> {l.d}<div className="evs">{l.e.map((e, k) => <EvidenceChip key={k} c="B" ev={e} />)}</div></li>)}</ol>
      </div>
    );
  }
  if (tab === '影響') {
    return (
      <div data-testid="b-impact">
        <h4>費用與條件差異</h4>
        <div className="fee-bars">
          <div className="fee-row"><span>Q2 加急費</span><div className="bar"><i className="bad" style={{ width: '100%' }} /></div><b>NT${q2.toLocaleString()}</b></div>
          <div className="fee-row"><span>內部上限 <Badge tone="internal">內部</Badge></span><div className="bar"><Internal inline><i className="ok" style={{ width: `${(cap / q2) * 100}%` }} /></Internal></div><b><Internal inline>NT${cap.toLocaleString()}</Internal></b></div>
          <div className="fee-row"><span>R2（原單含運）</span><div className="bar"><i style={{ width: '1%' }} /></div><b>空白</b></div>
        </div>
        <Internal>
          <div className="note bad">超出內部上限 <b>NT${diff.toLocaleString()}</b>；超額須財務主管特批，目前無特批。此資訊僅限內部工作區，不寫入對外草稿。</div>
          <div className="evs"><EvidenceChip c="B" ev={evA('B-F06', 'C10')} /><EvidenceChip c="B" ev={evF('B-F07', '加急物流費')} /><EvidenceChip c="B" ev={evF('B-F07', '超額')} /><EvidenceChip c="B" ev={evF('B-F11', '財務特批')} /></div>
        </Internal>
        <h4>倉別</h4>
        <p>第 1 批 Q2 桃園一倉 → R2 桃園二倉（倉庫依 R2 可作業）。第 2 批兩版皆為 12/18、600 件、09:00–12:00、桃園一倉。</p>
        <div className="evs"><EvidenceChip c="B" ev={evA('B-F06', 'G6')} /><EvidenceChip c="B" ev={evA('B-F08', 'G6')} /><EvidenceChip c="B" ev={evA('B-F08', 'G7')} /></div>
        <button className="btn wide" onClick={act.compare}>開啟版本比對表</button>
      </div>
    );
  }
  if (tab === '協作') {
    const rows = [
      { who: '倉庫／謝佳穎', s: '已確認', t: 'R2 收貨地點與兩批時段可配合；出貨前需分批交貨資料。', e: [evF('B-F09', '覆核結果')] },
      { who: '財務／張佩婷', s: '待確認', t: '無更新書面確認、無特批；新條件先轉財務複核。', e: [evF('B-F11', '更新書面確認'), evF('B-F07', '核准狀態')] },
      { who: '生產計畫／吳承翰', s: '已確認', t: '需求：先到一批，其餘配合生產。', e: [evF('B-F03', '排程需求')] },
      { who: '採購主管／梁嘉仁', s: '已確認', t: '指示：請供應商逐項核對、列差異、更新提案；簽核後另發修訂單。', e: [evF('B-F12', '本次可辦理事項')] },
    ];
    return (<div><h4>內部確認狀態</h4>{rows.map((r) => <div key={r.who} className="collab"><div className="row between"><b>{r.who}</b><StatusBadge s={r.s} /></div><div className="small">{r.t}</div><div className="evs">{r.e.map((e, k) => <EvidenceChip key={k} c="B" ev={e} />)}</div></div>)}</div>);
  }
  if (tab === '草稿') {
    return (
      <div data-testid="b-draft-tab">
        <h4>關聯草稿｜1 封對外</h4>
        <div className="collab"><div className="row between"><b>對外｜何文珊</b>{B.sent.length ? <Badge tone="ok">已模擬寄出</Badge> : B.draftCreated ? <Badge tone="wait">草稿未寄出</Badge> : <Badge tone="wait">未建立</Badge>}</div><div className="small">請供應商依 R2 逐項書面確認；第 1 批改桃園二倉；更新加急費提案；出貨前文件。</div>
          <button className="btn primary wide" onClick={act.draft} data-testid="open-draft">{B.draftCreated ? '開啟草稿' : '產生回覆草稿 →'}</button></div>
        <div className="internal-box" data-testid="b-internal">
          <div className="row between"><b>內部參考（不會寄出）</b><Badge tone="internal">內部</Badge></div>
          <Internal>
            <ul>
              <li>加急物流費未稅上限 NT${cap.toLocaleString()}，僅供內部審核 <EvidenceChip c="B" ev={evF('B-F07', '加急物流費')} /></li>
              <li>超額須財務主管特批，目前無特批 <EvidenceChip c="B" ev={evF('B-F11', '財務特批')} /></li>
              <li>財務：有條件同意續行協商，未授權對外承諾 <EvidenceChip c="B" ev={evF('B-F07', '核准狀態')} /></li>
            </ul>
          </Internal>
        </div>
      </div>
    );
  }
  if (tab === '檢查') return <CheckPanel />;
  return (
    <div>
      <h4>跟進事項｜{follow.filter((f) => inScope(sf, f.evidence) && !['已確認', '有效', '已完成'].includes(f.status)).length} 項未結</h4>
      <div className="sim-box">
        <div><Badge tone="sim">模擬追加</Badge> <b>B-SIM-01</b> 供應商回信：只確認第 1 批桃園二倉</div>
        <button className="btn primary" onClick={act.simSupplier} disabled={!B.sent.length} data-testid="sim-supplier">{B.simSupplier ? '模擬供應商確認倉別（已回放）' : '模擬供應商確認倉別'}</button>
        {!B.sent.length && <div className="small muted">需先模擬寄送回信。</div>}
      </div>
      <FollowList items={follow} c="B" />
    </div>
  );
}
