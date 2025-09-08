const dbService = require('../services/t100DBService');

// 查詢 master + detail（避免 join 明細造成重複，商品條件用 EXISTS）
exports.getFormMasterWithDetail = async (
  formTypeId, formNumber, applicantName, supplyerName, goods, startDate, endDate
) => {
  let masterSql = '';
  let params = {};

  // formNumber 現在直接是陣列
  const docnos = Array.isArray(formNumber) ? formNumber : [formNumber];

  if (formTypeId == 1) {
    masterSql = `
      SELECT pmdadocno AS "單號", to_char(pmdadocdt,'yyyy-mm-dd') AS "申請日期", pmda002 AS "工號", oofa011 AS "姓名", 
        CASE 
          WHEN pmdastus = 'N' THEN '未確認'
          WHEN pmdastus = 'W' THEN '送簽'
          WHEN pmdastus = 'Y' THEN '已確認'
          WHEN pmdastus = 'S' THEN '已過帳'
          WHEN pmdastus = 'D' THEN '抽單'
          WHEN pmdastus = 'X' THEN '作廢'
          WHEN pmdastus = 'R' THEN '已拒絕'
          ELSE pmdastus
        END AS "表單狀態",
        NULL AS "供應商"
      FROM pmda_t
      JOIN oofa_t ON oofaent = 101 AND oofa003 = pmda002
      WHERE pmdaent = 101 AND pmdasite = 'JJR'
        ${docnos.length && docnos[0]? "AND pmdadocno IN ({IN_CLAUSE})" : ""}
        ${applicantName ? "AND oofa011 LIKE :applicantName" : ""}
        ${startDate ? "AND trunc(pmdadocdt) >= TO_DATE(:startDate, 'YYYY-MM-DD')" : ""}
        ${endDate ? "AND trunc(pmdadocdt) <= TO_DATE(:endDate, 'YYYY-MM-DD') + INTERVAL '1' DAY" : ""}
        ${goods ? "AND EXISTS (SELECT 1 FROM pmdb_t WHERE pmdbent=101 AND pmdbsite='JJR' AND pmdbdocno=pmdadocno AND pmdb050 LIKE :goods)" : ""}
      ORDER BY pmdadocno
    `;
    if (applicantName) params.applicantName = `%${applicantName}%`;
    if (startDate) params.startDate = startDate;
    if (endDate) params.endDate = endDate;
    if (goods) params.goods = `%${goods}%`;
    //return await dbService.queryWithDocnos(masterSql, docnos, params);
  } else if (formTypeId == 2) {
    masterSql = `
      SELECT pmdldocno AS "單號", to_char(pmdldocdt,'yyyy-mm-dd') AS "申請日期", pmdl002 AS "工號", oofa011 AS "姓名", 
        CASE 
          WHEN pmdlstus = 'N' THEN '未確認'
          WHEN pmdlstus = 'W' THEN '送簽'
          WHEN pmdlstus = 'Y' THEN '已確認'
          WHEN pmdlstus = 'S' THEN '已過帳'
          WHEN pmdlstus = 'D' THEN '抽單'
          WHEN pmdlstus = 'X' THEN '作廢'
          WHEN pmdlstus = 'R' THEN '已拒絕'
          ELSE pmdlstus
        END AS "表單狀態",
        pmaal004 AS "供應商"
      FROM pmdl_t
      JOIN oofa_t ON oofaent = 101 AND oofa003 = pmdl002
      LEFT JOIN pmaal_t ON pmaalent = 101 AND pmaal002= 'zh_TW' AND pmaal001 = pmdl004 
      WHERE pmdlent = 101 AND pmdlsite = 'JJR'
        ${docnos.length && docnos[0] ? "AND pmdldocno IN ({IN_CLAUSE})" : ""}
        ${applicantName ? "AND oofa011 LIKE :applicantName" : ""}
        ${startDate ? "AND trunc(pmdldocdt) >= TO_DATE(:startDate, 'YYYY-MM-DD')" : ""}
        ${endDate ? "AND trunc(pmdldocdt) <= TO_DATE(:endDate, 'YYYY-MM-DD') + INTERVAL '1' DAY" : ""}
        ${supplyerName ? "AND pmaal004 LIKE :supplyerName" : ""}
        ${goods ? "AND EXISTS (SELECT 1 FROM pmdn_t WHERE pmdnent=101 AND pmdnsite='JJR' AND pmdndocno=pmdldocno AND pmdn050 LIKE :goods)" : ""}
      ORDER BY pmdldocno
    `;
    if (applicantName) params.applicantName = `%${applicantName}%`;
    if (startDate) params.startDate = startDate;
    if (endDate) params.endDate = endDate;
    if (supplyerName) params.supplyerName = `%${supplyerName}%`;
    if (goods) params.goods = `%${goods}%`;
    //return await dbService.queryWithDocnos(masterSql, docnos, params);
  } else if (formTypeId == 3 || formTypeId == 4) {
    masterSql = `
      SELECT pmdsdocno AS "單號", to_char(pmdsdocdt,'yyyy-mm-dd') AS "申請日期", pmds002 AS "工號", oofa011 AS "姓名", 
        CASE 
          WHEN pmdsstus = 'N' THEN '未確認'
          WHEN pmdsstus = 'W' THEN '送簽'
          WHEN pmdsstus = 'Y' THEN '已確認'
          WHEN pmdsstus = 'S' THEN '已過帳'
          WHEN pmdsstus = 'D' THEN '抽單'
          WHEN pmdsstus = 'X' THEN '作廢'
          WHEN pmdsstus = 'R' THEN '已拒絕'
          ELSE pmdsstus
         END AS "表單狀態",
         pmaal004 AS "供應商"
      FROM pmds_t
      JOIN oofa_t ON oofaent = 101 AND oofa003 = pmds002
      LEFT JOIN pmaal_t ON pmaalent = 101 AND pmaal002= 'zh_TW' AND pmaal001 = pmds007 
      WHERE pmdsent = 101 AND pmdssite = 'JJR'
        ${docnos.length && docnos[0] ? "AND pmdsdocno IN ({IN_CLAUSE})" : ""}
        ${applicantName ? "AND oofa011 LIKE :applicantName" : ""}
        ${startDate ? "AND trunc(pmdsdocdt) >= TO_DATE(:startDate, 'YYYY-MM-DD')" : ""}
        ${endDate ? "AND trunc(pmdsdocdt) <= TO_DATE(:endDate, 'YYYY-MM-DD') + INTERVAL '1' DAY" : ""}
        ${supplyerName ? "AND pmaal004 LIKE :supplyerName" : ""}
        ${goods ? "AND EXISTS (SELECT 1 FROM pmdt_t WHERE pmdtent=101 AND pmdtsite='JJR' AND pmdtdocno=pmdsdocno AND pmdt059 LIKE :goods)" : ""}
      ORDER BY pmdsdocno
    `;
    if (applicantName) params.applicantName = `%${applicantName}%`;
    if (startDate) params.startDate = startDate;
    if (endDate) params.endDate = endDate;
    if (supplyerName) params.supplyerName = `%${supplyerName}%`;
    if (goods) params.goods = `%${goods}%`;
  } else {
    return [];
  }
  
  const masterRows = await dbService.queryWithDocnos(masterSql, docnos, params);

  // 查詢明細
  for (const master of masterRows) {
    let detailSql = '';
    let detailParams = {};
    if (formTypeId == 1) {
      detailSql = `
        SELECT pmdbseq AS "項次", pmdb004 AS "料件編號", imaal003 AS "品名", imaal004 AS "規格", pmdb006 AS "數量", pmdb050 AS "備註"
        FROM pmdb_t
        JOIN imaal_t ON imaalent = 101 AND imaal001 = pmdb004 AND imaal002 = 'zh_TW'
        WHERE pmdbent = 101 AND pmdbsite = 'JJR' AND pmdbdocno = :docNo
        ORDER BY pmdbseq
      `;
      detailParams.docNo = master['單號'];
    } else if (formTypeId == 2) {
      detailSql = `
        SELECT pmdnseq AS "項次", pmdn001 AS "料件編號", imaal003 AS "品名", imaal004 AS "規格", pmdn007 AS "數量", pmdn050 AS "備註"
        FROM pmdn_t
        JOIN imaal_t ON imaalent = 101 AND imaal001 = pmdn001 AND imaal002 = 'zh_TW'
        WHERE pmdnent = 101 AND pmdnsite = 'JJR' AND pmdndocno = :docNo
        ORDER BY pmdnseq
      `;
      detailParams.docNo = master['單號'];
    } else if (formTypeId == 3 || formTypeId == 4) {
      detailSql = `
        SELECT pmdtseq AS "項次", pmdt006 AS "料件編號", imaal003 AS "品名", imaal004 AS "規格", pmdt020 AS "數量", pmdt059 AS "備註"
        FROM pmdt_t
        JOIN imaal_t ON imaalent = 101 AND imaal001 = pmdt006 AND imaal002 = 'zh_TW'
        WHERE pmdtent = 101 AND pmdtsite = 'JJR' AND pmdtdocno = :docNo
        ORDER BY pmdtseq
      `;
      detailParams.docNo = master['單號'];
    }
    master['明細'] = await dbService.query(detailSql, detailParams);
  }
  return masterRows;
};