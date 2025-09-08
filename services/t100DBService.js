const oracledb = require('oracledb');
const crypto = require('crypto-js');
require('dotenv').config();

function decrypt(encryptedText) {
  const bytes = crypto.AES.decrypt(encryptedText, process.env.ENCRYPTION_KEY);
  return bytes.toString(crypto.enc.Utf8);
}

// Oracle 連線設定
const dbConfig = {
  user: decrypt('U2FsdGVkX1+J4bxNFCPGxUFJpxQGZiygIKBzg8TlVNM='),
  password: decrypt('U2FsdGVkX1+ksfooZ2wFLbnKGh+6Ojxt/ABMuBqg0oE='),
  connectString: process.env.T100_SERVER + '/' + process.env.T100_SERVICE
};

/**
 * 支援 IN 查詢多筆單號
 * @param {string} sql - SQL語句，IN子句請用 {IN_CLAUSE} 佔位
 * @param {Array} docnos - 單號陣列
 * @param {Object} params - 其他參數
 * @returns {Array} 查詢結果
 */
exports.queryWithDocnos = async (sql, docnos = [], params = {}) => {
  let conn;
  try {
    conn = await oracledb.getConnection(dbConfig);

    // 如果有單號,則產生動態產生 IN 子句與參數
    if (docnos.length > 0 && docnos[0] !== '') {
      const inClause = docnos.map((_, i) => `:docno${i}`).join(',');
      const docnoParams = {};
      docnos.forEach((d, i) => docnoParams[`docno${i}`] = d);

      // 替換 SQL 佔位
      //const finalSql = sql.replace('{IN_CLAUSE}', inClause);
      sql = sql.replace('{IN_CLAUSE}', inClause);

      // 合併所有參數
      //const allParams = { ...params, ...docnoParams };
      params = { ...params, ...docnoParams };
    }

    //const result = await conn.execute(finalSql, allParams, { outFormat: oracledb.OUT_FORMAT_OBJECT });
    const result = await conn.execute(sql, params, { outFormat: oracledb.OUT_FORMAT_OBJECT });
    return result.rows;
  } catch (err) {
    console.error('Oracle查詢錯誤:', err);
    return { success: false, error: err.message };
  } finally {
    if (conn) await conn.close();
  }
};

/**
 * 一般查詢（不含 IN 多筆單號）
 */
exports.query = async (sql, params = {}) => {
  let conn;
  try {
    conn = await oracledb.getConnection(dbConfig);
    const result = await conn.execute(sql, params, { outFormat: oracledb.OUT_FORMAT_OBJECT });
    return result.rows;
  } catch (err) {
    console.error('Oracle查詢錯誤:', err);
    return { success: false, error: err.message };
  } finally {
    if (conn) await conn.close();
  }
};