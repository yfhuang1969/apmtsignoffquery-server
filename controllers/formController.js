const formModel = require('../models/formModel');
const tokenStore = require('../services/tokenStore');
const watermarkService = require('../services/watermarkService');
const queryCountService = require('../services/queryCountService');

const BPM_ORIGIN = 'http://192.168.4.13:8086';

const setCorsForBPM = (res) => {
  res.setHeader('Access-Control-Allow-Origin', BPM_ORIGIN);
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
};

exports.createTokenOptions = (req, res) => {
  setCorsForBPM(res);
  res.sendStatus(204);
};

exports.createToken = (req, res) => {
  setCorsForBPM(res);
  const { userId, userName } = req.body;
  if (!userId && !userName) {
    return res.status(400).json({ success: false, message: '缺少使用者資訊' });
  }
  const token = tokenStore.createToken(userId || '', userName || '');
  res.json({ success: true, token });
};

exports.validateToken = (req, res) => {
  const { token } = req.query;
  if (!token) return res.status(400).json({ success: false, message: '缺少 token' });
  const data = tokenStore.consumeToken(token);
  if (!data) return res.status(401).json({ success: false, message: '無效或已過期的 token' });
  res.json({ success: true, userId: data.userId, userName: data.userName });
};

exports.createPreviewToken = async (req, res, next) => {
  try {
    const { userId, userName, docNo, filePath, logicalName } = req.body;
    if (!filePath) {
      return res.status(400).json({ success: false, message: '缺少必要參數' });
    }

    // 權限驗證：先查 ReadAttachment 群組（只需 userId），有則直接放行
    let allowed = false;
    if (userId) {
      try {
        allowed = await permissionModel.checkReadAttachmentGroup(userId);
      } catch (e) {
        console.error('[createPreviewToken] checkReadAttachmentGroup 失敗:', e.message);
      }
    }
    // 群組無權限再查個別表單工作流
    if (!allowed) {
      try {
        allowed = await permissionModel.checkAttachmentPermission(userName || '', docNo || '', userId || '');
      } catch (e) {
        console.error('[createPreviewToken] checkAttachmentPermission 失敗:', e.message);
      }
    }

    console.log(`[createPreviewToken] userId=${userId} userName=${userName} docNo=${docNo} allowed=${allowed}`);
    if (!allowed) return res.status(403).json({ success: false, message: '無存取權限' });

    const token = tokenStore.createPreviewToken(userId || '', userName || '', docNo, filePath, logicalName || '');
    res.json({ success: true, token });
  } catch (err) { next(err); }
};
const formApplicantModel = require('../models/formApplicantModel');
const formOpenAIModel = require('../models/formOpenAIModel');
const empModel = require('../models/empModel');
const attachmentModel = require('../models/attachmentModel');
const permissionModel = require('../models/permissionModel');
const fileServerService = require('../services/fileServerService');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { execFile } = require('child_process');
const util = require('util');
const execFilePromise = util.promisify(execFile);

const e = require('express');

const SOFFICE = 'C:\\Program Files\\LibreOffice\\program\\soffice.exe';
const OFFICE_EXTS = new Set(['.doc', '.docx', '.xls', '.xlsx', '.ppt', '.pptx']);

exports.queryForm = async (req, res, next) => {
  try {
    const { formTypeId, formNumber } = req.body;
    if (!formTypeId || formTypeId < 1 || formTypeId > 4) {
      return res.status(400).json({ success: false, message: '無效的表單類型' });
    }
    if (!formNumber || formNumber.length !== 17 || !/^[A-Z0-9-]+$/.test(formNumber)) {
      return res.status(400).json({ success: false, message: '單號格式不正確' });
    }
    const result = await formModel.getFormProcessStatus(formTypeId, formNumber);
    if (!result || result.length === 0) {
      return res.json({ success: false, message: '找不到符合條件的表單資料' });
    }
    res.json({ success: true, message: '表單資料查詢成功', data: result });
  } catch (err) {
    next(err);
  }
};

exports.queryFormByApplicant = async (req, res, next) => {
  try {
    const { formTypeId, formNumber, applicantName, supplyerName, goods, startDate, endDate } = req.body;
    if (!formTypeId || formTypeId < 1 || formTypeId > 4) {
      return res.status(400).json({ success: false, message: '無效的表單類型' });
    }
    if (!formNumber && !applicantName && !supplyerName && !goods && !startDate && !endDate) {
      return res.status(400).json({ success: false, message: '請至少輸入單號、申請人、供應商、商品、申請日期其中一項' });
    }
    const result = await formApplicantModel.getFormMasterWithDetail(formTypeId, formNumber, applicantName, supplyerName, goods, startDate, endDate);
    if (!result || result.length === 0) {
      return res.json({ success: false, message: '查無資料' });
    }
    res.json({ success: true, message: '查詢成功', data: result });
  } catch (err) {
    next(err);
  }
};

