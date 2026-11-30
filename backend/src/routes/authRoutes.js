const express = require('express');
const router = express.Router();
const { loginUser, registerUser, getMe } = require('../controllers/authController');
const { protect } = require('../middlewares/authMiddleware');
const { authorize } = require('../middlewares/roleMiddleware');

router.post('/login', loginUser);
router.post('/register', protect, authorize('owner'), registerUser);
router.get('/me', protect, getMe);

module.exports = router;
