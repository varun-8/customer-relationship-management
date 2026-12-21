const User = require('../models/User');
const Customer = require('../models/Customer');
let LostSale;
try {
  LostSale = require('../models/LostSale');
} catch (e) {
  // Model may be dynamic
}
const bcrypt = require('bcryptjs');
const { isPublishedPassword } = require('../utils/secrets');
const { LOST_STATUS_VALUES } = require('../utils/status');

const PUBLISHED_PASSWORD_MESSAGE = 'That password is built into the app and publicly known. Please choose a different one.';

const VALID_MENU_IDS = new Set([
  'dashboard',
  'customers',
  'quotations',
  'reports',
  'kpi',
  'followups',
  'lost',
  'referrers',
  'employees',
  'mobile-pairing',
  'settings',
]);

// a login is a plain username or an email address
const LOGIN_ID = /^[\w.+-]+(@[\w.-]+\.[A-Za-z]{2,})?$/;

/** Is there another active owner besides this one? The shop must never be left without one. */
const hasAnotherActiveOwner = async (userId) => (await User.countDocuments({ role: 'owner', active: { $ne: false }, _id: { $ne: userId } })) > 0;

const sanitizeAllowedMenus = (menus) => {
  if (!Array.isArray(menus)) return undefined;
  return [...new Set(menus.filter((id) => typeof id === 'string' && VALID_MENU_IDS.has(id)))];
};

/**
 * @desc Get all showroom employees and owners from User collection
 * @route GET /api/users
 */
const getUsers = async (req, res) => {
  try {
    const users = await User.find({}).select('-password').sort({ role: 1, name: 1 }).lean();

    if (req.query.withStats === '1' || req.query.withStats === 'true') {
      const { toDateString } = require('../utils/date');
      const todayStr = toDateString(new Date());
      const Quotation = require('../models/Quotation');

      const [custAgg, quoteAgg] = await Promise.all([
        Customer.aggregate([
          {
            $project: {
              salesperson: { $ifNull: ['$data.salesperson', ''] },
              status: { $ifNull: ['$data.status', '$status'] },
              nextFollowUp: { $ifNull: ['$data.nextFollowUp', ''] },
            },
          },
          {
            $group: {
              _id: { $toLower: { $trim: { input: '$salesperson' } } },
              leads: { $sum: 1 },
              orders: { $sum: { $cond: [{ $eq: ['$status', 'Order Confirmed'] }, 1, 0] } },
              overdueFollowups: {
                $sum: {
                  $cond: [
                    {
                      $and: [
                        { $ne: ['$nextFollowUp', ''] },
                        { $lt: ['$nextFollowUp', todayStr] },
                        { $not: { $in: ['$status', ['Order Confirmed', ...LOST_STATUS_VALUES]] } },
                      ],
                    },
                    1,
                    0,
                  ],
                },
              },
            },
          },
        ]),
        Quotation.aggregate([
          {
            $group: {
              _id: { $toLower: { $trim: { input: { $ifNull: ['$salesperson', ''] } } } },
              quotes: { $sum: 1 },
            },
          },
        ]),
      ]);

      const cMap = new Map(custAgg.map((r) => [r._id, r]));
      const qMap = new Map(quoteAgg.map((r) => [r._id, r.quotes]));

      const enriched = users.map((u) => {
        const key = String(u.name || '').trim().toLowerCase();
        const c = cMap.get(key) || { leads: 0, orders: 0, overdueFollowups: 0 };
        return {
          ...u,
          stats: {
            leads: c.leads || 0,
            orders: c.orders || 0,
            overdueFollowups: c.overdueFollowups || 0,
            quotes: qMap.get(key) || 0,
          },
        };
      });

      return res.json({ success: true, count: enriched.length, data: enriched });
    }

    res.json({
      success: true,
      count: users.length,
      data: users,
    });
  } catch (error) {
    console.error('Error fetching users:', error);
    res.status(500).json({ success: false, message: error.message || 'Failed to fetch users' });
  }
};

/**
 * @desc Create a new employee / showroom login
 * @route POST /api/users
 */
