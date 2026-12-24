const express = require('express');
const router = express.Router();
router.param('id', require('../utils/input').validObjectIdParam);
const c = require('../controllers/referrerController');
const { protect } = require('../middlewares/authMiddleware');
const { authorize, requireOwnerAdminOrMenu } = require('../middlewares/roleMiddleware');
const { readCache } = require('../middlewares/readCache');

const menu = requireOwnerAdminOrMenu('referrers');
const finance = authorize('owner', 'admin');

router.use(protect);

// any signed-in user (the lead form needs them)
router.get('/options', readCache(20000), c.getOptions);
router.post('/', c.createReferrer);

// "Referrers" menu: owner, admin, or staff given the menu. Fixed paths come before /:code.
router.get('/', menu, readCache(20000), c.listReferrers);
router.get('/summary', menu, readCache(20000), c.getSummary);
router.get('/unassigned-leads', menu, readCache(20000), c.getUnassignedLeads);
router.get('/commissions', menu, readCache(20000), c.listCommissions);
router.get('/settings', menu, c.getCommissionSettings);

// money and rates: owner and admin only
router.put('/settings', finance, c.updateCommissionSettings);
router.post('/commissions/approve', finance, c.approveCommissions);
router.post('/commissions/:id/unapprove', finance, c.unapproveCommission);
router.put('/commissions/:id/amount', finance, c.setCommissionAmount);
router.post('/payouts/:id/void', finance, c.voidPayout);

router.get('/:code', menu, c.getReferrer);
router.put('/:code', menu, c.updateReferrer);
router.post('/:code/payouts', finance, c.createPayout);

module.exports = router;
