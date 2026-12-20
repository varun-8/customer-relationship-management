const express = require('express');
const router = express.Router();
const dashboardController = require('../controllers/dashboardController');
const { protect } = require('../middlewares/authMiddleware');
const { readCache } = require('../middlewares/readCache');
const { requireOwnerOrAdmin, requireOwnerAdminOrMenu } = require('../middlewares/roleMiddleware');

// Dashboard Routes
// the whole showroom's revenue and every person's figures: owner, admin, or staff given the Dashboard menu
router.get('/metrics', protect, requireOwnerAdminOrMenu('dashboard'), readCache(), dashboardController.getDashboardMetrics);
router.get('/target-progress', protect, requireOwnerOrAdmin, readCache(), dashboardController.getTargetProgress);
router.put('/targets', protect, requireOwnerOrAdmin, dashboardController.updateSalesTargets);
router.get('/yearly', protect, requireOwnerAdminOrMenu('dashboard'), readCache(), dashboardController.getYearlyDashboard);
router.put('/yearly-target', protect, requireOwnerOrAdmin, dashboardController.updateYearlyTarget);

module.exports = router;
