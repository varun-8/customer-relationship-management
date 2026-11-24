// Local-time date helpers.
// `new Date().toISOString().split('T')[0]` returns the UTC date, which is "yesterday" for the
// first 5.5 hours of an IST day. These helpers use the device's local calendar date instead.

const pad = (n) => String(n).padStart(2, '0');

/** YYYY-MM-DD for the given date (default: now) in the device's local timezone. */
export const toLocalDateStr = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** YYYY-MM-DD for `days` days before today (local). */
export const daysAgoLocal = (days = 1) => {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return toLocalDateStr(d);
};
