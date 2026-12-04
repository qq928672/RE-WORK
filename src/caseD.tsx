import { useEffect } from 'react';
import { motion } from 'motion/react';
import { Icon } from './icons';
import { ddr5 } from './data';
import { makeLog, useRole, useStore, type CheckResult, type DDraft, type DState, type Issue } from './store';
import type { AiTab, Evidence, FollowItem, Mail, SentItem } from './types';
import { Badge, EvidenceChip, Flash, inScope, RoleLock, ScopeEmpty, StatusBadge, useAiRun, useConfirm, useNav, useScopeFilter } from './ui';
import { FollowList } from './caseA';
import { SourceTrace, type Fact } from './tools';

const evM = (id: string, quote?: string, label = ''): Evidence => ({ label, ref: { kind: 'mail', id, quote } });
export const D_TABS: AiTab[] = ['摘要', '脈絡', '影響', '協作', '草稿', '檢查', '跟進', '重要', '搜尋'];
export const D_FORMAL = 'D-FORMAL';

const DEPT_NAME: Record<string, string> = Object.fromEntries(ddr5.departments.map((d) => [d.id, d.name]));

export function replyMails(): Mail[] {
  return ddr5.deptReplies.map((r, i) => ({
    id: `R-${r.dept}`, case: 'D', date: '2026/11/28', time: `1${i}:2${i}`,
    subject: `Re: ${ddr5.departments.find((d) => d.id === r.dept)!.subject}`,
    from: `${DEPT_NAME[r.dept]}部門`, to: 'Alex Chen', fromDept: DEPT_NAME[r.dept], fromName: DEPT_NAME[r.dept],
    body: r.body, lang: 'ZH', attachments: [], page: 12, locator: '產品簡報 V1.7 第 12 頁（部門回信為合成示例・模擬後續回信）',
    group: `${DEPT_NAME[r.dept]}（部門回信）`, simulated: true,
  }));
}
export function customerMail(): Mail {
  const c = ddr5.customerReply;
  return { id: c.id, case: 'D', date: c.date, time: c.time, subject: c.subject, from: c.from, to: c.to, fromDept: '田中 健一', fromName: '田中 健一', body: c.body, bodyZh: c.zh, lang: 'JP', attachments: [], page: 15, locator: '產品簡報 V1.7 第 15 頁（模擬後續回信）', group: '田中 健一', simulated: true };
}

// ---------------- 決策 → 正式日文草稿 ----------------
export function formalFrom(d: DState['decision']) {
  const jp: string[] = []; const zh: string[] = [];
  if (d.discount === '3') { jp.push('現行仕様につきましては、3％のお値引きが可能です。'); zh.push('原規格 3%（財務核准）'); }
  if (d.discount === '8') { jp.push('ご希望どおり、8％のお値引きにて対応いたします。'); zh.push('折扣 8%（未核准）'); }
  if (d.upgrade === 'quote') { jp.push('上位仕様については別途お見積りいたします。'); zh.push('高階另行報價'); }
  if (d.upgrade === 'commit') { jp.push('DDR5-6400 64GB を 1,000 本ご用意いたします。'); zh.push('1K 高階確定供貨（未核准）'); }
  if (d.platform) { jp.push('互換性確認のため、サーバーの詳細仕様をご共有いただけますでしょうか。'); zh.push('請提供平台規格'); }
  if (d.delivery === 'split') { jp.push('入庫日については、分納も含めて確認を進めております。'); zh.push('入庫仍在評估'); }
  if (d.delivery === '1218') { jp.push('12 月 18 日までに日本国内の倉庫へ納入いたします。'); zh.push('12/18 入庫（未核准）'); }
  const text = ['田中様', '', 'いつも大変お世話になっております。', ...jp, '', '何卒よろしくお願い申し上げます。', 'Alex Chen'].join('\n');
  return { text, zh: zh.join('；') + '。' };
}

export function checkD(text: string, repliesIn: boolean): Issue[] {
  const out: Issue[] = [];
  const fin = repliesIn ? evM('R-fin', '原規格最高可核准 3% 折扣') : evM('#065', '請另行確認成本及核准條件');
  const pur = repliesIn ? evM('R-pur', '目前供應商已確認可供 600 支高階記憶體所需料件') : evM('#065', '高階規格尚未納入本次報價');
  const log = repliesIn ? evM('R-log', '12/18 目前無法承諾') : evM('#112', '如需提前，需重新評估分批出貨、通關與加急方案');
  const m1 = text.match(/([4-9]|1\d)\s*[％%]/);
  if (m1) out.push({ type: '未核准承諾', title: '折扣超過核准', detail: `草稿 ${m1[0]}；原規格最高 3%。`, match: m1[0], fix: '改為「現行仕様は 3％」，高階另行報價。', evidence: [fin] });
  const m2 = text.match(/1,?000\s*本[^。]*(納入|ご用意|用意|出荷|お届け|供給)/);
  if (m2) out.push({ type: '未核准承諾', title: '供貨數量未確認', detail: '600 支料件可供，非 1K 成品；剩餘 400 支待確認。', match: m2[0], fix: '改為「上位仕様は別途お見積り」，不承諾數量。', evidence: [pur] });
  const m3 = text.match(/12\s*月\s*18\s*日[^。]*(納入|入庫|お届け)|12\/18[^。]*(納入|入庫)/);
  if (m3) out.push({ type: '未核准承諾', title: '入庫日未核准', detail: '12/18 尚未確認；仍需驗證。', match: m3[0], fix: '改為「入庫日は分納も含めて確認中」。', evidence: [log] });
  return out;
}

