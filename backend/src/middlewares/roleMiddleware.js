const authorize = (...roles) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ success: false, message: 'Not authenticated' });
    }

    if (!roles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: `Role [${req.user.role}] is not authorized to access this resource`,
      });
    }

    next();
  };
};

const User = require('../models/User');

/**
 * Allow access to owner, admin, or an employee explicitly granted the specified desktop menu permission.
 */
const requireOwnerAdminOrMenu = (menuId) => (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({ success: false, message: 'Not authenticated' });
  }
  if (req.user.role === 'owner' || req.user.role === 'admin') {
    return next();
  }
  if (
    req.user.role === 'employee' &&
    Array.isArray(req.user.allowedMenus) &&
    req.user.allowedMenus.includes(menuId)
  ) {
    return next();
  }
  return res.status(403).json({
    success: false,
    message: `Permission [${menuId}] is required to perform this action`,
  });
};

/**
 * Prevent privilege escalation when non-owners create, update, or delete staff accounts.
 */
const guardUserMutation = async (req, res, next) => {
  try {
    if (!req.user) {
      return res.status(401).json({ success: false, message: 'Not authenticated' });
    }
    if (req.user.role === 'owner') {
      return next();
    }

    const requestedRole = req.body?.role;
    if (requestedRole === 'owner' || requestedRole === 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Only the Showroom Owner can assign Owner or Admin roles',
      });
    }

    const targetId = req.params?.id;
    if (targetId) {
      if (req.method === 'PUT' && String(targetId) === String(req.user._id)) {
        if (requestedRole !== undefined && requestedRole !== req.user.role) {
          return res.status(403).json({
            success: false,
            message: 'You cannot change your own role',
          });
        }
        if (req.body?.allowedMenus !== undefined) {
          return res.status(403).json({
            success: false,
            message: 'You cannot modify your own menu permissions',
          });
        }
      }

      const targetUser = await User.findById(targetId).select('role').lean();
      if (targetUser && (targetUser.role === 'owner' || targetUser.role === 'admin')) {
        return res.status(403).json({
          success: false,
          message: 'Only the Showroom Owner can modify or remove Owner/Admin accounts',
        });
      }
    }

    return next();
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message || 'Authorization check failed' });
  }
};

module.exports = {
  authorize,
  requireOwnerOrAdmin: authorize('owner', 'admin'),
  requireEmployeeOrAbove: authorize('owner', 'admin', 'employee'),
  requireOwnerAdminOrMenu,
  guardUserMutation,
};
