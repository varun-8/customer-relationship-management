const express = require('express');
const router = express.Router();
router.param('id', require('../utils/input').validObjectIdParam);
const {
  getUsers,
  createUser,
  updateUser,
  deleteUser,
  resetUserPassword,
} = require('../controllers/userController');
const { protect } = require('../middlewares/authMiddleware');
const { requireOwnerAdminOrMenu, guardUserMutation } = require('../middlewares/roleMiddleware');
const { readCache } = require('../middlewares/readCache');

router.get('/', protect, readCache(30000), getUsers);
router.post('/', protect, requireOwnerAdminOrMenu('employees'), guardUserMutation, createUser);
router.put('/:id', protect, requireOwnerAdminOrMenu('employees'), guardUserMutation, updateUser);
router.post('/:id/reset-password', protect, requireOwnerAdminOrMenu('employees'), guardUserMutation, resetUserPassword);
router.delete('/:id', protect, requireOwnerAdminOrMenu('employees'), guardUserMutation, deleteUser);

module.exports = router;
