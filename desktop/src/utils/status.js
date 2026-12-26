export const LOST_STATUS_VALUES = ['Lost', 'Lost Sale', 'Sale Lost'];
const LOST_STATUS_SET = new Set(LOST_STATUS_VALUES.map((s) => s.toLowerCase()));
export const CONFIRMED_STATUS_VALUES = ['Order Confirmed', 'Confirmed', 'Won'];
const CONFIRMED_STATUS_SET = new Set(CONFIRMED_STATUS_VALUES.map((s) => s.toLowerCase()));

export const isLostStatus = (status) => {
  const s = String(status || '').trim().toLowerCase();
  return LOST_STATUS_SET.has(s);
};

export const isConfirmedStatus = (status) => {
  const s = String(status || '').trim().toLowerCase();
  return CONFIRMED_STATUS_SET.has(s);
};

export const normalizeStatus = (status) => {
  if (isLostStatus(status)) return 'Lost';
  if (isConfirmedStatus(status)) return 'Order Confirmed';
  return status;
};