const createUser = async (req, res) => {
  try {
    const { name, email, password, role = 'employee', phone, active = true, allowedMenus } = req.body;

    if (typeof name !== 'string' || !name.trim()) {
      return res.status(400).json({ success: false, message: 'Staff name is required' });
    }
    if (name.trim().length > 80) {
      return res.status(400).json({ success: false, message: 'Staff name is too long (80 letters at most)' });
    }
    if (typeof email !== 'string' || !email.trim()) {
      return res.status(400).json({ success: false, message: 'Login email is required' });
    }
    if (email.trim().length > 100 || !LOGIN_ID.test(email.trim())) {
      return res.status(400).json({ success: false, message: 'Use a username or email with letters, numbers, dots, dashes or underscores only (no spaces)' });
    }
    if (phone !== undefined && phone !== null && typeof phone !== 'string') {
      return res.status(400).json({ success: false, message: 'Phone number must be text' });
    }
    if (typeof password !== 'string' || password.length < 6) {
      return res.status(400).json({ success: false, message: 'Password must be at least 6 characters' });
    }
    if (isPublishedPassword(password)) {
      return res.status(400).json({ success: false, message: PUBLISHED_PASSWORD_MESSAGE });
    }

    const normalizedEmail = email.includes('@')
      ? email.trim().toLowerCase()
      : `${email.trim().toLowerCase()}@vasantham.com`;

    const existing = await User.findOne({ email: normalizedEmail });
    if (existing) {
      return res.status(400).json({ success: false, message: `A user with email/username "${normalizedEmail}" already exists` });
    }

    const sanitizedMenus = sanitizeAllowedMenus(allowedMenus);

    const newUser = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      password: password.trim(),
      role: role === 'owner' ? 'owner' : 'employee',
      phone: phone ? phone.trim().slice(0, 20) : '',
      active: Boolean(active),
      ...(sanitizedMenus !== undefined ? { allowedMenus: sanitizedMenus } : {}),
    });

    const userObj = newUser.toObject();
    delete userObj.password;

    res.status(201).json({
      success: true,
      message: `Employee "${newUser.name}" registered successfully with login credentials`,
      data: userObj,
    });
  } catch (error) {
    console.error('Error creating user:', error);
    res.status(500).json({ success: false, message: error.message || 'Failed to create employee' });
  }
};

/**
 * @desc Update existing employee / mobile credentials
 * @route PUT /api/users/:id
 */
const updateUser = async (req, res) => {
  try {
    const { id } = req.params;
    const { name, email, password, role, phone, active, allowedMenus } = req.body;

    if ((name !== undefined && typeof name !== 'string') || (email !== undefined && typeof email !== 'string') || (phone !== undefined && phone !== null && typeof phone !== 'string')) {
      return res.status(400).json({ success: false, message: 'Name, login and phone must be text' });
    }
    if (typeof name === 'string' && name.trim().length > 80) {
      return res.status(400).json({ success: false, message: 'Staff name is too long (80 letters at most)' });
    }
    if (email && (email.trim().length > 100 || !LOGIN_ID.test(email.trim()))) {
      return res.status(400).json({ success: false, message: 'Use a username or email with letters, numbers, dots, dashes or underscores only (no spaces)' });
    }

    const user = await User.findById(id);
    if (!user) {
      return res.status(404).json({ success: false, message: 'Employee record not found' });
    }

    const oldName = user.name;
    const newName = name ? name.trim() : oldName;

    if (name) user.name = newName;
    if (email) {
      const normalizedEmail = email.includes('@')
        ? email.trim().toLowerCase()
        : `${email.trim().toLowerCase()}@vasantham.com`;

      if (normalizedEmail !== user.email) {
        const existing = await User.findOne({ email: normalizedEmail, _id: { $ne: id } });
        if (existing) {
          return res.status(400).json({ success: false, message: `Email/username "${normalizedEmail}" is already in use by another user` });
        }
        user.email = normalizedEmail;
      }
    }
    if (role && (role === 'owner' || role === 'employee' || role === 'admin')) {
      user.role = role;
    }
    if (phone !== undefined) user.phone = phone ? phone.trim().slice(0, 20) : '';
    if (active !== undefined) user.active = Boolean(active);

    const sanitizedMenus = sanitizeAllowedMenus(allowedMenus);
    if (sanitizedMenus !== undefined) {
      user.allowedMenus = sanitizedMenus;
    }

    // If a new password was provided (a too-short one is refused rather than silently ignored)
    const newPassword = typeof password === 'string' ? password.trim() : '';
    if (newPassword) {
      if (newPassword.length < 6) {
        return res.status(400).json({ success: false, message: 'Password must be at least 6 characters' });
      }
      if (isPublishedPassword(newPassword)) {
        return res.status(400).json({ success: false, message: PUBLISHED_PASSWORD_MESSAGE });
      }
      user.password = newPassword;
    }

    // the shop must always keep one active owner: no demoting or switching off the last one
    if (user.isModified('role') || user.isModified('active')) {
      const wasActiveOwner = (await User.findById(user._id).select('role active').lean());
      if (wasActiveOwner?.role === 'owner' && wasActiveOwner.active !== false && (user.role !== 'owner' || user.active === false) && !(await hasAnotherActiveOwner(user._id))) {
        return res.status(400).json({ success: false, message: 'There must always be one active owner. Make someone else an owner first.' });
      }
    }

    await user.save();

    // If staff name changed, cascade update assigned leads & sales targets in background
    if (newName !== oldName) {
      try {
        await Customer.updateMany(
          { 'data.salesperson': oldName },
          { $set: { 'data.salesperson': newName } }
        );
        if (LostSale) {
          await LostSale.updateMany(
            { salesperson: oldName },
            { $set: { salesperson: newName } }
          );
        }
        const SalesTarget = require('../models/SalesTarget');
        await SalesTarget.updateMany(
          { 'staffTargets.staffName': oldName },
          { $set: { 'staffTargets.$.staffName': newName } }
        );
      } catch (cascadeErr) {
        console.warn('Lead salesperson cascade update warning:', cascadeErr.message);
      }
    }

    const userObj = user.toObject();
    delete userObj.password;

    // changing your own password signs out your other devices, but not the one you are using
    const changedOwnPassword = Boolean(newPassword) && String(req.user?._id) === String(user._id);

    res.json({
      success: true,
      message: `Employee "${user.name}" updated successfully`,
      data: userObj,
      ...(changedOwnPassword ? { token: require('./authController').generateToken(user) } : {}),
    });
  } catch (error) {
    console.error('Error updating user:', error);
    res.status(500).json({ success: false, message: error.message || 'Failed to update employee' });
  }
};

