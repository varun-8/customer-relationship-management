export const LOST_STATUS_VALUES = ['Lost', 'Lost Sale', 'Sale Lost'];
const LOST_STATUS_SET = new Set(LOST_STATUS_VALUES.map((s) => s.toLowerCase()));

export const isLostStatus = (status) => {
  const s = String(status || '').trim().toLowerCase();
  return LOST_STATUS_SET.has(s);
};

export const normalizeStatus = (status) => (isLostStatus(status) ? 'Lost' : status);
