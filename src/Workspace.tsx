import { useEffect, useMemo, useRef, useState } from 'react';
import { attById, CASES, mailById, mailsOf } from './data';
import { useStore } from './store';
import type { CaseId, Mail } from './types';
import { Badge, Highlighted, useConfirm, useNav } from './ui';
import { aGuide, aGuideView, ANoticeEditor, MeetingBrief, useAActions } from './caseA';
import { GuidePanel } from './guidePanel';
import { BDraftEditor, bGuide, useBActions, VersionCompare } from './caseB';
import { DDraftEditor, dGuide } from './caseD';
import { StarButton, StarSelection } from './tools';
import { ACTOR_LABEL, ACTORS, actorCls, Tour } from './tour';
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
  const { A } = useStore();
  const { setCenter, setTab } = useNav();
  const aAct = useAActions();
  const bAct = useBActions();
  if (c === 'A' && id === 'D-13') return <><button className="btn primary" onClick={aAct.prepare} data-testid="prepare-meeting">簽回前核對 →</button>{A.briefReady && <button className="btn" onClick={() => setCenter('A', { kind: 'brief' })}>開啟簽回前核對摘要</button>}</>;
  if (c === 'B' && id === 'B-10') return <><button className="btn primary" onClick={bAct.compare} data-testid="compare-versions">版本比對 →</button><button className="btn" onClick={bAct.draft} data-testid="draft-reply">產生回覆草稿</button></>;
  if (c === 'D' && id === '#142') return <button className="btn primary" onClick={() => setTab('D', '脈絡')} data-testid="see-context">查看歷史脈絡 →</button>;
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
  const { setA } = useStore();
  useEffect(() => {
    if (c === 'A' && mails.some((m) => m.id === 'D-12')) setA((s) => (s.seenDecision ? s : { ...s, seenDecision: true }));
  }, [c, mails, setA]);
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
            <div className="ts-who"><span className="ts-k">最新</span><b>{latestName.who}</b>{latestName.dept && <span className="ts-dept">{latestName.dept}</span>}<span className="ts-time">{latest.date.slice(5)} {latest.time}・{latest.id}</span></div>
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
                <div className="bubble-meta"><b>{m.fromName}</b><span>{m.time}</span><span>{m.id}</span>{m.simulated && <Badge tone="sim">模擬追加</Badge>}{m.bodyZh && <Badge tone="neutral">中文翻譯</Badge>}{unreplied.has(m.id) && <Badge tone="wait">待回覆</Badge>}</div>
                <div className="bubble-subj">{m.subjectZh ?? m.subject}</div>
                <div className="bubble-body">{body}</div>
                <div className="bubble-foot">
                  {m.attachments.map((a) => <button key={a.id} className="att-chip" onClick={() => setCenter(c, { kind: 'att', id: a.id })}>📎 {a.id}</button>)}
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
  const [menu, setMenu] = useState(false);
  // 使用者手動切換原文／翻譯時以其選擇為準，不再依反白引文自動切回；換信或換引文時重設
  const [pickedLang, setPickedLang] = useState<'JP' | 'ZH' | null>(null);
  useEffect(() => setPickedLang(null), [id, quote]);
  useEffect(() => {
    if (c === 'A' && id === 'D-12') setA((s) => (s.seenDecision ? s : { ...s, seenDecision: true }));
  }, [c, id, setA]);
  useEffect(() => {
    if (m && quote && !m.body.includes(quote) && !(m.bodyZh ?? '').includes(quote)) console.warn('[evidence] 引文不在原信中', id, quote);
  }, [m, id, quote]);
  if (!m) return <p className="muted pad">找不到郵件 {id}</p>;
  const hasZh = !!m.bodyZh;
  let lang: 'JP' | 'ZH' = c === 'D' ? D.lang : 'ZH';
  if (hasZh && quote && !pickedLang) {
    const inJp = m.body.includes(quote); const inZh = m.bodyZh!.includes(quote);
    if (lang === 'ZH' && !inZh && inJp) lang = 'JP';
    if (lang === 'JP' && !inJp && inZh) lang = 'ZH';
  }
  const body = hasZh && lang === 'ZH' ? m.bodyZh! : m.body;
  const subject = hasZh && lang === 'ZH' && m.subjectZh ? m.subjectZh : m.subject;
  const setLang = (l: 'JP' | 'ZH') => { setPickedLang(l); setD((s) => ({ ...s, lang: l, seenZh: s.seenZh || l === 'ZH' })); };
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
        <h2 className="mail-subject"><span className="mv-id">{m.id}</span>{subject}</h2>
        <motion.button className={`mv-icon mv-star ${starred ? 'on' : ''}`} onClick={() => { toggleStar(c, starKey); notify({ tone: 'info', title: starred ? '已取消重要標註' : '已標註為重要', body: starred ? undefined : `${m.id}・可在右欄「重要」分頁找到` }); }} aria-pressed={starred} title={starred ? '取消重要標註' : '標註整封信為重要'} whileTap={{ scale: 0.8 }} data-testid={`star-mail:${m.id}`}><Icon name="star" fill={starred} /></motion.button>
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
          <span className="small muted">台北時間{m.lang ? `・${m.lang}` : ''}{m.simulated && <> <Badge tone="sim">模擬追加</Badge></>}{m.synthetic && <> <Badge tone="neutral">合成內文</Badge></>}</span>
        </div>
      </div>
      <div className="mv-tools">
        {hasZh && (
          <div className="seg" role="tablist">
            <button className={lang === 'JP' ? 'on' : ''} onClick={() => setLang('JP')} data-testid="lang-jp">原始郵件 JP{lang === 'JP' && <motion.i className="seg-pill" layoutId="lang-pill" />}</button>
            <button className={lang === 'ZH' ? 'on' : ''} onClick={() => setLang('ZH')} data-testid="lang-zh">中文翻譯 ZH{lang === 'ZH' && <motion.i className="seg-pill" layoutId="lang-pill" />}</button>
          </div>
        )}
        <span className="mv-tools-r"><StarSelection c={c} id={m.id} body={body} /></span>
      </div>
      <motion.div className="mail-body" data-testid="mail-body" key={lang} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.25 }}><Highlighted text={body} quote={quote} focus={nav.focus} /></motion.div>
      <div className="mail-actions">
        <MailActions c={c} id={m.id} />
        {(nav.tab[c] === '脈絡' || quote) && c === 'D' && m.id !== '#142' && <button className="btn" onClick={() => setCenter('D', { kind: 'mail', id: '#142' })}>返回 #142</button>}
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

const COLS = ['B', 'C', 'D', 'E', 'F', 'G'];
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

function AttachmentView({ id, cell, field }: { id: string; cell?: string; field?: string }) {
  const a = attById(id);
  const { nav, setCenter } = useNav();
  const { setA } = useStore();
  useEffect(() => {
    if (id === 'D-F12') setA((s) => (s.seenDecision ? s : { ...s, seenDecision: true }));
  }, [id, setA]);
  if (!a) return <p className="muted pad">找不到附件 {id}</p>;
  const fileUrl = `${import.meta.env.BASE_URL}${a.url}`;
  const target = cell && a.xlsx ? inMerge(cell, a.xlsx.merges) ?? cell : cell;
  return (
    <div className="mail" data-testid={`attview-${a.id}`}>
      <div className="eyebrow">附件 {a.id}・{a.type.toUpperCase()}{a.type === 'xlsx' ? `・工作表「${a.xlsx!.sheet}」` : '・第 1 頁'}</div>
      <h2 className="mail-subject">{a.fileName}</h2>
      <div className="row gap">
        {a.mailId && <button className="btn" onClick={() => setCenter(a.case, { kind: 'mail', id: a.mailId! })} data-testid="open-origin-mail">開啟原信 {a.mailId}</button>}
        <a className="btn ghost" href={fileUrl} target="_blank" rel="noreferrer">下載／開啟原始檔</a>
        <StarButton c={a.case} k={`att:${a.id}`} label={a.fileName} />
        {target && <StarButton c={a.case} k={`att:${a.id}@@${target}`} label={`${a.id} 儲存格 ${target}`} text={`儲存格 ${target}`} />}
        {field && <StarButton c={a.case} k={`att:${a.id}@@${field}`} label={`${a.id} 欄位 ${field}`} text={`欄位「${field}」`} />}
        {cell && <Badge tone="neutral">定位 {cell}{cell !== target ? `（合併儲存格 ${target}）` : ''}</Badge>}
        {field && <Badge tone="neutral">定位 第 1 頁「{field}」</Badge>}
      </div>
      {a.xlsx && (
        <div className="sheet-wrap">
          <table className="sheet" data-testid="sheet">
            <thead><tr><th />{COLS.map((c) => <th key={c}>{c}</th>)}</tr></thead>
            <tbody>
              {Array.from({ length: 13 }, (_, i) => i + 2).map((r) => {
                const tds = [];
                for (let ci = 0; ci < COLS.length; ci++) {
                  const addr = `${COLS[ci]}${r}`;
                  const mStart = inMerge(addr, a.xlsx!.merges);
                  if (mStart && mStart !== addr) continue;
                  let span = 1;
                  if (mStart === addr) {
                    const mm = a.xlsx!.merges.find((x) => x.startsWith(addr + ':'))!;
                    span = COLS.indexOf(mm.split(':')[1].replace(/\d+/g, '')) - ci + 1;
                  }
                  const v = a.xlsx!.cells[addr] ?? '';
                  const hit = target === addr;
                  tds.push(<td key={addr} colSpan={span} className={`${hit ? 'cell-hit' : ''} ${r === 5 ? 'cell-h' : ''} cell-click`} data-addr={addr} data-testid={hit ? 'cell-hit' : `cell-${addr}`} onClick={() => setCenter(a.case, { kind: 'att', id: a.id, cell: addr })} title="點選定位此格（可標註）">
                    {hit ? <span key={nav.focus} className="hl-cell">{v || '（空白）'}</span> : v}
                  </td>);
                }
                return <tr key={r}><th>{r}</th>{tds}</tr>;
              })}
            </tbody>
          </table>
        </div>
      )}
      {a.pdf && (
        <div className="pdf-page" data-testid="pdf-page">
          <div className="pdf-id">{a.pdf.docId}</div>
          <div className="pdf-sub">{a.pdf.subject}</div>
          <div className="muted small">{a.pdf.meta}</div>
          <table className="tbl compact">
            <tbody>{a.pdf.fields.map((f) => (
              <tr key={f.key} className={field === f.key ? 'field-hit' : ''} data-testid={field === f.key ? 'field-hit' : undefined}>
                <th>{f.key}</th><td>{field === f.key ? <mark key={nav.focus} className="hl">{f.value}</mark> : f.value}</td>
              </tr>
            ))}</tbody>
          </table>
          <div className="muted small">RE:WORK AI／合成郵件附件・時間為台北時間・第 1 頁</div>
        </div>
      )}
      <div className="source-line">來源：{a.fileName}{a.type === 'xlsx' ? ` 工作表「${a.xlsx!.sheet}」${cell ? ' 儲存格 ' + cell : ''}` : ' 第 1 頁'}</div>
    </div>
  );
}

/** 中欄內容（信件、附件、對話、摘要、版本比對、草稿）；收件匣下方工作區也共用 */
export function CenterBody({ c }: { c: CaseId }) {
  const { nav } = useNav();
  const v = nav.center[c];
  if (v.kind === 'mail') return <MailView c={c} id={v.id} quote={v.quote} />;
  if (v.kind === 'att') return <AttachmentView id={v.id} cell={v.cell} field={v.field} />;
  if (v.kind === 'brief') return <MeetingBrief />;
  if (v.kind === 'compare') return <VersionCompare />;
  if (v.kind === 'thread') return <ThreadView c={c} group={v.group} />;
  return c === 'A' ? <ANoticeEditor /> : c === 'B' ? <BDraftEditor /> : <DDraftEditor id={v.id} />;
}


// ---------------- 右欄：AI 工作區 ----------------

// ---------------- 情境進度 ----------------
export function useGuide(c: CaseId) {
  const s = useStore();
  const { nav } = useNav();
  const v = nav.center[c];
  const cid = v.kind === 'mail' ? v.id : '';
  return c === 'A' ? aGuide(s.A, cid) : c === 'B' ? bGuide(s.B, cid) : dGuide(s.D);
}

export function GuideBar({ c, inline }: { c: CaseId; inline?: boolean }) {
  const steps = useGuide(c);
  const { resetCase, notify } = useStore();
  const confirm = useConfirm();
  const { setNav, setCenter, setTab, openEvidence } = useNav();
  const aAct = useAActions();
  const bAct = useBActions();
  const { A, B } = useStore();
  const cur = steps.findIndex((st) => !st.done);
  const [demo, setDemo] = useState(false);
  const [slim, setSlimState] = useState(() => { try { return localStorage.getItem('rework.demo.v1.guideSlim') === '1'; } catch { return false; } });
  const setSlim = (v: boolean) => { setSlimState(v); try { localStorage.setItem('rework.demo.v1.guideSlim', v ? '1' : '0'); } catch { /* 忽略 */ } };
  const stepsRef = useRef<HTMLOListElement | null>(null);
  // 步驟列單行可橫向捲動：目前步驟自動捲到可見處
  useEffect(() => {
    const ol = stepsRef.current; const li = ol?.querySelector<HTMLElement>('li.now') ?? ol?.querySelector<HTMLElement>('li:last-child');
    if (ol && li) ol.scrollTo({ left: Math.max(0, li.offsetLeft - ol.clientWidth / 2 + li.offsetWidth / 2), behavior: 'smooth' });
  }, [cur, slim]);
  const [tourKey, setTourKey] = useState(0);
  // 每一步的「帶我去」：切到對應畫面，必要時直接執行 AI 動作
  const go = (i: number) => {
    const A: (() => void)[] = [
      () => setCenter('A', { kind: 'mail', id: 'D-13' }),
      aAct.prepare,
      () => openEvidence('A', { kind: 'att', id: 'D-F12', field: '核准上限' }),
      () => setTab('A', '影響'),
      () => setTab('A', '草稿'),
      () => setTab('A', '草稿'),
      aAct.createNotice,
      () => { setCenter('A', { kind: 'draft', id: 'A-NOTICE' }); setTab('A', '檢查'); },
      () => setTab('A', '跟進'),
    ];
    const Bs: (() => void)[] = [
      () => setCenter('B', { kind: 'mail', id: 'B-10' }),
      bAct.compare,
      () => openEvidence('B', { kind: 'att', id: 'B-F08', cell: 'G6' }),
      bAct.draft,
      () => { if (B.draftCreated) setCenter('B', { kind: 'draft', id: 'B-REPLY' }); setTab('B', '檢查'); },
      () => { setCenter('B', { kind: 'draft', id: 'B-REPLY' }); setTab('B', '檢查'); },
      () => setTab('B', '跟進'),
    ];
    const Ds: (() => void)[] = [
      () => setCenter('D', { kind: 'mail', id: '#142' }),
      () => setTab('D', '脈絡'),
      () => setTab('D', '影響'),
      () => setTab('D', '協作'),
      () => setTab('D', '協作'),
      () => setTab('D', '草稿'),
      () => setTab('D', '檢查'),
      () => setTab('D', '跟進'),
    ];
    (c === 'A' ? A : c === 'B' ? Bs : Ds)[i]?.();
  };
  const doneCount = steps.filter((st) => st.done).length;
  const resetNow = () => {
    resetCase(c);
    setNav((n) => ({ ...n, center: { ...n.center, [c]: { kind: 'mail', id: CASES[c].entry } }, tab: { ...n.tab, [c]: '摘要' }, scope: { ...n.scope, [c]: 'project' } }));
  };
  const reset = async () => {
    const ok = await confirm({ title: `重置此情境（${CASES[c].code}）`, body: <p>將清除此情境的草稿、裁決、寄件備份與模擬事件，回到初始狀態。其他情境不受影響。</p>, ok: '確認重置', danger: true, testId: 'confirm-reset-case' });
    if (!ok) return;
    resetNow();
    notify({ tone: 'info', title: `情境 ${CASES[c].code} 已重置` });
  };
  const replay = () => {
    resetNow();
    window.scrollTo({ top: 0 });
    notify({ tone: 'info', title: `重新演示 ${CASES[c].code}`, body: '已重置此情境，從第 1 步開始。' });
    window.setTimeout(() => setTourKey((k) => k + 1), 250);
  };
  const toggleDemo = () => {
    if (!demo && cur < 0) { replay(); setDemo(true); return; }
    setDemo(!demo);
  };
  const controls = (
    <>
      <button className={`btn sm ${demo ? 'primary' : ''}`} onClick={toggleDemo} data-testid="demo-toggle" title="自動操作介面並逐步說明">{demo ? '■ 結束演示' : '▶ 自動演示'}</button>
      <button className="btn ghost sm" onClick={reset} data-testid="reset-case">重置此情境</button>
      <button className="guide-fold" onClick={() => setSlim(!slim)} aria-expanded={!slim} title={slim ? '展開步驟列' : '收合步驟列，讓下方工作區更高'} data-testid="guide-fold">{slim ? '▾' : '▴'}</button>
    </>
  );
  // 收件匣：頂列只放「自動演示」一顆按鈕（進度由 AI 工作區顯示）
  if (inline) {
    return (
      <>
        <button className={`top-demo ${demo ? 'on' : ''}`} onClick={toggleDemo} data-testid="demo-toggle" title={`自動操作介面並逐步說明（${CASES[c].code}）`}>{demo ? '■ 結束演示' : '▶ 自動演示'}</button>
        {demo && <Tour key={`${c}-${tourKey}`} c={c} steps={steps} cur={cur} go={go} onExit={() => setDemo(false)} onReplay={replay} />}
      </>
    );
  }
  // A 案：新版情境進度面板（三階段步驟卡、完成成果、關鍵指標、目前步驟深色卡）
  if (c === 'A') {
    return (
      <>
        {/* 自動演示時自動收合成一列，讓聚光燈操作的三欄有足夠高度；不改使用者的收合偏好 */}
        <GuidePanel view={aGuideView(A)} steps={steps} actors={ACTORS.A} cur={cur} slim={slim || demo} controls={controls}
          onGo={() => go(cur)} onStep={go}
          doneAction={<button className="gp-go" onClick={() => setNav((n) => ({ ...n, page: 'overview' }))} data-testid="see-impact">回到工作總覽 →</button>} />
        {demo && <Tour key={`${c}-${tourKey}`} c={c} steps={steps} cur={cur} go={go} onExit={() => setDemo(false)} onReplay={replay} />}
      </>
    );
  }
  return (
    <div className={`guide ${slim ? 'slim' : ''}`} data-testid="guide">
      <div className="guide-head">
        <b className="guide-title" title={`${CASES[c].code} ${CASES[c].title}・扮演 ${CASES[c].persona}（${CASES[c].role}）`}>情境進度｜{CASES[c].code} {CASES[c].short}</b>
        <span className="guide-prog" title={`已完成 ${doneCount}／${steps.length} 步`}>
          <span className="gp-bar"><motion.i animate={{ width: `${(doneCount / steps.length) * 100}%` }} transition={{ type: 'spring', stiffness: 120, damping: 20 }} /></span>
          <span className="small">{doneCount}/{steps.length}</span>
        </span>
        {cur >= 0
          ? <span className="guide-hint" title={steps[cur].hint}><span className="hint-tag">下一步</span><span className={`actor-tag ${actorCls(ACTORS[c][cur])}`}>{ACTOR_LABEL[ACTORS[c][cur]]}</span><span className="gh-text">{steps[cur].hint}</span></span>
          : <span className="guide-hint done"><span className="hint-tag">完成</span><span className="gh-text">本情境主線已走完；未解事項仍在「跟進」持續追蹤。</span></span>}
        {cur >= 0
          ? <button className="btn sm primary" onClick={() => go(cur)} data-testid="guide-go">帶我去 →</button>
          : <button className="btn sm" onClick={() => setNav((n) => ({ ...n, page: 'overview' }))} data-testid="see-impact">回到工作總覽 →</button>}
        <span className="guide-sep" />
        <button className={`btn sm ${demo ? 'primary' : ''}`} onClick={toggleDemo} data-testid="demo-toggle" title="自動操作介面並逐步說明">{demo ? '■ 結束演示' : '▶ 自動演示'}</button>
        <button className="btn ghost sm" onClick={reset} data-testid="reset-case">重置此情境</button>
        <button className="guide-fold" onClick={() => setSlim(!slim)} aria-expanded={!slim} title={slim ? '展開步驟列' : '收合步驟列，讓下方工作區更高'} data-testid="guide-fold">{slim ? '▾' : '▴'}</button>
      </div>
      {!slim && (
        <ol className="steps" ref={stepsRef}>
          {steps.map((st, i) => {
            const a = ACTORS[c][i] ?? '人';
            return (
              <li key={st.label} className={`${st.done ? 'done' : i === cur ? 'now' : ''} act-${actorCls(a)}`} title={`${ACTOR_LABEL[a]}｜${st.hint}`}>
                <button className="step-btn" onClick={() => go(i)} data-testid={`step-${i + 1}`}><span className="n">{st.done ? '✓' : i + 1}</span>{st.label}<span className={`actor-tag ${actorCls(a)}`}>{a === 'AI→人' ? 'AI→人' : a === '模擬' ? '模擬' : a}</span></button>
              </li>
            );
          })}
        </ol>
      )}
      {demo && <Tour key={`${c}-${tourKey}`} c={c} steps={steps} cur={cur} go={go} onExit={() => setDemo(false)} onReplay={replay} />}
    </div>
  );
}
