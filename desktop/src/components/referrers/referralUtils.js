// Small helpers shared by the Referrers screens.

export const rupees = (n) => `₹${Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

export const shortDate = (value) => {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
};

export const COMMISSION_STATUS = {
  pending: { label: 'Waiting for approval', tone: 'amber' },
  approved: { label: 'Approved', tone: 'green' },
  cancelled: { label: 'Cancelled', tone: 'slate' },
};

export const PAYMENT_MODES = [
  { value: 'cash', label: 'Cash' },
  { value: 'upi', label: 'UPI' },
  { value: 'bank', label: 'Bank transfer' },
  { value: 'cheque', label: 'Cheque' },
  { value: 'other', label: 'Other' },
];

/** "2% of the order", "₹500 per order", "Value bands (3)" — what a rate means in plain words. */
export const describeRule = (rule) => {
  if (!rule) return 'Not set';
  const cap = rule.cap ? `, up to ${rupees(rule.cap)}` : '';
  if (rule.mode === 'percent') return `${rule.rate}% of the order${cap}`;
  if (rule.mode === 'flat') return `${rupees(rule.rate)} per order${cap}`;
  if (rule.mode === 'slab') return `By order value (${(rule.slabs || []).length} bands)${cap}`;
  return 'Standard rate for their type';
};

export const emptyRule = (mode = 'percent') => ({ mode, rate: 0, slabs: [{ from: 0, mode: 'percent', rate: 1 }], cap: '' });

/** Turns what the editor holds into what the server expects. */
export const ruleToPayload = (rule) => {
  const cap = rule.cap === '' || rule.cap === null || rule.cap === undefined ? null : Number(rule.cap);
  if (rule.mode === 'slab') {
    return { mode: 'slab', cap, slabs: (rule.slabs || []).map((s) => ({ from: Number(s.from) || 0, mode: s.mode, rate: Number(s.rate) || 0 })) };
  }
  return { mode: rule.mode, rate: Number(rule.rate) || 0, cap };
};

/** What the editor needs from a rule that came from the server. */
export const ruleFromServer = (rule) => ({
  mode: rule?.mode || 'percent',
  rate: rule?.rate ?? 0,
  slabs: rule?.slabs?.length ? rule.slabs.map((s) => ({ from: s.from, mode: s.mode, rate: s.rate })) : [{ from: 0, mode: 'percent', rate: 1 }],
  cap: rule?.cap ?? '',
});

export const cleanPhone = (phone) => String(phone || '').replace(/\D/g, '').slice(-10);

export const whatsappLink = (phone, text) => `https://wa.me/91${cleanPhone(phone)}${text ? `?text=${encodeURIComponent(text)}` : ''}`;
