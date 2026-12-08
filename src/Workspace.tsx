import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { attById, CASES, mailById, mailsOf } from './data';
import { useStore } from './store';
import type { CaseId, Mail } from './types';
import { Badge, Highlighted, useNav } from './ui';
import { A_SPEC, aGuide, MeetingBrief, useAActions } from './caseA';
import { B_SPEC, bGuide, useBActions, VersionCompare } from './caseB';
import { D_SPEC, DeptFanout, dGuide, TermsBoard, useDActions } from './caseD';
import { DraftEditor, Preset } from './caseKit';
import { StarButton, StarSelection } from './tools';
import { Tour } from './tour';
import { AnimatePresence, motion } from 'motion/react';
import { Icon } from './icons';

export function useCaseMails(c: CaseId): Mail[] {
  const s = useStore();
  const extra = c === 'A' ? s.A.extraMails : c === 'B' ? s.B.extraMails : s.D.extraMails;
  return useMemo(() => mailsOf(c, extra), [c, extra]);
}

const sortKey = (m: Mail) => `${m.date} ${m.time}`;


// ---------------- 中欄：原信／附件 ----------------
/** 特定郵件的情境動作（單封檢視與對話窗共用） */
export function MailActions({ c, id }: { c: CaseId; id: string }) {
  const { A, B, D } = useStore();
  const { setCenter } = useNav();
  const aAct = useAActions();
  const bAct = useBActions();
  const dAct = useDActions();
  if (c === 'A' && id === 'EC-07') return <><button className="btn primary" onClick={aAct.prepare} data-testid="prepare-meeting">承諾比對 →</button>{A.ready && <button className="btn" onClick={() => setCenter('A', { kind: 'brief' })}>開啟承諾比對</button>}</>;
  if (c === 'B' && id === 'HR-08') return <><button className="btn primary" onClick={bAct.compare} data-testid="compare-versions">{B.ready ? '開啟規格版本比對' : '規格版本比對 →'}</button><button className="btn" onClick={bAct.draft} data-testid="draft-reply">產生回覆草稿</button></>;
  if (c === 'D' && id === 'SG-08') return <><button className="btn primary" onClick={dAct.analyze} data-testid="see-context">{D.ready ? '開啟條件整理' : D.asked ? '開啟六部門協作' : '展開六部門協作 →'}</button><button className="btn" onClick={dAct.genFormal} data-testid="draft-reply-en">產生英文回覆</button></>;
  return null;
}

/** 拆出「姓名 <部門>」格式的寄件者 */
function splitSender(raw: string) {
  const m = raw.match(/^(.*?)\s*<(.+)>$/);
  return m ? { who: m[1], dept: m[2] } : { who: raw, dept: '' };
}

// 問候、結尾、署名等客套句，不列入重點
const COURTESY = /^(一直以來|承蒙|您好|你好|各位好|敬啟|謝謝|感謝|再麻煩|麻煩您|請多|敬祝|順頌|此致|Best|Regards|Thanks|Dear)/i;
// 含數字、日期或請求／決策語氣的句子較可能是重點
const SIGNAL = /\d|希望|能否|是否|請|需|須|確認|提前|延後|折扣|報價|價格|單價|規格|交期|入庫|截止|裁決|放行|紅燈|核准|承諾|變更|調整/;

/** 從信件內文挑出最多 3 句重點（原文照錄、維持原順序），可直接作為反白引文 */
function keyPoints(body: string, max = 3): string[] {
  const sents = body.split(/\n|(?<=[。！？])/).map((t) => t.trim()).filter((t) => t.length >= 8 && !COURTESY.test(t));
  const hits = sents.filter((t) => SIGNAL.test(t));
  return (hits.length ? hits : sents).slice(0, max);
}

