const dbService = require('../services/bpmDBService');

// 文件類型配置
const DOCUMENT_CONFIGS = [
  { no: 1, docName: "請購單", docType: "apmt400", selfDocFieldName: "pmdadocno", docDate: "pmdadocdt", docOwner: "pmda002_desc", srcDocFieldName: "pmdadocno" },
  { no: 2, docName: "採購單", docType: "apmt500", selfDocFieldName: "pmdldocno", docDate: "pmdldocdt", docOwner: "pmdl002_desc", srcDocFieldName: "pmdl008" },
  { no: 3, docName: "收貨單", docType: "apmt520", selfDocFieldName: "pmdsdocno", docDate: "pmdsdocdt", docOwner: "pmds002_desc", srcDocFieldName: "pmds006" },
  { no: 4, docName: "入庫單", docType: "apmt570", selfDocFieldName: "pmdsdocno", docDate: "pmdsdocdt", docOwner: "pmds002_desc", srcDocFieldName: "pmds006" }
];

// 狀態映射
const PROCESS_STATES = {
  0: "未處理",
  1: "處理中",
  2: "已送簽",
  3: "已處理",
  4: "已結案",
  5: "退回重辦",
  6: "已取消"
};

/**
 * 獲取表單處理狀態
 * @param {number} formTypeId 表單類型ID
 * @param {string} formNumber 表單號碼
 * @returns {Promise<Array>} 表單處理狀態結果
 */
exports.getFormProcessStatus = async (formTypeId, formNumber) => {
  try {
    const docConfig = DOCUMENT_CONFIGS.find(doc => doc.no === formTypeId);
    if (!docConfig) {
      throw new Error(`無效的表單類型ID: ${formTypeId}`);
    }

    // 驗證表單號碼格式
    if (!formNumber || typeof formNumber !== 'string') {
      throw new Error('表單號碼必須是非空字符串');
    }

    const docChain = await getDocumentChain(docConfig, formNumber, formTypeId);
    if (docChain.length === 0) {
      return [];
    }

    const results = await Promise.all(
      docChain.map(doc => getProcessStatusForDocument(doc.docNumber))
    );

    return results.filter(result => result !== null);
  } catch (err) {
    console.error('獲取表單處理狀態失敗:', err);
    throw new Error(`無法獲取表單處理狀態: ${err.message}`);
  }
};

/**
 * 獲取單個文件的處理狀態
 * @param {string} docNumber 文件號碼
 * @returns {Promise<Object|null>} 處理狀態結果
 */
