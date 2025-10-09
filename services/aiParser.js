// 這裡可串接 OpenAI/DeepSeek 或用簡單關鍵字解析
exports.parseEmpQuery = async (userQuery) => {
  const result = {};
  const empNoMatch = userQuery.toUpperCase().match(/JJR\d{3}/);
  if (empNoMatch) result.empNo = empNoMatch[0];

  // 先判斷是否有部門
  const classifyResult = classifyText(userQuery);
  if (classifyResult.type === "混合") {
    result.empName = classifyResult.姓名;
    result.deptName = classifyResult.部門;
  } else if (classifyResult.type === "姓名") {
    result.empName = classifyResult.姓名;
  } else if (classifyResult.type === "部門") {
    result.deptName = classifyResult.部門;
  }
  // 新增英文姓名判斷
  if (classifyResult.type === "英文姓名") {
    result.engName = classifyResult.英文姓名;
  }
  return result;
};


const deptKeywords = [
  "公司", "中心", "處", "廠","部", "課", "組", "科", "室",  "課室", "課別"
];

// 判斷是否全是中文
function isChinese(text) {
  return /^[\u4e00-\u9fa5]+$/.test(text);
}

// 判斷是否英文姓名
function isEnglishName(text) {
  // 英文姓名通常只包含英文字母和空格，長度2~30
  return /^[A-Za-z ]{2,30}$/.test(text.trim());
}

// 判斷是否像中文姓名
function isChineseName(text) {
  if (!isChinese(text)) return false;
  if (deptKeywords.some(k => text.includes(k))) return false;
  return text.length >= 2 && text.length <= 4;
}

// 判斷是否像部門名稱
function isDepartmentName(text) {
  return deptKeywords.some(k => text.includes(k));
}

// 分析文字內容，判斷是姓名、部門或混合
function classifyText(text) {
  // 若同時包含部門關鍵字且尾部像姓名
  for (const keyword of deptKeywords) {
    const idx = text.indexOf(keyword);
    if (idx !== -1 && idx < text.length - 1) {
      const dept = text.slice(0, idx + 1);
      const possibleName = text.slice(idx + 1);
      if (isChineseName(possibleName)) {
        return { type: "混合", 部門: dept, 姓名: possibleName };
      }
      if (isEnglishName(possibleName)) {
        return { type: "混合", 部門: dept, 英文姓名: possibleName };
      }
    }
  }

  // 單獨判斷
  if (isChineseName(text)) return { type: "姓名", 姓名: text };
  if (isDepartmentName(text)) return { type: "部門", 部門: text };
  if (isEnglishName(text)) return { type: "英文姓名", 英文姓名: text };
  return { type: "未知", 內容: text };
}

