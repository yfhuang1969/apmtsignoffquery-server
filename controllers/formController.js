const formModel = require('../models/formModel');
const formApplicantModel = require('../models/formApplicantModel');
const formOpenAIModel = require('../models/formOpenAIModel');
const empModel = require('../models/empModel');
const aiParser = require('../services/aiParser'); // 假設你有AI解析服務

const e = require('express');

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

    // 1. 透過AI解析查詢條件
    const conditions = await aiParser.parseEmpQuery(userQuery);
    // 2. 查詢資料庫
    const result = await empModel.queryEmpInfo(conditions);
    res.json({ success: true, data: result });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
};