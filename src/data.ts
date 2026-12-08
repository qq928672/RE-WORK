import raw from './source-data-v2.json';
import type { Attachment, CaseId, Mail } from './types';

// 示範資料 v2（依 REWORK_Demo企劃書 v1.1）：由 scripts/v2/content.mjs 產生，見 scripts/v2/build.mjs
// 內部代號 B＝人資系統客製開發、D＝海外 SaaS 企業授權、A＝電商平台異常維運；介面一律顯示專案名稱，不顯示代號。

export interface Person { name: string; title: string; dept: string; mail: string; org?: string }
export const PEOPLE = raw.people as Record<string, Person>;

export const baseMails: Mail[] = (raw.mails as unknown as Mail[]).map((m) => ({ ...m }));
export const attachments = raw.attachments as unknown as Attachment[];

export const mailById = (id: string, extra: Mail[] = []): Mail | undefined => [...baseMails, ...extra].find((m) => m.id === id);
export const attById = (id: string): Attachment | undefined => attachments.find((a) => a.id === id);
export const mailsOf = (c: CaseId, extra: Mail[] = []) => [...baseMails, ...extra].filter((m) => m.case === c);

/** 專案在介面上的顯示順序：人資 → SaaS → 電商 */
export const CASE_ORDER: CaseId[] = ['B', 'D', 'A'];

type RawProject = { name: string; short: string; type: string; stage: string; persona: string; entry: string; code: string };
const P = raw.projects as Record<CaseId, RawProject>;
const mk = (c: CaseId) => {
  const p = P[c]; const who = PEOPLE[p.persona];
  return { code: p.code, title: p.name, short: p.short, type: p.type, stage: p.stage, persona: who.name, role: who.title, entry: p.entry, project: p.code };
};
export const CASES: Record<CaseId, { code: string; title: string; short: string; type: string; stage: string; persona: string; role: string; entry: string; project: string }> = {
  A: mk('A'), B: mk('B'), D: mk('D'),
};

/** 資料一致性檢查：附件與信件互相對應 */
export const dataProblems: string[] = [
  ...attachments.filter((a) => !a.mailId || !baseMails.some((m) => m.id === a.mailId && m.attachments.some((x) => x.id === a.id))).map((a) => `附件 ${a.id} 找不到對應信件`),
  ...baseMails.flatMap((m) => m.attachments.filter((x) => !attById(x.id)).map((x) => `${m.id} 的附件 ${x.id} 不存在`)),
];
