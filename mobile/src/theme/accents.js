// Muted palette. The brand teal carries navigation and main actions; every other colour only communicates meaning
// (status, urgency, contact type) and is used as a small mark or a soft tint, never as a large block.
//   solid: fills with white text   strong: coloured text on light   soft: tinted background   line: tinted border
export const accents = {
  teal: { solid: '#176560', strong: '#176560', soft: '#F1F7F6', line: '#CDE2DF', gradient: ['#114E4A', '#176560', '#1C6E68'] },
  blue: { solid: '#466A9C', strong: '#37567F', soft: '#F2F5F9', line: '#D8E1ED', gradient: ['#37567F', '#5478A8'] },
  green: { solid: '#2F6B4C', strong: '#2F6B4C', soft: '#F2F7F4', line: '#D3E4DA', gradient: ['#2F6B4C', '#3B7A58'] },
  amber: { solid: '#865B18', strong: '#865B18', soft: '#FAF6ED', line: '#EBDDBE', gradient: ['#865B18', '#AE7C2C'] },
  red: { solid: '#B4474A', strong: '#99393C', soft: '#FAF2F2', line: '#ECD6D7', gradient: ['#99393C', '#B4474A'] },
  violet: { solid: '#6F6295', strong: '#594E7C', soft: '#F5F4F8', line: '#E1DEEB', gradient: ['#594E7C', '#7F73A3'] },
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
  return { bg: a.soft, border: a.line, text: a.strong, dot: a.solid, bar: a === accents.slate ? '#B6C0CC' : a.solid, soft: a.soft };
};
