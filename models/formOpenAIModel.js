const bodyParser = require('body-parser')
const { Configuration, OpenAIApi } = require('openai')
const schema = require('../services/schema.json')
const dbService = require('../services/t100DBService');
require('dotenv').config()

const openai = new OpenAIApi(new Configuration({ apiKey: process.env.OPENAI_API_KEY }))
const SYSTEM_PROMPT = `
你是一個ERP資料庫查詢助理，根據以下表結構與說明，將用戶的自然語言問題轉為正確的SQL查詢，只能產生SELECT語句。
表結構如下：
${JSON.stringify(schema, null, 2)}
輸出格式只要SQL查詢語句，不要多餘說明。
`

exports.queryFormByOpenAI = async (userQuery) => {
  try {
    // 1. 請求OpenAI產生SQL
    const completion = await openai.createChatCompletion({
      model: 'gpt-4o', // 最新且效能佳
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: userQuery }
      ],
      max_tokens: 1024,
      temperature: 0,
    })
    const sql = completion.data.choices[0].message.content.trim()
    console.log('Generated SQL:', sql)

    // 2. 安全檢查，只允許SELECT
    if (!sql.toLowerCase().startsWith('select')) {
      return { error: '僅允許SELECT查詢' }
    }

    // 3. 查詢Oracle資料庫
    try {
      const result = await dbService.query(sql, {});
      return result;
    } catch (err) {
      return { error: '資料庫查詢失敗' }
    }
  } catch (err) {
    return { error: 'OpenAI查詢失敗' }
  }
}
