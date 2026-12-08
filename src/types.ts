export type CaseId = 'A' | 'B' | 'D';

export interface AttachmentRef { id: string; fileName: string }

export interface Mail {
  id: string;
  case: CaseId;
  date: string;
  time: string;
  subject: string;
  subjectZh?: string;
  from: string;
  to: string;
  fromDept: string;
  fromName: string;
  body: string;
  bodyZh?: string;
  lang?: 'JP' | 'ZH' | 'EN';
  attachments: AttachmentRef[];
  page: number;
  source?: string;
  locator: string;
  group: string;
  groupNote?: string;
  synthetic?: boolean; // 簡報合成／依簡報補寫
  simulated?: boolean; // 模擬追加事件
}

/** 試算表：儲存格以 A1 位址為鍵；第 1 列為標題（合併 A1:C1），第 2 列為表頭 */
export interface XlsxData { sheet: string; range: string; merges: string[]; cells: Record<string, string> }
export interface DocSection { heading: string; paragraphs: string[] }
/** PDF／DOCX：依章節呈現；證據以 field（章節標題）定位 */
export interface DocData { title: string; meta: string; sections: DocSection[] }
export interface Attachment {
  id: string; case: CaseId; fileName: string; type: 'xlsx' | 'pdf' | 'docx'; url: string; mailId?: string; lang?: 'EN';
  xlsx?: XlsxData;
  doc?: DocData;
}

/** 證據：可回到原信（反白 quote）或附件（儲存格／欄位） */
export type EvidenceRef =
  | { kind: 'mail'; id: string; quote?: string }
  | { kind: 'att'; id: string; cell?: string; field?: string };
export interface Evidence { label: string; ref: EvidenceRef }

export type ItemStatus = '已確認' | '部分確認' | '待回覆' | '待補件' | '等待前置' | '等待客戶' | '待確認' | '紅燈' | '有效' | '已完成';
export interface FollowItem {
  id: string;
  title: string;
  owner: string;
  due: string;
  priority: 'P1' | 'P2' | 'P3';
  status: ItemStatus;
  detail: string;
  doneWhen: string;
  evidence: Evidence[];
  changed?: boolean; // 最近一次事件更新
}

export interface LogEntry {
  id: string;
  at: string;
  title: string;
  input: string;
  basis: string[];
  changes: string[];
}

export interface SentItem {
  id: string;
  case: CaseId;
  at: string;
  to: string;
  subject: string;
  body: string;
  note: string;
}

export type CenterView =
  | { kind: 'mail'; id: string; quote?: string }
  | { kind: 'att'; id: string; cell?: string; field?: string }
  | { kind: 'brief' }
  | { kind: 'compare' }
  | { kind: 'thread'; group: string }
  | { kind: 'draft'; id: string };

export type AiTab = '摘要' | '脈絡' | '影響' | '協作' | '草稿' | '檢查' | '跟進' | '重要' | '搜尋';
export type Scope = 'project' | 'group';
