const dbService = require('../services/t100DBService');
const aiParser = require('../services/aiParser'); // 假設你有AI解析服務

exports.queryEmpInfo = async (userQuery) => {
  // 1. 透過AI解析查詢條件
  const conditions = await aiParser.parseEmpQuery(userQuery);
  // 2. 查詢資料庫

  let sql = `
SELECT 
    g.ooag001 AS 員工工號,
    g.ooag011 AS 員工姓名,
    l.oocql004 AS 職稱,
    e.ooefl003 AS 部門名稱,
    g.ooag018 AS 直屬主管工號,
    m.ooag011 AS 直屬主管姓名,
    me.ooefl003 AS 直屬主管部門名稱,
    MAX(f1.oofc012) AS 分機,
    MAX(f2.oofc012) AS E_MAIL
FROM ooag_t g
LEFT JOIN oocq_t q 
       ON q.oocq002 = g.ooag005 
      AND q.oocq003 = '5' 
      AND q.oocqent = 101 
      AND q.oocqstus = 'Y'
LEFT JOIN oocql_t l 
       ON l.oocql002 = q.oocq002 
      AND l.oocqlent = 101 
      AND l.oocql003 = 'zh_TW' 
      AND l.oocql001 = '5'
LEFT JOIN ooag_t m 
       ON m.ooag001 = g.ooag018 
      AND m.ooagent = 101 
      AND m.ooagstus = 'Y'
LEFT JOIN oofc_t f1 
       ON f1.oofc002 = g.ooag002 
      AND f1.oofc008 = '1'
      AND f1.oofcstus = 'Y'
      AND f1.oofcent = 101
LEFT JOIN oofc_t f2 
       ON f2.oofc002 = g.ooag002 
      AND f2.oofc008 = '4'
      AND f2.oofcstus = 'Y'
      AND f2.oofcent = 101
LEFT JOIN ooefl_t e 
       ON e.ooefl001 = g.ooag003 
      AND e.ooeflent = 101 
      AND e.ooefl002 = 'zh_TW'
LEFT JOIN ooefl_t me 
       ON me.ooefl001 = m.ooag003 
      AND me.ooeflent = 101 
      AND me.ooefl002 = 'zh_TW'
WHERE g.ooagent = 101 and g.ooagstus = 'Y'  `;
  const params = {};
  if (conditions.empNo) {
    sql += ` AND UPPER(g.ooag001) = :empNo`;
    params.empNo = conditions.empNo.toUpperCase();
  }
  if (conditions.empName) {
    sql += ` AND g.ooag011 LIKE :empName`;
    params.empName = `%${conditions.empName}%`;
  }
  if (conditions.dept) {
    sql += ` AND UPPER(g.ooag003) = :dept`;
    params.dept = conditions.dept.toUpperCase();
  }
  if (conditions.deptName) {
    sql += ` AND e.ooefl003 LIKE :deptName`;
    params.deptName = `%${conditions.deptName}%`;
  }
  sql += ` GROUP BY g.ooag001, g.ooag011, l.oocql004, e.ooefl003, g.ooag018, m.ooag011, me.ooefl003`;
  if (conditions.engName) {
    sql += ` HAVING UPPER(MAX(f2.oofc012)) LIKE :engName`;
    params.engName = `%${conditions.engName.toUpperCase()}%`;
  }  
  sql += ` ORDER BY g.ooag001`

  console.log('SQL:', sql);
  const result = await dbService.query(sql, params);
  if (!result || result.length === 0) {
    // 查不到資料
    return { success: false, message: '查詢失敗，無符合條件的員工資料' };
  }
  // 查詢成功，回傳多筆資料
  return { success: true, data: result };
};