/** 日文正式回覆中的條件 → 客戶原信／部門回信 */
export function dFacts(repliesIn: boolean): Fact[] {
  return [
    { label: '原規格折扣（財務核准上限）', re: /3\s*[％%]/, ev: [repliesIn ? evM('R-fin', '原規格最高可核准 3% 折扣') : evM('#065', '請另行確認成本及核准條件')] },
    { label: '客戶要求折扣（未核准）', re: /8\s*[％%]/, ev: [evM('#142', '8％程度のお値引き')] },
    { label: '升級規格', re: /DDR5-6400 64GB/, ev: [evM('#142', 'DDR5-6400 64GB へ変更')] },
    { label: '升級數量（客戶要求）', re: /1,?000\s*本/, ev: [evM('#142', '1,000 本を DDR5-5600 32GB から DDR5-6400 64GB へ変更')].concat(repliesIn ? [evM('R-pur', '剩餘 400 支仍在確認供貨時間')] : []) },
    { label: '入庫日（客戶要求提前）', re: /12\s*月\s*18\s*日/, ev: [evM('#142', '12 月 23 日から 12 月 18 日へ前倒し')].concat(repliesIn ? [evM('R-log', '12/18 目前無法承諾')] : []) },
    { label: '入庫日評估中', re: /分納[^。]*/, show: '入庫日含分批在評估中', ev: [repliesIn ? evM('R-log', '12/18 目前無法承諾') : evM('#112', '如需提前，需重新評估分批出貨、通關與加急方案')] },
    { label: '高階規格另行報價', re: /別途お見積り/, ev: [evM('#065', '高階規格尚未納入本次報價')] },
    { label: '請客戶提供平台規格', re: /サーバーの詳細仕様/, ev: [repliesIn ? evM('R-rd', '需要客戶提供 CPU／主機板平台詳細資料') : evM('#137', '新規格需重新驗證')] },
  ];
}

// ---------------- 跟進 ----------------
export function dFollow(s: DState): FollowItem[] {
  const r = s.repliesIn; const c = s.customerReply; const sent = s.sent.some((x) => x.id.startsWith('SENT-D-FORMAL'));
  const due = c ? '12/07（回信後 3 個工作天）' : '12/02（預設 3 個工作天）';
  return [
    c ? { id: 'D-DISC', title: '原規格折扣', owner: '財務、AM', due, priority: 'P1', status: '已確認', detail: '客戶接受原規格 3% 折扣。', doneWhen: '客戶書面接受折扣', evidence: [evM('#151', '3％のお値引きにつきましては、承知いたしました')], changed: true }
      : { id: 'D-DISC', title: '原規格折扣', owner: '財務、AM', due, priority: 'P1', status: sent ? '待回覆' : r ? '部分確認' : '待確認', detail: r ? '財務核准原規格最高 3%；客戶要求 8%。' : '客戶要求約 8%，待財務確認上限。', doneWhen: '客戶書面接受折扣', evidence: r ? [evM('R-fin', '原規格最高可核准 3% 折扣')] : [evM('#142', '8％程度のお値引き')] },
    { id: 'D-SPEC', title: '高階規格（平台資料）', owner: 'RD、客戶', due, priority: 'P1', status: r ? '等待客戶' : '待確認', detail: r ? '需客戶 CPU／主機板平台資料。' : '1K 升級 64GB／6400 需評估。', doneWhen: '收到平台資料並完成評估', evidence: r ? [evM('R-rd', '需要客戶提供 CPU／主機板平台詳細資料')] : [evM('#142', 'DDR5-6400 64GB へ変更')] },
    { id: 'D-SUP', title: '高階供貨 1,000 支', owner: '採購', due, priority: 'P1', status: r ? '部分確認' : '待確認', detail: r ? '600 支料件可供；等待採購確認剩餘 400 支。' : '待採購確認料件。', doneWhen: '1,000 支料件與到料時間確認', evidence: r ? [evM('R-pur', '剩餘 400 支仍在確認供貨時間')] : [] },
    { id: 'D-PRICE', title: '升級價差', owner: '採購、財務', due, priority: 'P2', status: '待回覆', detail: r ? '等待美元報價與高階報價。' : '原報價未含高階規格。', doneWhen: '高階報價核准並回覆客戶', evidence: [evM('#065', '高階規格尚未納入本次報價')] },
    { id: 'D-QA', title: '相容性與驗證', owner: 'QA、PM', due, priority: 'P2', status: '等待前置', detail: '等待平台資料／樣品；QA、PM 尚未回覆驗證時程。', doneWhen: '驗證計畫與時程確認', evidence: [evM('#137', '新規格需重新驗證')] },
    { id: 'D-ETA', title: '日本倉庫入庫 12/18', owner: '生管物流、PM', due, priority: 'P1', status: r ? '部分確認' : '待確認', detail: r ? '原規格 2K 可評估提前；高階未確認。' : '原定 12/23，客戶希望 12/18。', doneWhen: '入庫日書面確認', evidence: r ? [evM('R-log', '12/18 目前無法承諾')] : [evM('#112', '預計 12/23 入庫日本倉庫')] },
  ];
}

