const dbService = require('../services/bpmDBService');

/**
 * 檢查使用者是否在 BPM ReadAttachment 群組（有則可讀取所有表單附件）
 */
exports.checkReadAttachmentGroup = async (userId) => {
  if (!userId) return false;
  if (userId === 'administrator') return true;
  const sql = `
    SELECT COUNT(*) AS cnt
    FROM [BPM].[dbo].[Group_User] gu
    JOIN [BPM].[dbo].[Groups] g ON gu.GroupOID = g.OID AND g.id = N'ReadAttachment'
    JOIN [BPM].[dbo].[Users] u ON u.OID = gu.UserOID AND u.id = N'${userId}'
  `;
  const result = await dbService.query(sql);
  return result && result[0] && result[0].cnt > 0;
};

exports.checkAttachmentPermission = async (userName, docNo, userId = '') => {
  // administrator 直接放行
  if (userId === 'administrator' || userName === 'administrator') return true;

  // 檢查1：使用者是否在 BPM ReadAttachment 群組
  if (await exports.checkReadAttachmentGroup(userId)) return true;

  // 檢查2：使用者是否在此表單的審核流程中（非通知角色，用 userName 查）
  const workflowSql = `
    SELECT COUNT(*) AS cnt
    FROM [BPM].[dbo].[ProcessInstance] P
    INNER JOIN [BPM].[dbo].[WorkItem] W ON P.contextOID = W.contextOID
    INNER JOIN [BPM].[dbo].[WorkAssignment] A ON W.OID = A.workItemOID AND A.isNotice <> 1
    INNER JOIN [BPM].[dbo].[Users] U ON A.assigneeOID = U.OID
    WHERE P.subject LIKE N'%${docNo}%'
      AND P.abortedManType = 0
      AND U.userName = N'${userName}'
  `;
  const workflowResult = await dbService.query(workflowSql);
  return workflowResult && workflowResult[0] && workflowResult[0].cnt > 0;
};
