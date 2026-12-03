// 共用工具：數值來源追蹤、重要標註、語意搜尋
import { useMemo, useState } from 'react';
import { attachments, attById, mailById, mailsOf } from './data';
import { useStore } from './store';
import type { CaseId, Evidence, EvidenceRef, FollowItem, Mail } from './types';
import { Badge, StatusBadge, useNav } from './ui';

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export const lit = (s: string) => new RegExp(esc(s));

function useExtra(c: CaseId): Mail[] {
  const { A, B, D } = useStore();
  return c === 'A' ? A.extraMails : c === 'B' ? B.extraMails : D.extraMails;
}

/** 證據 → 人看得懂的來源檔描述 */
export function describeRef(ref: EvidenceRef, extra: Mail[]): { icon: string; file: string; where: string } {
  if (ref.kind === 'att') {
    const a = attById(ref.id);
    return { icon: a?.type === 'xlsx' ? '📊' : '📄', file: a ? `${a.id}｜${a.fileName}` : ref.id, where: ref.cell ? `工作表「${a?.xlsx?.sheet ?? ''}」儲存格 ${ref.cell}` : ref.field ? `第 1 頁欄位「${ref.field}」` : '全檔' };
  }
  const m = mailById(ref.id, extra);
  return { icon: '✉', file: m ? `${m.id}｜${m.subjectZh ?? m.subject}` : ref.id, where: m ? `${m.fromName}・${m.date.slice(5)} ${m.time}・${m.locator}` : '' };
}

export function SourceLine({ c, ev }: { c: CaseId; ev: Evidence }) {
  const { openEvidence } = useNav();
  const extra = useExtra(c);
  const d = describeRef(ev.ref, extra);
  const loc = ev.ref.kind === 'att' ? `${ev.ref.id}${ev.ref.cell ? ' ' + ev.ref.cell : ''}${ev.ref.field ? '・' + ev.ref.field : ''}` : ev.ref.id;
  return (
    <button className="src-line" onClick={() => openEvidence(c, ev.ref)} data-testid={`src-${loc}`} title="開啟來源並反白">
      <span className="src-icon">{d.icon}</span>
      <span className="src-text"><b>{d.file}</b><span className="small muted">{d.where}{ev.ref.kind === 'mail' && ev.ref.quote ? `・「${ev.ref.quote}」` : ''}</span></span>
      <span className="src-go">↗</span>
    </button>
  );
}

// ---------------- 數值與事實來源追蹤 ----------------
export interface Fact { label: string; re: RegExp; ev: Evidence[]; show?: string }
interface Trace { value: string; label: string; ev: Evidence[] }

const NUM_RE = /NT\$\s?[\d,]+|\d{1,2}\s*月\s*\d{1,2}\s*日|\d{1,2}\/\d{1,2}(?:\s*\d{1,2}:\d{2})?|\d{1,2}:\d{2}\s*[–-]\s*\d{1,2}:\d{2}|[\d,]+\s*(?:件|箱|包|本|支|店)|\d+\s*[％%]/g;

export function traceText(text: string, facts: Fact[]) {
  const spans: [number, number][] = [];
  const traced: Trace[] = [];
  for (const f of facts) {
    const re = new RegExp(f.re.source, f.re.flags.includes('g') ? f.re.flags : f.re.flags + 'g');
    let first = true;
    for (const m of text.matchAll(re)) {
      if (!m[0]) continue;
      spans.push([m.index!, m.index! + m[0].length]);
      if (first) { traced.push({ value: f.show ?? m[0].trim(), label: f.label, ev: f.ev }); first = false; }
    }
  }
  const untraced: string[] = [];
  for (const m of text.matchAll(NUM_RE)) {
    const s = m.index!; const e = s + m[0].length;
    if (!spans.some(([a, b]) => s >= a && e <= b) && !untraced.includes(m[0].trim())) untraced.push(m[0].trim());
  }
  return { traced, untraced };
}

