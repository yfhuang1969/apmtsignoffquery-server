const fs   = require('fs');
const path = require('path');

const DATA_DIR  = path.join(__dirname, '..', 'data');
const DATA_FILE = path.join(DATA_DIR, 'queryCount.json');

// 確保 data 資料夾存在
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });

// 讀取目前計數
function readCount() {
  try {
    if (fs.existsSync(DATA_FILE)) {
      const raw = fs.readFileSync(DATA_FILE, 'utf8');
      return JSON.parse(raw).count || 0;
    }
  } catch (_) {}
  return 0;
}

// 寫入計數
function writeCount(count) {
  try {
    fs.writeFileSync(DATA_FILE, JSON.stringify({ count }), 'utf8');
  } catch (e) {
    console.error('[queryCount] 寫入失敗:', e.message);
  }
}

let _count = readCount(); // 啟動時從檔案載入

exports.getCount = () => _count;

exports.increment = () => {
  _count++;
  writeCount(_count);
  return _count;
};