/** 部門對話窗：同一部門的往來信件依時間排成對話 */
function ThreadView({ c, group }: { c: CaseId; group: string }) {
  const mails = useCaseMails(c).filter((m) => m.group === group).sort((a, b) => sortKey(a).localeCompare(sortKey(b)));
  const { setCenter } = useNav();
  const me = CASES[c].persona;
  const people = [...new Set(mails.map((m) => m.fromName))];
  const isMine = (m: Mail) => m.fromName === me || m.from.includes(me);
  const lastMine = mails.map(isMine).lastIndexOf(true);
  // 尚未回覆：我最後一次發信之後，別人寄來的信；若我從未在此對話發信，只標最新一封
  const unreplied = new Set(lastMine >= 0 ? mails.slice(lastMine + 1).filter((m) => !isMine(m)).map((m) => m.id) : mails.length && !isMine(mails[mails.length - 1]) ? [mails[mails.length - 1].id] : []);
  const latest = mails[mails.length - 1];
  const latestName = splitSender(latest?.fromName || latest?.from || '');
  const points = latest ? keyPoints(latest.bodyZh ?? latest.body) : [];
  let lastDay = '';
  return (
    <div className="mail thread-view" data-testid={`thread-${group}`}>
      <div className="thread-head">
        <div>
          <div className="eyebrow">部門對話窗｜{CASES[c].project}</div>
          <h2 className="mail-subject" style={{ margin: 0 }}>{group}</h2>
          <div className="small muted">{mails.length} 封・參與者：{people.join('、')}</div>
        </div>
        <span className="small muted">右側＝{me}（你）</span>
      </div>
      {latest && (
        <div className="thread-sum" data-testid="thread-summary">
          <div className="ts-head">
            <span className="ts-tag">AI 摘要</span>
            <span className="ts-meta">{mails.length} 封往來・{mails[0].date.slice(5)} – {latest.date.slice(5)}</span>
          </div>
          <div className="ts-latest">
            <div className="ts-who"><span className="ts-k">最新</span><b>{latestName.who}</b>{latestName.dept && <span className="ts-dept">{latestName.dept}</span>}<span className="ts-time">{latest.date.slice(5)} {latest.time}</span></div>
            <div className="ts-subj">{latest.subjectZh ?? latest.subject}</div>
            {points.length > 0 && (
              <ul className="ts-points" data-testid="thread-points">
                {points.map((p, i) => (
                  <li key={i}>
                    <button className="ts-point" onClick={() => setCenter(c, { kind: 'mail', id: latest.id, quote: p })} title="開啟原信並反白此段">{p}</button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          {unreplied.size > 0
            ? <div className="ts-status todo" data-testid="thread-unreplied"><span className="ts-ico">⚑</span>{unreplied.size} 封待你回覆或處理：{[...unreplied].map((id) => <button key={id} className="ts-id" onClick={() => setCenter(c, { kind: 'mail', id })}>{id}</button>)}</div>
            : <div className="ts-status ok"><span className="ts-ico">✓</span>最新一封由你發出，等待對方回覆</div>}
        </div>
      )}
      {mails.map((m) => {
        const day = m.date.slice(5);
        const sep = day !== lastDay; lastDay = day;
        const mine = isMine(m);
        const body = m.bodyZh ?? m.body;
        return (
          <div key={m.id}>
            {sep && <div className="day-sep">— {day} —</div>}
            <div className={`bubble-row ${mine ? 'me' : ''}`}>
              <div className={`bubble ${m.simulated ? 'sim' : ''} ${unreplied.has(m.id) ? 'todo' : ''}`} data-testid={`bubble-${m.id}`}>
                <div className="bubble-meta"><b>{m.fromName}</b><span>{m.time}</span>{m.simulated && <Badge tone="sim">模擬追加</Badge>}{m.bodyZh && <Badge tone="neutral">中文翻譯（示範預置）</Badge>}{unreplied.has(m.id) && <Badge tone="wait">待回覆</Badge>}</div>
                <div className="bubble-subj">{m.subjectZh ?? m.subject}</div>
                <div className="bubble-body">{body}</div>
                <div className="bubble-foot">
                  {m.attachments.map((a) => <button key={a.id} className="att-chip" onClick={() => setCenter(c, { kind: 'att', id: a.id })}>📎 {a.fileName}</button>)}
                  <MailActions c={c} id={m.id} />
                  <button className="btn ghost sm" onClick={() => setCenter(c, { kind: 'mail', id: m.id })} data-testid={`bubble-open-${m.id}`}>單封檢視</button>
                </div>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function MailView({ c, id, quote }: { c: CaseId; id: string; quote?: string }) {
  const { A, B, D, setD } = useStore();
  const extra = c === 'A' ? A.extraMails : c === 'B' ? B.extraMails : D.extraMails;
  const m = mailById(id, extra);
  const { nav, setCenter } = useNav();
  const { setA, stars, toggleStar, notify } = useStore();
  const isEn = m?.lang === 'EN';
  const [menu, setMenu] = useState(false);
  // 使用者手動切換原文／翻譯時以其選擇為準，不再依反白引文自動切回；換信或換引文時重設
  const [pickedLang, setPickedLang] = useState<'ORIG' | 'ZH' | null>(null);
  useEffect(() => setPickedLang(null), [id, quote]);
  // 電商：開啟原承諾信（EC-02）即完成「回到原承諾來源」
  useEffect(() => {
    if (c === 'A' && id === 'EC-02') setA((s) => (s.seenPromise ? s : { ...s, seenPromise: true }));
  }, [c, id, setA]);
  useEffect(() => {
    if (m && quote && !m.body.includes(quote) && !(m.bodyZh ?? '').includes(quote)) console.warn('[evidence] 引文不在原信中', id, quote);
  }, [m, id, quote]);
  if (!m) return <p className="muted pad">找不到郵件 {id}</p>;
  const hasZh = !!m.bodyZh;
  // 英文原信預設顯示原文；中文翻譯為示範預置內容
  let lang: 'ORIG' | 'ZH' = pickedLang ?? (c === 'D' && D.lang === 'ZH' ? 'ZH' : isEn ? 'ORIG' : 'ZH');
  if (hasZh && quote && !pickedLang) {
    const inOrig = m.body.includes(quote); const inZh = m.bodyZh!.includes(quote);
    if (lang === 'ZH' && !inZh && inOrig) lang = 'ORIG';
    if (lang === 'ORIG' && !inOrig && inZh) lang = 'ZH';
  }
  const body = hasZh && lang === 'ZH' ? m.bodyZh! : m.body;
  const subject = hasZh && lang === 'ZH' && m.subjectZh ? m.subjectZh : m.subject;
  const setLang = (l: 'ORIG' | 'ZH') => { setPickedLang(l); if (c === 'D') setD((s) => ({ ...s, lang: l === 'ZH' ? 'ZH' : 'EN', seenZh: s.seenZh || l === 'ZH' })); };
  const fileUrl = m.source ? `${import.meta.env.BASE_URL}${m.source}#page=${m.page}` : '';
  // 寄件人：「姓名 <單位>」或「單位／姓名」兩種格式都拆成姓名＋單位
  const angle = (m.fromName || m.from).match(/^(.*?)\s*<(.+)>$/);
  const who = angle ? angle[1] : m.fromName || m.from;
  const whoDetail = angle ? angle[2] : m.from !== who ? m.from.replace(who, '').replace(/^[\s／/<]+|[\s／/>]+$/g, '') : '';
  const starKey = `mail:${m.id}`;
  const starred = stars[c].includes(starKey);
  return (
    <div className="mail mv" data-testid={`mailview-${m.id}`}>
      <div className="mv-head">
        <button className="mv-icon" onClick={() => setCenter(c, { kind: 'thread', group: m.group })} title={`回到「${m.group}」對話`} aria-label="回到部門對話"><Icon name="back" /></button>
        <h2 className="mail-subject">{subject}</h2>
        <motion.button className={`mv-icon mv-star ${starred ? 'on' : ''}`} onClick={() => { toggleStar(c, starKey); notify({ tone: 'info', title: starred ? '已取消重要標註' : '已標註為重要', body: starred ? undefined : '可在右欄「重要」分頁找到' }); }} aria-pressed={starred} title={starred ? '取消重要標註' : '標註整封信為重要'} whileTap={{ scale: 0.8 }} data-testid={`star-mail:${m.id}`}><Icon name="star" fill={starred} /></motion.button>
        <div className="mv-menu-wrap">
          <button className="mv-icon" onClick={() => setMenu(!menu)} aria-expanded={menu} aria-label="更多動作" data-testid="mail-more"><Icon name="more" /></button>
          <AnimatePresence>
            {menu && (
              <motion.div className="mv-menu" initial={{ opacity: 0, y: -6, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -6, scale: 0.96 }} transition={{ duration: 0.15 }} onMouseLeave={() => setMenu(false)}>
                <button onClick={() => { setMenu(false); setCenter(c, { kind: 'thread', group: m.group }); }}><Icon name="thread" size={16} />看「{m.group}」完整對話</button>
                {fileUrl && <a href={fileUrl} target="_blank" rel="noreferrer" onClick={() => setMenu(false)}><Icon name="file" size={16} />開啟原始 PDF</a>}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
      <div className="mv-from">
        <span className="mv-avatar">{who.slice(0, 1)}</span>
        <div className="mv-who">
          <div><b>{who}</b>{whoDetail && <span className="muted"> &lt;{whoDetail}&gt;</span>}</div>
          <div className="small muted">寄給：{m.to}</div>
        </div>
        <div className="mv-date">
          <span>{m.date.replace(/-/g, '/')} {m.time}</span>
          <span className="small muted">台北時間{m.lang ? `・${m.lang}` : ''}{m.simulated && <> <Badge tone="sim">模擬追加</Badge></>}</span>
        </div>
      </div>
      <div className="mv-tools">
        {hasZh && (
          <div className="seg" role="tablist">
            <button className={lang === 'ORIG' ? 'on' : ''} onClick={() => setLang('ORIG')} data-testid="lang-orig">原始郵件 {m.lang ?? ''}{lang === 'ORIG' && <motion.i className="seg-pill" layoutId="lang-pill" />}</button>
            <button className={lang === 'ZH' ? 'on' : ''} onClick={() => setLang('ZH')} data-testid="lang-zh">中文翻譯 ZH{lang === 'ZH' && <motion.i className="seg-pill" layoutId="lang-pill" />}</button>
          </div>
        )}
        {hasZh && lang === 'ZH' && <Preset what="示範預置翻譯" />}
        <span className="mv-tools-r"><StarSelection c={c} id={m.id} body={body} /></span>
      </div>
      <motion.div className="mail-body" data-testid="mail-body" key={lang} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.25 }}><Highlighted text={body} quote={quote} focus={nav.focus} /></motion.div>
      <div className="mail-actions">
        <MailActions c={c} id={m.id} />
        {quote && m.id !== CASES[c].entry && <button className="btn" onClick={() => setCenter(c, { kind: 'mail', id: CASES[c].entry })}>返回 {CASES[c].entry}</button>}
        <button className="btn ghost" onClick={() => setCenter(c, { kind: 'thread', group: m.group })} data-testid="open-thread">看「{m.group}」完整對話 →</button>
      </div>
      <div className="mv-att">
        <span className="mv-att-l"><Icon name="clip" size={16} />附件（{m.attachments.length}）</span>
        <span className="mv-att-list">
          {m.attachments.length === 0 && <span className="small muted">此信無附件</span>}
          {m.attachments.map((a) => (
            <button key={a.id} className="att-chip" onClick={() => setCenter(c, { kind: 'att', id: a.id })} data-testid={`open-att-${a.id}`}><Icon name="file" size={15} />{a.fileName}</button>
          ))}
        </span>
        {fileUrl && <a className="mv-icon" href={fileUrl} target="_blank" rel="noreferrer" title="開啟原始 PDF" aria-label="開啟原始 PDF"><Icon name="download" /></a>}
      </div>
      <div className="source-line">來源：{m.locator}</div>
    </div>
  );
}

/** 試算表欄位：依資料範圍（例：A1:C11）展開 */
function rangeOf(range: string) {
  const [, c1, r1, c2, r2] = range.match(/^([A-Z]+)(\d+):([A-Z]+)(\d+)$/) ?? [];
  const cols: string[] = [];
  for (let k = c1.charCodeAt(0); k <= c2.charCodeAt(0); k++) cols.push(String.fromCharCode(k));
  return { cols, rows: Array.from({ length: Number(r2) - Number(r1) + 1 }, (_, i) => i + Number(r1)) };
}
function inMerge(addr: string, merges: string[]): string | null {
  const col = addr.replace(/\d+/g, ''); const row = Number(addr.replace(/\D+/g, ''));
  for (const m of merges) {
    const [a, b] = m.split(':');
    const r1 = Number(a.replace(/\D+/g, '')); const r2 = Number(b.replace(/\D+/g, ''));
    const c1 = a.replace(/\d+/g, ''); const c2 = b.replace(/\d+/g, '');
    if (row >= r1 && row <= r2 && col >= c1 && col <= c2) return a;
  }
  return null;
}
const TYPE_LABEL = { pdf: 'PDF', docx: 'Word 文件（DOCX）', xlsx: 'Excel 試算表（XLSX）' } as const;

function AttachmentView({ id, cell, field }: { id: string; cell?: string; field?: string }) {
  const a = attById(id);
  const { nav, setCenter } = useNav();
  if (!a) return <p className="muted pad" data-testid="att-missing">找不到附件 {id}：檔案不存在或尚未建立索引，未讀取任何內容。</p>;
  const fileUrl = `${import.meta.env.BASE_URL}${a.url}`;
  const target = cell && a.xlsx ? inMerge(cell, a.xlsx.merges) ?? cell : cell;
  const where = a.xlsx ? `工作表「${a.xlsx.sheet}」${target ? ' 儲存格 ' + target : ''}` : field ? `章節「${field}」` : '全文';
  return (
    <div className="mail" data-testid={`attview-${a.id}`}>
      <div className="eyebrow">附件 {a.id}・{TYPE_LABEL[a.type]}{a.lang === 'EN' ? '・英文' : ''}・已解析內容</div>
      <h2 className="mail-subject">{a.fileName}</h2>
      <div className="row gap">
        {a.mailId && <button className="btn" onClick={() => setCenter(a.case, { kind: 'mail', id: a.mailId! })} data-testid="open-origin-mail">開啟原信 {a.mailId}</button>}
        <a className="btn ghost" href={fileUrl} download={a.fileName} data-testid="att-download">下載原始檔</a>
        {a.type === 'pdf' && <a className="btn ghost" href={fileUrl} target="_blank" rel="noreferrer">在新分頁開啟</a>}
        <StarButton c={a.case} k={`att:${a.id}`} label={a.fileName} />
        {target && <StarButton c={a.case} k={`att:${a.id}@@${target}`} label={`${a.id} 儲存格 ${target}`} text={`儲存格 ${target}`} />}
        {field && <StarButton c={a.case} k={`att:${a.id}@@${field}`} label={`${a.id} 章節 ${field}`} text={`章節「${field}」`} />}
        {cell && <Badge tone="neutral">定位 {cell}{cell !== target ? `（合併儲存格 ${target}）` : ''}</Badge>}
        {field && <Badge tone="neutral">定位 章節「{field}」</Badge>}
      </div>
      {a.xlsx && (() => {
        const x = a.xlsx; const { cols, rows } = rangeOf(x.range);
        return (
          <div className="sheet-wrap">
            <table className="sheet" data-testid="sheet">
              <thead><tr><th />{cols.map((c) => <th key={c}>{c}</th>)}</tr></thead>
              <tbody>
                {rows.map((r) => {
                  const tds = [];
                  for (let ci = 0; ci < cols.length; ci++) {
                    const addr = `${cols[ci]}${r}`;
                    const mStart = inMerge(addr, x.merges);
                    if (mStart && mStart !== addr) continue;
                    let span = 1;
                    if (mStart === addr) { const mm = x.merges.find((y) => y.startsWith(addr + ':'))!; span = cols.indexOf(mm.split(':')[1].replace(/\d+/g, '')) - ci + 1; }
                    const v = x.cells[addr] ?? '';
                    const hit = target === addr;
                    tds.push(<td key={addr} colSpan={span} className={`${hit ? 'cell-hit' : ''} ${r <= 2 ? 'cell-h' : ''} cell-click`} data-addr={addr} data-testid={hit ? 'cell-hit' : `cell-${addr}`} onClick={() => setCenter(a.case, { kind: 'att', id: a.id, cell: addr })} title="點選定位此格（可標註）">
                      {hit ? <span key={nav.focus} className="hl-cell">{v || '（空白）'}</span> : v}
                    </td>);
                  }
                  return <tr key={r}><th>{r}</th>{tds}</tr>;
                })}
              </tbody>
            </table>
          </div>
        );
      })()}
      {a.doc && (
        <div className={`pdf-page doc-${a.type}`} data-testid="pdf-page" lang={a.lang === 'EN' ? 'en' : 'zh-Hant'}>
          <div className="pdf-sub">{a.doc.title}</div>
          <div className="muted small">{a.doc.meta}</div>
          {a.doc.sections.map((sec) => (
            <section key={sec.heading} className={`doc-sec ${field === sec.heading ? 'field-hit' : ''}`} data-testid={field === sec.heading ? 'field-hit' : undefined}>
              <button className="doc-h" onClick={() => setCenter(a.case, { kind: 'att', id: a.id, field: sec.heading })} title="定位此章節（可標註）">{sec.heading}</button>
              {sec.paragraphs.map((t, i) => <p key={i}>{field === sec.heading ? <mark key={nav.focus} className="hl">{t}</mark> : t}</p>)}
            </section>
          ))}
        </div>
      )}
      <div className="source-line">來源：{a.fileName}・{where}（內容由原始檔解析，與下載檔一致）</div>
    </div>
  );
}

/** 中欄內容（信件、附件、對話、分析、草稿）；收件匣下方工作區也共用 */
export function CenterBody({ c }: { c: CaseId }) {
  const { nav } = useNav();
  const v = nav.center[c];
  if (v.kind === 'mail') return <MailView c={c} id={v.id} quote={v.quote} />;
  if (v.kind === 'att') return <AttachmentView id={v.id} cell={v.cell} field={v.field} />;
  if (c === 'D' && v.kind === 'compare') return <DeptFanout />;
  if (v.kind === 'brief' || v.kind === 'compare') return c === 'A' ? <MeetingBrief /> : c === 'B' ? <VersionCompare /> : <TermsBoard />;
  if (v.kind === 'thread') return <ThreadView c={c} group={v.group} />;
  return <DraftEditor spec={c === 'A' ? A_SPEC : c === 'B' ? B_SPEC : D_SPEC} />;
}


// ---------------- 右欄：AI 工作區 ----------------

// ---------------- 情境進度 ----------------
export function useGuide(c: CaseId) {
  const s = useStore();
  const { nav } = useNav();
  const v = nav.center[c];
  const cid = v.kind === 'mail' ? v.id : '';
  return c === 'A' ? aGuide(s.A, cid) : c === 'B' ? bGuide(s.B, cid) : dGuide(s.D, cid);
}

/** 收件匣頂列的「自動演示」按鈕：逐步操作介面並說明 */
export function GuideBar({ c }: { c: CaseId; inline?: boolean }) {
  const steps = useGuide(c);
  const { resetCase, notify } = useStore();
  const { setNav, setCenter, setTab } = useNav();
  const aAct = useAActions();
  const bAct = useBActions();
  const dAct = useDActions();
  const cur = steps.findIndex((st) => !st.done);
  const [demo, setDemo] = useState(false);
  const [tourKey, setTourKey] = useState(0);
  const draftId = c === 'A' ? A_SPEC.draftId : c === 'B' ? B_SPEC.draftId : D_SPEC.draftId;
  const toDraft = () => { setCenter(c, { kind: 'draft', id: draftId }); setTab(c, '檢查'); };
  // 每一步的「帶我去」：切到對應畫面，必要時直接執行 AI 動作
  const go = (i: number) => {
    const tail = [c === 'A' ? aAct.createNotice : c === 'B' ? bAct.draft : dAct.genFormal, toDraft, toDraft, () => setTab(c, '跟進')];
    const head: Record<CaseId, (() => void)[]> = {
      A: [() => setCenter('A', { kind: 'mail', id: 'EC-07' }), aAct.prepare, () => setCenter('A', { kind: 'mail', id: 'EC-02', quote: '我們會在今日 18:00 前完成修復' })],
      B: [() => setCenter('B', { kind: 'mail', id: 'HR-08' }), bAct.compare, () => setCenter('B', { kind: 'att', id: 'HR-F03', field: '3. 請假管理' })],
      D: [() => setCenter('D', { kind: 'mail', id: 'SG-08' }), () => setCenter('D', { kind: 'mail', id: 'SG-08' }), dAct.fanOut, dAct.sendAsks],
    };
    [...head[c], ...tail][i]?.();
  };
  const resetNow = () => {
    resetCase(c);
    setNav((n) => ({ ...n, center: { ...n.center, [c]: { kind: 'mail', id: CASES[c].entry } }, tab: { ...n.tab, [c]: '摘要' }, scope: { ...n.scope, [c]: 'project' } }));
  };
  const replay = () => {
    resetNow();
    window.scrollTo({ top: 0 });
    notify({ tone: 'info', title: `重新演示：${CASES[c].short}`, body: '已重置此專案的演示狀態，從第 1 步開始。' });
    window.setTimeout(() => setTourKey((k) => k + 1), 250);
  };
  const toggleDemo = () => {
    if (!demo && cur < 0) { replay(); setDemo(true); return; }
    setDemo(!demo);
  };
  return (
    <>
      {/* 演示進行中隱藏浮動按鈕，避免擋住控制列；結束或暫停改用控制列上的 ✕、⏸ */}
      {!demo && <DemoFab on={demo} onClick={toggleDemo} title={`自動演示：${CASES[c].short}（可拖曳移動）`} />}
      {demo && <Tour key={`${c}-${tourKey}`} c={c} steps={steps} cur={cur} go={go} onExit={() => setDemo(false)} onReplay={replay} />}
    </>
  );
}

/** 自動演示的浮動按鈕：只顯示 ▶／■ 圖示，可拖曳到任何位置（位置會記住） */
const FAB_KEY = 'rework.demo.v3.demoFab';
function DemoFab({ on, onClick, title }: { on: boolean; onClick: () => void; title: string }) {
  const [pos, setPos] = useState<{ x: number; y: number }>(() => {
    try { const p = JSON.parse(localStorage.getItem(FAB_KEY) || 'null'); if (p && typeof p.x === 'number') return p; } catch { /* 忽略 */ }
    return { x: window.innerWidth - 84, y: window.innerHeight - 150 };
  });
  const drag = useRef<{ dx: number; dy: number; sx: number; sy: number; moved: boolean } | null>(null);
  const clamp = (p: { x: number; y: number }) => ({ x: Math.min(Math.max(8, p.x), window.innerWidth - 60), y: Math.min(Math.max(8, p.y), window.innerHeight - 60) });
  useEffect(() => {
    const fit = () => setPos((p) => clamp(p));
    fit(); window.addEventListener('resize', fit); return () => window.removeEventListener('resize', fit);
  }, []);
  const down = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { dx: e.clientX - pos.x, dy: e.clientY - pos.y, sx: e.clientX, sy: e.clientY, moved: false };
  };
  const move = (e: React.PointerEvent<HTMLButtonElement>) => {
    const d = drag.current; if (!d) return;
    if (!d.moved && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) < 5) return;
    d.moved = true;
    setPos(clamp({ x: e.clientX - d.dx, y: e.clientY - d.dy }));
  };
  const up = () => {
    const d = drag.current; drag.current = null;
    if (!d) return;
    if (d.moved) { try { localStorage.setItem(FAB_KEY, JSON.stringify(pos)); } catch { /* 忽略 */ } return; }
    onClick();
  };
  return createPortal(
    <button className={`demo-fab ${on ? 'on' : ''}`} style={{ left: pos.x, top: pos.y }} onPointerDown={down} onPointerMove={move} onPointerUp={up}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onClick(); } }}
      title={title} aria-label={title} aria-pressed={on} data-testid="demo-toggle">
      <span aria-hidden="true">{on ? '■' : '▶'}</span>
    </button>,
    document.body,
  );
}