export function SourceTrace({ c, text, facts }: { c: CaseId; text: string; facts: Fact[] }) {
  const { traced, untraced } = useMemo(() => traceText(text, facts), [text, facts]);
  const [open, setOpen] = useState(true);
  return (
    <div className="trace" data-testid="source-trace">
      <button className="trace-h" onClick={() => setOpen(!open)} aria-expanded={open}>
        <b>數值與事實來源</b>
        <span className="small muted">{traced.length} 項可追蹤{untraced.length ? `・${untraced.length} 項無來源` : ''}</span>
        <span className="small">{open ? '▴' : '▾'}</span>
      </button>
      {open && (
        <>
          <p className="small muted">草稿中的每個數值、日期與條件都對應到原始檔；點來源即開啟該檔並反白。</p>
          {traced.map((t, i) => (
            <div key={i} className="trace-row" data-testid="trace-row">
              <div className="trace-top"><span className="trace-v">{t.value}</span><span className="small muted">{t.label}</span></div>
              {t.ev.map((e, k) => <SourceLine key={k} c={c} ev={e} />)}
            </div>
          ))}
          {untraced.length > 0 && (
            <div className="note warn small" data-testid="trace-untraced">以下數值出現在草稿，但找不到對應來源，寄出前請人工確認：<b>{untraced.join('、')}</b></div>
          )}
        </>
      )}
    </div>
  );
}

// ---------------- 重要標註 ----------------
export function StarButton({ c, k, label, text }: { c: CaseId; k: string; label?: string; text?: string }) {
  const { stars, toggleStar, notify } = useStore();
  const on = stars[c].includes(k);
  return (
    <button className={`star-btn ${on ? 'on' : ''}`} aria-pressed={on} data-testid={`star-${k}`}
      onClick={() => { toggleStar(c, k); notify({ tone: 'info', title: on ? '已取消重要標註' : '已標註為重要', body: on ? undefined : `${label ?? k}・可在右欄「重要」分頁找到` }); }}>
      {on ? `★ 已標註${text ?? '重要'}` : `☆ 標註${text ?? '重要'}`}
    </button>
  );
}

/** 標註鍵：`mail:ID`、`mail:ID@@引文`、`att:ID`、`att:ID@@G6`、`att:ID@@欄位` */
export function starRef(k: string): EvidenceRef {
  const kind = k.slice(0, k.indexOf(':'));
  const rest = k.slice(k.indexOf(':') + 1);
  const [id, sub] = rest.split('@@');
  if (kind === 'att') return sub ? (/^[A-Z]+\d+$/.test(sub) ? { kind: 'att', id, cell: sub } : { kind: 'att', id, field: sub }) : { kind: 'att', id };
  return { kind: 'mail', id, quote: sub };
}

/** 選取原信中的一段文字並標註 */
export function StarSelection({ c, id, body }: { c: CaseId; id: string; body: string }) {
  const { toggleStar, notify } = useStore();
  return (
    <button className="star-btn" onMouseDown={(e) => e.preventDefault()} data-testid="star-selection"
      onClick={() => {
        const sel = (window.getSelection()?.toString() ?? '').trim();
        if (!sel) { notify({ tone: 'warn', title: '請先反白選取一段文字', body: '在信件內容中拖曳選取要標註的段落，再按此按鈕。' }); return; }
        if (!body.includes(sel)) { notify({ tone: 'warn', title: '只能標註同一段落內的文字' }); return; }
        toggleStar(c, `mail:${id}@@${sel}`);
        notify({ tone: 'info', title: '已標註段落', body: `「${sel.slice(0, 30)}${sel.length > 30 ? '…' : ''}」・可在「重要」分頁加備註` });
      }}>☆ 標註選取段落</button>
  );
}