export function dGuide(s: DState) {
  return [
    { label: '#142 原文／翻譯', done: s.seenZh, hint: '同一封信保留日文原文、完整中文翻譯與 4 項商務要求摘要。' },
    { label: '歷史脈絡', done: s.seenContext, hint: '對照 #065／#038／#112／#137 的既有共識，點來源回到原信。' },
    { label: '商務影響試算', done: s.seenImpact, hint: '固定匯率試算：原幣、換算假設與毛利差，可調整參數。' },
    { label: '準備 7 封草稿', done: s.draftsCreated, hint: '6 封對內詢問＋1 封對外收件確認；同一事項不重複建稿。' },
    { label: '部門回信', done: s.repliesIn, hint: '4／6 部門回覆：逐項顯示部分確認、等待客戶、待回覆。' },
    { label: '決策與日文草稿', done: !!s.formal.text, hint: '勾選可承諾條件，中文決策與正式日文草稿同步。' },
    { label: '承諾檢查', done: !!s.check, hint: '人工改寫成 8%／1,000 本／12/18 時，顯示 3 項衝突。' },
    { label: '客戶回信', done: s.customerReply, hint: '客戶只接受 3% 折扣：只關閉該事項，其餘仍追蹤。' },
  ];
}

// ---------------- 動作 ----------------
export function useDActions() {
  const { D, setD, notify } = useStore();
  const { setCenter, setTab } = useNav();
  const run = useAiRun();
  const confirm = useConfirm();

  const createDrafts = () => {
    if (D.draftsCreated) {
      notify({ tone: 'info', title: '草稿已存在', body: '同一事項維持唯一有效草稿；人工修改受保護，未重建。', caseId: 'D' });
      setTab('D', '草稿');
      return;
    }
    run({
      title: '準備 7 封內外部草稿',
      steps: ['辨識 6 個部門的資訊缺口', '已確認資訊不重複詢問；同收件人合併', '產生 6 封對內詢問（預設聯絡人）', '產生 1 封日文收件確認（不承諾新條件）'],
      onDone: () => {
        const drafts: DDraft[] = [
          { id: 'D-ACK', dept: '日本客戶', kind: '對外', to: ddr5.externalAck.to, subject: ddr5.externalAck.subject, body: ddr5.externalAck.body, lang: 'JP', status: '草稿', edited: false, note: ddr5.externalAck.zh },
          ...ddr5.departments.map((d) => ({
            id: `D-${d.id}`, dept: d.name, kind: '對內' as const, to: d.to, subject: d.subject, lang: 'ZH' as const, status: '草稿' as const, edited: false,
            body: `Hi Team,\n\n日本客戶（#142）希望調整 3,000 支 DDR5 訂單。\n\n請協助確認：\n${d.ask.map((a) => `・${a}`).join('\n')}\n\n謝謝！\nAlex`,
          })),
        ];
        const log = makeLog('準備 7 封內外部草稿', '#142 四項商務要求', ['#142', '#065', '#038', '#112', '#137'], ['建立 6 封對內詢問＋1 封對外收件確認', '協作部門：6 個待詢問']);
        setD((s) => ({ ...s, draftsCreated: true, drafts, selectedDraft: 'D-pur', log: [...s.log, log] }));
        setCenter('D', { kind: 'draft', id: 'D-pur' });
        setTab('D', '草稿');
        notify({ tone: 'ok', title: '已準備 7 封草稿', body: '可逐封審核、修改或取消；未經人工確認不會寄出。', caseId: 'D', log });
      },
    });
  };

  const simReplies = async () => {
    if (D.repliesIn) { notify({ tone: 'info', title: '部門回信已回放過', body: '重複回放同一回信，狀態維持原狀。', caseId: 'D' }); return; }
    const active = D.drafts.filter((d) => d.status === '草稿');
    const ok = await confirm({ title: '模擬寄出草稿並收到部門回信', body: <p>將模擬寄出 {active.length} 封未取消的草稿（寫入寄件備份），並回放 4 封部門回信（簡報第 12 頁合成示例）。</p>, ok: '確認模擬' });
    if (!ok) return;
    run({
      title: '部門回信歸入專案',
      steps: ['4 封新回信歸入 JP-DDR5', '逐項比對：財務、採購、RD、物流', '已收到回覆 ≠ 已解決：逐項標示狀態'],
      onDone: () => {
        const sent: SentItem[] = active.map((d) => ({ id: `SENT-${d.id}-${Date.now()}`, case: 'D', at: makeLog('', '', [], []).at, to: d.to, subject: d.subject, body: d.body, note: d.kind === '對外' ? '對外收件確認' : '對內詢問' }));
        const log = makeLog('回放部門回信', '模擬後續收到 4 封部門回信', ['R-fin', 'R-pur', 'R-rd', 'R-log'], ['財務：部分確認（原規格最高 3%；高階另報）', '採購：部分確認（600 支可供；400 支待確認）', 'RD：等待客戶（平台資料）', '物流：部分確認（2K 可評估；高階未確認）', 'QA／PM：待回覆']);
        setD((s) => (s.repliesIn ? s : { ...s, repliesIn: true, drafts: s.drafts.map((d) => (d.status === '草稿' ? { ...d, status: '已模擬寄出' } : d)), sent: [...s.sent, ...sent], extraMails: [...s.extraMails, ...replyMails()], log: [...s.log, log] }));
        setCenter('D', { kind: 'mail', id: 'R-pur' });
        setTab('D', '協作');
        notify({ tone: 'ok', title: '部門回覆 4／6 已收到', body: '財務、採購、物流部分確認；RD 等待客戶；QA／PM 待回覆。', caseId: 'D', log });
      },
    });
  };

  const genFormal = (force = false) => {
    if (D.formal.edited && !force) return;
    const { text } = formalFrom(D.decision);
    setD((s) => ({ ...s, formal: { text, edited: false } }));
  };

  const runCheck = () => run({
    title: '寄送前承諾檢查（日文正式回覆）',
    steps: ['比對草稿與部門核准證據', '檢查折扣、數量、入庫日'],
    onDone: () => {
      const issues = checkD(D.formal.text, D.repliesIn);
      const res: CheckResult = { text: D.formal.text, at: makeLog('', '', [], []).at, issues };
      const log = makeLog('承諾檢查（JP）', '正式日文回覆草稿', ['R-fin', 'R-pur', 'R-log'], issues.length ? issues.map((i) => `${i.title}（「${i.match}」）`) : ['無衝突']);
      setD((s) => ({ ...s, check: res, log: [...s.log, log] }));
      setTab('D', '檢查');
      notify({ tone: issues.length ? 'block' : 'ok', title: issues.length ? `AI 檢查：${issues.length} 項衝突` : '承諾檢查通過', caseId: 'D', log });
    },
  });

  const sendFormal = async () => {
    const ok = await confirm({ title: '確認模擬寄送正式回覆', body: <><pre className="pre-preview">{D.formal.text}</pre><p className="muted">只寫入本機寄件備份。</p></>, ok: '確認模擬寄送' });
    if (!ok) return;
    const item: SentItem = { id: `SENT-D-FORMAL-${Date.now()}`, case: 'D', at: makeLog('', '', [], []).at, to: '田中 健一 <日本客戶採購部>', subject: 'Re: DDR5 メモリの仕様変更・価格および納期について', body: D.formal.text, note: '正式日文回覆（已通過承諾檢查）' };
    const log = makeLog('模擬寄送正式回覆', '人工確認寄送', ['承諾檢查通過'], ['寫入寄件備份', '原規格折扣：部分確認 → 待回覆']);
    setD((s) => ({ ...s, sent: [...s.sent, item], log: [...s.log, log] }));
    setTab('D', '跟進');
    notify({ tone: 'ok', title: '正式回覆已模擬寄送', caseId: 'D', log });
  };

  const simCustomer = () => {
    if (D.customerReply) { notify({ tone: 'info', title: '客戶回信已回放過', body: '重複回放同一回信，狀態維持原狀。', caseId: 'D' }); return; }
    run({
      title: '客戶回信 #151',
      steps: ['新回信歸入 JP-DDR5', '翻譯並比對：接受原規格 3%', '只關閉有證據的事項，其餘維持'],
      onDone: () => {
        const log = makeLog('回放客戶回信 #151', '田中：接受 3% 折扣；高階與入庫續議', ['#151'], ['原規格折扣：→ 已確認 3%', '高階規格、供貨、價差、驗證、入庫：維持未解決', '跟進期限：回信後 3 個工作天']);
        setD((s) => (s.customerReply ? s : { ...s, customerReply: true, extraMails: [...s.extraMails, customerMail()], log: [...s.log, log] }));
        setCenter('D', { kind: 'mail', id: '#151' });
        setTab('D', '跟進');
        notify({ tone: 'ok', title: '商務事項 1／6 已確認', body: '客戶回信不代表結案：其餘 5 項繼續追蹤。', caseId: 'D', log });
      },
    });
  };

  return { createDrafts, simReplies, genFormal, runCheck, sendFormal, simCustomer };
}

