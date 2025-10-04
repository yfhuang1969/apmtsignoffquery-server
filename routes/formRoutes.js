const express = require('express');
const router = express.Router();
const formController = require('../controllers/formController');

router.post('/form-query', formController.queryForm);
router.post('/form-query-by-applicant', formController.queryFormByApplicant);
router.post('/form-query-by-openai', formController.queryFormByOpenAI);
router.post('/emp-query', formController.queryEmp);

module.exports = router;