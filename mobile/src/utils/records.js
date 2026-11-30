// Shared helpers for customer records, used by every list, table and filter in the app.

/** Customer values live under `data` (a plain object or a Map). */
export const getRecordData = (record) => {
  if (!record) return {};
  return record.data instanceof Map ? Object.fromEntries(record.data) : record.data || record;
};

/** "Karthik Raja (Showroom Executive)" and "Karthik Raja" are the same person. */
export const normalizeStaff = (name) =>
  String(name || '')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();

/**
 * The ONE rule for "is this lead assigned to this person". Compares the whole name (ignoring a "(role)" suffix),
 * so "Varun" never picks up "Varun S", and a blank salesperson matches nobody.
 */
export const isSameStaff = (a, b) => {
  const x = normalizeStaff(a);
  return Boolean(x) && x === normalizeStaff(b);
};

export const getDealValue = (data) => Number(data.quotationValue || data.orderValue || data.tileBudget || 0) || 0;

export const formatCompactINR = (value) => {
  const n = Number(value) || 0;
  if (n >= 1e7) return `₹${(n / 1e7).toFixed(2)}Cr`;
  if (n >= 1e5) return `₹${(n / 1e5).toFixed(n >= 1e6 ? 1 : 2)}L`;
  if (n >= 1e3) return `₹${(n / 1e3).toFixed(n >= 1e4 ? 0 : 1)}K`;
  return `₹${n}`;
};

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** '2026-11-30' -> '30 Nov' (withYear: '30 Nov 2026'). Returns the input unchanged if it is not a plain date. */
export const formatDay = (iso, withYear = false) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
  if (!m || !MONTHS[Number(m[2]) - 1]) return String(iso || '');
  return `${Number(m[3])} ${MONTHS[Number(m[2]) - 1]}${withYear ? ` ${m[1]}` : ''}`;
};

/** Value of a published-form field as readable text. Arrays are returned as arrays so they can be shown as chips. */
export const formatFieldValue = (field, raw) => {
  if (raw === undefined || raw === null || raw === '' || (Array.isArray(raw) && raw.length === 0)) return '';
  const labelFor = (v) => {
    const match = (field.options || []).find((o) => String(o?.value ?? o) === String(v));
    return match ? String(match.label ?? match.value ?? match) : String(v);
  };
  if (field.type === 'multiselect' || Array.isArray(raw)) {
    const list = Array.isArray(raw) ? raw : String(raw).split(',').map((s) => s.trim()).filter(Boolean);
    return list.map(labelFor);
  }
  if (field.type === 'checkbox') return raw ? 'Yes' : 'No';
  if (field.type === 'currency') return `₹${(Number(raw) || 0).toLocaleString('en-IN')}`;
  if (field.type === 'date') return formatDay(raw, true);
  if (field.type === 'select' || field.type === 'radio') return labelFor(raw);
  return String(raw);
};
