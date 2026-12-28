const mongoose = require('mongoose');

const DEFAULT_LOCAL_URI = 'mongodb://127.0.0.1:27017/vasantham_crm';

let isConnecting = false;
let retryInterval = null;

mongoose.set('bufferTimeoutMS', 15000);

const getPoolOptions = () => ({
  serverSelectionTimeoutMS: 5000,
  connectTimeoutMS: 5000,
  // default 100 sockets — a showroom CRM needs far fewer, especially in Lite Mode
  maxPoolSize: process.env.VASANTHAM_LOW_END === '1' ? 5 : 8,
  minPoolSize: 0,
  maxIdleTimeMS: 60000,
});

const connectDB = async () => {
  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }

  if (isConnecting) return;
  isConnecting = true;

  const mongoUri = process.env.MONGODB_URI || DEFAULT_LOCAL_URI;
  const isLocal = mongoUri.includes('127.0.0.1') || mongoUri.includes('localhost');

  try {
    const conn = await mongoose.connect(mongoUri, {
      ...getPoolOptions(),
      ...(isLocal ? { directConnection: true } : {}),
    });
    const dbType = isLocal ? 'Local MongoDB' : 'MongoDB Atlas Cloud';
    console.log(`[${dbType}] Connected successfully: ${conn.connection.host} / ${conn.connection.name}`);
    
    // Auto-seed default admin accounts and form schemas if DB is empty
    const { autoSeedIfEmpty } = require('../utils/seedData');
    autoSeedIfEmpty().catch((err) => console.warn('[Auto-Seed Error]', err.message));

    if (retryInterval) {
      clearInterval(retryInterval);
      retryInterval = null;
    }
    isConnecting = false;
    return conn;
  } catch (error) {
    // A fallback can silently split records between two databases. Retry only the configured URI.
    console.error('[Database Connection Warning] Retrying configured database in 5s.', error.name);

    isConnecting = false;

    // Start auto-retry loop every 5s if not already retrying
    if (!retryInterval) {
      retryInterval = setInterval(() => {
        connectDB();
      }, 5000);
    }
  }
};

module.exports = connectDB;
