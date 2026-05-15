const dbService = require('../services/t100DBService');

// 定義表單狀態的共用 SQL Case 語句
const getStatusCaseSql = (statusCol) => `
  CASE 
    WHEN ${statusCol} = 'N' THEN '未確認'
    WHEN ${statusCol} = 'W' THEN '送簽'
    WHEN ${statusCol} = 'Y' THEN '已確認'
    WHEN ${statusCol} = 'S' THEN '已過帳'
    WHEN ${statusCol} = 'D' THEN '抽單'
    WHEN ${statusCol} = 'X' THEN '作廢'
    WHEN ${statusCol} = 'R' THEN '已拒絕'
    ELSE ${statusCol}
  END
`;

// 定義各表單類型的配置
const FORM_CONFIG = {
  1: {
    master: {
      table: 'pmda_t',
      docNo: 'pmdadocno',
      date: 'pmdadocdt',
      emp: 'pmda002',
      status: 'pmdastus',
      siteCol: 'pmdasite', // 大多數是 xxxsite
      ent: 'pmdaent',
      supplierCol: 'NULL',
      supplierJoin: '',
      goodsSubQuery: (params) => `EXISTS (SELECT 1 FROM pmdb_t WHERE pmdbent=101 AND pmdbsite='JJR' AND pmdbdocno=pmdadocno AND pmdb050 LIKE :goods)`
    },
    detail: {
      table: 'pmdb_t',
      docNo: 'pmdbdocno',
      seq: 'pmdbseq',
      item: 'pmdb004',
      qty: 'pmdb006',
      remark: 'pmdb050',
      ent: 'pmdbent',
      siteCol: 'pmdbsite'
    }
  },
  2: {
    master: {
      table: 'pmdl_t',
      docNo: 'pmdldocno',
      date: 'pmdldocdt',
      emp: 'pmdl002',
      status: 'pmdlstus',
      siteCol: 'pmdlsite',
      ent: 'pmdlent',
      supplierCol: 'pmaal004',
      supplierJoin: "LEFT JOIN pmaal_t ON pmaalent = 101 AND pmaal002= 'zh_TW' AND pmaal001 = pmdl004",
      goodsSubQuery: (params) => `EXISTS (SELECT 1 FROM pmdn_t WHERE pmdnent=101 AND pmdnsite='JJR' AND pmdndocno=pmdldocno AND pmdn050 LIKE :goods)`
    },
    detail: {
      table: 'pmdn_t',
      docNo: 'pmdndocno',
      seq: 'pmdnseq',
      item: 'pmdn001',
      qty: 'pmdn007',
      remark: 'pmdn050',
      ent: 'pmdnent',
      siteCol: 'pmdnsite'
    }
  },
  3: { // 與 4 共用
    master: {
      table: 'pmds_t',
      docNo: 'pmdsdocno',
      date: 'pmdsdocdt',
      emp: 'pmds002',
      status: 'pmdsstus',
      siteCol: 'pmdssite',
      ent: 'pmdsent',
      supplierCol: 'pmaal004',
      supplierJoin: "LEFT JOIN pmaal_t ON pmaalent = 101 AND pmaal002= 'zh_TW' AND pmaal001 = pmds007",
      goodsSubQuery: (params) => `EXISTS (SELECT 1 FROM pmdt_t WHERE pmdtent=101 AND pmdtsite='JJR' AND pmdtdocno=pmdsdocno AND pmdt059 LIKE :goods)`
    },
    detail: {
      table: 'pmdt_t',
      docNo: 'pmdtdocno',
      seq: 'pmdtseq',
      item: 'pmdt006',
      qty: 'pmdt020',
      remark: 'pmdt059',
      ent: 'pmdtent',
      siteCol: 'pmdtsite'
    }
  },
  5: {
    master: {
      table: 'apbb_t',
      docNo: 'apbbdocno',
      date: 'apbbdocdt',
      emp: 'apbb053',
      status: 'apbbstus',
      siteCol: 'apbb004', // 特例：欄位名稱不同
      ent: 'apbbent',
      supplierCol: 'pmaal004',
      supplierJoin: "LEFT JOIN pmaal_t ON pmaalent = 101 AND pmaal002= 'zh_TW' AND pmaal001 = apbb002",
      goodsSubQuery: (params) => `EXISTS (SELECT 1 FROM apba_t WHERE apbaent=101 AND apbaorga='JJR' AND apbadocno=apbbdocno AND apba008 LIKE :goods)`
    },
    detail: {
      table: 'apba_t',
      docNo: 'apbadocno',
      seq: 'apbaseq',
      item: 'apba007',
      qty: 'apba010',
      remark: 'apba008',
      ent: 'apbaent',
      siteCol: 'apbaorga' // 特例
    }
  },
  6: {
    master: {
      table: 'apca_t',
      docNo: 'apcadocno',
      date: 'apcadocdt',
      emp: 'apca003',
      status: 'apcastus',
      siteCol: 'apcasite',
      ent: 'apcaent',
      supplierCol: 'pmaal004',
      supplierJoin: "LEFT JOIN pmaal_t ON pmaalent = 101 AND pmaal002= 'zh_TW' AND pmaal001 = apca004",
      goodsSubQuery: (params) => `EXISTS (SELECT 1 FROM apcb_t WHERE apcbent=101 AND apcbsite='JJR' AND apcbdocno=apcadocno AND apcb005 LIKE :goods)`
    },
    detail: {
      table: 'apcb_t',
      docNo: 'apcbdocno',
      seq: 'apcbseq',
      item: 'apcb004',
      qty: 'apcb007',
      remark: 'apcb005',
      ent: 'apcbent',
      siteCol: 'apcbsite'
    }
  }
};

