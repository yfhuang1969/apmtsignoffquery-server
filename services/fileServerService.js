const { execFile } = require('child_process');
const util = require('util');
const execFilePromise = util.promisify(execFile);

require('dotenv').config();

const FILE_SERVER = process.env.FILE_SERVER || '';
const FILE_SERVER_USER = process.env.FILE_SERVER_USER || '';
const FILE_SERVER_PASSWORD = process.env.FILE_SERVER_PASSWORD || '';

// 已認證的 share 集合（避免重複 net use）
const authenticatedShares = new Set();

/**
 * 從相對路徑取得 share 名稱（第一層路徑元件）
 * 例如 "BPM\wildfly-...\file.pdf" → "BPM"
 */
function getShareName(relativePath) {
  return relativePath.split('\\')[0];
}

/**
 * 若設定了帳號密碼，用 net use 連線到指定 share。
 * 同一 share 只會連線一次。
 */
async function ensureAuth(relativePath) {
  if (!FILE_SERVER) throw new Error('FILE_SERVER 未設定於 .env');
  if (!FILE_SERVER_USER || !FILE_SERVER_PASSWORD) return;

  const shareName = getShareName(relativePath);
  const uncShare = `\\\\${FILE_SERVER}\\${shareName}`;

  if (authenticatedShares.has(uncShare)) return;

  try {
    await execFilePromise('net', [
      'use', uncShare,
      `/user:${FILE_SERVER_USER}`,
      FILE_SERVER_PASSWORD,
      '/persistent:no'
    ]);
    authenticatedShares.add(uncShare);
    console.log(`[FileServer] 已連線至 ${uncShare}`);
  } catch (err) {
    const msg = err.stderr || err.stdout || err.message || '';
    // 錯誤 1312：已有連線存在，視為成功
    if (msg.includes('1312') || /already/i.test(msg)) {
      authenticatedShares.add(uncShare);
      return;
    }
    console.error('[FileServer] net use 連線失敗:', msg);
    throw new Error(`無法連線至檔案伺服器 ${uncShare}: ${msg}`);
  }
}

/**
 * 將 DB 回傳的相對路徑轉為完整 UNC 路徑
 * 例如 "BPM\wildfly-...\file.pdf" → "\\192.168.4.13\BPM\wildfly-...\file.pdf"
 */
function resolveUncPath(relativePath) {
  if (!FILE_SERVER) throw new Error('FILE_SERVER 未設定於 .env');
  return `\\\\${FILE_SERVER}\\${relativePath}`;
}

module.exports = { ensureAuth, resolveUncPath };
