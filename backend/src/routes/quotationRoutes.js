const express = require('express');
const router = express.Router();
router.param('id', require('../utils/input').validObjectIdParam);
const q = require('../controllers/quotationController');
const { protect } = require('../middlewares/authMiddleware');
const { requireOwnerOrAdmin } = require('../middlewares/roleMiddleware');

// The printable page & customer e-sign endpoint use a signed, expiring token instead of a login
router.get('/public/:id/print', q.printPage);
router.post('/public/:id/sign', q.publicSignQuotation);

router.use(protect);
router.get('/settings', q.getQuotationSettings);
router.put('/settings', requireOwnerOrAdmin, q.updateQuotationSettings);

router.get('/', q.listQuotations);
router.post('/', q.createQuotation);
router.get('/:id', q.getQuotation);
router.put('/:id', q.updateQuotation);
router.delete('/:id', q.deleteQuotation);
router.post('/:id/approval', requireOwnerOrAdmin, q.decideApproval);
router.post('/:id/status', q.setStatus);
router.post('/:id/sign', q.signQuotation);
router.post('/:id/revise', q.reviseQuotation);
router.post('/:id/confirm-order', q.confirmOrderFromQuotation);
router.get('/:id/print-link', q.getPrintLink);

module.exports = router;