// 讓 Type 4 共用 Type 3 的設定
FORM_CONFIG[4] = FORM_CONFIG[3];

// 查詢 master + detail（避免 join 明細造成重複，商品條件用 EXISTS）
exports.getFormMasterWithDetail = async (
  formTypeId, formNumber, applicantName, supplyerName, goods, startDate, endDate
) => {
  const config = FORM_CONFIG[formTypeId];
  if (!config) {
    return [];
  }

  const { master, detail } = config;
  let params = {};

  // formNumber 現在直接是陣列
  const docnos = Array.isArray(formNumber) ? formNumber : [formNumber];

  // 建構 Master SQL
  const masterSql = `
    SELECT ${master.docNo} AS "單號", to_char(${master.date},'yyyy-mm-dd') AS "申請日期", ${master.emp} AS "工號", oofa011 AS "姓名", 
      ${getStatusCaseSql(master.status)} AS "表單狀態",
      ${master.supplierCol} AS "供應商"
    FROM ${master.table}
    JOIN oofa_t ON oofaent = 101 AND oofa003 = ${master.emp}
    ${master.supplierJoin}
    WHERE ${master.ent} = 101 AND ${master.siteCol} = 'JJR'
      ${docnos.length && docnos[0] ? `AND ${master.docNo} IN ({IN_CLAUSE})` : ""}
      ${applicantName ? "AND oofa011 LIKE :applicantName" : ""}
      ${startDate ? `AND trunc(${master.date}) >= TO_DATE(:startDate, 'YYYY-MM-DD')` : ""}
      ${endDate ? `AND trunc(${master.date}) <= TO_DATE(:endDate, 'YYYY-MM-DD') + INTERVAL '1' DAY` : ""}
      ${supplyerName && master.supplierJoin ? `AND ${master.supplierCol} LIKE :supplyerName` : ""}
      ${goods ? `AND ${master.goodsSubQuery()}` : ""}
    ORDER BY ${master.docNo}
  `;

  if (applicantName) params.applicantName = `%${applicantName}%`;
  if (startDate) params.startDate = startDate;
  if (endDate) params.endDate = endDate;
  if (supplyerName && master.supplierJoin) params.supplyerName = `%${supplyerName}%`;
  if (goods) params.goods = `%${goods}%`;

  const masterRows = await dbService.queryWithDocnos(masterSql, docnos, params);

  if (!masterRows || masterRows.length === 0) {
    return [];
  }

  // 收集所有單號以進行一次性查詢明細 (解決 N+1 問題)
  const fetchedDocNos = masterRows.map(row => row['單號']);

  // 建構 Detail SQL
  const detailSql = `
    SELECT ${detail.docNo} AS "單號", ${detail.seq} AS "項次", ${detail.item} AS "料件編號", imaal003 AS "品名", imaal004 AS "規格", ${detail.qty} AS "數量", ${detail.remark} AS "備註"
    FROM ${detail.table}
    JOIN imaal_t ON imaalent = 101 AND imaal001 = ${detail.item} AND imaal002 = 'zh_TW'
    WHERE ${detail.ent} = 101 AND ${detail.siteCol} = 'JJR' 
    AND ${detail.docNo} IN ({IN_CLAUSE})
    ORDER BY ${detail.docNo}, ${detail.seq}
  `;

  // 這裡我們再次使用 queryWithDocnos 來處理 IN 子句
  const detailRows = await dbService.queryWithDocnos(detailSql, fetchedDocNos, {});

  // 將明細按單號分組
  const detailMap = {};
  for (const row of detailRows) {
    const docNo = row['單號'];
    if (!detailMap[docNo]) {
      detailMap[docNo] = [];
    }
    // 移除 "單號" 欄位，因為在 master 裡已經有了，且前端可能不需要在明細裡重複看到
    const { "單號": _, ...detailData } = row;
    detailMap[docNo].push(detailData);
  }

  // 將明細組裝回 Master
  for (const master of masterRows) {
    master['明細'] = detailMap[master['單號']] || [];
  }

  return masterRows;
};