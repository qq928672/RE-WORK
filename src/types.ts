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
  lang?: 'JP' | 'ZH';
  attachments: AttachmentRef[];
  page: number;
  source?: string;
  locator: string;
  group: string;
  groupNote?: string;
  synthetic?: boolean; // 簡報合成／依簡報補寫
  simulated?: boolean; // 模擬追加事件
}

export interface XlsxBatch { batch: string; item: string; qty: string; date: string; slot: string; warehouse: string; row: number }
export interface XlsxData {
  sheet: string; range: string; merges: string[]; cells: Record<string, string>;
  title: string; banner: string; batches: XlsxBatch[]; unitPrice: string; freight: string; freightNote: string; docs: string; effective: string;
}
export interface PdfField { key: string; value: string }
export interface Attachment {
  id: string; case: 'A' | 'B'; fileName: string; type: 'xlsx' | 'pdf'; url: string; mailId?: string;
  xlsx?: XlsxData;
  pdf?: { page: number; docId: string; subject: string; meta: string; fields: PdfField[] };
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
