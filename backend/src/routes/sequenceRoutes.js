const express = require('express');
const router = express.Router();
const {
  getSequenceConfig,
  updateSequenceConfig,
} = require('../controllers/sequenceController');
const { protect } = require('../middlewares/authMiddleware');
const { requireOwnerAdminOrMenu } = require('../middlewares/roleMiddleware');
const { readCache } = require('../middlewares/readCache');

router.get('/customer-id', protect, readCache(30000), getSequenceConfig);
// the numbering of every customer ID: the owner, an admin, or staff given the Settings menu
router.put('/customer-id', protect, requireOwnerAdminOrMenu('settings'), updateSequenceConfig);

module.exports = router;
