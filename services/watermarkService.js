// 動態載入 pdf-lib（若未安裝則浮水印功能停用，不影響其他 API）
let PDFDocument, rgb, degrees, fontkit;
try {
  const pdfLib = require('pdf-lib');
  PDFDocument = pdfLib.PDFDocument;
  rgb         = pdfLib.rgb;
  degrees     = pdfLib.degrees;
  fontkit     = require('@pdf-lib/fontkit');
  console.log('[watermark] pdf-lib 已載入，浮水印功能啟用');
} catch (e) {
  console.warn('[watermark] pdf-lib 未安裝，浮水印功能停用（不影響其他功能）');
}

const fs = require('fs');

// 浮水印樣式
const WM_COLOR   = rgb ? rgb(0.88, 0.40, 0.40) : null; // 淡紅色（pdf-lib 未安裝時為 null，浮水印停用）
const WM_SIZE    = 30;
const WM_OPACITY = 0.24;
const WM_ANGLE   = 90; // 直印（90度，由下往上）

// Windows 常見中文字型，依優先順序嘗試
const CJK_FONT_PATHS = [
  'C:\\Windows\\Fonts\\kaiu.ttf',     // 標楷體 (單一 TTF)
  'C:\\Windows\\Fonts\\msjhbd.ttc',   // 微軟正黑體 Bold
  'C:\\Windows\\Fonts\\msjh.ttc',     // 微軟正黑體
  'C:\\Windows\\Fonts\\msyh.ttc',     // 微軟雅黑
  'C:\\Windows\\Fonts\\mingliu.ttc',  // 細明體
];

let _fontCache = null;

function getFontBytes() {
  if (_fontCache) return _fontCache;
  for (const p of CJK_FONT_PATHS) {
    try {
      if (fs.existsSync(p)) {
        _fontCache = fs.readFileSync(p);
        console.log(`[watermark] 已載入字型: ${p}`);
        return _fontCache;
      }
    } catch (_) {}
  }
  return null;
}

function formatDateTime(date) {
  const pad = n => String(n).padStart(2, '0');
  return `${date.getFullYear()}/${pad(date.getMonth() + 1)}/${pad(date.getDate())} ` +
         `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

/**
 * 在 PDF buffer 上疊加浮水印，並回傳新的 PDF buffer
 * @param {Buffer|Uint8Array} pdfBytes
 * @param {string} userId   BPM 登入帳號
 * @param {string} userName 顯示姓名（中文）
 * @returns {Promise<Uint8Array>}
 */
exports.addWatermark = async (pdfBytes, userId, userName) => {
  // pdf-lib 未安裝時直接回傳原始 PDF
  if (!PDFDocument) return pdfBytes;

  const fontBytes = getFontBytes();
  if (!fontBytes) {
    console.warn('[watermark] 找不到中文字型，跳過浮水印');
    return pdfBytes;
  }

  try {
    const pdfDoc = await PDFDocument.load(pdfBytes, { ignoreEncryption: true });
    pdfDoc.registerFontkit(fontkit);
    const font = await pdfDoc.embedFont(fontBytes, { subset: true });

    const now    = new Date();
    const lines  = [
      '金兆鎔科技股份有限公司-非經公司許可,請勿外流',
      `讀取者:${userId || ''}${userName ? '-' + userName : ''}`,
      `讀取時間:${formatDateTime(now)}`,
    ];

    const lineH  = WM_SIZE + 6;          // 每行高度
    const blockH = lineH * lines.length; // 一組 3 行的高度

    for (const page of pdfDoc.getPages()) {
      const { width, height } = page.getSize();

      // 考慮頁面旋轉屬性（/Rotate）：90° 或 270° 時寬高需對調再判斷
      const rotAngle = (page.getRotation().angle || 0) % 360;
      const isLandscape = (rotAngle === 90 || rotAngle === 270)
        ? height > width   // 旋轉後實際呈現為橫向
        : width > height;

      if (isLandscape) {
        // ── 橫向頁面：0 度，水平列印，2 條分別在上方及下方 ──
        // 每個文字塊的最長行寬，用來水平置中
        const maxW = lines.reduce((m, l) => Math.max(m, font.widthOfTextAtSize(l, WM_SIZE)), 0);
        const centreX = (width - maxW) / 2;

        const yPositions = [height * 0.65, height * 0.35]; // 上方 & 下方
        for (const baseY of yPositions) {
          lines.forEach((line, li) => {
            page.drawText(line, {
              x: centreX,
              y: baseY - li * lineH,
              size: WM_SIZE,
              font,
              color: WM_COLOR,
              opacity: WM_OPACITY,
              rotate: degrees(0),
            });
          });
        }
      } else {
        // ── 直向頁面：90 度，由頁尾往上列印，2 條分別在左邊及 1/2 寬度處 ──
        const startY = 20; // 距頁面底部邊距

        const xPositions = [30, width / 2]; // 左邊 & 1/2 寬度
        for (const baseX of xPositions) {
          // 90 度旋轉後，行間距方向沿 x 軸向右
          lines.forEach((line, li) => {
            page.drawText(line, {
              x: baseX + li * lineH,
              y: startY,
              size: WM_SIZE,
              font,
              color: WM_COLOR,
              opacity: WM_OPACITY,
              rotate: degrees(90),
            });
          });
        }
      }
    }

    return await pdfDoc.save();
  } catch (err) {
    console.error('[watermark] 加浮水印失敗，以原始 PDF 回傳:', err.message);
    return pdfBytes;
  }
};
