// 這裡可串接 OpenAI/DeepSeek 或用簡單關鍵字解析
exports.parseEmpQuery = async (userQuery) => {
  const result = {};
  const empNoMatch = userQuery.match(/JJR\d{3}/);
  if (empNoMatch) result.empNo = empNoMatch[0];

  // 先判斷是否有部門
  const deptMatch = userQuery.match(/部門[:：]?\s*([\u4e00-\u9fa5]+)/);
  if (deptMatch) {
    result.deptName = deptMatch[1];
    // 有部門時不解析員工姓名
    return result;
  }

  // 沒有部門才解析員工姓名
  const nameMatch = userQuery.match(/[\u4e00-\u9fa5]{2,4}/);
  if (nameMatch) result.empName = nameMatch[0];

  return result;
};
