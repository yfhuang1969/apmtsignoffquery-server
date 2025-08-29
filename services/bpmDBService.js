const sql = require('mssql');
const crypto = require('crypto-js');
require('dotenv').config();

function decrypt(encryptedText) {
  const bytes = crypto.AES.decrypt(encryptedText, process.env.ENCRYPTION_KEY);
  return bytes.toString(crypto.enc.Utf8);
}

const config = {
  user: decrypt('U2FsdGVkX187IHn71lJwPBDeuX/s47coZl640bKvZ1M='),
  password: decrypt('U2FsdGVkX187VDVyrwbQHsIcBmPypHTw+23zcLWDRr4='),
  server: process.env.BPM_SERVER,
  database: process.env.BPM_SERVICE,
  options: {
    encrypt: false, // 如果是Azure SQL
    trustServerCertificate: true // 本地開發使用
  }
};

let pool;

async function getPool() {
  if (!pool) {
    pool = await sql.connect(config);
  }
  return pool;
}

exports.query = async (sqlQuery) => {
  try {
    const pool = await getPool();
    const result = await pool.request().query(sqlQuery);
    return result.recordset;
  } catch (err) {
    console.error('SQL error:', err);
    throw err;
  }
};

// 應用程式結束時關閉連接
process.on('exit', () => {
  if (pool) {
    pool.close();
  }
});