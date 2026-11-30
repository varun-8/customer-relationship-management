const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });
require('dotenv').config();
const app = require('./app');
const connectDB = require('./config/db');

const PORT = process.env.PORT || 5000;

// Start Express server immediately so health diagnostics respond instantly
const server = app.listen(PORT, '0.0.0.0', () => {
  console.log(`=======================================================`);
  console.log(`🚀 Vasantham CRM Backend active on port ${PORT} (0.0.0.0)`);
  console.log(`📡 API Base: http://localhost:${PORT}/api`);
  console.log(`=======================================================`);

  // Connect to Database asynchronously
  connectDB();

  // Daily backup: shortly after start-up, then checked every 3 hours (it runs at most once a day)
  const { runDailyBackupIfDue } = require('./controllers/backupController');
  const backupIfDue = () => runDailyBackupIfDue().catch((e) => console.warn('[Auto-Backup]', e.message));
  setTimeout(backupIfDue, 60 * 1000).unref();
  setInterval(backupIfDue, 3 * 60 * 60 * 1000).unref();
});

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`[Server Error] Port ${PORT} is already in use by another process.`);
  } else {
    console.error('[Server Error]', err);
  }
});

// Guard against unhandled rejections/exceptions to prevent silent server aborts
process.on('uncaughtException', (err) => {
  console.error('💥 [Backend Uncaught Exception]:', err ? err.stack || err : 'Unknown error');
});

process.on('unhandledRejection', (reason) => {
  console.error('💥 [Backend Unhandled Rejection]:', reason ? reason.stack || reason : 'Unknown reason');
});

// Graceful shutdown handling
const gracefulShutdown = () => {
  console.log('🛑 [Backend] Gracefully shutting down HTTP server and database...');
  server.close(async () => {
    try {
      const mongoose = require('mongoose');
      if (mongoose.connection.readyState !== 0) {
        await mongoose.connection.close();
      }
    } catch (e) {}
    process.exit(0);
  });
};

process.on('SIGTERM', gracefulShutdown);
process.on('SIGINT', gracefulShutdown);
