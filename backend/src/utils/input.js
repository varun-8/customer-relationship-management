/**
 * Small checks for input that comes from outside (apps, scripts, anyone on the Wi-Fi).
 * The rule everywhere: wrong kinds of input are refused with a plain message, never a server crash.
 */
const OBJECT_ID = /^[0-9a-fA-F]{24}$/;
const DAY = /^(\d{4})-(\d{2})-(\d{2})$/;
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

const isObjectId = (value) => typeof value === 'string' && OBJECT_ID.test(value);

/** router.param('id', ...) handler: an id that cannot exist is "not found", not an error. */
const validObjectIdParam = (req, res, next, id) =>
  isObjectId(id) ? next() : res.status(404).json({ success: false, message: 'Record not found' });

/** Plain text up to `max` characters, or '' for anything that is not text or a number (objects, arrays…). */
const text = (value, max = 200) => (typeof value === 'string' || typeof value === 'number' ? String(value).replace(/\0/g, '').trim().slice(0, max) : '');

const isText = (value) => typeof value === 'string' || typeof value === 'number';

/** A real calendar day written 2026-09-31 is refused (there is no 31 September). */
const isRealDay = (value) => {
  const m = DAY.exec(String(value));
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(Date.UTC(y, mo - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === mo - 1 && date.getUTCDate() === d;
};

/** "2026-09-01", or a full timestamp such as "2026-09-01T10:00:00Z". */
const isValidDay = (value) => {
  if (value instanceof Date) return !Number.isNaN(value.getTime());
  if (typeof value !== 'string') return false;
  const s = value.trim();
  if (DAY.test(s)) return isRealDay(s);
  return /^\d{4}-\d{2}-\d{2}T/.test(s) && !Number.isNaN(new Date(s).getTime());
};

const isMonth = (value) => typeof value === 'string' && MONTH.test(value);

/** True for 0, 12, "12.5"; false for negatives, text, NaN, Infinity and anything above `max`. */
const isAmount = (value, max = 1e10) => {
  if (typeof value !== 'number' && typeof value !== 'string') return false;
  if (typeof value === 'string' && value.trim() === '') return false;
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 && n <= max;
};

const SAFE_KEY = /^[A-Za-z0-9_][A-Za-z0-9_ -]{0,59}$/;
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

const cleanValue = (value, depth) => {
  if (value === null || typeof value === 'boolean') return value;
  if (typeof value === 'number') return Number.isFinite(value) ? value : undefined;
  if (typeof value === 'string') return value.replace(/\0/g, '').slice(0, 20000);
  if (Array.isArray(value) && depth < 2) {
    return value.slice(0, 200).map((v) => cleanValue(v, depth + 1)).filter((v) => v !== undefined && (typeof v !== 'object' || v === null || Array.isArray(v) || Object.keys(v).length > 0));
  }
  if (value && typeof value === 'object' && !Array.isArray(value) && depth < 2) return cleanData(value, depth + 1);
  return undefined;
};

/**
 * Keeps what a lead's data may hold: text, numbers, yes/no, lists and one level of small objects, under
 * ordinary field names. Names that could confuse the database ("$where", "a.b", "__proto__") and oversized
 * or nested values are dropped.
 */
const cleanData = (input, depth = 0) => {
  const out = {};
  if (!input || typeof input !== 'object' || Array.isArray(input)) return out;
  for (const [key, raw] of Object.entries(input).slice(0, 200)) {
    if (FORBIDDEN_KEYS.has(key) || !SAFE_KEY.test(key)) continue;
    const value = cleanValue(raw, depth);
    if (value !== undefined) out[key] = value;
  }
  return out;
};

module.exports = { isObjectId, validObjectIdParam, text, isText, isRealDay, isValidDay, isMonth, isAmount, cleanData };