async function getProcessStatusForDocument(docNumber) {
  try {
    const sql = `
      DECLARE @reqno NVARCHAR(100) = '${docNumber}';
      DECLARE @cols NVARCHAR(MAX), @sql NVARCHAR(MAX);

      SELECT @cols = STRING_AGG(QUOTENAME('處理者' + CAST(RN AS VARCHAR) + '/處理時間(小時)/狀態'), ',')
      FROM (
          SELECT DISTINCT 
                  ROW_NUMBER() OVER (PARTITION BY P.serialNumber ORDER BY W.createdTime) AS RN
          FROM ProcessInstance P 
          INNER JOIN WorkItem W ON P.contextOID = W.contextOID
          INNER JOIN WorkAssignment A ON W.OID = A.workItemOID AND A.isNotice <> 1 
          INNER JOIN Users U2 ON A.assigneeOID = U2.OID
          WHERE P.subject LIKE '%' + @reqno + '%'
                AND P.abortedManType = 0
      ) t;

      SET @sql = '
      WITH RankedData AS (
          SELECT 
              SUBSTRING(subject, CHARINDEX(''【'', subject) + 1, CHARINDEX(''】'', subject) - CHARINDEX(''【'', subject) - 1) AS 表單類型,
              SUBSTRING(subject, CHARINDEX(N''單號：'', subject) + 3, 100) AS 單號,
              FORMAT(P.createdTime, ''yyyy/MM/dd HH:mm:ss'') AS 提交時間,
              CASE 
                  WHEN P.currentState = 0 THEN N''未處理''
                  WHEN P.currentState = 1 THEN N''處理中''
                  WHEN P.currentState = 3 THEN N''已處理''
                  WHEN P.currentState = 4 THEN N''已結案''
                  WHEN P.currentState = 5 THEN N''退回重辦''
                  WHEN P.currentState = 6 THEN N''已取消''
                  ELSE N''未知狀態('' + CAST(P.currentState AS NVARCHAR) + '')''
              END AS 流程狀態,
              ''處理者'' + CAST(ROW_NUMBER() OVER (PARTITION BY P.serialNumber ORDER BY W.createdTime) AS VARCHAR) + ''/處理時間(小時)/狀態'' AS pivot_column,
              U2.userName + ''/'' + 
              CAST(
                  CAST(
                      DATEDIFF(MINUTE, W.createdTime, ISNULL(W.completedTime, GETDATE())) / 60.0 
                      AS DECIMAL(10,1)
                  ) AS NVARCHAR
              ) + ''小時'' + ''/'' +
              CASE 
                  WHEN W.currentState = 0 THEN N''未處理''
                  WHEN W.currentState = 1 THEN N''處理中''
                  WHEN W.currentState = 2 THEN N''已送簽''
                  WHEN W.currentState = 3 THEN N''已處理''
                  WHEN W.currentState = 4 THEN N''已結案''
                  WHEN W.currentState = 5 THEN N''退回重辦''
                  WHEN W.currentState = 6 THEN N''已取消''
                  ELSE N''未知狀態('' + CAST(W.currentState AS NVARCHAR) + '')''
              END AS pivot_value
          FROM ProcessInstance P 
          INNER JOIN WorkItem W ON P.contextOID = W.contextOID 
          INNER JOIN WorkAssignment A ON W.OID = A.workItemOID AND A.isNotice <> 1 
          INNER JOIN Users U2 ON A.assigneeOID = U2.OID
          WHERE P.subject LIKE ''%' + @reqno + '%''
                AND P.abortedManType = 0
      )
      SELECT 表單類型, 單號, 提交時間, 流程狀態, ' + @cols + '
      FROM RankedData
      PIVOT (
          MAX(pivot_value) FOR pivot_column IN (' + @cols + ')
      ) AS p';

      EXEC sp_executesql @sql;
    `;

    const queryResult = await dbService.query(sql);
    if (!queryResult || queryResult.length === 0) {
      return null;
    }

    return formatProcessStatusResult(queryResult[0]);
  } catch (err) {
    console.error(`處理文件 ${docNumber} 狀態查詢失敗:`, err);
    return null;
  }
}

/**
 * 格式化處理狀態結果
 * @param {Object} row 數據庫行數據
 * @returns {Object} 格式化後的結果
 */
function formatProcessStatusResult(row) {
  const result = {
    formType: row['表單類型'],
    formNumber: row['單號'],
    formTime: row['提交時間'],
    processStatus: row['流程狀態'],
    approvers: []
  };

  // 提取並排序處理者信息
  const approverKeys = Object.keys(row)
    .filter(key => key.startsWith('處理者') && key.includes('/處理時間'))
    .sort((a, b) => {
      const numA = parseInt(a.match(/處理者(\d+)/)?.[1] || 0);
      const numB = parseInt(b.match(/處理者(\d+)/)?.[1] || 0);
      return numA - numB;
    });

  // 解析處理者數據
  approverKeys.forEach(key => {
    const value = row[key];
    if (value) {
      const [name, processTime, status] = value.split('/');
      result.approvers.push({
        name: name || '未知',
        processTime: processTime || '未知',
        status: PROCESS_STATES[status] || status || '未知狀態'
      });
    }
  });

  return result;
}

/**
 * 獲取文件鏈
 * @param {Object} docConfig 文件配置
 * @param {string} docNumber 文件號碼
 * @param {number} formTypeId 表單類型ID
 * @param {Array} [chain=[]] 鏈條累積器
 * @returns {Promise<Array>} 文件鏈
 */