exports.queryFormByOpenAI = async (req, res, next) => {
  try {
    const { userQuery } = req.body;
    if (!userQuery) {
      return res.status(400).json({ success: false, message: '請提供查詢內容' });
    }
    // 使用OpenAI API進行查詢
    const result = await formOpenAIModel.queryFormByOpenAI(userQuery);
    if (!result.success || result.length === 0) {
      return res.json({ success: false, message: '查無資料' });
    }
    res.json({ success: true, message: '查詢成功', data: result });
  } catch (err) {
    next(err);
  }
};

exports.queryEmp = async (req, res) => {
  try {
//  console.log("req.body:", req.body);
    const { userQuery } = req.body;
    if (!userQuery) {
      return res.status(400).json({ success: false, message: '請提供查詢內容' });
    }

    const result = await empModel.queryEmpInfo(userQuery);
    res.json({ success: true, data: result });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
};

exports.getQueryCount = (req, res) => {
  res.json({ success: true, count: queryCountService.getCount() });
};

exports.incrementQueryCount = (req, res) => {
  const count = queryCountService.increment();
  res.json({ success: true, count });
};

exports.checkReadAttachmentGroup = async (req, res, next) => {
  try {
    const { userId } = req.body;
    const inGroup = await permissionModel.checkReadAttachmentGroup(userId || '');
    res.json({ success: true, inGroup });
  } catch (err) {
    next(err);
  }
};

exports.checkAttachmentPermission = async (req, res, next) => {
  try {
    const { userName, userId, docNo } = req.body;
    if ((!userName && !userId) || !docNo) {
      return res.status(400).json({ success: false, message: '缺少必要參數' });
    }
    const allowed = await permissionModel.checkAttachmentPermission(userName || '', docNo, userId || '');
    res.json({ success: true, allowed });
  } catch (err) {
    next(err);
  }
};

exports.queryAttachments = async (req, res, next) => {
  try {
    const { docNo } = req.body;
    if (!docNo || docNo.length !== 17 || !/^[A-Z0-9-]+$/.test(docNo)) {
      return res.status(400).json({ success: false, message: '單號格式不正確' });
    }
    const result = await attachmentModel.getAttachmentsByDocNo(docNo);
    res.json({ success: true, data: result || [] });
  } catch (err) {
    next(err);
  }
};

// DB 回傳的路徑一律以此為開頭（相對路徑，無磁碟符號）
const ATTACHMENT_PATH_PREFIX = 'BPM\\';

const CONTENT_TYPES = {
  '.pdf':  { mime: 'application/pdf',                                                                        inline: true  },
  '.jpg':  { mime: 'image/jpeg',                                                                             inline: true  },
  '.jpeg': { mime: 'image/jpeg',                                                                             inline: true  },
  '.png':  { mime: 'image/png',                                                                              inline: true  },
  '.gif':  { mime: 'image/gif',                                                                              inline: true  },
  '.bmp':  { mime: 'image/bmp',                                                                              inline: true  },
  '.txt':  { mime: 'text/plain; charset=utf-8',                                                              inline: true  },
  '.doc':  { mime: 'application/msword',                                                                     inline: false },
  '.docx': { mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',               inline: false },
  '.xls':  { mime: 'application/vnd.ms-excel',                                                              inline: false },
  '.xlsx': { mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',                     inline: false },
  '.ppt':  { mime: 'application/vnd.ms-powerpoint',                                                         inline: false },
  '.pptx': { mime: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',             inline: false },
};

exports.previewFile = async (req, res, next) => {
  let tmpDir = null;
  try {
    // 用 preview token 換取檔案資訊（避免 URL 暴露明碼）
    const { token } = req.query;
    if (!token) return res.status(403).send('無存取權限');

    const preview = tokenStore.consumePreviewToken(token);
    if (!preview) return res.status(403).send('無效或已過期的預覽權杖');

    const { filePath, logicalName, userId, userName } = preview;
    if (!filePath || !filePath.startsWith(ATTACHMENT_PATH_PREFIX)) {
      return res.status(403).send('無效的檔案路徑');
    }

    await fileServerService.ensureAuth(filePath);

    const uncPath = fileServerService.resolveUncPath(filePath);
    const ext = path.extname(uncPath).toLowerCase();

    // Office 檔案：LibreOffice 轉 PDF → 加浮水印 → 回傳
    if (OFFICE_EXTS.has(ext)) {
      tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'preview-'));
      const baseName = path.basename(uncPath, ext);
      const displayName = logicalName || baseName;

      try {
        await execFilePromise(SOFFICE, [
          '--headless', '--convert-to', 'pdf', '--outdir', tmpDir, uncPath
        ], { timeout: 30000 });
      } catch (convErr) {
        console.error('[previewFile] LibreOffice 轉換失敗:', convErr.message);
        return res.status(500).send('Office 檔案轉換失敗，請稍後再試');
      }

      const pdfPath = path.join(tmpDir, baseName + '.pdf');
      if (!fs.existsSync(pdfPath)) {
        return res.status(500).send('轉換後找不到 PDF 檔案');
      }

      try {
        let pdfBytes = fs.readFileSync(pdfPath);
        pdfBytes = await watermarkService.addWatermark(pdfBytes, userId || '', userName || '');
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `inline; filename="${encodeURIComponent(displayName)}.pdf"`);
        res.send(Buffer.from(pdfBytes));
      } finally {
        try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch (_) {}
        tmpDir = null;
      }
      return;
    }

    // PDF：加浮水印 → 回傳
    if (ext === '.pdf') {
      try {
        const rawBytes = fs.readFileSync(uncPath);
        const pdfBytes = await watermarkService.addWatermark(rawBytes, userId || '', userName || '');
        const fileName = logicalName ? `${logicalName}.pdf` : path.basename(uncPath);
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `inline; filename="${encodeURIComponent(fileName)}"`);
        res.send(Buffer.from(pdfBytes));
      } catch (err) {
        console.error('[previewFile] PDF 處理失敗 uncPath:', uncPath);
        console.error('[previewFile] PDF 處理失敗 filePath:', filePath);
        console.error('[previewFile] err:', err.code, err.message);
        if (!res.headersSent) {
          const isNotFound = err.code === 'ENOENT';
          const html = `<!DOCTYPE html><html lang="zh-TW"><head><meta charset="UTF-8">
            <title>附件無法開啟</title>
            <style>body{font-family:sans-serif;display:flex;justify-content:center;align-items:center;height:100vh;margin:0;background:#f5f5f5}
            .box{background:#fff;padding:40px;border-radius:8px;box-shadow:0 2px 8px rgba(0,0,0,.15);text-align:center;max-width:520px}
            h2{color:#e53935;margin-top:0}p{color:#555}small{color:#999;font-size:.8em;word-break:break-all}</style></head>
            <body><div class="box">
              <h2>⚠ ${isNotFound ? '找不到附件' : 'PDF 無法讀取'}</h2>
              <p>${isNotFound ? '此附件可能已從伺服器刪除，或路徑有誤。' : '伺服器讀取 PDF 時發生錯誤，請洽系統管理員。'}</p>
              <small>${err.code || 'ERR'}: ${err.message}</small>
            </div></body></html>`;
          res.status(isNotFound ? 404 : 500).send(html);
        }
      }
      return;
    }

    // 圖片 / 文字：直接串流（不加浮水印）
    const typeInfo = CONTENT_TYPES[ext] || { mime: 'application/octet-stream', inline: false };
    const fileName = logicalName ? `${logicalName}${ext}` : path.basename(uncPath);
    const disposition = typeInfo.inline ? 'inline' : 'attachment';

    const stream = fs.createReadStream(uncPath);
    stream.on('open', () => {
      res.setHeader('Content-Type', typeInfo.mime);
      res.setHeader('Content-Disposition', `${disposition}; filename="${encodeURIComponent(fileName)}"`);
      stream.pipe(res);
    });
    stream.on('error', (err) => {
      console.error('[previewFile] 讀取失敗:', uncPath, err.message);
      if (!res.headersSent) {
        const isNotFound = err.code === 'ENOENT';
        const html = `<!DOCTYPE html><html lang="zh-TW"><head><meta charset="UTF-8">
          <title>附件無法開啟</title>
          <style>body{font-family:sans-serif;display:flex;justify-content:center;align-items:center;height:100vh;margin:0;background:#f5f5f5}
          .box{background:#fff;padding:40px;border-radius:8px;box-shadow:0 2px 8px rgba(0,0,0,.15);text-align:center;max-width:480px}
          h2{color:#e53935;margin-top:0}p{color:#555}small{color:#999;font-size:.8em;word-break:break-all}</style></head>
          <body><div class="box">
            <h2>⚠ ${isNotFound ? '找不到附件' : '無法存取附件'}</h2>
            <p>${isNotFound ? '此附件可能已從伺服器刪除，或尚未上傳。' : '伺服器存取附件時發生錯誤，請確認網路或權限設定。'}</p>
            <small>${err.code}: ${err.message}</small>
          </div></body></html>`;
        res.status(404).send(html);
      }
    });
  } catch (err) {
    if (tmpDir) {
      try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch (_) {}
    }
    next(err);
  }
};