export function ImportantTab({ c }: { c: CaseId }) {
  const { stars, toggleStar, starNotes, setStarNote } = useStore();
  const { openEvidence } = useNav();
  const extra = useExtra(c);
  const keys = stars[c];
  return (
    <div data-testid="important-tab">
      <h4>重要標註｜{keys.length} 項</h4>
      {!keys.length && <p className="muted small">尚未標註。可標註整封信、反白的段落、試算表儲存格或 PDF 欄位，並加上備註；這裡隨時一鍵開回。</p>}
      {keys.map((k) => {
        const ref = starRef(k);
        const d = describeRef(ref, extra);
        const scope = ref.kind === 'mail' ? (ref.quote ? '段落' : '整封信') : ref.cell ? `儲存格 ${ref.cell}` : ref.field ? `欄位「${ref.field}」` : '整份檔案';
        const nk = `${c}|${k}`;
        return (
          <div key={k} className="imp-card" data-testid={`imp-${ref.id}${ref.kind === 'att' && ref.cell ? '-' + ref.cell : ''}`}>
            <div className="imp-row">
              <button className="imp-main" onClick={() => openEvidence(c, ref)}>
                <span className="src-icon">{d.icon}</span>
                <span className="src-text"><b>{d.file}</b><span className="small muted"><Badge tone="neutral">{scope}</Badge> {ref.kind === 'mail' && ref.quote ? `「${ref.quote}」` : d.where}</span></span>
              </button>
              <button className="imp-x" title="取消標註" onClick={() => toggleStar(c, k)}>★</button>
            </div>
            <input className="imp-note" placeholder="加備註（例如：這格是爭議點，會上要確認）" value={starNotes[nk] ?? ''} onChange={(e) => setStarNote(c, k, e.target.value)} data-testid="imp-note" />
          </div>
        );
      })}
    </div>
  );
}

// ---------------- 語意搜尋（本機概念詞庫＋字詞相似度） ----------------
const CONCEPTS: { keys: string[]; terms: string[]; name: string }[] = [
  { name: '費用', keys: ['錢', '費', '成本', '價', '報價', '預算', '多收', '付'], terms: ['費', '運費', '加急', 'NT$', '單價', '價格', '報價', '価格', '上限', '成本', '含運'] },
  { name: '地點／倉別', keys: ['倉', '送到', '哪裡', '地點', '收貨'], terms: ['倉', '桃園', '收貨', '入庫', '倉庫', '倉別'] },
  { name: '時間／期限', keys: ['何時', '什麼時候', '哪天', '期限', '截止', '日期', '交期', '到貨', '幾點', '多久'], terms: ['前', '期限', '到貨', '交期', '入庫', '12/', '月', '日', ':00', '納期', '時段'] },
  { name: '品質', keys: ['漏氣', '品質', '測', '檢驗', '封口', '品保'], terms: ['品保', '漏氣', '複驗', '封口', '抽測', '抽查', '包'] },
  { name: '法規', keys: ['法規', '標示', '背標', '合規'], terms: ['法規', '背標', '核對', '標示'] },
  { name: '包裝設計', keys: ['包裝', '設計', '主視覺', '顏色', 'V2', 'V3', 'v2', 'v3'], terms: ['V2', 'V3', '包裝', '主視覺', '設計', '電商圖', '立牌'] },
  { name: '核准與責任', keys: ['誰', '負責', '批准', '核准', '簽核', '同意', '決定', '拍板'], terms: ['負責', '核准', '簽核', '裁決', '同意', '特批', '主管', '確認'] },
  { name: '延期', keys: ['延', '改期', '取消', '來不及'], terms: ['延期', '改期', '取消'] },
  { name: '媒體宣傳', keys: ['媒體', '宣傳', '廣告', '行銷', '社群'], terms: ['媒體', '宣傳', '社群', '電商', '排程'] },
  { name: '折扣', keys: ['折扣', '打折', '降價', '便宜', '%', '％'], terms: ['折扣', '値引き', '%', '％', '3%'] },
  { name: '規格', keys: ['規格', '升級', '相容', '平台', '記憶體'], terms: ['規格', '升級', 'DDR5-6400', '64GB', '相容', '互換', '平台', '仕様'] },
  { name: '數量', keys: ['多少', '幾', '數量', '件', '箱', '支'], terms: ['件', '箱', '包', '本', '支', '店', '數量'] },
  { name: '印刷', keys: ['印刷', '交印', '印'], terms: ['印刷', '交印', '印刷檔'] },
  { name: '風險', keys: ['風險', '問題', '衝突', '不一致', '卡', '還沒'], terms: ['不一致', '衝突', '尚未', '未確認', '紅燈', '無法', '待'] },
  { name: '試賣', keys: ['試賣', '北區', '小規模'], terms: ['試賣', '北區', '20 店'] },
  { name: '版本', keys: ['版本', '有效', '哪一版', '最新', '訂單'], terms: ['R0', 'R1', 'Q2', 'R2', '有效', '原單', '修訂單', '版本', '取代'] },
  { name: '內部資訊', keys: ['內部', '機密', '財務'], terms: ['內部', '上限', '財務', '特批'] },
];
const STOP = /[？?。，,！!、\s]|什麼|哪些|哪個|哪|是否|有沒有|嗎|的|了|我|要|請|怎麼|目前|現在|會|被|如果|需要|可以|能|呢/g;

