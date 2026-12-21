const LOST_STATUS_VALUES = ['Lost', 'Lost Sale', 'Sale Lost'];
const LOST_STATUS_SET = new Set(LOST_STATUS_VALUES.map((s) => s.toLowerCase()));

const isLostStatus = (status) => {
  const s = String(status || '').trim().toLowerCase();
  return LOST_STATUS_SET.has(s);
};

const normalizeStatus = (status) => (isLostStatus(status) ? 'Lost' : status);

module.exports = {
  LOST_STATUS_VALUES,
  isLostStatus,
  normalizeStatus,
};