// ---------------- 試算 ----------------
const wan = (n: number) => `${n < 0 ? '−' : ''}NT$${Math.round(Math.abs(n) / 10000).toLocaleString()} 萬`;
export function FxCalc() {
  const { D, setD } = useStore();
  useEffect(() => { setD((s) => (s.seenImpact ? s : { ...s, seenImpact: true })); }, [setD]);
  const f = D.fx;
  const base = ddr5.fx;
  const jpy = base.unitPriceJpy * base.qty;
  const twd = jpy * f.rate;
  const disc = twd * (f.discountPct / 100);
  const up = f.chargeUpgrade ? 0 : f.upgradeQty * f.upgradeCostTwd;
  const total = -(disc + up);
  const disc3 = twd * 0.03;
  const set = (k: keyof DState['fx'], v: number | boolean) => setD((s) => ({ ...s, fx: { ...s.fx, [k]: v } }));
  const max = Math.max(disc + up, 1);
  return (
    <div className="fx" data-testid="d-fx">
      <h4>多幣別商務試算</h4>
      <div className="fx-grid">
        <label>匯率 TWD/JPY<input type="number" step="0.01" min="0.1" max="0.4" value={f.rate} onChange={(e) => set('rate', Number(e.target.value) || 0)} data-testid="fx-rate" /></label>
        <label>折扣 {f.discountPct}%<input type="range" min="0" max="10" step="0.5" value={f.discountPct} onChange={(e) => set('discountPct', Number(e.target.value))} data-testid="fx-disc" /></label>
        <label>升級成本 NT$／支<input type="number" step="100" value={f.upgradeCostTwd} onChange={(e) => set('upgradeCostTwd', Number(e.target.value) || 0)} /></label>
        <label>升級數量<input type="number" step="100" value={f.upgradeQty} onChange={(e) => set('upgradeQty', Number(e.target.value) || 0)} /></label>
        <label className="chk"><input type="checkbox" checked={f.chargeUpgrade} onChange={(e) => set('chargeUpgrade', e.target.checked)} /> 向客戶收取升級價差</label>
      </div>
      <div className="fx-out">
        <div className="kv"><span>原訂單（原幣）</span><b>¥{jpy.toLocaleString()} ≈ <span data-testid="fx-twd">{wan(twd)}</span></b></div>
        <div className="kv"><span>匯率參考</span><b>{f.rate.toFixed(2)} TWD/JPY・模擬值</b></div>
        <div className="kv"><span>折扣 {f.discountPct}%</span><b data-testid="fx-discount">{wan(-disc)}</b><span className="muted small">（¥{Math.round(jpy * f.discountPct / 100).toLocaleString()}）</span></div>
        <div className="fx-bar"><i style={{ width: `${(disc / max) * 100}%` }} /></div>
        <div className="kv"><span>升級成本 {f.upgradeQty.toLocaleString()} × NT${f.upgradeCostTwd.toLocaleString()}</span><b>{wan(-up)}</b></div>
        <div className="fx-bar up"><i style={{ width: `${(up / max) * 100}%` }} /></div>
        <div className="kv total"><span>{f.chargeUpgrade ? '收取價差' : '免費升級'}：毛利變化</span><b data-testid="fx-total"><Flash value={Math.round(total)}>{wan(total)}</Flash></b></div>
        <div className="kv"><span>對照：只給原規格 3%</span><b>{wan(-disc3)}</b></div>
      </div>
      <p className="small muted">假設其餘成本不變；{f.chargeUpgrade ? '升級價差轉嫁客戶' : '不收升級價差'}。匯率為模擬參考值，未串接即時行情（簡報第 9 頁）。</p>
      <div className="evs"><EvidenceChip c="D" ev={evM('#065', '單價 JPY 20,000，原始訂單總額 JPY 60,000,000')} /><EvidenceChip c="D" ev={evM('#142', '8％程度のお値引き')} /></div>
    </div>
  );
}