interface Doc { id: string; c: CaseId; text: string; title: string; kind: string; ref: EvidenceRef; follow?: FollowItem }
export function buildDocs(c: CaseId, extra: Mail[], follow: FollowItem[]): Doc[] {
  const docs: Doc[] = [];
  for (const m of mailsOf(c, extra)) {
    for (const body of [m.body, m.bodyZh].filter(Boolean) as string[]) {
      for (const s of body.split(/\n|(?<=[。！？])/).map((x) => x.trim()).filter((x) => x.length >= 6)) {
        docs.push({ id: `${c}:${m.id}:${s}`, c, text: s, title: `${m.id}｜${m.subjectZh ?? m.subject}`, kind: '郵件', ref: { kind: 'mail', id: m.id, quote: s } });
      }
    }
  }
  if (c === 'B') {
    for (const a of attachments) {
      if (a.xlsx) for (const [addr, v] of Object.entries(a.xlsx.cells)) if (v && v.trim().length >= 2) docs.push({ id: `${a.id}:${addr}`, c, text: v, title: `${a.id}｜${a.fileName} ${addr}`, kind: '試算表', ref: { kind: 'att', id: a.id, cell: addr } });
      if (a.pdf) for (const f of a.pdf.fields) docs.push({ id: `${a.id}:${f.key}`, c, text: `${f.key}：${f.value}`, title: `${a.id}｜${a.fileName}`, kind: 'PDF', ref: { kind: 'att', id: a.id, field: f.key } });
    }
  }
  for (const f of follow) if (f.evidence[0]) docs.push({ id: `F:${c}:${f.id}`, c, text: `${f.title}。${f.detail}`, title: `跟進事項｜${f.owner}・期限 ${f.due}`, kind: '跟進', ref: f.evidence[0].ref, follow: f });
  return docs;
}
const CONCEPT_NAMES = CONCEPTS.map((k) => k.name);
/** 找不到時的引導：列出可描述的主題與相近提示詞 */
function NoResult({ cases, onPick }: { cases: CaseId[]; onPick: (q: string) => void }) {
  return (
    <div className="note small" data-testid="search-empty">
      <div>找不到直接相關的內容。可以換成描述這些主題：<b>{CONCEPT_NAMES.slice(0, 10).join('、')}</b>。</div>
      <div className="search-ex">試試：{cases.flatMap((c) => SEARCH_EXAMPLES[c].slice(0, cases.length > 1 ? 1 : 4)).map((p) => <button key={p} className="ex-chip" onClick={() => onPick(p)}>{p}</button>)}</div>
    </div>
  );
}