async function getDocumentChain(docConfig, docNumber, formTypeId, chain = []) {
  try {
    // 1. 獲取當前單據信息
    const result = await getDocument(docConfig, docNumber, formTypeId);
    if (!result || result.length === 0) return chain;

    const currentDoc = result[0];
    const currentChainItem = {
      docNo: docConfig.no,
      docType: docConfig.docType,
      docName: docConfig.docName,
      docNumber: currentDoc.selfDocNumber,
      srcDocNumber: currentDoc.srcDocNumber
    };

    // 2. 添加到單據鏈（防止重複）
    if (!chain.some(item => item.docNo === currentChainItem.docNo && 
                           item.docNumber === currentChainItem.docNumber)) {
      chain.push(currentChainItem);
    }

    // 3. 向上游回溯
    if (formTypeId > 1 && currentDoc.srcDocNumber) {
      const srcDocConfig = DOCUMENT_CONFIGS.find(doc => doc.no === (docConfig.no - 1));
      if (srcDocConfig) {
        await traceUpstream(srcDocConfig, currentDoc.srcDocNumber, formTypeId, chain);
      }
    }

    // 4. 向下游追蹤
    if (formTypeId < DOCUMENT_CONFIGS.length) {
      const nextDocConfig = DOCUMENT_CONFIGS.find(doc => doc.no === (docConfig.no + 1));
      if (nextDocConfig) {
        await traceDownstream(nextDocConfig, currentDoc.selfDocNumber, formTypeId, chain);
      }
    }

    return chain;
  } catch (err) {
    console.error('單據鏈查詢失敗:', {
      error: err,
      docConfig: docConfig?.no,
      docNumber,
      formTypeId
    });
    throw err;
  }
}

// 向上游回溯單據鏈（獨立函數）
async function traceUpstream(docConfig, docNumber, formTypeId, chain) {
  try {
    const result = await getDocument(docConfig, docNumber, formTypeId);
    if (!result || result.length === 0) return;

    const currentDoc = result[0];
    chain.unshift({
      docNo: docConfig.no,
      docType: docConfig.docType,
      docName: docConfig.docName,
      docNumber: currentDoc.selfDocNumber
    });

    // 繼續向上游追溯
    if (docConfig.no > 1 && currentDoc.srcDocNumber) {
      const srcDocConfig = DOCUMENT_CONFIGS.find(doc => doc.no === (docConfig.no - 1));
      if (srcDocConfig) {
        await traceUpstream(srcDocConfig, currentDoc.srcDocNumber, formTypeId, chain);
      }
    }
  } catch (err) {
    console.error('向上游追溯失敗:', err);
    throw err;
  }
}

// 向下游追蹤單據鏈（獨立函數）
async function traceDownstream(docConfig, docNumber, formTypeId, chain) {
  try {
    const result = await getDocument(docConfig, docNumber, formTypeId);
    if (!result || result.length === 0) return;

    const currentDoc = result[0];
    chain.push({
      docNo: docConfig.no,
      docType: docConfig.docType,
      docName: docConfig.docName,
      docNumber: currentDoc.selfDocNumber
    });

    // 繼續向下游追蹤
    if (docConfig.no < DOCUMENT_CONFIGS.length) {
      const nextDocConfig = DOCUMENT_CONFIGS.find(doc => doc.no === (docConfig.no + 1));
      if (nextDocConfig) {
        await traceDownstream(nextDocConfig, currentDoc.selfDocNumber, formTypeId, chain);
      }
    }
  } catch (err) {
    console.error('向下游追蹤失敗:', err);
    throw err;
  }
}

/**
 * 獲取單個文件信息（改進版）
 */
async function getDocument(docConfig, docNumber, formTypeId) {
  try {
    let query = `
      SELECT 
        CAST(f.fieldValues AS XML).value('(/${docConfig.docType}/${docConfig.srcDocFieldName})[1]', 'nvarchar(100)') AS srcDocNumber,
        CAST(f.fieldValues AS XML).value('(/${docConfig.docType}/${docConfig.selfDocFieldName})[1]', 'nvarchar(100)') AS selfDocNumber
      FROM FormInstance f
      JOIN ProcessInstance p 
        ON p.serialNumber = 'ALL_' + SUBSTRING(f.serialNumber, 1, 7) + '_ALL' + RIGHT(f.serialNumber, 8)
      WHERE p.abortedManType = 0 AND `

    if(docConfig.no <= formTypeId)
      query += `CAST(f.fieldValues AS XML).value('(/${docConfig.docType}/${docConfig.selfDocFieldName})[1]', 'nvarchar(100)') = '${docNumber}'`;
    else
      query += `CAST(f.fieldValues AS XML).value('(/${docConfig.docType}/${docConfig.srcDocFieldName})[1]', 'nvarchar(100)') = '${docNumber}'`;

    const result = await dbService.query(query);
    return result;
  } catch (err) {
    console.error('獲取文件信息失敗:', {
      docType: docConfig.docType,
      docNumber,
      error: err.message
    });
    throw err;
  }
}