/**
 * Calendar dates in the PC's own time zone. toISOString() gives the UTC date, which in India is still
 * "yesterday" until 5:30 am.
 */
const pad = (n) => String(n).padStart(2, '0');

const fromDate = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** Accepts a Date, a timestamp or a string. A plain "YYYY-MM-DD" string is already a calendar date and is kept. */
const toDateString = (value) => {
  if (!value) return fromDate(new Date());
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value.trim())) return value.trim();
  const date = value instanceof Date ? value : new Date(value);
  return fromDate(Number.isNaN(date.getTime()) ? new Date() : date);
};

module.exports = { toDateString };
