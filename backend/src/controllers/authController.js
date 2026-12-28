const User = require('../models/User');
const jwt = require('jsonwebtoken');
const { getJwtSecret, isPublishedPassword } = require('../utils/secrets');
const { escapeRegex } = require('../utils/text');
const limiter = require('../utils/loginLimiter');
const { sendServerError } = require('../utils/httpError');

const DEFAULT_MENUS = ['customers', 'quotations', 'followups', 'mobile-pairing', 'lost'];

// pv ties the token to the current password: changing the password signs every device out
const generateToken = (user) =>
  jwt.sign({ id: user._id, pv: user.passwordVersion || 0 }, getJwtSecret(), { expiresIn: '30d', algorithm: 'HS256' });

const sessionFor = (user) => ({
  _id: user._id,
  name: user.name,
  email: user.email,
  role: user.role,
  phone: user.phone,
  allowedMenus: Array.isArray(user.allowedMenus) ? user.allowedMenus : DEFAULT_MENUS,
  token: generateToken(user),
});

const isLocalSetup = (req) => {
  if (!['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket?.remoteAddress)) return false;
  const origin = req.headers.origin;
  return !origin || (origin === 'null' && /Electron\//.test(req.headers['user-agent'] || '')) || /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(origin);
};

// @desc Auth user & get token (supports email or username)
// @route POST /api/auth/login
const loginUser = async (req, res) => {
  try {
    const { email, username, password } = req.body;
    const identifier = String(username || email || '').trim();

    if (!identifier || !password || typeof password !== 'string') {
      return res.status(400).json({ success: false, message: 'Please provide username/email and password' });
    }
    if (identifier.length > 100 || password.length > 200) {
      return res.status(400).json({ success: false, message: 'That username or password is too long.' });
    }

    const ip = req.socket?.remoteAddress || 'unknown';
    // The published setup password is only usable on the showroom PC.
    if (isPublishedPassword(password) && !isLocalSetup(req)) {
      return res.status(403).json({ success: false, message: 'Set a private password on the showroom PC before pairing.' });
    }
    const wait = limiter.secondsLocked(ip, identifier);
    if (wait > 0) {
      res.set('Retry-After', String(wait));
      return res.status(429).json({
        success: false,
        message: `Too many wrong passwords. Please wait ${Math.ceil(wait / 60)} minute(s) and try again.`,
      });
    }

    const lowerId = identifier.toLowerCase();
    const adminUsername = (process.env.ADMIN_USERNAME || 'vasantham').trim().toLowerCase();

    const user = await User.findOne({
      $or: [
        { email: lowerId },
        { email: `${lowerId}@vasantham.com` },
        { name: new RegExp(`^${escapeRegex(identifier)}$`, 'i') },
        ...(lowerId === adminUsername ? [{ role: 'owner' }] : []),
      ],
    });

    // The password stored for the account is the only one that works
    if (!user || !(await user.matchPassword(password))) {
      limiter.recordFailure(ip, identifier);
      return res.status(401).json({ success: false, message: 'Invalid credentials. Please check your username and password.' });
    }
    if (!user.active) {
      return res.status(403).json({ success: false, message: 'Your account is deactivated' });
    }

    limiter.recordSuccess(ip, identifier);
    user.lastLoginAt = new Date();
    await User.updateOne({ _id: user._id }, { $max: { lastLoginAt: user.lastLoginAt } });
    return res.json({
      success: true,
      data: { ...sessionFor(user), usesDefaultPassword: isPublishedPassword(password) },
    });
  } catch (error) {
    console.error('Login error:', error.message);
    res.status(500).json({ success: false, message: 'Sign-in failed. Please try again.' });
  }
};

// @desc Register a new user (owner only)
// @route POST /api/auth/register
const registerUser = async (req, res) => {
  try {
    const { name, email, password, role, phone } = req.body;
    if (!name || !email || !password || String(password).length < 6 || isPublishedPassword(password)) {
      return res.status(400).json({ success: false, message: 'Name, email and a private password of at least 6 characters are required' });
    }

    const userExists = await User.findOne({ email: String(email).toLowerCase() });
    if (userExists) {
      return res.status(400).json({ success: false, message: 'User already exists with this email' });
    }

    const user = await User.create({
      name,
      email: String(email).toLowerCase(),
      password,
      role: role === 'admin' || role === 'owner' ? role : 'employee',
      phone,
    });

    res.status(201).json({ success: true, data: sessionFor(user) });
  } catch (error) {
    return sendServerError(res, error, 'authController', 'Unable to complete authentication request.');
  }
};

// @desc Get current user profile
// @route GET /api/auth/me
const getMe = async (req, res) => {
  try {
    const user = await User.findById(req.user._id).select('-password');
    res.json({ success: true, data: user });
  } catch (error) {
    return sendServerError(res, error, 'authController', 'Unable to complete authentication request.');
  }
};

module.exports = {
  loginUser,
  registerUser,
  getMe,
  generateToken,
};
