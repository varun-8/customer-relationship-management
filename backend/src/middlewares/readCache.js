// A short-lived cache for the heavy read endpoints (dashboard, KPI, follow-ups, lists) that the apps ask for again
// every few seconds. It can never show stale data after a change: any successful write anywhere in the API clears
// every cached answer, and an answer that was being worked out while a write happened is not stored.
// Answers are kept per signed-in person and per URL, so what one person may see is never handed to another, and the
// cache sits AFTER the sign-in check, so a signed-out or switched-off account is still refused.
const mongoose = require('mongoose');

const MAX_ENTRIES = 60; // answers can be large (customer lists), so the cache stays small
const MAX_ROWS = 1500; // a longer list is not cached at all
const store = new Map();
let version = 0;

const { broadcast, topicFromUrl } = require('../utils/liveEvents');

/** Add once, early: clears the cache after any write that succeeded and notifies live SSE listeners. */
const invalidateOnWrite = (req, res, next) => {
  if (req.path === '/api/events/ticket') return next();
  if (req.method !== 'GET' && req.method !== 'HEAD' && req.method !== 'OPTIONS') {
    res.on('finish', () => {
      if (res.statusCode < 400) {
        version += 1;
        store.clear();
        broadcast(topicFromUrl(req.originalUrl || req.url));
      }
    });
  }
  next();
};

/** Put after `protect` on read routes. ttlMs is only a safety net for things that change with the clock. */
const readCache = (ttlMs = 30000) => (req, res, next) => {
  if (req.method !== 'GET' || !req.user) return next();
  const key = `${req.user._id}|${req.originalUrl}`;
  const hit = store.get(key);
  if (hit && hit.version === version && Date.now() - hit.at < ttlMs) {
    res.set('X-Cache', 'HIT');
    return res.status(hit.status).json(hit.body);
  }
  const startedAt = version;
  const send = res.json.bind(res);
  res.json = (body) => {
    if (res.statusCode === 200 && version === startedAt) {
      const rows = Array.isArray(body?.data) ? body.data.length : 0;
      if (rows <= MAX_ROWS) {
        const now = Date.now();
        // drop answers that are too old to be served anyway, then the oldest if still full
        for (const [k, v] of store) if (now - v.at >= ttlMs) store.delete(k);
        if (store.size >= MAX_ENTRIES) store.delete(store.keys().next().value);
        store.set(key, { body, status: 200, at: Date.now(), version: startedAt });
      }
    }
    return send(body);
  };
  return next();
};

const clearReadCache = () => { version += 1; store.clear(); };

// Whatever writes to the database (a request, a background job, a script), the cached answers are dropped: once when
// the write starts, so nothing worked out meanwhile is kept, and again when it ends.
const WRITES = ['insertOne', 'insertMany', 'updateOne', 'updateMany', 'replaceOne', 'deleteOne', 'deleteMany', 'findOneAndUpdate', 'findOneAndDelete', 'findOneAndReplace', 'bulkWrite', 'drop'];
const proto = mongoose.Collection && mongoose.Collection.prototype;
if (proto && !proto.__readCachePatched) {
  for (const name of WRITES) {
    const original = proto[name];
    if (typeof original !== 'function') continue;
    proto[name] = function patched(...args) {
      clearReadCache();
      const result = original.apply(this, args);
      if (result && typeof result.then === 'function') result.then(clearReadCache, clearReadCache);
      return result;
    };
  }
  Object.defineProperty(proto, '__readCachePatched', { value: true });
}

module.exports = { readCache, invalidateOnWrite, clearReadCache };
