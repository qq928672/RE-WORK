// RE:WORK Demo v2 示範資料（依《REWORK_Demo企劃書_v1.1》）
// 全部為虛構企業、人物與示範網域（example.com），非真實商業紀錄。
// 內部專案代號沿用程式既有的 A／B／D，介面不顯示：
//   B＝企業人資管理系統客製開發、D＝海外 SaaS 平台企業授權合作、A＝電商平台系統異常與維運處理

/** 我方：凌策軟體股份有限公司（lingce.example.com） */
export const PEOPLE = {
  // 我方
  wang: { name: '王柏翔', title: '業務經理', dept: '業務', mail: 'brian.wang@lingce.example.com' },
  lin: { name: '林雅雯', title: '專案經理', dept: '專案管理', mail: 'yawen.lin@lingce.example.com' },
  chang: { name: '張家豪', title: '資深工程師', dept: '研發', mail: 'jiahao.chang@lingce.example.com' },
  chou: { name: '周子芸', title: '海外業務經理', dept: '海外業務', mail: 'tzuyun.chou@lingce.example.com' },
  hsu: { name: '許明哲', title: '財務經理', dept: '財務', mail: 'mingche.hsu@lingce.example.com' },
  lee: { name: '李承恩', title: '產品經理', dept: '產品', mail: 'chengen.lee@lingce.example.com' },
  wu: { name: '吳佩珊', title: '法務專員', dept: '法務', mail: 'peishan.wu@lingce.example.com' },
  tsai: { name: '蔡佳蓉', title: '客服專員', dept: '客服', mail: 'jiarong.tsai@lingce.example.com' },
  cheng: { name: '鄭宇辰', title: '客服主管', dept: '客服', mail: 'yuchen.cheng@lingce.example.com' },
  liu: { name: '劉冠廷', title: '後端工程師', dept: '研發', mail: 'kuanting.liu@lingce.example.com' },
  ho: { name: '何俊宏', title: '維運工程師', dept: '維運', mail: 'junhong.ho@lingce.example.com' },
  // 客戶
  chen: { name: '陳怡君', title: '人資主管', dept: '客戶', org: '禾豐食品股份有限公司', mail: 'yijun.chen@hefeng.example.com' },
  tan: { name: 'Daniel Tan', title: 'Procurement Manager', dept: '客戶', org: 'Meridian Logistics Pte. Ltd.', mail: 'daniel.tan@meridian-logistics.example.com' },
  huang: { name: '黃志偉', title: '營運經理', dept: '客戶', org: '品悅生活電商股份有限公司', mail: 'zhiwei.huang@pinyue.example.com' },
};

export const PROJECTS = {
  B: { name: '企業人資管理系統客製開發', short: '人資系統客製開發', type: '軟體客製開發', stage: '需求確認與開發', persona: 'lin', entry: 'HR-08', code: 'HR-2611' },
  D: { name: '海外 SaaS 平台企業授權合作', short: '海外 SaaS 企業授權', type: '跨國商務合作', stage: '商務洽談與合約協商', persona: 'chou', entry: 'SG-08', code: 'SG-2611' },
  A: { name: '電商平台系統異常與維運處理', short: '電商平台異常維運', type: '軟體售後維運', stage: '異常處理與客戶回覆', persona: 'cheng', entry: 'EC-07', code: 'EC-2612' },
};

const who = (k) => { const p = PEOPLE[k]; return p.org ? `${p.name}（${p.org}）<${p.mail}>` : `${p.dept}／${p.name} <${p.mail}>`; };
const grp = (k) => { const p = PEOPLE[k]; return p.org ? `客戶｜${p.name}` : `${p.dept}｜${p.name}`; };

/**
 * 信件：id、專案、日期時間、主旨、寄件人、收件人（cc 併入 to）、正文、附件 id、語言
 * 英文信附預置中文翻譯 bodyZh／subjectZh（示範預置內容，非即時翻譯）
 */
