const express = require('express');
const router = express.Router();
const followupController = require('../controllers/followupController');
const { protect } = require('../middlewares/authMiddleware');

router.use(protect);
router.use(require('../middlewares/readCache').readCache());

// Follow-ups Routes
router.get('/', followupController.getFollowupsList);
router.post('/:id/log', followupController.logFollowupActivity);

module.exports = router;
