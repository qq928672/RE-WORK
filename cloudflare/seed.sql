-- RE:WORK 示範工作站｜Demo v2 示範信件 24 封（附件段落另列於下方）
-- 由 scripts/build_d1_seed.mjs 自 src/source-data-v2.json 產生，請勿手改。
insert into mails (id, case_code, sent_at, date, time, subject, subject_zh, from_raw, from_dept, from_name, to_raw, lang, body, body_zh, thread_group, stage, synthetic, source_locator) values
  ('HR-01', 'HR', '2026-11-02T09:30:00+08:00', '2026/11/02', '09:30', '人資系統客製開發需求', null, '陳怡君（禾豐食品股份有限公司）<yijun.chen@hefeng.example.com>', '客戶', '陳怡君', '業務／王柏翔 <brian.wang@lingce.example.com>', 'ZH', '王經理您好：

我們公司目前員工約 320 人，分布在桃園與台中兩個廠區，人事資料與請假都還是用紙本和 Excel 管理，想委託貴司開發一套人資管理系統。

第一階段希望先處理兩件事：
1. 員工主檔：基本資料、到職日、部門與職稱異動紀錄。
2. 請假管理：線上申請、主管審核、假別餘額查詢。

想請您先評估開發範圍與報價，謝謝。

禾豐食品 人資主管
陳怡君', null, '客戶｜陳怡君', 'inbox', 0, '示範資料 v2｜HR-01'),
  ('HR-02', 'HR', '2026-11-06T15:10:00+08:00', '2026/11/06', '15:10', 'RE: 人資系統客製開發需求｜系統開發報價與規格確認', null, '業務／王柏翔 <brian.wang@lingce.example.com>', '業務', '王柏翔', '陳怡君（禾豐食品股份有限公司）<yijun.chen@hefeng.example.com>、專案管理／林雅雯 <yawen.lin@lingce.example.com>', 'ZH', '陳主管您好：

感謝您的詢問。依 11/2 來信，我們整理了初始開發範圍，詳見附件「人資系統需求規格_v1.0」：
・員工主檔：基本資料、到職與異動紀錄。
・請假管理：線上申請、假別餘額查詢，審核採直屬主管單層核准。

報價依本規格範圍計算；若後續有追加或調整，我們會再更新規格與報價。本案之後由專案經理林雅雯擔任主要窗口。

凌策軟體 業務經理
王柏翔', null, '業務｜王柏翔', 'inbox', 0, '示範資料 v2｜HR-02'),
  ('HR-03', 'HR', '2026-11-12T10:20:00+08:00', '2026/11/12', '10:20', '員工排班功能追加需求', null, '陳怡君（禾豐食品股份有限公司）<yijun.chen@hefeng.example.com>', '客戶', '陳怡君', '業務／王柏翔 <brian.wang@lingce.example.com>、專案管理／林雅雯 <yawen.lin@lingce.example.com>', 'ZH', '王經理、林經理您好：

跟廠區主管討論後，希望在本期追加排班功能：
1. 月班表：每月排定員工班次，可匯出給各廠區張貼。
2. 班別管理：設定早班、中班、夜班的時段與適用部門。

廠區排班目前最常出錯，這部分對我們很重要，麻煩評估是否能一併納入。

陳怡君', null, '客戶｜陳怡君', 'inbox', 0, '示範資料 v2｜HR-03'),
  ('HR-04', 'HR', '2026-11-14T16:45:00+08:00', '2026/11/14', '16:45', '請假審核流程調整', null, '陳怡君（禾豐食品股份有限公司）<yijun.chen@hefeng.example.com>', '客戶', '陳怡君', '專案管理／林雅雯 <yawen.lin@lingce.example.com>', 'ZH', '林經理您好：

內部稽核建議請假審核要有兩層，原本規格寫的「直屬主管核准」要調整為：
直屬主管核准後，再由部門主管核准，才算完成請假。

這會影響原本 v1.0 規格的請假流程，請協助更新。

陳怡君', null, '客戶｜陳怡君', 'inbox', 0, '示範資料 v2｜HR-04'),
  ('HR-05', 'HR', '2026-11-17T11:05:00+08:00', '2026/11/17', '11:05', '薪資匯出需求評估', null, '研發／張家豪 <jiahao.chang@lingce.example.com>', '研發', '張家豪', '專案管理／林雅雯 <yawen.lin@lingce.example.com>', 'ZH', '雅雯：

客戶在訪談時提到希望系統能匯出薪資計算用的出勤與假別資料。初步看過，薪資匯出需要對接客戶現有薪資系統的檔案格式，對方尚未提供格式規範，工時也無法估算。

建議薪資匯出另行評估，先不要列入本期範圍。排班與雙層審核本期可以做。

家豪', null, '研發｜張家豪', 'inbox', 0, '示範資料 v2｜HR-05'),
  ('HR-06', 'HR', '2026-11-20T17:30:00+08:00', '2026/11/20', '17:30', '人資系統需求確認會議紀錄', null, '專案管理／林雅雯 <yawen.lin@lingce.example.com>', '專案管理', '林雅雯', '陳怡君（禾豐食品股份有限公司）<yijun.chen@hefeng.example.com>、業務／王柏翔 <brian.wang@lingce.example.com>、研發／張家豪 <jiahao.chang@lingce.example.com>', 'ZH', '陳主管您好：

感謝 11/19 撥空進行需求訪談，會議紀錄如附件，重點如下：
1. 排班功能（月班表、班別管理）擬納入本期。
2. 請假審核由單層改為雙層（直屬主管 → 部門主管）。
3. 薪資匯出需待貴司提供薪資系統格式後再評估。

另外，系統建置前有幾項需要貴司先準備的資料，請參閱附件中的資料準備清單。

我們會依會議結論更新規格，待您確認後定版。

凌策軟體 專案經理
林雅雯', null, '專案管理｜林雅雯', 'inbox', 0, '示範資料 v2｜HR-06'),
  ('HR-07', 'HR', '2026-11-26T14:00:00+08:00', '2026/11/26', '14:00', 'RE: 人資系統需求確認會議紀錄｜最新功能規格確認', null, '陳怡君（禾豐食品股份有限公司）<yijun.chen@hefeng.example.com>', '客戶', '陳怡君', '專案管理／林雅雯 <yawen.lin@lingce.example.com>、業務／王柏翔 <brian.wang@lingce.example.com>', 'ZH', '林經理您好：

已收到更新後的規格，我們內部確認如下：
1. 排班功能（月班表、班別管理）納入本期。
2. 請假審核採雙層審核。
3. 薪資匯出延至下一期，本期不做。

附件為我方確認的「人資系統需求規格_v2.0」，請以此版為準。

陳怡君', null, '客戶｜陳怡君', 'inbox', 0, '示範資料 v2｜HR-07'),
  ('HR-08', 'HR', '2026-12-02T09:40:00+08:00', '2026/12/02', '09:40', '專案開發進度詢問', null, '陳怡君（禾豐食品股份有限公司）<yijun.chen@hefeng.example.com>', '客戶', '陳怡君', '專案管理／林雅雯 <yawen.lin@lingce.example.com>', 'ZH', '林經理您好：

想了解一下目前的開發進度：
1. 本期會交付哪些功能？
2. 目前進度到哪裡、大概什麼時候可以開始測試？
3. 我們這邊需要先準備哪些資料、什麼時候要提供？

主管下週要開會，想先掌握狀況，麻煩您了。

陳怡君', null, '客戶｜陳怡君', 'inbox', 0, '示範資料 v2｜HR-08'),
  ('SG-01', 'SG', '2026-11-03T10:15:00+08:00', '2026/11/03', '10:15', 'Enterprise Licensing Inquiry', '企業授權詢價', 'Daniel Tan（Meridian Logistics Pte. Ltd.）<daniel.tan@meridian-logistics.example.com>', '客戶', 'Daniel Tan', '海外業務／周子芸 <tzuyun.chou@lingce.example.com>', 'EN', 'Dear Ms. Chou,

Meridian Logistics is evaluating your WorkHub platform for our regional operations team. We are looking for an enterprise plan covering 100 users on an annual subscription.

Our detailed requirements are attached. Could you share your enterprise pricing and the main terms of the annual plan?

Best regards,
Daniel Tan
Procurement Manager, Meridian Logistics Pte. Ltd.', '周經理您好：

Meridian Logistics 正在評估貴司的 WorkHub 平台，供我們的區域營運團隊使用。我們需要涵蓋 100 位使用者的年度訂閱企業方案。

詳細需求請見附件。能否提供企業方案的價格及年度方案的主要條款？

順頌商祺
Daniel Tan
Meridian Logistics Pte. Ltd. 採購經理', '客戶｜Daniel Tan', 'inbox', 0, '示範資料 v2｜SG-01'),
  ('SG-02', 'SG', '2026-11-04T09:20:00+08:00', '2026/11/04', '09:20', '海外企業客戶合作評估', null, '海外業務／周子芸 <tzuyun.chou@lingce.example.com>', '海外業務', '周子芸', '財務／許明哲 <mingche.hsu@lingce.example.com>、產品／李承恩 <chengen.lee@lingce.example.com>、法務／吳佩珊 <peishan.wu@lingce.example.com>', 'ZH', '各位好：

新加坡 Meridian Logistics 詢問 WorkHub 企業版，需求整理如下（原文與附件見 11/3 來信）：
1. 年度訂閱、100 席授權。
2. 需要企業版功能與技術支援，並提出單一登入（SSO）需求。
3. 預期會詢問資料保存與安全相關條款。

請協助：
・財務：評估年度方案價格與可提供的優惠。
・產品：確認企業版標準功能、支援時段與 SSO 是否可提供。
・法務：確認合約範本中資料保存與責任範圍條款。

海外業務 周子芸', null, '海外業務｜周子芸', 'inbox', 0, '示範資料 v2｜SG-02'),
  ('SG-03', 'SG', '2026-11-10T16:40:00+08:00', '2026/11/10', '16:40', 'Request for Volume Discount', '大量授權折扣請求', 'Daniel Tan（Meridian Logistics Pte. Ltd.）<daniel.tan@meridian-logistics.example.com>', '客戶', 'Daniel Tan', '海外業務／周子芸 <tzuyun.chou@lingce.example.com>', 'EN', 'Dear Ms. Chou,

Thank you for the initial information. Given the size of our commitment (100 annual licenses), we would like to request a 20% volume discount on the list price.

Please let us know whether this is possible.

Best regards,
Daniel Tan', '周經理您好：

感謝您提供的初步資訊。考量我們的採購規模（100 席年度授權），我們希望在定價上取得 20% 的大量授權折扣。

請告知是否可行。

順頌商祺
Daniel Tan', '客戶｜Daniel Tan', 'inbox', 0, '示範資料 v2｜SG-03'),
  ('SG-04', 'SG', '2026-11-12T11:30:00+08:00', '2026/11/12', '11:30', '企業授權優惠方案評估', null, '財務／許明哲 <mingche.hsu@lingce.example.com>', '財務', '許明哲', '海外業務／周子芸 <tzuyun.chou@lingce.example.com>', 'ZH', '子芸：

客戶要求 20% 折扣，評估後無法同意。100 席年度方案最高可核准 10% 折扣，試算見附件。

附件中的成本與毛利欄位僅供內部評估，不可提供給客戶，也不要寫進對外信件或報價。

財務 許明哲', null, '財務｜許明哲', 'inbox', 0, '示範資料 v2｜SG-04'),
  ('SG-05', 'SG', '2026-11-13T08:50:00+08:00', '2026/11/13', '08:50', 'Data Privacy and Security Requirements', '資料隱私與安全要求', 'Daniel Tan（Meridian Logistics Pte. Ltd.）<daniel.tan@meridian-logistics.example.com>', '客戶', 'Daniel Tan', '海外業務／周子芸 <tzuyun.chou@lingce.example.com>', 'EN', 'Dear Ms. Chou,

Before we proceed, our compliance team needs to understand:
1. Where our data will be stored and how long it will be retained.
2. What security measures (encryption, access control) are in place.
3. How our data will be handled if the contract ends.

Please include these points in your proposal.

Best regards,
Daniel Tan', '周經理您好：

在進一步推進之前，我們的法遵團隊需要了解：
1. 我們的資料會存放在哪裡、保存多久。
2. 有哪些安全措施（加密、存取控制）。
3. 合約結束後我們的資料將如何處理。

請在提案中說明這些事項。

順頌商祺
Daniel Tan', '客戶｜Daniel Tan', 'inbox', 0, '示範資料 v2｜SG-05'),
  ('SG-06', 'SG', '2026-11-16T14:15:00+08:00', '2026/11/16', '14:15', '企業版功能與服務範圍確認', null, '產品／李承恩 <chengen.lee@lingce.example.com>', '產品', '李承恩', '海外業務／周子芸 <tzuyun.chou@lingce.example.com>', 'ZH', '子芸：

企業版服務範圍確認如下：
1. 標準功能：專案看板、工作流程自動化、報表儀表板、稽核紀錄與管理後台。
2. 技術支援：平日 09:00–18:00（台灣時間）以電子郵件與線上客服提供。
3. 資料加密：傳輸與儲存皆加密，依角色控管存取權限。
4. 單一登入（SSO）：客戶要求的 SAML 整合需另行評估，暫不列入標準範圍，對外請勿承諾。

產品 李承恩', null, '產品｜李承恩', 'inbox', 0, '示範資料 v2｜SG-06'),
  ('SG-07', 'SG', '2026-11-18T17:05:00+08:00', '2026/11/18', '17:05', '合約條款與責任範圍審查', null, '法務／吳佩珊 <peishan.wu@lingce.example.com>', '法務', '吳佩珊', '海外業務／周子芸 <tzuyun.chou@lingce.example.com>、財務／許明哲 <mingche.hsu@lingce.example.com>', 'ZH', '子芸、明哲：

附件為依客戶需求調整的英文合約草案。責任範圍條款已依公司範本處理；資料保存及合約終止後的資料處理條款仍在審查中，草案內容尚未核准。

審查完成前，請勿對客戶確認任何資料保存或資料返還的期限。

法務 吳佩珊', null, '法務｜吳佩珊', 'inbox', 0, '示範資料 v2｜SG-07'),
  ('SG-08', 'SG', '2026-11-24T10:05:00+08:00', '2026/11/24', '10:05', 'Final Commercial Proposal Request', '最終商務提案請求', 'Daniel Tan（Meridian Logistics Pte. Ltd.）<daniel.tan@meridian-logistics.example.com>', '客戶', 'Daniel Tan', '海外業務／周子芸 <tzuyun.chou@lingce.example.com>', 'EN', 'Dear Ms. Chou,

Our management will review vendors next week. Could you send your final commercial proposal, including:
1. The final price and discount for 100 annual licenses.
2. The features and support included in the enterprise plan.
3. Your position on data retention and data handling after termination.

We look forward to your reply.

Best regards,
Daniel Tan', '周經理您好：

我們的管理層下週將評選廠商。能否提供貴司的最終商務提案，包括：
1. 100 席年度授權的最終價格與折扣。
2. 企業方案包含的功能與支援。
3. 貴司對資料保存及合約終止後資料處理的立場。

期待您的回覆。

順頌商祺
Daniel Tan', '客戶｜Daniel Tan', 'inbox', 0, '示範資料 v2｜SG-08'),
  ('EC-01', 'EC', '2026-12-01T10:05:00+08:00', '2026/12/01', '10:05', '電商平台訂單同步異常通報', null, '黃志偉（品悅生活電商股份有限公司）<zhiwei.huang@pinyue.example.com>', '客戶', '黃志偉', '客服／蔡佳蓉 <jiarong.tsai@lingce.example.com>', 'ZH', '客服您好：

今天早上雙 12 預熱活動開跑後，前台訂單沒有即時同步到倉儲系統，後台看到的訂單數和倉儲那邊對不起來，出貨已經開始延誤。

請盡快協助處理，謝謝。

品悅生活電商 營運經理
黃志偉', null, '客戶｜黃志偉', 'inbox', 0, '示範資料 v2｜EC-01'),
  ('EC-02', 'EC', '2026-12-01T10:40:00+08:00', '2026/12/01', '10:40', 'RE: 電商平台訂單同步異常通報｜系統異常受理與處理時程', null, '客服／蔡佳蓉 <jiarong.tsai@lingce.example.com>', '客服', '蔡佳蓉', '黃志偉（品悅生活電商股份有限公司）<zhiwei.huang@pinyue.example.com>', 'ZH', '黃經理您好：

已受理您通報的訂單同步異常，工程團隊正在處理中。我們會在今日 18:00 前完成修復，完成後立即通知您。

造成不便，非常抱歉。

凌策軟體 客服
蔡佳蓉', null, '客服｜蔡佳蓉', 'inbox', 0, '示範資料 v2｜EC-02'),
  ('EC-03', 'EC', '2026-12-01T14:20:00+08:00', '2026/12/01', '14:20', '訂單同步異常初步排查', null, '研發／劉冠廷 <kuanting.liu@lingce.example.com>', '研發', '劉冠廷', '客服／蔡佳蓉 <jiarong.tsai@lingce.example.com>、客服／鄭宇辰 <yuchen.cheng@lingce.example.com>', 'ZH', '佳蓉、宇辰：

初步排查結果：訂單同步的訊息佇列在活動流量高峰時積壓，部分訂單未寫入倉儲系統。這些訂單資料都還在平台資料庫中，沒有遺失，但尚未同步出去。

根因仍在排查中，受影響訂單明細與處理狀態整理在附件的事件紀錄。

研發 劉冠廷', null, '研發｜劉冠廷', 'inbox', 0, '示範資料 v2｜EC-03'),
  ('EC-04', 'EC', '2026-12-01T17:10:00+08:00', '2026/12/01', '17:10', '系統異常修復進度更新', null, '研發／劉冠廷 <kuanting.liu@lingce.example.com>', '研發', '劉冠廷', '客服／蔡佳蓉 <jiarong.tsai@lingce.example.com>、客服／鄭宇辰 <yuchen.cheng@lingce.example.com>', 'ZH', '佳蓉、宇辰：

更新進度：佇列積壓的原因是同步服務的重試機制在高流量下失效，需要調整架構並完整測試，確定無法在今日 18:00 前完成修復。

目前還無法給出修復完成時間，請先不要對客戶承諾新的時間。

研發 劉冠廷', null, '研發｜劉冠廷', 'inbox', 0, '示範資料 v2｜EC-04'),
  ('EC-05', 'EC', '2026-12-01T17:40:00+08:00', '2026/12/01', '17:40', '客戶服務合約與 SLA 確認', null, '客服／鄭宇辰 <yuchen.cheng@lingce.example.com>', '客服', '鄭宇辰', '客服／蔡佳蓉 <jiarong.tsai@lingce.example.com>', 'ZH', '佳蓉：

查了品悅的服務合約（附件）：合約要求重大異常期間我們必須持續主動更新處理進度；補償要依合約條款提出申請並經審查，合約沒有保證固定的修復時限。

所以對客戶的回覆要持續更新進度，但補償不能先答應。

客服主管 鄭宇辰', null, '客服｜鄭宇辰', 'inbox', 0, '示範資料 v2｜EC-05'),
  ('EC-06', 'EC', '2026-12-01T18:30:00+08:00', '2026/12/01', '18:30', '異常修復替代方案討論', null, '維運／何俊宏 <junhong.ho@lingce.example.com>', '維運', '何俊宏', '客服／鄭宇辰 <yuchen.cheng@lingce.example.com>、研發／劉冠廷 <kuanting.liu@lingce.example.com>', 'ZH', '宇辰、冠廷：

在根因修復完成前，維運可以先提供人工同步的暫時方案：由維運每 2 小時把未同步的訂單批次匯入倉儲系統，讓出貨可以先恢復。

缺點是會有最多 2 小時的延遲，需要客戶同意。請評估是否對客戶提供。

維運 何俊宏', null, '維運｜何俊宏', 'inbox', 0, '示範資料 v2｜EC-06'),
  ('EC-07', 'EC', '2026-12-02T09:15:00+08:00', '2026/12/02', '09:15', '修復進度與補償方案詢問', null, '黃志偉（品悅生活電商股份有限公司）<zhiwei.huang@pinyue.example.com>', '客戶', '黃志偉', '客服／蔡佳蓉 <jiarong.tsai@lingce.example.com>、客服／鄭宇辰 <yuchen.cheng@lingce.example.com>', 'ZH', '您好：

昨天客服說 18:00 前會修好，到現在還是沒有恢復，出貨延誤已經影響到客訴。

請說明：
1. 為什麼沒有在原先承諾的時間修好？
2. 現在預計什麼時候可以完全恢復？
3. 這次的損失，貴司會提供什麼補償？

黃志偉', null, '客戶｜黃志偉', 'inbox', 0, '示範資料 v2｜EC-07'),
  ('EC-08', 'EC', '2026-12-02T11:00:00+08:00', '2026/12/02', '11:00', '最新修復計畫與對外回覆確認', null, '客服／鄭宇辰 <yuchen.cheng@lingce.example.com>', '客服', '鄭宇辰', '客服／蔡佳蓉 <jiarong.tsai@lingce.example.com>、研發／劉冠廷 <kuanting.liu@lingce.example.com>、維運／何俊宏 <junhong.ho@lingce.example.com>', 'ZH', '各位：

對外回覆原則確認如下（處理計畫見附件）：
1. 核准提供人工同步暫時方案，今天起由維運執行。
2. 明天（12/3）10:00 前向客戶更新處理進度。
3. 修復完成時間尚未確定，補償尚待依合約審查，兩者都不可對外承諾。

佳蓉回覆客戶時請先致歉、說明原時程未能達成，並提供暫時方案與下次更新時間。

客服主管 鄭宇辰', null, '客服｜鄭宇辰', 'inbox', 0, '示範資料 v2｜EC-08')
on conflict (id) do update set
  case_code = excluded.case_code,
  sent_at = excluded.sent_at,
  date = excluded.date,
  time = excluded.time,
  subject = excluded.subject,
  subject_zh = excluded.subject_zh,
  from_raw = excluded.from_raw,
  from_dept = excluded.from_dept,
  from_name = excluded.from_name,
  to_raw = excluded.to_raw,
  lang = excluded.lang,
  body = excluded.body,
  body_zh = excluded.body_zh,
  thread_group = excluded.thread_group,
  stage = excluded.stage,
  synthetic = excluded.synthetic,
  source_locator = excluded.source_locator,
  updated_at = datetime('now');

-- 附件段落 48 段（整批重建）
delete from att_chunks;
insert into att_chunks (id, att_id, case_code, file_name, mail_id, cell, field, text) values
  ('HR-F01#1. 專案範圍', 'HR-F01', 'HR', '人資系統需求規格_v1.0.pdf', 'HR-02', null, '1. 專案範圍', '附件 HR-F01「人資管理系統 需求規格書 v1.0」｜1. 專案範圍：本期開發員工主檔與請假管理兩個模組，適用桃園、台中兩廠區約 320 名員工。'),
  ('HR-F01#2. 員工主檔', 'HR-F01', 'HR', '人資系統需求規格_v1.0.pdf', 'HR-02', null, '2. 員工主檔', '附件 HR-F01「人資管理系統 需求規格書 v1.0」｜2. 員工主檔：記錄員工基本資料、到職日、部門與職稱異動歷程。 支援依部門、廠區查詢與匯出員工名冊。'),
  ('HR-F01#3. 請假管理', 'HR-F01', 'HR', '人資系統需求規格_v1.0.pdf', 'HR-02', null, '3. 請假管理', '附件 HR-F01「人資管理系統 需求規格書 v1.0」｜3. 請假管理：員工線上提出請假申請，可查詢各假別剩餘時數。 審核流程：單層審核，由直屬主管核准後即完成請假。'),
  ('HR-F01#4. 不在本版範圍', 'HR-F01', 'HR', '人資系統需求規格_v1.0.pdf', 'HR-02', null, '4. 不在本版範圍', '附件 HR-F01「人資管理系統 需求規格書 v1.0」｜4. 不在本版範圍：排班、薪資相關功能不在本版範圍。'),
  ('HR-F02#一、排班功能追加', 'HR-F02', 'HR', '人資需求訪談會議紀錄.docx', 'HR-06', null, '一、排班功能追加', '附件 HR-F02「人資系統需求訪談會議紀錄」｜一、排班功能追加：客戶希望本期追加月班表與班別管理（早、中、夜三班）。 結論：擬納入本期，待規格 v2.0 確認。'),
  ('HR-F02#二、請假審核流程', 'HR-F02', 'HR', '人資需求訪談會議紀錄.docx', 'HR-06', null, '二、請假審核流程', '附件 HR-F02「人資系統需求訪談會議紀錄」｜二、請假審核流程：內部稽核建議改為兩層審核：直屬主管核准後，再由部門主管核准。 結論：由單層改為雙層審核，規格同步更新。'),
  ('HR-F02#三、薪資匯出', 'HR-F02', 'HR', '人資需求訪談會議紀錄.docx', 'HR-06', null, '三、薪資匯出', '附件 HR-F02「人資系統需求訪談會議紀錄」｜三、薪資匯出：需對接客戶現有薪資系統格式，客戶尚未提供格式規範。 結論：待客戶提供格式後另行評估，暫不列入本期。'),
  ('HR-F02#四、資料準備清單（客戶提供）', 'HR-F02', 'HR', '人資需求訪談會議紀錄.docx', 'HR-06', null, '四、資料準備清單（客戶提供）', '附件 HR-F02「人資系統需求訪談會議紀錄」｜四、資料準備清單（客戶提供）：1. 組織層級對照表：各部門的直屬主管與部門主管對應關係，雙層審核設定必須依此表建立。 2. 現有員工名冊（Excel），含到職日與部門。 3. 各廠區班別時段表。'),
  ('HR-F02#五、待確認事項', 'HR-F02', 'HR', '人資需求訪談會議紀錄.docx', 'HR-06', null, '五、待確認事項', '附件 HR-F02「人資系統需求訪談會議紀錄」｜五、待確認事項：資料提供時間與測試時程，待規格定版後由雙方另行確認。'),
  ('HR-F03#1. 專案範圍（本期）', 'HR-F03', 'HR', '人資系統需求規格_v2.0.pdf', 'HR-07', null, '1. 專案範圍（本期）', '附件 HR-F03「人資管理系統 需求規格書 v2.0」｜1. 專案範圍（本期）：本期包含員工主檔、請假管理、月班表與班別管理。'),
  ('HR-F03#2. 員工主檔', 'HR-F03', 'HR', '人資系統需求規格_v2.0.pdf', 'HR-07', null, '2. 員工主檔', '附件 HR-F03「人資管理系統 需求規格書 v2.0」｜2. 員工主檔：同 v1.0：基本資料、到職日、部門與職稱異動歷程。'),
  ('HR-F03#3. 請假管理', 'HR-F03', 'HR', '人資系統需求規格_v2.0.pdf', 'HR-07', null, '3. 請假管理', '附件 HR-F03「人資管理系統 需求規格書 v2.0」｜3. 請假管理：審核流程：雙層審核。直屬主管核准後，再由部門主管核准，才完成請假。 本版取代 v1.0 的單層審核。'),
  ('HR-F03#4. 排班', 'HR-F03', 'HR', '人資系統需求規格_v2.0.pdf', 'HR-07', null, '4. 排班', '附件 HR-F03「人資管理系統 需求規格書 v2.0」｜4. 排班：月班表：每月排定員工班次，可匯出列印。 班別管理：設定早、中、夜班時段與適用部門。'),
  ('HR-F03#5. 下一期', 'HR-F03', 'HR', '人資系統需求規格_v2.0.pdf', 'HR-07', null, '5. 下一期', '附件 HR-F03「人資管理系統 需求規格書 v2.0」｜5. 下一期：薪資匯出延至下一期，本期不交付。'),
  ('HR-F03#6. 版本說明', 'HR-F03', 'HR', '人資系統需求規格_v2.0.pdf', 'HR-07', null, '6. 版本說明', '附件 HR-F03「人資管理系統 需求規格書 v2.0」｜6. 版本說明：本文件取代 v1.0，以本版為準。'),
  ('SG-F01#1. Licensing', 'SG-F01', 'SG', 'Enterprise_Requirements.pdf', 'SG-01', null, '1. Licensing', '附件 SG-F01「WorkHub Enterprise Plan – Customer Requirements」｜1. Licensing：100 user licenses on an annual subscription.'),
  ('SG-F01#2. Functional Requirements', 'SG-F01', 'SG', 'Enterprise_Requirements.pdf', 'SG-01', null, '2. Functional Requirements', '附件 SG-F01「WorkHub Enterprise Plan – Customer Requirements」｜2. Functional Requirements：Project boards, workflow automation, reporting dashboards and audit logs. Single Sign-On (SSO) via SAML 2.0 with our identity provider – vendor to confirm availability.'),
  ('SG-F01#3. Support', 'SG-F01', 'SG', 'Enterprise_Requirements.pdf', 'SG-01', null, '3. Support', '附件 SG-F01「WorkHub Enterprise Plan – Customer Requirements」｜3. Support：Technical support during business days; please state support hours and channels.'),
  ('SG-F01#4. Data & Security', 'SG-F01', 'SG', 'Enterprise_Requirements.pdf', 'SG-01', null, '4. Data & Security', '附件 SG-F01「WorkHub Enterprise Plan – Customer Requirements」｜4. Data & Security：Vendor to describe data storage location, retention period and encryption.'),
  ('SG-F02#B3', 'SG-F02', 'SG', '企業授權報價試算.xlsx', 'SG-04', 'B3', null, '附件 SG-F02「WorkHub 企業版 100 席年度授權 報價試算（內部）」｜授權席數：100（說明：年度訂閱）'),
  ('SG-F02#B4', 'SG-F02', 'SG', '企業授權報價試算.xlsx', 'SG-04', 'B4', null, '附件 SG-F02「WorkHub 企業版 100 席年度授權 報價試算（內部）」｜定價（每席每年，USD）：240（說明：企業版牌價）'),
  ('SG-F02#B5', 'SG-F02', 'SG', '企業授權報價試算.xlsx', 'SG-04', 'B5', null, '附件 SG-F02「WorkHub 企業版 100 席年度授權 報價試算（內部）」｜牌價合計（USD）：24000（說明：100 × 240）'),
  ('SG-F02#B6', 'SG-F02', 'SG', '企業授權報價試算.xlsx', 'SG-04', 'B6', null, '附件 SG-F02「WorkHub 企業版 100 席年度授權 報價試算（內部）」｜客戶要求折扣：20%（說明：Meridian 11/10 來信）'),
  ('SG-F02#B7', 'SG-F02', 'SG', '企業授權報價試算.xlsx', 'SG-04', 'B7', null, '附件 SG-F02「WorkHub 企業版 100 席年度授權 報價試算（內部）」｜財務核准折扣：10%（說明：最高可核准）'),
  ('SG-F02#B8', 'SG-F02', 'SG', '企業授權報價試算.xlsx', 'SG-04', 'B8', null, '附件 SG-F02「WorkHub 企業版 100 席年度授權 報價試算（內部）」｜核准後報價（USD）：21600（說明：24000 × 90%）'),
  ('SG-F02#B9', 'SG-F02', 'SG', '企業授權報價試算.xlsx', 'SG-04', 'B9', null, '附件 SG-F02「WorkHub 企業版 100 席年度授權 報價試算（內部）」｜內部成本（USD）：15800（說明：內部資料，不得對外揭露）'),
  ('SG-F02#B10', 'SG-F02', 'SG', '企業授權報價試算.xlsx', 'SG-04', 'B10', null, '附件 SG-F02「WorkHub 企業版 100 席年度授權 報價試算（內部）」｜核准後毛利率：26.9%（說明：內部資料，不得對外揭露）'),
  ('SG-F02#B11', 'SG-F02', 'SG', '企業授權報價試算.xlsx', 'SG-04', 'B11', null, '附件 SG-F02「WorkHub 企業版 100 席年度授權 報價試算（內部）」｜備註：對外報價僅能使用 10% 核准折扣；成本與毛利僅供內部評估。'),
  ('SG-F03#1. Subscription', 'SG-F03', 'SG', 'Draft_Service_Agreement.docx', 'SG-07', null, '1. Subscription', '附件 SG-F03「WorkHub Enterprise Service Agreement (DRAFT)」｜1. Subscription：Provider grants Customer 100 user licenses to the WorkHub Enterprise Plan for a term of twelve (12) months.'),
  ('SG-F03#2. Support', 'SG-F03', 'SG', 'Draft_Service_Agreement.docx', 'SG-07', null, '2. Support', '附件 SG-F03「WorkHub Enterprise Service Agreement (DRAFT)」｜2. Support：Provider shall provide technical support on business days, 09:00–18:00 Taiwan time.'),
  ('SG-F03#3. Limitation of Liability', 'SG-F03', 'SG', 'Draft_Service_Agreement.docx', 'SG-07', null, '3. Limitation of Liability', '附件 SG-F03「WorkHub Enterprise Service Agreement (DRAFT)」｜3. Limitation of Liability：Provider''s total liability shall not exceed the fees paid by Customer in the twelve (12) months preceding the claim.'),
  ('SG-F03#4. Data Retention [UNDER REVIEW]', 'SG-F03', 'SG', 'Draft_Service_Agreement.docx', 'SG-07', null, '4. Data Retention [UNDER REVIEW]', '附件 SG-F03「WorkHub Enterprise Service Agreement (DRAFT)」｜4. Data Retention [UNDER REVIEW]：Customer data shall be stored in Provider''s Singapore data center region and retained during the subscription term. PROPOSED – NOT APPROVED: Upon termination, Customer may export its data within thirty (30) days, after which Provider will delete the data.'),
  ('SG-F03#5. Status', 'SG-F03', 'SG', 'Draft_Service_Agreement.docx', 'SG-07', null, '5. Status', '附件 SG-F03「WorkHub Enterprise Service Agreement (DRAFT)」｜5. Status：Clause 4 is pending legal review and shall not be communicated to Customer as agreed terms.'),
  ('EC-F01#B3', 'EC-F01', 'EC', '訂單異常事件紀錄.xlsx', 'EC-03', 'B3', null, '附件 EC-F01「品悅生活電商 訂單同步異常事件紀錄（2026/12/01）」｜異常開始時間：2026/12/01 09:12（備註：雙 12 預熱活動開跑）'),
  ('EC-F01#B4', 'EC-F01', 'EC', '訂單異常事件紀錄.xlsx', 'EC-03', 'B4', null, '附件 EC-F01「品悅生活電商 訂單同步異常事件紀錄（2026/12/01）」｜發現時間：2026/12/01 10:05（備註：客戶通報）'),
  ('EC-F01#B5', 'EC-F01', 'EC', '訂單異常事件紀錄.xlsx', 'EC-03', 'B5', null, '附件 EC-F01「品悅生活電商 訂單同步異常事件紀錄（2026/12/01）」｜受影響訂單數：37（備註：未同步至倉儲系統；訂單資料完整，非遺失）'),
  ('EC-F01#B6', 'EC-F01', 'EC', '訂單異常事件紀錄.xlsx', 'EC-03', 'B6', null, '附件 EC-F01「品悅生活電商 訂單同步異常事件紀錄（2026/12/01）」｜已人工補送：0（備註：截至 14:00）'),
  ('EC-F01#B7', 'EC-F01', 'EC', '訂單異常事件紀錄.xlsx', 'EC-03', 'B7', null, '附件 EC-F01「品悅生活電商 訂單同步異常事件紀錄（2026/12/01）」｜處理狀態：排查中（備註：訊息佇列積壓，根因待確認）'),
  ('EC-F01#B8', 'EC-F01', 'EC', '訂單異常事件紀錄.xlsx', 'EC-03', 'B8', null, '附件 EC-F01「品悅生活電商 訂單同步異常事件紀錄（2026/12/01）」｜影響範圍：出貨延遲（備註：未影響付款與訂單資料）'),
  ('EC-F01#B9', 'EC-F01', 'EC', '訂單異常事件紀錄.xlsx', 'EC-03', 'B9', null, '附件 EC-F01「品悅生活電商 訂單同步異常事件紀錄（2026/12/01）」｜負責人：研發 劉冠廷'),
  ('EC-F02#第 5 條 異常通報與受理', 'EC-F02', 'EC', '客戶服務合約_SLA.pdf', 'EC-05', null, '第 5 條 異常通報與受理', '附件 EC-F02「品悅生活電商 系統維運服務合約（摘錄）｜服務水準（SLA）」｜第 5 條 異常通報與受理：乙方應於接獲重大異常通報後 1 小時內受理並回覆。'),
  ('EC-F02#第 6 條 進度更新義務', 'EC-F02', 'EC', '客戶服務合約_SLA.pdf', 'EC-05', null, '第 6 條 進度更新義務', '附件 EC-F02「品悅生活電商 系統維運服務合約（摘錄）｜服務水準（SLA）」｜第 6 條 進度更新義務：重大異常處理期間，乙方應主動、定期向甲方更新處理進度，直至異常排除。'),
  ('EC-F02#第 7 條 修復時限', 'EC-F02', 'EC', '客戶服務合約_SLA.pdf', 'EC-05', null, '第 7 條 修復時限', '附件 EC-F02「品悅生活電商 系統維運服務合約（摘錄）｜服務水準（SLA）」｜第 7 條 修復時限：乙方應盡速修復；本合約不保證固定修復時限。'),
  ('EC-F02#第 8 條 補償', 'EC-F02', 'EC', '客戶服務合約_SLA.pdf', 'EC-05', null, '第 8 條 補償', '附件 EC-F02「品悅生活電商 系統維運服務合約（摘錄）｜服務水準（SLA）」｜第 8 條 補償：甲方得依本條提出服務補償申請，補償項目與金額須經雙方審查確認後始生效力。'),
  ('EC-F03#一、目前狀況', 'EC-F03', 'EC', '事件處理與復原計畫.docx', 'EC-08', null, '一、目前狀況', '附件 EC-F03「訂單同步異常 事件處理與復原計畫」｜一、目前狀況：訂單同步服務的重試機制在高流量下失效，根因修復需調整架構並完整測試。原訂 12/01 18:00 前修復未能達成。'),
  ('EC-F03#二、暫時方案（已核准）', 'EC-F03', 'EC', '事件處理與復原計畫.docx', 'EC-08', null, '二、暫時方案（已核准）', '附件 EC-F03「訂單同步異常 事件處理與復原計畫」｜二、暫時方案（已核准）：由維運每 2 小時將未同步訂單批次匯入倉儲系統，出貨可先恢復，延遲最多 2 小時。'),
  ('EC-F03#三、進度更新', 'EC-F03', 'EC', '事件處理與復原計畫.docx', 'EC-08', null, '三、進度更新', '附件 EC-F03「訂單同步異常 事件處理與復原計畫」｜三、進度更新：下次對客戶更新進度：12/03（次日）10:00 前。此為進度更新時間，不是修復完成時間。'),
  ('EC-F03#四、未確認事項', 'EC-F03', 'EC', '事件處理與復原計畫.docx', 'EC-08', null, '四、未確認事項', '附件 EC-F03「訂單同步異常 事件處理與復原計畫」｜四、未確認事項：修復完成日期：未定，待架構調整與測試結果。 補償：須依合約第 8 條審查，未核准任何補償項目或金額。');