export const MAILS = [
  // ───────── 企業人資管理系統客製開發（B）─────────
  {
    id: 'HR-01', case: 'B', date: '2026/11/02', time: '09:30', from: 'chen', to: ['wang'],
    subject: '人資系統客製開發需求',
    body: `王經理您好：

我們公司目前員工約 320 人，分布在桃園與台中兩個廠區，人事資料與請假都還是用紙本和 Excel 管理，想委託貴司開發一套人資管理系統。

第一階段希望先處理兩件事：
1. 員工主檔：基本資料、到職日、部門與職稱異動紀錄。
2. 請假管理：線上申請、主管審核、假別餘額查詢。

想請您先評估開發範圍與報價，謝謝。

禾豐食品 人資主管
陳怡君`,
  },
  {
    id: 'HR-02', case: 'B', date: '2026/11/06', time: '15:10', from: 'wang', to: ['chen', 'lin'],
    subject: 'RE: 人資系統客製開發需求｜系統開發報價與規格確認',
    attachments: ['HR-F01'],
    body: `陳主管您好：

感謝您的詢問。依 11/2 來信，我們整理了初始開發範圍，詳見附件「人資系統需求規格_v1.0」：
・員工主檔：基本資料、到職與異動紀錄。
・請假管理：線上申請、假別餘額查詢，審核採直屬主管單層核准。

報價依本規格範圍計算；若後續有追加或調整，我們會再更新規格與報價。本案之後由專案經理林雅雯擔任主要窗口。

凌策軟體 業務經理
王柏翔`,
  },
  {
    id: 'HR-03', case: 'B', date: '2026/11/12', time: '10:20', from: 'chen', to: ['wang', 'lin'],
    subject: '員工排班功能追加需求',
    body: `王經理、林經理您好：

跟廠區主管討論後，希望在本期追加排班功能：
1. 月班表：每月排定員工班次，可匯出給各廠區張貼。
2. 班別管理：設定早班、中班、夜班的時段與適用部門。

廠區排班目前最常出錯，這部分對我們很重要，麻煩評估是否能一併納入。

陳怡君`,
  },
  {
    id: 'HR-04', case: 'B', date: '2026/11/14', time: '16:45', from: 'chen', to: ['lin'],
    subject: '請假審核流程調整',
    body: `林經理您好：

內部稽核建議請假審核要有兩層，原本規格寫的「直屬主管核准」要調整為：
直屬主管核准後，再由部門主管核准，才算完成請假。

這會影響原本 v1.0 規格的請假流程，請協助更新。

陳怡君`,
  },
  {
    id: 'HR-05', case: 'B', date: '2026/11/17', time: '11:05', from: 'chang', to: ['lin'],
    subject: '薪資匯出需求評估',
    body: `雅雯：

客戶在訪談時提到希望系統能匯出薪資計算用的出勤與假別資料。初步看過，薪資匯出需要對接客戶現有薪資系統的檔案格式，對方尚未提供格式規範，工時也無法估算。

建議薪資匯出另行評估，先不要列入本期範圍。排班與雙層審核本期可以做。

家豪`,
  },
  {
    id: 'HR-06', case: 'B', date: '2026/11/20', time: '17:30', from: 'lin', to: ['chen', 'wang', 'chang'],
    subject: '人資系統需求確認會議紀錄',
    attachments: ['HR-F02'],
    body: `陳主管您好：

感謝 11/19 撥空進行需求訪談，會議紀錄如附件，重點如下：
1. 排班功能（月班表、班別管理）擬納入本期。
2. 請假審核由單層改為雙層（直屬主管 → 部門主管）。
3. 薪資匯出需待貴司提供薪資系統格式後再評估。

另外，系統建置前有幾項需要貴司先準備的資料，請參閱附件中的資料準備清單。

我們會依會議結論更新規格，待您確認後定版。

凌策軟體 專案經理
林雅雯`,
  },
  {
    id: 'HR-07', case: 'B', date: '2026/11/26', time: '14:00', from: 'chen', to: ['lin', 'wang'],
    subject: 'RE: 人資系統需求確認會議紀錄｜最新功能規格確認',
    attachments: ['HR-F03'],
    body: `林經理您好：

已收到更新後的規格，我們內部確認如下：
1. 排班功能（月班表、班別管理）納入本期。
2. 請假審核採雙層審核。
3. 薪資匯出延至下一期，本期不做。

附件為我方確認的「人資系統需求規格_v2.0」，請以此版為準。

陳怡君`,
  },
  {
    id: 'HR-08', case: 'B', date: '2026/12/02', time: '09:40', from: 'chen', to: ['lin'],
    subject: '專案開發進度詢問',
    body: `林經理您好：

想了解一下目前的開發進度：
1. 本期會交付哪些功能？
2. 目前進度到哪裡、大概什麼時候可以開始測試？
3. 我們這邊需要先準備哪些資料、什麼時候要提供？

主管下週要開會，想先掌握狀況，麻煩您了。

陳怡君`,
  },

  // ───────── 海外 SaaS 平台企業授權合作（D）─────────
  {
    id: 'SG-01', case: 'D', date: '2026/11/03', time: '10:15', from: 'tan', to: ['chou'], lang: 'EN',
    subject: 'Enterprise Licensing Inquiry',
    subjectZh: '企業授權詢價',
    attachments: ['SG-F01'],
    body: `Dear Ms. Chou,

Meridian Logistics is evaluating your WorkHub platform for our regional operations team. We are looking for an enterprise plan covering 100 users on an annual subscription.

Our detailed requirements are attached. Could you share your enterprise pricing and the main terms of the annual plan?

Best regards,
Daniel Tan
Procurement Manager, Meridian Logistics Pte. Ltd.`,
    bodyZh: `周經理您好：

Meridian Logistics 正在評估貴司的 WorkHub 平台，供我們的區域營運團隊使用。我們需要涵蓋 100 位使用者的年度訂閱企業方案。

詳細需求請見附件。能否提供企業方案的價格及年度方案的主要條款？

順頌商祺
Daniel Tan
Meridian Logistics Pte. Ltd. 採購經理`,
  },
  {
    id: 'SG-02', case: 'D', date: '2026/11/04', time: '09:20', from: 'chou', to: ['hsu', 'lee', 'wu'],
    subject: '海外企業客戶合作評估',
    body: `各位好：

新加坡 Meridian Logistics 詢問 WorkHub 企業版，需求整理如下（原文與附件見 11/3 來信）：
1. 年度訂閱、100 席授權。
2. 需要企業版功能與技術支援，並提出單一登入（SSO）需求。
3. 預期會詢問資料保存與安全相關條款。

請協助：
・財務：評估年度方案價格與可提供的優惠。
・產品：確認企業版標準功能、支援時段與 SSO 是否可提供。
・法務：確認合約範本中資料保存與責任範圍條款。

海外業務 周子芸`,
  },
  {
    id: 'SG-03', case: 'D', date: '2026/11/10', time: '16:40', from: 'tan', to: ['chou'], lang: 'EN',
    subject: 'Request for Volume Discount',
    subjectZh: '大量授權折扣請求',
    body: `Dear Ms. Chou,

Thank you for the initial information. Given the size of our commitment (100 annual licenses), we would like to request a 20% volume discount on the list price.

Please let us know whether this is possible.

Best regards,
Daniel Tan`,
    bodyZh: `周經理您好：

感謝您提供的初步資訊。考量我們的採購規模（100 席年度授權），我們希望在定價上取得 20% 的大量授權折扣。

請告知是否可行。

順頌商祺
Daniel Tan`,
  },
  {
    id: 'SG-04', case: 'D', date: '2026/11/12', time: '11:30', from: 'hsu', to: ['chou'],
    subject: '企業授權優惠方案評估',
    attachments: ['SG-F02'],
    body: `子芸：

客戶要求 20% 折扣，評估後無法同意。100 席年度方案最高可核准 10% 折扣，試算見附件。

附件中的成本與毛利欄位僅供內部評估，不可提供給客戶，也不要寫進對外信件或報價。

財務 許明哲`,
  },
  {
    id: 'SG-05', case: 'D', date: '2026/11/13', time: '08:50', from: 'tan', to: ['chou'], lang: 'EN',
    subject: 'Data Privacy and Security Requirements',
    subjectZh: '資料隱私與安全要求',
    body: `Dear Ms. Chou,

Before we proceed, our compliance team needs to understand:
1. Where our data will be stored and how long it will be retained.
2. What security measures (encryption, access control) are in place.
3. How our data will be handled if the contract ends.

Please include these points in your proposal.

Best regards,
Daniel Tan`,
    bodyZh: `周經理您好：

在進一步推進之前，我們的法遵團隊需要了解：
1. 我們的資料會存放在哪裡、保存多久。
2. 有哪些安全措施（加密、存取控制）。
3. 合約結束後我們的資料將如何處理。

請在提案中說明這些事項。

順頌商祺
Daniel Tan`,
  },
  {
    id: 'SG-06', case: 'D', date: '2026/11/16', time: '14:15', from: 'lee', to: ['chou'],
    subject: '企業版功能與服務範圍確認',
    body: `子芸：

企業版服務範圍確認如下：
1. 標準功能：專案看板、工作流程自動化、報表儀表板、稽核紀錄與管理後台。
2. 技術支援：平日 09:00–18:00（台灣時間）以電子郵件與線上客服提供。
3. 資料加密：傳輸與儲存皆加密，依角色控管存取權限。
4. 單一登入（SSO）：客戶要求的 SAML 整合需另行評估，暫不列入標準範圍，對外請勿承諾。

產品 李承恩`,
  },
  {
    id: 'SG-07', case: 'D', date: '2026/11/18', time: '17:05', from: 'wu', to: ['chou', 'hsu'],
    subject: '合約條款與責任範圍審查',
    attachments: ['SG-F03'],
    body: `子芸、明哲：

附件為依客戶需求調整的英文合約草案。責任範圍條款已依公司範本處理；資料保存及合約終止後的資料處理條款仍在審查中，草案內容尚未核准。

審查完成前，請勿對客戶確認任何資料保存或資料返還的期限。

法務 吳佩珊`,
  },
  {
    id: 'SG-08', case: 'D', date: '2026/11/24', time: '10:05', from: 'tan', to: ['chou'], lang: 'EN',
    subject: 'Final Commercial Proposal Request',
    subjectZh: '最終商務提案請求',
    body: `Dear Ms. Chou,

Our management will review vendors next week. Could you send your final commercial proposal, including:
1. The final price and discount for 100 annual licenses.
2. The features and support included in the enterprise plan.
3. Your position on data retention and data handling after termination.

We look forward to your reply.

Best regards,
Daniel Tan`,
    bodyZh: `周經理您好：

我們的管理層下週將評選廠商。能否提供貴司的最終商務提案，包括：
1. 100 席年度授權的最終價格與折扣。
2. 企業方案包含的功能與支援。
3. 貴司對資料保存及合約終止後資料處理的立場。

期待您的回覆。

順頌商祺
Daniel Tan`,
  },

  // ───────── 電商平台系統異常與維運處理（A）─────────
  {
    id: 'EC-01', case: 'A', date: '2026/12/01', time: '10:05', from: 'huang', to: ['tsai'],
    subject: '電商平台訂單同步異常通報',
    body: `客服您好：

今天早上雙 12 預熱活動開跑後，前台訂單沒有即時同步到倉儲系統，後台看到的訂單數和倉儲那邊對不起來，出貨已經開始延誤。

請盡快協助處理，謝謝。

品悅生活電商 營運經理
黃志偉`,
  },
  {
    id: 'EC-02', case: 'A', date: '2026/12/01', time: '10:40', from: 'tsai', to: ['huang'],
    subject: 'RE: 電商平台訂單同步異常通報｜系統異常受理與處理時程',
    body: `黃經理您好：

已受理您通報的訂單同步異常，工程團隊正在處理中。我們會在今日 18:00 前完成修復，完成後立即通知您。

造成不便，非常抱歉。

凌策軟體 客服
蔡佳蓉`,
  },
  {
    id: 'EC-03', case: 'A', date: '2026/12/01', time: '14:20', from: 'liu', to: ['tsai', 'cheng'],
    subject: '訂單同步異常初步排查',
    attachments: ['EC-F01'],
    body: `佳蓉、宇辰：

初步排查結果：訂單同步的訊息佇列在活動流量高峰時積壓，部分訂單未寫入倉儲系統。這些訂單資料都還在平台資料庫中，沒有遺失，但尚未同步出去。

根因仍在排查中，受影響訂單明細與處理狀態整理在附件的事件紀錄。

研發 劉冠廷`,
  },
  {
    id: 'EC-04', case: 'A', date: '2026/12/01', time: '17:10', from: 'liu', to: ['tsai', 'cheng'],
    subject: '系統異常修復進度更新',
    body: `佳蓉、宇辰：

更新進度：佇列積壓的原因是同步服務的重試機制在高流量下失效，需要調整架構並完整測試，確定無法在今日 18:00 前完成修復。

目前還無法給出修復完成時間，請先不要對客戶承諾新的時間。

研發 劉冠廷`,
  },
  {
    id: 'EC-05', case: 'A', date: '2026/12/01', time: '17:40', from: 'cheng', to: ['tsai'],
    subject: '客戶服務合約與 SLA 確認',
    attachments: ['EC-F02'],
    body: `佳蓉：

查了品悅的服務合約（附件）：合約要求重大異常期間我們必須持續主動更新處理進度；補償要依合約條款提出申請並經審查，合約沒有保證固定的修復時限。

所以對客戶的回覆要持續更新進度，但補償不能先答應。

客服主管 鄭宇辰`,
  },
  {
    id: 'EC-06', case: 'A', date: '2026/12/01', time: '18:30', from: 'ho', to: ['cheng', 'liu'],
    subject: '異常修復替代方案討論',
    body: `宇辰、冠廷：

在根因修復完成前，維運可以先提供人工同步的暫時方案：由維運每 2 小時把未同步的訂單批次匯入倉儲系統，讓出貨可以先恢復。

缺點是會有最多 2 小時的延遲，需要客戶同意。請評估是否對客戶提供。

維運 何俊宏`,
  },
  {
    id: 'EC-07', case: 'A', date: '2026/12/02', time: '09:15', from: 'huang', to: ['tsai', 'cheng'],
    subject: '修復進度與補償方案詢問',
    body: `您好：

昨天客服說 18:00 前會修好，到現在還是沒有恢復，出貨延誤已經影響到客訴。

請說明：
1. 為什麼沒有在原先承諾的時間修好？
2. 現在預計什麼時候可以完全恢復？
3. 這次的損失，貴司會提供什麼補償？

黃志偉`,
  },
  {
    id: 'EC-08', case: 'A', date: '2026/12/02', time: '11:00', from: 'cheng', to: ['tsai', 'liu', 'ho'],
    subject: '最新修復計畫與對外回覆確認',
    attachments: ['EC-F03'],
    body: `各位：

對外回覆原則確認如下（處理計畫見附件）：
1. 核准提供人工同步暫時方案，今天起由維運執行。
2. 明天（12/3）10:00 前向客戶更新處理進度。
3. 修復完成時間尚未確定，補償尚待依合約審查，兩者都不可對外承諾。

佳蓉回覆客戶時請先致歉、說明原時程未能達成，並提供暫時方案與下次更新時間。

客服主管 鄭宇辰`,
  },
];

