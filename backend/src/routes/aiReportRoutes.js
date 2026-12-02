const express = require('express');
const router = express.Router();
router.param('id', require('../utils/input').validObjectIdParam);
const aiReportController = require('../controllers/aiReportController');
const { protect } = require('../middlewares/authMiddleware');
const { requireOwnerAdminOrMenu } = require('../middlewares/roleMiddleware');

router.use(protect, requireOwnerAdminOrMenu('reports'));

// Status & quota lock check
router.get('/status', aiReportController.getReportStatus);

// Generate report (monthly / yearly)
router.post('/generate', aiReportController.generateReport);

// History & Archive list
router.get('/history', aiReportController.getReportsHistory);

// ChatGPT & Gemini prompt generation (for chatgpt.com & gemini.google.com integration)
router.get('/chatgpt-prompt', aiReportController.getChatGptPrompt);
router.get('/gemini-prompt', aiReportController.getGeminiPrompt);

// Single report details
router.get('/:id', aiReportController.getReportById);

module.exports = router;
