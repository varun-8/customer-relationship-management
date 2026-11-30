// The desktop app's palette (desktop/src/styles/index.css). Blue carries navigation and main actions; every other colour only communicates meaning
// (status, urgency, contact type) and is used as a small mark or a soft tint, never as a large block.
//   solid: fills with white text   strong: coloured text on light   soft: tinted background   line: tinted border
/** The desktop's navy chrome: sidebar, headline card and form header. */
export const navy = { deep: '#0B1120', base: '#0F172A', lift: '#172554', gradient: ['#0F172A', '#172554'] };

export const accents = {
  teal: { solid: '#2563EB', strong: '#2563EB', soft: '#EFF6FF', line: '#BFDBFE', gradient: ['#1D4ED8', '#2563EB', '#2563EB'] },
  blue: { solid: '#2563EB', strong: '#1D4ED8', soft: '#EFF6FF', line: '#BFDBFE', gradient: ['#1D4ED8', '#3B82F6'] },
  green: { solid: '#047857', strong: '#047857', soft: '#ECFDF5', line: '#A7F3D0', gradient: ['#047857', '#059669'] },
  amber: { solid: '#B45309', strong: '#B45309', soft: '#FFFBEB', line: '#FDE68A', gradient: ['#B45309', '#D97706'] },
  red: { solid: '#DC2626', strong: '#B91C1C', soft: '#FEF2F2', line: '#FECACA', gradient: ['#B91C1C', '#DC2626'] },
  violet: { solid: '#7C3AED', strong: '#6D28D9', soft: '#F5F3FF', line: '#DDD6FE', gradient: ['#6D28D9', '#8B5CF6'] },
  slate: { solid: '#475569', strong: '#334155', soft: '#F1F5F9', line: '#E2E8F0', gradient: ['#334155', '#475569'] },
};

export const CALL_COLOR = accents.blue.solid;
export const WHATSAPP_COLOR = accents.green.solid;

/** Pipeline status -> accent name. Matched by meaning so custom statuses from the desktop form still get a colour. */
export const statusAccentName = (status) => {
  const s = String(status || '').toLowerCase();
  if (!s) return 'slate';
  if (s.includes('lost')) return 'red';
  if (s.includes('confirm') || s.includes('won')) return 'green';
  if (s.includes('negot')) return 'violet';
  if (s.includes('quot')) return 'blue';
  if (s.includes('follow')) return 'amber';
  if (s.includes('future')) return 'slate';
  return 'teal'; // new lead, walk-in, newly contacted…
};

/** Badge colours for a status: always a soft tint, so a list of badges stays calm and readable. */
export const statusBadgeStyle = (status) => {
  const a = accents[statusAccentName(status)];
  return { bg: a.soft, border: a.line, text: a.strong, dot: a.solid, bar: a === accents.slate ? '#CBD5E1' : a.solid, soft: a.soft };
};
