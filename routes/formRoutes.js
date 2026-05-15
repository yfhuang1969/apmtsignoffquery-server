const express = require('express');
const router = express.Router();
const formController = require('../controllers/formController');

router.get('/query-count', formController.getQueryCount);
router.post('/query-count/increment', formController.incrementQueryCount);
router.options('/create-token', formController.createTokenOptions);
router.post('/create-token', formController.createToken);
router.get('/validate-token', formController.validateToken);
router.post('/create-preview-token', formController.createPreviewToken);
router.post('/form-query', formController.queryForm);
router.post('/form-query-by-applicant', formController.queryFormByApplicant);
router.post('/form-query-by-openai', formController.queryFormByOpenAI);
router.post('/emp-query', formController.queryEmp);
router.post('/form-attachments', formController.queryAttachments);
router.post('/check-read-attachment-group', formController.checkReadAttachmentGroup);
router.post('/check-attachment-permission', formController.checkAttachmentPermission);
router.get('/file-preview', formController.previewFile);

module.exports = router;