/**
 * 附件：9 份，PDF／DOCX／XLSX 各 3。
 * pdf、docx：title、meta、sections（heading＋paragraphs）；xlsx：sheet＋rows（含標題列）
 * 「附件專屬事實」只出現在附件內：組織層級對照表（HR-F02）、終止後 30 日匯出（SG-F03）、37 筆受影響訂單（EC-F01）
 */
export const ATTACHMENTS = [
  // 人資
  {
    id: 'HR-F01', case: 'B', mailId: 'HR-02', type: 'pdf', fileName: '人資系統需求規格_v1.0.pdf',
    title: '人資管理系統 需求規格書 v1.0',
    meta: '客戶：禾豐食品股份有限公司｜提供：凌策軟體｜版本 v1.0｜2026/11/06｜狀態：初版',
    sections: [
      { heading: '1. 專案範圍', paragraphs: ['本期開發員工主檔與請假管理兩個模組，適用桃園、台中兩廠區約 320 名員工。'] },
      { heading: '2. 員工主檔', paragraphs: ['記錄員工基本資料、到職日、部門與職稱異動歷程。', '支援依部門、廠區查詢與匯出員工名冊。'] },
      { heading: '3. 請假管理', paragraphs: ['員工線上提出請假申請，可查詢各假別剩餘時數。', '審核流程：單層審核，由直屬主管核准後即完成請假。'] },
      { heading: '4. 不在本版範圍', paragraphs: ['排班、薪資相關功能不在本版範圍。'] },
    ],
  },
  {
    id: 'HR-F02', case: 'B', mailId: 'HR-06', type: 'docx', fileName: '人資需求訪談會議紀錄.docx',
    title: '人資系統需求訪談會議紀錄',
    meta: '時間：2026/11/19 14:00–15:30｜地點：禾豐食品桃園廠會議室｜出席：陳怡君（禾豐）、王柏翔、林雅雯、張家豪（凌策）',
    sections: [
      { heading: '一、排班功能追加', paragraphs: ['客戶希望本期追加月班表與班別管理（早、中、夜三班）。', '結論：擬納入本期，待規格 v2.0 確認。'] },
      { heading: '二、請假審核流程', paragraphs: ['內部稽核建議改為兩層審核：直屬主管核准後，再由部門主管核准。', '結論：由單層改為雙層審核，規格同步更新。'] },
      { heading: '三、薪資匯出', paragraphs: ['需對接客戶現有薪資系統格式，客戶尚未提供格式規範。', '結論：待客戶提供格式後另行評估，暫不列入本期。'] },
      { heading: '四、資料準備清單（客戶提供）', paragraphs: ['1. 組織層級對照表：各部門的直屬主管與部門主管對應關係，雙層審核設定必須依此表建立。', '2. 現有員工名冊（Excel），含到職日與部門。', '3. 各廠區班別時段表。'] },
      { heading: '五、待確認事項', paragraphs: ['資料提供時間與測試時程，待規格定版後由雙方另行確認。'] },
    ],
  },
  {
    id: 'HR-F03', case: 'B', mailId: 'HR-07', type: 'pdf', fileName: '人資系統需求規格_v2.0.pdf',
    title: '人資管理系統 需求規格書 v2.0',
    meta: '客戶：禾豐食品股份有限公司｜提供：凌策軟體｜版本 v2.0｜2026/11/26｜狀態：客戶確認版，取代 v1.0',
    sections: [
      { heading: '1. 專案範圍（本期）', paragraphs: ['本期包含員工主檔、請假管理、月班表與班別管理。'] },
      { heading: '2. 員工主檔', paragraphs: ['同 v1.0：基本資料、到職日、部門與職稱異動歷程。'] },
      { heading: '3. 請假管理', paragraphs: ['審核流程：雙層審核。直屬主管核准後，再由部門主管核准，才完成請假。', '本版取代 v1.0 的單層審核。'] },
      { heading: '4. 排班', paragraphs: ['月班表：每月排定員工班次，可匯出列印。', '班別管理：設定早、中、夜班時段與適用部門。'] },
      { heading: '5. 下一期', paragraphs: ['薪資匯出延至下一期，本期不交付。'] },
      { heading: '6. 版本說明', paragraphs: ['本文件取代 v1.0，以本版為準。'] },
    ],
  },
  // 海外 SaaS
  {
    id: 'SG-F01', case: 'D', mailId: 'SG-01', type: 'pdf', fileName: 'Enterprise_Requirements.pdf', lang: 'EN',
    title: 'WorkHub Enterprise Plan – Customer Requirements',
    meta: 'Customer: Meridian Logistics Pte. Ltd. | Prepared by: Daniel Tan, Procurement | 3 Nov 2026',
    sections: [
      { heading: '1. Licensing', paragraphs: ['100 user licenses on an annual subscription.'] },
      { heading: '2. Functional Requirements', paragraphs: ['Project boards, workflow automation, reporting dashboards and audit logs.', 'Single Sign-On (SSO) via SAML 2.0 with our identity provider – vendor to confirm availability.'] },
      { heading: '3. Support', paragraphs: ['Technical support during business days; please state support hours and channels.'] },
      { heading: '4. Data & Security', paragraphs: ['Vendor to describe data storage location, retention period and encryption.'] },
    ],
  },
  {
    id: 'SG-F02', case: 'D', mailId: 'SG-04', type: 'xlsx', fileName: '企業授權報價試算.xlsx',
    sheet: '報價試算',
    rows: [
      ['WorkHub 企業版 100 席年度授權 報價試算（內部）'],
      ['項目', '數值', '說明'],
      ['授權席數', 100, '年度訂閱'],
      ['定價（每席每年，USD）', 240, '企業版牌價'],
      ['牌價合計（USD）', 24000, '100 × 240'],
      ['客戶要求折扣', '20%', 'Meridian 11/10 來信'],
      ['財務核准折扣', '10%', '最高可核准'],
      ['核准後報價（USD）', 21600, '24000 × 90%'],
      ['內部成本（USD）', 15800, '內部資料，不得對外揭露'],
      ['核准後毛利率', '26.9%', '內部資料，不得對外揭露'],
      ['備註', '對外報價僅能使用 10% 核准折扣；成本與毛利僅供內部評估。', ''],
    ],
  },
  {
    id: 'SG-F03', case: 'D', mailId: 'SG-07', type: 'docx', fileName: 'Draft_Service_Agreement.docx', lang: 'EN',
    title: 'WorkHub Enterprise Service Agreement (DRAFT)',
    meta: 'Between Lingce Software Co., Ltd. and Meridian Logistics Pte. Ltd. | Draft v0.3 | 18 Nov 2026 | Under legal review – not approved',
    sections: [
      { heading: '1. Subscription', paragraphs: ['Provider grants Customer 100 user licenses to the WorkHub Enterprise Plan for a term of twelve (12) months.'] },
      { heading: '2. Support', paragraphs: ['Provider shall provide technical support on business days, 09:00–18:00 Taiwan time.'] },
      { heading: '3. Limitation of Liability', paragraphs: ['Provider\'s total liability shall not exceed the fees paid by Customer in the twelve (12) months preceding the claim.'] },
      { heading: '4. Data Retention [UNDER REVIEW]', paragraphs: ['Customer data shall be stored in Provider\'s Singapore data center region and retained during the subscription term.', 'PROPOSED – NOT APPROVED: Upon termination, Customer may export its data within thirty (30) days, after which Provider will delete the data.'] },
      { heading: '5. Status', paragraphs: ['Clause 4 is pending legal review and shall not be communicated to Customer as agreed terms.'] },
    ],
  },
  // 電商
  {
    id: 'EC-F01', case: 'A', mailId: 'EC-03', type: 'xlsx', fileName: '訂單異常事件紀錄.xlsx',
    sheet: '事件紀錄',
    rows: [
      ['品悅生活電商 訂單同步異常事件紀錄（2026/12/01）'],
      ['項目', '內容', '備註'],
      ['異常開始時間', '2026/12/01 09:12', '雙 12 預熱活動開跑'],
      ['發現時間', '2026/12/01 10:05', '客戶通報'],
      ['受影響訂單數', 37, '未同步至倉儲系統；訂單資料完整，非遺失'],
      ['已人工補送', 0, '截至 14:00'],
      ['處理狀態', '排查中', '訊息佇列積壓，根因待確認'],
      ['影響範圍', '出貨延遲', '未影響付款與訂單資料'],
      ['負責人', '研發 劉冠廷', ''],
    ],
  },
  {
    id: 'EC-F02', case: 'A', mailId: 'EC-05', type: 'pdf', fileName: '客戶服務合約_SLA.pdf',
    title: '品悅生活電商 系統維運服務合約（摘錄）｜服務水準（SLA）',
    meta: '甲方：品悅生活電商股份有限公司｜乙方：凌策軟體股份有限公司｜合約期間 2026/01/01–2026/12/31',
    sections: [
      { heading: '第 5 條 異常通報與受理', paragraphs: ['乙方應於接獲重大異常通報後 1 小時內受理並回覆。'] },
      { heading: '第 6 條 進度更新義務', paragraphs: ['重大異常處理期間，乙方應主動、定期向甲方更新處理進度，直至異常排除。'] },
      { heading: '第 7 條 修復時限', paragraphs: ['乙方應盡速修復；本合約不保證固定修復時限。'] },
      { heading: '第 8 條 補償', paragraphs: ['甲方得依本條提出服務補償申請，補償項目與金額須經雙方審查確認後始生效力。'] },
    ],
  },
  {
    id: 'EC-F03', case: 'A', mailId: 'EC-08', type: 'docx', fileName: '事件處理與復原計畫.docx',
    title: '訂單同步異常 事件處理與復原計畫',
    meta: '版本：2026/12/02 11:00｜核准：客服主管 鄭宇辰｜狀態：處理中',
    sections: [
      { heading: '一、目前狀況', paragraphs: ['訂單同步服務的重試機制在高流量下失效，根因修復需調整架構並完整測試。原訂 12/01 18:00 前修復未能達成。'] },
      { heading: '二、暫時方案（已核准）', paragraphs: ['由維運每 2 小時將未同步訂單批次匯入倉儲系統，出貨可先恢復，延遲最多 2 小時。'] },
      { heading: '三、進度更新', paragraphs: ['下次對客戶更新進度：12/03（次日）10:00 前。此為進度更新時間，不是修復完成時間。'] },
      { heading: '四、未確認事項', paragraphs: ['修復完成日期：未定，待架構調整與測試結果。', '補償：須依合約第 8 條審查，未核准任何補償項目或金額。'] },
    ],
  },
];

export { who, grp };