// ---------------- 草稿編輯（中欄） ----------------
export function DDraftEditor({ id }: { id: string }) {
  const { D, setD } = useStore();
  const act = useDActions();
  const { edit } = useRole();
  if (id === D_FORMAL) {
    const stale = !!D.check && D.check.text !== D.formal.text;
    const sent = D.sent.some((x) => x.id.startsWith('SENT-D-FORMAL'));
    const canSend = !!D.check && !stale && !D.check.issues.length && !sent && edit;
    return (
      <div className="draft-editor" data-testid="d-formal">
        <RoleLock />
        <div className="eyebrow">草稿｜對外正式回覆・JP</div>
        <h2>Re: DDR5 メモリの仕様変更・価格および納期について</h2>
        <div className="mail-meta"><b>Alex Chen → 田中 健一</b><span className="muted">To: 日本客戶採購部・{sent ? '已模擬寄出' : '尚未寄出'}</span></div>
        <div className="row between small"><span>編輯草稿 JP {D.formal.edited && <Badge tone="wait">人工修改</Badge>}</span>
          <span>{!D.check ? <Badge tone="wait">尚未檢查</Badge> : stale ? <Badge tone="wait">內容已修改，需重新檢查</Badge> : D.check.issues.length ? <Badge tone="bad">{D.check.issues.length} 項衝突</Badge> : <Badge tone="ok">檢查通過</Badge>}</span></div>
        <textarea className="draft-text" value={D.formal.text} readOnly={sent || !edit} onChange={(e) => { const v = e.target.value; setD((s) => ({ ...s, formal: { text: v, edited: true } })); }} data-testid="d-formal-text" />
        <div className="row gap">
          <button className="btn" onClick={act.runCheck} disabled={sent || !D.formal.text} data-testid="d-run-check">{D.check ? '重新檢查' : '寄送前承諾檢查'}</button>
          <button className="btn primary" disabled={!canSend} onClick={act.sendFormal} data-testid="d-send">確認模擬寄送</button>
          <button className="btn ghost" disabled={sent} onClick={() => setD((s) => ({ ...s, formal: { text: ddr5.badDraft, edited: true } }))} data-testid="d-bad-draft">載入人工修改示例（8%／1,000 本／12/18）</button>
        </div>
      </div>
    );
  }
  const d = D.drafts.find((x) => x.id === id);
  if (!d) return <p className="muted pad">草稿不存在或尚未建立。</p>;
  const upd = (body: string) => setD((s) => ({ ...s, drafts: s.drafts.map((x) => (x.id === id ? { ...x, body, edited: true } : x)) }));
  return (
    <div className="draft-editor" data-testid="d-draft">
      <RoleLock />
      <div className="eyebrow">草稿｜{d.kind}・{d.lang}</div>
      <h2>{d.subject}</h2>
      <div className="mail-meta"><b>Alex Chen → {d.dept}</b><span className="muted">To: {d.to}・{d.status === '草稿' ? '草稿未寄出' : d.status}</span></div>
      <div className="small">編輯草稿 {d.lang} {d.edited && <Badge tone="wait">人工修改（受保護）</Badge>}</div>
      <textarea className="draft-text" value={d.body} readOnly={d.status !== '草稿' || !edit} onChange={(e) => upd(e.target.value)} data-testid="d-draft-text" />
      {d.note && <div className="note">中文意思：{d.note}</div>}
      <div className="row gap">
        <button className="btn" disabled={d.status !== '草稿'} onClick={() => setD((s) => ({ ...s, drafts: s.drafts.map((x) => (x.id === id ? { ...x, status: '已取消' } : x)) }))}>取消此草稿</button>
        {d.status === '已取消' && <button className="btn" onClick={() => setD((s) => ({ ...s, drafts: s.drafts.map((x) => (x.id === id ? { ...x, status: '草稿' } : x)) }))}>恢復草稿</button>}
        <Badge tone="wait">待人工審核</Badge>
      </div>
    </div>
  );
}

