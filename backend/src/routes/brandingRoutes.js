const express = require('express');
const router = express.Router();
const { getBranding, updateBranding } = require('../controllers/brandingController');
const { protect } = require('../middlewares/authMiddleware');
const { requireOwnerAdminOrMenu } = require('../middlewares/roleMiddleware');

router.route('/')
  .get(getBranding)
  .put(protect, requireOwnerAdminOrMenu('settings'), updateBranding);

module.exports = router;
