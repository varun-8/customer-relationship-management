/**
 * Secrets and the passwords that are publicly known because they appear in this source code.
 * Nothing here may ever be used as a fallback secret.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PUBLISHED_JWT_SECRETS = ['fallback_secret', 'vasantham_jwt_secret_key_2026', 'your_super_secret_jwt_key_here'];
const PUBLISHED_PASSWORDS = ['vasantham@2026', 'employee123', 'admin123', 'password123', '123456'];
const PUBLISHED_DEV_KEYS = ['vasantham_dev_secret_wipe_key_2026', 'your_developer_secret_wipe_key_here'];

let cachedJwtSecret = null;

/**
 * Signing key for login tokens: JWT_SECRET from the environment if it is a private one, otherwise a random key
 * generated once for this installation and kept in a file (JWT_SECRET_FILE).
 */
const getJwtSecret = () => {
  if (cachedJwtSecret) return cachedJwtSecret;

  const fromEnv = (process.env.JWT_SECRET || '').trim();
  if (fromEnv.length >= 16 && !PUBLISHED_JWT_SECRETS.includes(fromEnv)) {
    cachedJwtSecret = fromEnv;
    return cachedJwtSecret;
  }

  const file = process.env.JWT_SECRET_FILE || path.resolve(__dirname, '../../.jwt-secret');
  try {
    const saved = fs.readFileSync(file, 'utf8').trim();
    if (saved.length >= 32) {
      cachedJwtSecret = saved;
      return cachedJwtSecret;
    }
  } catch (e) {
    // first run: the file does not exist yet
  }

  cachedJwtSecret = crypto.randomBytes(48).toString('hex');
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, cachedJwtSecret, { encoding: 'utf8', mode: 0o600 });
  } catch (e) {
    console.warn(`[Security] Could not save the login key to ${file} (${e.message}). Everyone must sign in again after a restart.`);
  }
  return cachedJwtSecret;
};

const isPublishedPassword = (password) => PUBLISHED_PASSWORDS.includes(String(password || ''));

/** The developer wipe key only counts if someone chose their own. */
const getDevKey = () => {
  const key = (process.env.DEV_KEY || '').trim();
  return key.length >= 8 && !PUBLISHED_DEV_KEYS.includes(key) ? key : null;
};

module.exports = { getJwtSecret, isPublishedPassword, getDevKey };