const grams = (s: string) => { const t = s.replace(STOP, ''); const g = new Set<string>(); for (let i = 0; i < t.length - 1; i++) g.add(t.slice(i, i + 2)); return g; };

export function semanticSearch(q: string, docs: Doc[], limit = 6) {
  const concepts = CONCEPTS.filter((k) => k.keys.some((w) => q.includes(w)));
  const terms = [...new Set(concepts.flatMap((k) => k.terms))];
  const qg = grams(q);
  const wantsNumber = /多少|幾|哪天|何時|什麼時候|期限/.test(q);
  const scored = docs.map((d) => {
    const hitTerms = terms.filter((t) => d.text.includes(t));
    const dg = grams(d.text);
    const overlap = [...qg].filter((g) => dg.has(g));
    const conceptHits = concepts.filter((k) => k.terms.some((t) => d.text.includes(t))).length;
    const score = conceptHits * 3 + hitTerms.length + overlap.length * 2 + (d.kind === '跟進' ? 0.5 : 0) + (wantsNumber && /\d/.test(d.text) ? 3 : 0);
    return { d, score, hitTerms, overlap };
  }).filter((x) => x.score >= 3).sort((a, b) => b.score - a.score);
  const seen = new Set<string>(); const out: typeof scored = [];
  for (const x of scored) { const k = x.d.text; if (seen.has(k)) continue; seen.add(k); out.push(x); if (out.length >= limit) break; }
  return { results: out, concepts: concepts.map((k) => k.name) };
}

export const SEARCH_EXAMPLES: Record<CaseId, string[]> = {
  A: ['品保目前測到幾包沒漏氣？', '如果選 V3，哪些事情會被影響？', '延期要在什麼時候前通知媒體？', '北區試賣需要準備多少箱？'],
  B: ['供應商要多收多少運費？', '第一批要送到哪個倉庫？', '現在真正有效的是哪一版訂單？', '加急費誰可以核准？'],
  D: ['客戶想要多少折扣？', '財務最多能給幾 % 折扣？', '日本倉庫原本哪天入庫？', '升級規格需要客戶提供什麼？'],
};

function Marked({ text, terms }: { text: string; terms: string[] }) {
  const ts = [...new Set(terms)].filter((t) => t && (t.length >= 2 || /[%％]/.test(t))).sort((a, b) => b.length - a.length);
  if (!ts.length) return <>{text}</>;
  const parts = text.split(new RegExp(`(${ts.map(esc).join('|')})`, 'g'));
  return <>{parts.map((p, i) => (ts.includes(p) ? <mark key={i} className="hl-soft">{p}</mark> : <span key={i}>{p}</span>))}</>;
}

