/**
 * Slows down password guessing. In memory on purpose: the CRM is a single process on one PC.
 *  - 5 wrong passwords for one account from one device  -> wait 5 minutes
 *  - 20 wrong passwords from one device (any accounts)  -> wait 5 minutes
 */
const WINDOW_MS = 15 * 60 * 1000;
const LOCK_MS = 5 * 60 * 1000;
const LIMITS = { account: 5, device: 20 };
const MAX_ENTRIES = 5000;

const attempts = new Map();

const keysFor = (ip, identifier) => ({
  account: `a|${ip}|${String(identifier).toLowerCase()}`,
  device: `d|${ip}`,
});

const read = (key, now) => {
  const entry = attempts.get(key);
  if (!entry) return null;
  if (entry.lockedUntil <= now && now - entry.firstAt > WINDOW_MS) {
    attempts.delete(key);
    return null;
  }
  return entry;
};

/** Seconds the caller still has to wait, or 0 if a login may be tried. */
const secondsLocked = (ip, identifier, now = Date.now()) => {
  const waits = Object.values(keysFor(ip, identifier)).map((key) => {
    const entry = read(key, now);
    return entry && entry.lockedUntil > now ? Math.ceil((entry.lockedUntil - now) / 1000) : 0;
  });
  return Math.max(...waits);
};

const recordFailure = (ip, identifier, now = Date.now()) => {
  if (attempts.size > MAX_ENTRIES) attempts.clear();
  for (const [kind, key] of Object.entries(keysFor(ip, identifier))) {
    const entry = read(key, now) || { count: 0, firstAt: now, lockedUntil: 0 };
    entry.count += 1;
    if (entry.count >= LIMITS[kind]) {
      entry.lockedUntil = now + LOCK_MS;
      entry.count = 0;
      entry.firstAt = now;
    }
    attempts.set(key, entry);
  }
};

const recordSuccess = (ip, identifier) => {
  attempts.delete(keysFor(ip, identifier).account);
};

module.exports = { secondsLocked, recordFailure, recordSuccess };