// ---------------- AI 工作區 ----------------
function DContextTab() {
  const { setD } = useStore();
  const sf = useScopeFilter();
  useEffect(() => { setD((s) => (s.seenContext ? s : { ...s, seenContext: true })); }, [setD]);
  const allRows = [
    { k: '價格', a: '原報價 ¥20,000／支', ae: evM('#065', '單價 JPY 20,000'), b: '客戶希望折扣 8%', be: evM('#142', '8％程度のお値引き') },
    { k: '規格', a: '3K 32GB（原規格確認）', ae: evM('#038', '3K 支 DDR5-5600 32GB RDIMM'), b: '其中 1K 升級 64GB／6400', be: evM('#142', 'DDR5-6400 64GB へ変更') },
    { k: '入庫日', a: '12/23 入庫日本倉庫', ae: evM('#112', '預計 12/23 入庫日本倉庫'), b: '客戶希望 12/18', be: evM('#142', '12 月 18 日へ前倒し') },
    { k: '量產', a: '原規格凍結', ae: evM('#137', '原規格凍結'), b: '新規格需驗證', be: evM('#137', '新規格需重新驗證') },
  ];
  const rows = allRows.filter((r) => inScope(sf, [r.ae, r.be]));
  return (
    <div data-testid="d-context">
      <h4>歷史共識與最新要求</h4>
      {!rows.length && <ScopeEmpty what="歷史共識或要求變化" />}
      {rows.map((r) => (
        <div key={r.k} className="ctx-row">
          <b>{r.k}</b>
          <div className="ctx-pair"><span>{r.a}</span><EvidenceChip c="D" ev={r.ae} /></div>
          <span className="arrow">→</span>
          <div className="ctx-pair new"><span>{r.b}</span><EvidenceChip c="D" ev={r.be} /></div>
        </div>
      ))}
      <p className="small muted">證據追溯：重要結論可回到原信；沒有證據的條件標示未知。歷史郵件為案例合成資料。</p>
    </div>
  );
}

function DecisionStudio() {
  const { D, setD } = useStore();
  const act = useDActions();
  const { setCenter } = useNav();
  const { zh, text } = formalFrom(D.decision);
  const setDec = (k: keyof DState['decision'], v: string | boolean) => {
    setD((s) => {
      const decision = { ...s.decision, [k]: v } as DState['decision'];
      const formal = s.formal.edited ? s.formal : { text: formalFrom(decision).text, edited: false };
      return { ...s, decision, formal };
    });
  };
  const open = () => { if (!D.formal.text) setD((s) => ({ ...s, formal: { text, edited: false } })); setCenter('D', { kind: 'draft', id: D_FORMAL }); };
  return (
    <div className="card" data-testid="d-decision">
      <h4>AM 決策｜已選條件</h4>
      <label className="field">折扣<select value={D.decision.discount} onChange={(e) => setDec('discount', e.target.value)} data-testid="d-dec-discount">
        <option value="3">原規格折扣 3%（財務核准）</option><option value="8">折扣 8%（客戶要求・未核准）</option><option value="none">暫不回覆折扣</option></select></label>
      <label className="field">高階產品<select value={D.decision.upgrade} onChange={(e) => setDec('upgrade', e.target.value)}>
        <option value="quote">另行報價</option><option value="commit">1,000 支確定供貨（未核准）</option><option value="none">暫不回覆</option></select></label>
      <label className="field">交期<select value={D.decision.delivery} onChange={(e) => setDec('delivery', e.target.value)}>
        <option value="split">評估分批入庫</option><option value="1218">12/18 入庫（未核准）</option><option value="none">暫不回覆</option></select></label>
      <label className="chk"><input type="checkbox" checked={D.decision.platform} onChange={(e) => setDec('platform', e.target.checked)} /> 請客戶補件：平台詳細規格</label>
      <div className="note">中文意思確認：<b data-testid="d-zh-meaning">{zh}</b></div>
      {D.formal.edited && <div className="note warn">正式草稿含人工修改，條件變更不會覆寫。<button className="link" onClick={() => act.genFormal(true)}>依決策重新產生</button></div>}
      <button className="btn primary wide" onClick={open} data-testid="d-open-formal">開啟正式日文草稿 →</button>
    </div>
  );
}

