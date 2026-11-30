const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { getJwtSecret } = require('../utils/secrets');

const refuse = (res, message) => res.status(401).json({ success: false, code: 'AUTH_REQUIRED', message });

/**
 * Every protected request needs a valid login token. There is deliberately no fallback user.
 * A token stops working when its account is removed or deactivated, or its password is changed,
 * so a password changed on the desktop applies to the phone at once.
 */
const protect = async (req, res, next) => {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (!token) return refuse(res, 'Please sign in to continue.');

  let decoded;
  try {
    decoded = jwt.verify(token, getJwtSecret(), { algorithms: ['HS256'] });
  } catch (error) {
    return refuse(res, 'Your sign-in has expired. Please sign in again.');
  }

  try {
    const user = await User.findById(decoded.id).select('-password');
    if (!user) return refuse(res, 'This account no longer exists.');
    if (user.active === false) return refuse(res, 'This account is deactivated.');
    if ((decoded.pv || 0) !== (user.passwordVersion || 0)) {
      return refuse(res, 'The password for this account was changed. Please sign in with the new password.');
    }
    req.user = user;
    return next();
  } catch (error) {
    console.error('Auth check failed:', error.message);
    return res.status(500).json({ success: false, message: 'Could not check your sign-in. Please try again.' });
  }
};

module.exports = { protect };
