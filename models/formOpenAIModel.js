const OpenAI = require('openai');
require('dotenv').config();

const schema = require('../services/schema.json')
const dbService = require('../services/t100DBService');
const formApplicantModel = require('./formApplicantModel');

// 可選用 'openai' 或 'deepseek'
const AI_PROVIDER = process.env.AI_PROVIDER || 'openai';

let openai;
let model;
if (AI_PROVIDER === 'deepseek') {
  openai = new OpenAI({
    apiKey: process.env.DEEPSEEK_API_KEY,
    baseURL: 'https://api.deepseek.com/v1'
  });
   model = 'deepseek-chat';
  //model = 'deepseek-reasoner';
} else {
  openai = new OpenAI({
    apiKey: process.env.OPENAI_API_KEY
  });
  model = 'gpt-4.1-nano';
}

const SYSTEM_PROMPT = `
你是一個ERP資料庫查詢助理，根據以下表結構與說明，將用戶的自然語言問題轉為正確的Oracle SQL查詢，只能產生SELECT語句。

表結構如下：
${JSON.stringify(schema, null, 2)}

重要規則：
1. 輸出Oracle SQL查詢語句,開頭不要'''sql, 結尾不要加';'號
2. 有'狀態碼'的欄位要加上 狀態碼='Y'
3. 有姓名的查詢要用工號join oofa_t on 條件加上 oofa_t.oofa011 like '%姓名%'
4. 有部門的查詢要用部門代號join ooefl_t.ooefl001 on 條件加上 ooefl_t.ooefl002 = 'zh_TW'
5. 有商品或料號或品名的查詢要用單頭頭檔的單號去join單頭明細檔的單號並比對商品
6. 有供應商的查詢要用供應商編號join pmaal_t on 條件加上 pmaal_t.pmaal001 = '供應商編號' 
7. 品名的查詢要用料號join料件基本檔的料號,並比對品名欄位, 商品不須join料件基本檔
8. table有'企業編號'的要加上企業編號=101
9. table有'營運據點'的要加上營運據點='JJR'
10. table有'語言別'的要加上語言別='zh_TW'
11. 時間日期相關查詢使用正確的Oracle SQL日期函數：
   - 年份查詢：使用 EXTRACT(YEAR FROM 欄位) = 年份
   - 月份查詢：使用 EXTRACT(MONTH FROM 欄位) = 月份 或 TO_CHAR(欄位, 'YYYY-MM') = '年份-月份'
   - 特定日期：使用 TO_DATE('日期字串', 'YYYY-MM-DD')
   - 日期區間：使用 欄位 BETWEEN TO_DATE('開始日期', 'YYYY-MM-DD') AND TO_DATE('結束日期', 'YYYY-MM-DD')
   - 避免使用 LIKE 處理日期欄位
12. 數值條件使用 =, >, <, BETWEEN 等正確運算符
13. 其餘文字條件使用 LIKE
14. 使用Oracle兼容的語法，不要使用MySQL特有的函數
15. 只要得到單號就好
16. 不要多餘的說明
`

exports.queryFormByOpenAI = async (userQuery) => {
  try {
    // 1. 請求AI產生SQL
    const completion = await openai.chat.completions.create({
      model,
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: userQuery }
      ],
      max_tokens: 1024,
      temperature: 0,
    });
    const sql = completion.choices[0].message.content.trim();
    console.log('Generated SQL:', sql);

    // 2. 安全檢查，只允許SELECT
    if (!sql.toLowerCase().startsWith('select')) {
      return { error: '僅允許SELECT查詢' };
    }

    // 3. 查詢Oracle資料庫
    let result;
    try {
      result = await dbService.query(sql, {});
    } catch (err) {
      return { error: '資料庫查詢失敗' };
    }

    if (!result || result.length === 0) {
      return { success: false, error: '查無單號' };
    }
    // 4. 處理單號（支援 PMDLDOCNO、PMDBDOCNO、PMDTDOCNO 欄位）
    const docnos = result
      .map(r => r.PMDLDOCNO || r.PMDBDOCNO || r.PMDTDOCNO)
      .filter(Boolean);

    // 取第一筆單號的第6碼作為 formTypeId
    const firstDocNo = docnos[0];
    let formTypeId = 1;
    if (firstDocNo && firstDocNo.length >= 6 && !isNaN(parseInt(firstDocNo[5], 10))) {
      formTypeId = parseInt(firstDocNo[5], 10) + 1;
    }

    // 不加單引號與逗號，直接傳陣列
    const formNumber = docnos;

    // 其他參數皆為 null
    const masterDetail = await formApplicantModel.getFormMasterWithDetail(
      formTypeId, formNumber, null, null, null, null, null
    );
    return { success: true, data: masterDetail };
  } catch (err) {
    return { success: false, message: `${AI_PROVIDER}查詢失敗` };
  }
}
