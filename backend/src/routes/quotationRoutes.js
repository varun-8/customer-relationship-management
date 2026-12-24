const express = require('express');
const router = express.Router();
router.param('id', require('../utils/input').validObjectIdParam);
const q = require('../controllers/quotationController');
const { protect } = require('../middlewares/authMiddleware');
const { requireOwnerOrAdmin } = require('../middlewares/roleMiddleware');
const { readCache } = require('../middlewares/readCache');

// Printable quotation page uses a signed, expiring token instead of a login
router.get('/public/:id/print', q.printPage);

router.use(protect);
router.get('/settings', q.getQuotationSettings);
router.get('/template-schema', q.getTemplateSchema);
router.put('/settings', requireOwnerOrAdmin, q.updateQuotationSettings);

router.get('/', readCache(20000), q.listQuotations);
router.post('/', q.createQuotation);
router.post('/import', q.importQuotation);
router.get('/:id', q.getQuotation);
router.put('/:id', q.updateQuotation);
router.delete('/:id', q.deleteQuotation);
router.post('/:id/approval', requireOwnerOrAdmin, q.decideApproval);
router.post('/:id/status', q.setStatus);
router.post('/:id/revise', q.reviseQuotation);
router.post('/:id/confirm-order', q.confirmOrderFromQuotation);
router.get('/:id/print-link', q.getPrintLink);

module.exports = router;