/** 跨專案搜尋（Ctrl+K） */
export function SearchPalette({ onClose, follow }: { onClose: () => void; follow: Record<CaseId, FollowItem[]> }) {
  const { A, B, D } = useStore();
  const { openEvidence } = useNav();
  const docs = useMemo(() => [...buildDocs('A', A.extraMails, follow.A), ...buildDocs('B', B.extraMails, follow.B), ...buildDocs('D', D.extraMails, follow.D)], [A.extraMails, B.extraMails, D.extraMails, follow]);
  const [q, setQ] = useState('');
  const [ran, setRan] = useState('');
  const res = useMemo(() => (ran ? semanticSearch(ran, docs, 8) : null), [ran, docs]);
  const run = (v: string) => { setQ(v); setRan(v.trim()); };
  const CODE: Record<CaseId, string> = { A: 'A', B: 'B', D: 'DDR5' };
  return (
    <div className="palette-back" onClick={onClose} role="presentation">
      <div className="palette" role="dialog" aria-label="跨專案搜尋" onClick={(e) => e.stopPropagation()} data-testid="palette">
        <form className="search-box" onSubmit={(e) => { e.preventDefault(); run(q); }}>
          <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === 'Escape') onClose(); }} placeholder="跨 3 個專案搜尋：用一句話描述要找的資訊…" data-testid="palette-input" />
          <button className="btn primary" type="submit">搜尋</button>
        </form>
        {!res && (
          <div className="search-ex"><span className="small muted">情境提示詞：</span>
            {(['A', 'B', 'D'] as CaseId[]).flatMap((c) => SEARCH_EXAMPLES[c].slice(0, 2).map((p) => <button key={p} className="ex-chip" onClick={() => run(p)}><b>{CODE[c]}</b> {p}</button>))}
          </div>
        )}
        {res && (
          <div className="search-res" data-testid="palette-results">
            <p className="small muted">{docs.length} 段資料・{res.concepts.length ? `理解為「${res.concepts.join('、')}」` : '依字詞相似度'}・Esc 關閉</p>
            {!res.results.length && <NoResult cases={['A', 'B', 'D']} onPick={run} />}
            {res.results.map(({ d, hitTerms, overlap }, i) => (
              <button key={d.id} className="sr" onClick={() => { openEvidence(d.c, d.ref); onClose(); }} data-testid="palette-hit">
                <span className="sr-top"><span className="sr-n">{i + 1}</span><Badge tone="neutral">{CODE[d.c]}</Badge><Badge tone="neutral">{d.kind}</Badge><span className="small muted sr-title">{d.title}</span></span>
                <span className="sr-text"><Marked text={d.text.length > 140 ? d.text.slice(0, 140) + '…' : d.text} terms={[...hitTerms, ...overlap]} /></span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export function SearchTab({ c, follow }: { c: CaseId; follow: FollowItem[] }) {
  const extra = useExtra(c);
  const { openEvidence } = useNav();
  const docs = useMemo(() => buildDocs(c, extra, follow), [c, extra, follow]);
  const [q, setQ] = useState('');
  const [ran, setRan] = useState('');
  const res = useMemo(() => (ran ? semanticSearch(ran, docs) : null), [ran, docs]);
  const run = (v: string) => { setQ(v); setRan(v.trim()); };
  return (
    <div data-testid="search-tab">
      <h4>語意搜尋｜用描述找資訊</h4>
      <form className="search-box" onSubmit={(e) => { e.preventDefault(); run(q); }}>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="例如：供應商要多收多少運費？" data-testid="search-input" />
        <button className="btn primary" type="submit" data-testid="search-run">搜尋</button>
      </form>
      <div className="search-ex">
        <span className="small muted">情境提示詞：</span>
        {SEARCH_EXAMPLES[c].map((p) => <button key={p} className="ex-chip" onClick={() => run(p)} data-testid="search-example">{p}</button>)}
      </div>
      {res && (
        <div className="search-res" data-testid="search-results">
          <p className="small muted">搜尋範圍：本專案 {docs.length} 段郵件、附件與跟進事項{res.concepts.length ? `・理解為「${res.concepts.join('、')}」` : ''}</p>
          {!res.results.length && <NoResult cases={[c]} onPick={run} />}
          {res.results.map(({ d, hitTerms, overlap }, i) => (
            <button key={d.id} className="sr" onClick={() => openEvidence(c, d.ref)} data-testid="search-hit">
              <span className="sr-top"><span className="sr-n">{i + 1}</span><Badge tone="neutral">{d.kind}</Badge><span className="small muted sr-title">{d.title}</span>{d.follow && <StatusBadge s={d.follow.status} />}</span>
              <span className="sr-text"><Marked text={d.text.length > 140 ? d.text.slice(0, 140) + '…' : d.text} terms={[...hitTerms, ...overlap]} /></span>
              <span className="small sr-go">開啟來源 ↗</span>
            </button>
          ))}
          <p className="small muted">示範環境：以本機概念詞庫與字詞相似度比對，不呼叫外部模型；結果都可點回原文。</p>
        </div>
      )}
    </div>
  );
}
