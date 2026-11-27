const express = require('express');
const router = express.Router();
const dashboardController = require('../controllers/dashboardController');
const { protect } = require('../middlewares/authMiddleware');
const { requireOwnerOrAdmin } = require('../middlewares/roleMiddleware');

// Dashboard Routes
router.get('/metrics', protect, dashboardController.getDashboardMetrics);
router.put('/targets', protect, requireOwnerOrAdmin, dashboardController.updateSalesTargets);

module.exports = router;
