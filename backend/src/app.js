const { lanApiUrls } = require('./utils/network');
const express = require('express');
const cors = require('cors');
const compression = require('compression');
const authRoutes = require('./routes/authRoutes');
const formRoutes = require('./routes/formRoutes');
const customerRoutes = require('./routes/customerRoutes');
const sequenceRoutes = require('./routes/sequenceRoutes');
const brandingRoutes = require('./routes/brandingRoutes');
const kpiRoutes = require('./routes/kpiRoutes');
const lostSaleRoutes = require('./routes/lostSaleRoutes');
const dashboardRoutes = require('./routes/dashboardRoutes');
const followupRoutes = require('./routes/followupRoutes');
const userRoutes = require('./routes/userRoutes');
const settingsRoutes = require('./routes/settingsRoutes');
const backupRoutes = require('./routes/backupRoutes');
const aiReportRoutes = require('./routes/aiReportRoutes');
const referrerRoutes = require('./routes/referrerRoutes');

const APP_VERSION = (() => {
  try { return require('../package.json').version; } catch (e) { return '0.0.0'; }
})();

const app = express();

// Middleware
app.use(cors({
  origin: '*',
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'If-None-Match', 'X-Device-Id'],
  exposedHeaders: ['ETag', 'Retry-After'],
}));

// gzip: customer lists shrink to a fraction of their size on the showroom Wi-Fi (lighter CPU in Lite mode; skip SSE stream)
const IS_LITE = process.env.VASANTHAM_LOW_END === '1';
app.use(compression({
  level: IS_LITE ? 4 : 6,
  threshold: IS_LITE ? 2048 : 1024,
  filter: (req, res) => (req.path === '/api/events' ? false : compression.filter(req, res)),
}));
app.use(require('./middlewares/readCache').invalidateOnWrite);

// restoring a backup needs a much larger body; its route parses it itself, after the sign-in check
const jsonBody = express.json({ limit: '10mb' });
app.use((req, res, next) => (req.path === '/api/backup/restore' ? next() : jsonBody(req, res, next)));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Request logging in development
if (process.env.NODE_ENV !== 'production') {
  app.use((req, res, next) => {
    console.log(`[${new Date().toISOString()}] ${req.method} ${req.originalUrl}`);
    next();
  });
}

// Stable per-PC id (a hash, not the computer name) so a paired phone reconnects to this desktop, not another one
const SERVER_ID = require('crypto')
  .createHash('sha256')
  .update(`${require('os').hostname()}|vasantham-crm`)
  .digest('hex')
  .slice(0, 16);

// Health check endpoint
app.get('/api/health', (req, res) => {
  const mongoose = require('mongoose');
  res.json({
    status: 'online',
    online: true,
    version: APP_VERSION,
    serverId: SERVER_ID,
    // every address of this PC, so a paired phone can try the others if the one it uses stops working
    addresses: lanApiUrls(Number(process.env.PORT) || 5000),
    dbConnected: mongoose.connection.readyState === 1,
    service: 'Vasantham Tiles & Sanitary Wares CRM Backend',
    resourceProfile: {
      mode: process.env.VASANTHAM_LOW_END === '1' ? 'lite' : 'standard',
      source: process.env.VASANTHAM_RESOURCE_SOURCE || 'auto',
    },
    timestamp: new Date(),
  });
});

// Database Connection Guard Middleware (Prevents 'User.find() buffering timed out')
app.use(async (req, res, next) => {
  if (req.path === '/api/health') return next();

  const mongoose = require('mongoose');
  if (mongoose.connection.readyState !== 1) {
    const connectDB = require('./config/db');
    try {
      await connectDB();
    } catch (e) {}
  }

  if (mongoose.connection.readyState !== 1) {
    return res.status(503).json({
      success: false,
      message: 'Database server is initializing. Please retry in a moment.',
      isDbConnecting: true,
    });
  }
  next();
});

// Live Server-Sent Events (supports ?token= for native EventSource)
const { protect } = require('./middlewares/authMiddleware');
const { sseHandler } = require('./utils/liveEvents');
app.get('/api/events', (req, res, next) => {
  if (!req.headers.authorization && req.query?.token) {
    req.headers.authorization = `Bearer ${String(req.query.token)}`;
  }
  next();
}, protect, sseHandler);

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/customer-form', formRoutes);
app.use('/api/customers', customerRoutes);
app.use('/api/sequence', sequenceRoutes);
app.use('/api/branding', brandingRoutes);
app.use('/api/kpi', kpiRoutes);
app.use('/api/lost-sales', lostSaleRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/followups', followupRoutes);
app.use('/api/users', userRoutes);
app.use('/api/settings', settingsRoutes);
app.use('/api/backup', backupRoutes);
app.use('/api/ai-reports', aiReportRoutes);
app.use('/api/referrers', referrerRoutes);
app.use('/api/catalog', require('./routes/catalogRoutes'));
app.use('/api/quotations', require('./routes/quotationRoutes'));

// 404 Handler
app.use((req, res) => {
  res.status(404).json({ success: false, message: `Route not found: ${req.originalUrl}` });
});

// Global Error Handler
app.use((err, req, res, next) => {
  console.error('Unhandled server error:', err.message || err);

  const isDbErr = err.name === 'MongooseServerSelectionError' ||
    err.name === 'MongoNetworkError' ||
    (err.message && (err.message.includes('ECONNREFUSED') || err.message.includes('timed out')));

  if (isDbErr) {
    return res.status(503).json({
      success: false,
      message: 'CRM Backend is connecting to MongoDB (mongodb://127.0.0.1:27017). Please verify MongoDB service is running.',
      isDbConnecting: true,
    });
  }

  res.status(err.status || 500).json({
    success: false,
    message: err.message || 'Internal Server Error',
  });
});

module.exports = app;
