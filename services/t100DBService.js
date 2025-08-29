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

exports.query = async (sql, params = {}) => {
  let conn;
  try {
    conn = await oracledb.getConnection(dbConfig);
    const result = await conn.execute(sql, params, { outFormat: oracledb.OUT_FORMAT_OBJECT });
    return result.rows;
  } catch (err) {
    console.error('Oracle查詢錯誤:', err);
    return [];
  } finally {
    if (conn) await conn.close();
  }
};