/**
 * @desc Delete employee and automatically reassign all active leads to Showroom Owner
 * @route DELETE /api/users/:id
 */
const deleteUser = async (req, res) => {
  try {
    const { id } = req.params;

    const user = await User.findById(id);
    if (!user) {
      return res.status(404).json({ success: false, message: 'Employee record not found' });
    }

    // Protect primary owner account from deletion
    if (user.email === 'owner@vasantham.com') {
      return res.status(400).json({ success: false, message: 'Cannot delete the primary showroom owner account' });
    }
    if (String(req.user?._id) === String(user._id)) {
      return res.status(400).json({ success: false, message: 'You cannot delete the account you are signed in with.' });
    }
    if (user.role === 'owner' && !(await hasAnotherActiveOwner(user._id))) {
      return res.status(400).json({ success: false, message: 'The last owner account cannot be deleted.' });
    }

    const deletedUserName = user.name;

    // 1. Locate Showroom Owner for automatic lead reassignment
    let owner = await User.findOne({ role: 'owner' }).lean();
    if (!owner) {
      owner = await User.findOne({ email: 'owner@vasantham.com' }).lean();
    }
    const reassignedToName = owner ? owner.name : 'Showroom Owner';

    // 2. Automatically reassign all active leads from deleted employee to Showroom Owner
    const custUpdateResult = await Customer.updateMany(
      { 'data.salesperson': deletedUserName },
      { $set: { 'data.salesperson': reassignedToName, 'updatedBy.name': 'System (Reassigned on Deletion)' } }
    );

    // 3. Reassign any records in LostSale collection
    if (LostSale) {
      try {
        await LostSale.updateMany(
          { salesperson: deletedUserName },
          { $set: { salesperson: reassignedToName } }
        );
      } catch (lostErr) {
        console.warn('LostSale reassignment warning:', lostErr.message);
      }
    }

    // 4. Remove deleted employee from SalesTarget allocations
    try {
      const SalesTarget = require('../models/SalesTarget');
      await SalesTarget.updateMany(
        {},
        { $pull: { staffTargets: { staffName: deletedUserName } } }
      );
    } catch (targetErr) {
      console.warn('SalesTarget cleanup warning:', targetErr.message);
    }

    // 5. Delete the employee record
    await User.findByIdAndDelete(id);

    const reassignedCount = custUpdateResult.modifiedCount || custUpdateResult.nModified || 0;

    res.json({
      success: true,
      message: `Employee "${deletedUserName}" removed successfully. ${reassignedCount} lead(s) automatically reassigned to ${reassignedToName}.`,
      reassignedCount,
      reassignedTo: reassignedToName,
    });
  } catch (error) {
    console.error('Error deleting user and reassigning leads:', error);
    res.status(500).json({ success: false, message: error.message || 'Failed to delete employee' });
  }
};

/**
 * @desc Quick password reset for a staff login (signs out old sessions via passwordVersion bump)
 * @route POST /api/users/:id/reset-password
 */
const resetUserPassword = async (req, res) => {
  try {
    const { id } = req.params;
    const newPassword = req.body?.password;
    if (typeof newPassword !== 'string' || newPassword.trim().length < 6) {
      return res.status(400).json({ success: false, message: 'Password must be at least 6 characters.' });
    }
    if (isPublishedPassword(newPassword.trim())) {
      return res.status(400).json({ success: false, message: PUBLISHED_PASSWORD_MESSAGE });
    }
    const user = await User.findById(id);
    if (!user) {
      return res.status(404).json({ success: false, message: 'Staff member not found.' });
    }
    user.password = newPassword.trim();
    await user.save();
    res.json({
      success: true,
      message: `Password reset for ${user.name}. They will need to sign in again with the new password.`,
    });
  } catch (error) {
    console.error('Error resetting user password:', error);
    res.status(500).json({ success: false, message: error.message || 'Failed to reset password' });
  }
};

module.exports = {
  getUsers,
  createUser,
  updateUser,
  deleteUser,
  resetUserPassword,
};
