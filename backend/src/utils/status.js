const LOST_STATUS_VALUES = ['Lost', 'Lost Sale', 'Sale Lost'];
const LOST_STATUS_SET = new Set(LOST_STATUS_VALUES.map((s) => s.toLowerCase()));
const CONFIRMED_STATUS_VALUES = ['Order Confirmed', 'Confirmed', 'Won', 'Won - Closed'];
const CONFIRMED_STATUS_SET = new Set(CONFIRMED_STATUS_VALUES.map((s) => s.toLowerCase()));

const isLostStatus = (status) => {
  const s = String(status || '').trim().toLowerCase();
  return LOST_STATUS_SET.has(s);
};

const isConfirmedStatus = (status) => {
  const s = String(status || '').trim().toLowerCase();
  return CONFIRMED_STATUS_SET.has(s);
};

const normalizeStatus = (status) => {
  if (isLostStatus(status)) return 'Lost';
  if (isConfirmedStatus(status)) return 'Order Confirmed';
  return status;
};

// Form-defined custom stages remain available. Only exact aliases imply a sale.
const standardStages = ['New Lead', 'Newly Contacted', 'Quotation Shared', 'Quotation', 'Negotiation', 'Follow-up',
  'Requirement Collected', 'Quotation Provided', 'Negotiation & Follow-up',
  'In Progress', 'Future Requirement', 'Order Confirmed', 'Lost'];

const resolveStage = (value, fields = []) => {
  if (typeof value !== 'string' || !value.trim()) return null;
  const normalized = normalizeStatus(value.trim());
  const options = fields.find((field) => field.name === 'status')?.options || [];
  return [...standardStages, ...options.map((option) => option.value)]
    .find((stage) => typeof stage === 'string' && stage.toLowerCase() === normalized.toLowerCase()) || null;
};

const validOrderAmount = (amount) =>
  (typeof amount === 'number' || (typeof amount === 'string' && /^\d+(?:\.\d+)?$/.test(amount.trim()))) &&
  require('./input').isAmount(amount) && Number(amount) > 0;

// Legacy records may only have a top-level stage. Keep the form's stage when both exist.
// 'archived' is a record lifecycle flag, not a pipeline stage.
const canonicalStage = (nested, top) =>
  normalizeStatus(nested || (top !== 'active' && top !== 'archived' && top) || 'New Lead');

module.exports = {
  resolveStage, validOrderAmount, canonicalStage,
  LOST_STATUS_VALUES,
  CONFIRMED_STATUS_VALUES,
  isLostStatus,
  isConfirmedStatus,
  normalizeStatus,
};
