const express = require('express');
const router = express.Router();
router.param('id', require('../utils/input').validObjectIdParam);
const lostSaleController = require('../controllers/lostSaleController');
const { protect } = require('../middlewares/authMiddleware');

router.use(protect);
router.use(require('../middlewares/readCache').readCache());

// Lost Sales Routes
router.post('/', lostSaleController.createLostSale);
router.get('/', lostSaleController.getLostSalesList);
router.get('/analytics', lostSaleController.getLostSalesAnalytics);
router.get('/winback-summary', lostSaleController.getWinBackSummary);
router.put('/:id', lostSaleController.updateLostSale);
router.post('/:id/reopen', lostSaleController.reopenLostSale);
router.delete('/:id', lostSaleController.deleteLostSale);

module.exports = router;
