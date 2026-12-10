const express = require('express');
const router = express.Router();
router.param('id', require('../utils/input').validObjectIdParam);
const kpiController = require('../controllers/kpiController');
const { protect } = require('../middlewares/authMiddleware');
const { requireOwnerAdminOrMenu } = require('../middlewares/roleMiddleware');

router.use(protect);
router.use(require('../middlewares/readCache').readCache());

// All KPI routes
router.post('/', kpiController.createOrUpdateKPI);
router.get('/', kpiController.getKPIList);
router.get('/summary', kpiController.getKPISummary);
router.get('/auto-fill', kpiController.getAutoFillFromCRM);
router.get('/day-performance', kpiController.getDayPerformance);
router.get('/daily-trends', kpiController.getDailyTrends);
router.delete('/:id', requireOwnerAdminOrMenu('kpi'), kpiController.deleteKPI);

module.exports = router;
