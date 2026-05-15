const crypto = require('crypto');
const tokens = new Map();

const TTL_MS = 60 * 1000; // token 有效 60 秒

exports.createToken = (userId, userName) => {
  const token = crypto.randomUUID();
  tokens.set(token, { userId, userName, expires: Date.now() + TTL_MS });
  // 順便清理過期 token
  for (const [k, v] of tokens) {
    if (v.expires < Date.now()) tokens.delete(k);
  }
  return token;
};

exports.consumeToken = (token) => {
  const data = tokens.get(token);
  if (!data) return null;
  tokens.delete(token); // 用過即刪（one-time）
  if (data.expires < Date.now()) return null; // 已過期
  return { userId: data.userId, userName: data.userName };
};

// ===== Preview token（附件預覽用，30秒有效）=====
exports.createPreviewToken = (userId, userName, docNo, filePath, logicalName) => {
  const token = crypto.randomUUID();
  tokens.set(token, {
    type: 'preview',
    userId, userName, docNo, filePath, logicalName,
    expires: Date.now() + 30 * 1000
  });
  return token;
};

exports.consumePreviewToken = (token) => {
  const data = tokens.get(token);
  if (!data || data.type !== 'preview') return null;
  tokens.delete(token);
  if (data.expires < Date.now()) return null;
  return {
    userId: data.userId,
    userName: data.userName,
    docNo: data.docNo,
    filePath: data.filePath,
    logicalName: data.logicalName
  };
};
