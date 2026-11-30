/**
 * ONE rule for "does this lead belong to this person", the same as the phone app uses.
 * The whole name must match; a "(role)" suffix is ignored. "Varun" never matches "Varun S".
 */
const { escapeRegex } = require('./text');

const normalizeStaff = (name) =>
  String(name || '')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();

const isSameStaff = (a, b) => {
  const x = normalizeStaff(a);
  return Boolean(x) && x === normalizeStaff(b);
};

/** The same rule as a database query value. A blank name matches nobody. */
const staffNameRegex = (name) => {
  const base = normalizeStaff(name);
  if (!base) return /(?!)/;
  const words = base.split(' ').map(escapeRegex).join('\\s+');
  return new RegExp(`^\\s*${words}\\s*(\\([^)]*\\))?\\s*$`, 'i');
};

module.exports = { normalizeStaff, isSameStaff, staffNameRegex };
