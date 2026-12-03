import raw from './source-data.json';
import type { Attachment, CaseId, Mail } from './types';

type RawMail = Omit<Mail, 'group'> & { fromDept: string };
interface Ddr5Mail {
  id: string; group: string; groupNote: string; date: string; time: string; from: string; to: string; lang: 'JP' | 'ZH';
  subject: string; subjectZh?: string; body: string; bodyZh?: string; page: number; synthetic: boolean;
}

export const ddr5 = raw.ddr5;
export const sources = raw.sources;

/** A、B 依部門／對象歸組；B 的供應商往來歸在「供應商 何文珊」，自己寄出的歸在「採購（本人寄出）」 */
function groupOf(m: RawMail): string {
  if (m.case === 'B') {
    if (m.fromDept.startsWith('供應商') || m.to.startsWith('供應商')) return '供應商｜何文珊';
    if (m.fromDept === '採購') return '採購｜內部確認';
    return m.fromDept;
  }
  return m.fromDept;
}

const abMails: Mail[] = (raw.mails as unknown as RawMail[]).map((m) => ({ ...m, group: groupOf(m) }));
const dMails: Mail[] = (raw.ddr5.mails as unknown as Ddr5Mail[]).map((m) => ({
  id: m.id, case: 'D', date: m.date, time: m.time, subject: m.subject, subjectZh: m.subjectZh, from: m.from, to: m.to,
  fromDept: m.group, fromName: m.from, body: m.body, bodyZh: m.bodyZh, lang: m.lang, attachments: [], page: m.page,
  source: sources.productBrief, locator: `產品簡報 V1.7 第 ${m.page} 頁${m.synthetic ? '（依簡報結論補寫的合成內文）' : ''}`,
  group: m.group, groupNote: m.groupNote, synthetic: m.synthetic,
}));

export const baseMails: Mail[] = [...abMails, ...dMails];
export const attachments = raw.attachments as unknown as Attachment[];

export const mailById = (id: string, extra: Mail[] = []): Mail | undefined => [...baseMails, ...extra].find((m) => m.id === id);
export const attById = (id: string): Attachment | undefined => attachments.find((a) => a.id === id);
export const mailsOf = (c: CaseId, extra: Mail[] = []) => [...baseMails, ...extra].filter((m) => m.case === c);

export const CASES: Record<CaseId, { code: string; title: string; short: string; persona: string; role: string; entry: string; project: string }> = {
  A: { code: 'A', title: '波卡海苔柚香上市 Go/No-Go', short: '海苔柚香上市', persona: '林怡安', role: '產品經理', entry: 'A-10', project: 'POCA-YUZU' },
  B: { code: 'B', title: 'PO-261125-07 濾芯採購變更', short: '濾芯採購變更', persona: '鄭子芸', role: '採購', entry: 'B-10', project: 'PO-261125-07' },
  D: { code: 'DDR5', title: '日本客戶 DDR5 價格・規格・交期', short: 'JP-DDR5 #142', persona: 'Alex Chen', role: '日本市場 AM', entry: '#142', project: 'JP-DDR5' },
};

export const dataProblems: string[] = raw.problems;