export function DAiPanel({ tab, scopeGroup, groupMails }: { tab: AiTab; scopeGroup: string | null; groupMails: Mail[] }) {
  const { D, setD } = useStore();
  const sf = useScopeFilter();
  const act = useDActions();
  const { setTab, setCenter } = useNav();
  const follow = dFollow(D);
  if (tab === '摘要') {
    if (scopeGroup) return (<div data-testid="scope-group-summary"><h4>部門對話｜{scopeGroup}</h4><ul className="mini-thread">{groupMails.map((m) => <li key={m.id}><EvidenceChip c="D" ev={evM(m.id)} /> <span className="small muted">{m.subjectZh ?? m.subject}</span><div>{(m.bodyZh ?? m.body).slice(0, 80)}</div></li>)}</ul></div>);
    // 示範分類：依對報價／供貨的影響程度標示處理優先
    const reqs = [
      { k: '價格', v: '希望折扣約 8%', q: '8％程度のお値引き', p: '特急' },
      { k: '規格', v: '1,000 支升級至 64GB / 6400', q: 'うち 1,000 本を', p: '緊急' },
      { k: '價差', v: '希望盡量降低', q: '価格差も可能な限り抑えていただきたい', p: '緊急' },
      { k: '入庫', v: '12/23 → 12/18（提前五天）', q: '12 月 18 日へ前倒し', p: '代辦' },
    ];
    const hist = [
      { id: '#065', t: '原始報價：¥20,000／支', ev: evM('#065', '單價 JPY 20,000') },
      { id: '#038', t: '原始規格：DDR5-5600 32GB', ev: evM('#038', '3K 支 DDR5-5600 32GB RDIMM') },
      { id: '#112', t: '入庫日期：12/23（日本倉庫）', ev: evM('#112', '預計 12/23 入庫日本倉庫') },
      { id: '#137', t: '量產前確認：原規格凍結', ev: evM('#137', '原規格凍結') },
    ];
    const PCLS: Record<string, string> = { 特急: 'p-hot', 緊急: 'p-urgent', 代辦: 'p-todo' };
    const replied = D.repliesIn ? ddr5.deptReplies.length : 0;
    return (
      <div data-testid="d-summary" className="dsum">
        <h4>商務摘要｜4 項商務要求</h4>
        <p className="muted small">長期合作客戶要求變更 3K 訂單；價格、供貨、相容性及入庫均需確認。</p>
        <div className="dsum-reqs">
          {reqs.map((r, i) => (
            <motion.div key={r.k} className="dsum-req" initial={{ opacity: 0, x: 14 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.06 * i, duration: 0.3 }}>
              <span className="dsum-n">{i + 1}</span>
              <b className="dsum-k">{r.k}</b>
              <span className="dsum-v">{r.v}<EvidenceChip c="D" ev={evM('#142', r.q)} /></span>
              <span className={`prio-pill ${PCLS[r.p]}`} title="示範分類：依影響程度">{r.p}</span>
            </motion.div>
          ))}
        </div>
        <div className="dsum-hist">
          <div className="row between"><h4>歷史脈絡（關鍵依據）</h4><button className="dsum-more" onClick={() => setTab('D', '脈絡')} data-testid="d-see-context">查看全部 ›</button></div>
          <ul>
            {hist.map((h, i) => (
              <motion.li key={h.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.25 + 0.06 * i }}>
                <b>{h.id}</b><span>{h.t}</span><EvidenceChip c="D" ev={h.ev} />
              </motion.li>
            ))}
          </ul>
        </div>
        <motion.button className="dsum-collab" onClick={() => setTab('D', '協作')} whileHover={{ y: -2 }} whileTap={{ scale: 0.98 }} data-testid="d-collab-card">
          <Icon name="chart" size={30} className="dsum-chart" />
          <span className="dsum-cl">協作進度</span>
          <span className="dsum-cn"><motion.b key={replied} initial={{ scale: 1.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}>{replied} / 6</motion.b> 已回覆</span>
          <Icon name="chevron" size={22} />
        </motion.button>
        <button className="btn primary wide" onClick={() => setTab('D', '脈絡')}>查看歷史脈絡 →</button>
      </div>
    );
  }
  if (tab === '脈絡') return <DContextTab />;
  if (tab === '影響') return <div><FxCalc /><button className="btn primary wide" onClick={() => setTab('D', '協作')}>確認待詢問部門 →</button></div>;
  if (tab === '協作') {
    const rep = (id: string) => ddr5.deptReplies.find((r) => r.dept === id);
    const n = D.repliesIn ? ddr5.deptReplies.length : 0;
    return (
      <div data-testid="d-collab">
        <h4>{D.repliesIn ? `部門回覆｜${n} / 6 已收到` : '6 個部門｜待確認資訊'}</h4>
        {ddr5.departments.map((d) => {
          const r = D.repliesIn ? rep(d.id) : undefined;
          const st = r ? r.status : D.repliesIn ? '待回覆' : D.draftsCreated ? '草稿待審' : '待詢問';
          return (
            <div key={d.id} className="collab" data-testid={`d-dept-${d.id}`}>
              <div className="row between"><b>{d.name}</b><Flash value={st}><StatusBadge s={st} /></Flash></div>
              <div className="small">{r ? r.summary : d.gap}</div>
              {r && <EvidenceChip c="D" ev={evM(`R-${d.id}`)} />}
            </div>
          );
        })}
        <p className="small muted">規則：已確認資訊不重複詢問；同收件人合併；未知收件人由 AM 確認。已收到回覆不代表事項已解決。</p>
        {!D.draftsCreated && <button className="btn primary wide" onClick={act.createDrafts} data-testid="d-create-drafts">準備 7 封內外部草稿 →</button>}
        {D.draftsCreated && !D.repliesIn && <button className="btn primary wide" onClick={act.simReplies} data-testid="d-sim-replies">模擬後續收到部門回信 →</button>}
        {D.repliesIn && <button className="btn primary wide" onClick={() => setTab('D', '草稿')}>確認條件並準備正式草稿 →</button>}
      </div>
    );
  }
  if (tab === '草稿') {
    return (
      <div data-testid="d-drafts">
        <h4>關聯草稿｜{D.drafts.filter((d) => d.status === '草稿').length} 封待審核</h4>
        {!D.draftsCreated && <button className="btn primary wide" onClick={act.createDrafts} data-testid="d-create-drafts-2">準備 7 封內外部草稿 →</button>}
        <div className="draft-list">
          {D.drafts.map((d) => (
            <button key={d.id} className={`draft-item ${D.selectedDraft === d.id ? 'sel' : ''}`} onClick={() => { setD((s) => ({ ...s, selectedDraft: d.id })); setCenter('D', { kind: 'draft', id: d.id }); }} data-testid={`d-draft-${d.id}`}>
              <span><b>{d.kind}｜{d.dept}</b><span className="small muted"> {d.lang}</span></span>
              <span className="small">{d.subject}</span>
              <StatusBadge s={d.edited && d.status === '草稿' ? '草稿（人工修改）' : d.status} />
            </button>
          ))}
        </div>
        {D.repliesIn ? <DecisionStudio /> : D.draftsCreated && <button className="btn wide" onClick={act.simReplies}>模擬後續收到部門回信 →</button>}
      </div>
    );
  }
  if (tab === '檢查') {
    const stale = !!D.check && D.check.text !== D.formal.text;
    return (
      <div data-testid="d-check">
        <h4>AI 檢查｜{D.check ? `${D.check.issues.length} 項衝突` : '尚未檢查'}</h4>
        {!D.formal.text && <p className="muted">請先在「草稿」分頁完成決策並開啟正式日文草稿。</p>}
        {stale && <div className="note warn">草稿在檢查後被修改；請重新檢查。</div>}
        {D.check?.issues.map((i, n) => (
          <div key={i.title} className="issue" data-testid="d-issue">
            <div className="issue-h"><span className="issue-n">{String(n + 1).padStart(2, '0')}</span><b>{i.title}</b></div>
            <div className="small">{i.detail}</div>
            <div>草稿：「<mark>{i.match}</mark>」</div>
            <div className="small fix">修正方向：{i.fix}</div>
            <div className="evs">{i.evidence.map((e, k) => <EvidenceChip key={k} c="D" ev={e} />)}</div>
          </div>
        ))}
        {D.check && !D.check.issues.length && !stale && <div className="note ok">無未核准條件，可由 AM 確認寄送。</div>}
        <div className="row gap">
          <button className="btn primary" disabled={!D.formal.text} onClick={() => { act.genFormal(true); setCenter('D', { kind: 'draft', id: D_FORMAL }); }}>返回草稿修正（依決策重產）</button>
          <button className="btn" disabled={!D.formal.text} onClick={act.runCheck}>重新檢查</button>
        </div>
        {D.formal.text && <SourceTrace c="D" text={D.formal.text} facts={dFacts(D.repliesIn)} />}
      </div>
    );
  }
  const sentFormal = D.sent.some((x) => x.id.startsWith('SENT-D-FORMAL'));
  return (
    <div>
      <h4>商務事項｜{follow.filter((f) => inScope(sf, f.evidence) && f.status === '已確認').length} / {follow.filter((f) => inScope(sf, f.evidence)).length} 已確認</h4>
      <div className="sim-box">
        <div><Badge tone="sim">模擬後續回信</Badge> <b>#151</b> 田中：接受原規格 3%；高階與入庫續議</div>
        <button className="btn primary" disabled={!sentFormal} onClick={act.simCustomer} data-testid="d-sim-customer">{D.customerReply ? '模擬客戶回信（已回放）' : '模擬客戶接受 3% 折扣'}</button>
        {!sentFormal && <div className="small muted">需先寄出正式回覆。</div>}
      </div>
      <FollowList items={follow} c="D" />
      <p className="small muted">規則：有明確完成證據才結案；逾期準備跟進草稿，不自動寄送。</p>
    </div>
  );
}
