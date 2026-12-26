export const OUTCOMES = [
  'Spoke with Customer / Positive Interest',
  'Customer Visiting Showroom Today / Soon',
  'Sent Revised Quotation / Discount Provided',
  'No Answer / Customer Busy / Callback Requested',
  'Negotiating Final Price / Competitor Comparison',
  'Site Measurement Scheduled',
  'Order Confirmed / Ready for Billing',
  'Deal Lost / Postponed',
];

export const QUICK_SNIPPETS = [
  'Client visited showroom & selected tiles',
  'Shared revised quote via WhatsApp',
  'Negotiating 5-10% discount on quotation',
  'Site plastering in progress, call next week',
  'Callback requested in evening',
  'Scheduled site measurement with engineer',
];

export const STAGES = [
  'Foundation',
  'Brickwork',
  'Plastering',
  'Painting',
  'Building Completion',
  'Renovation',
];

export const REQUIREMENTS_LIST = [
  'Tiles',
  'Sanitary',
  'Adhesive / Epoxy',
  'CP Fittings',
  'Bath Fittings',
  'Kitchen Sinks',
];

/**
 * Parses chronological notes text in `[YYYY-MM-DD] Outcome: message` format.
 */
export const parseRemarksLines = (raw = '') => {
  if (!raw || !String(raw).trim()) return [];
  return String(raw)
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .map((line) => {
      const dateMatch = line.match(/^\[(.*?)\]\s*(.*)$/);
      if (dateMatch) {
        const date = dateMatch[1];
        const rest = dateMatch[2];
        const outcomeMatch = rest.match(/^(.*?):\s*(.*)$/);
        if (outcomeMatch) {
          return { date, outcome: outcomeMatch[1], text: outcomeMatch[2] };
        }
        return { date, outcome: null, text: rest };
      }
      return { date: null, outcome: null, text: line };
    });
};

export const parseNotesHistory = (followUp) => {
  if (!followUp) return [];
  const rawNotes = followUp.notes || followUp.data?.notes || '';
  const rawDiscussion = followUp.discussionNotes || followUp.data?.discussionNotes || '';
  const rawRemarks = followUp.conversationRemarks || followUp.data?.conversationRemarks || '';
  const lastReason = followUp.lastReason || followUp.data?.lastReason || '';

  const combined = [rawNotes, rawRemarks, rawDiscussion].filter(Boolean).join('\n');
  const lines = combined
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  if (lastReason && lastReason.trim() && !lines.includes(lastReason.trim())) {
    lines.push(lastReason.trim());
  }

  const uniqueLines = [];
  const seen = new Set();
  for (const line of lines) {
    if (!seen.has(line)) {
      seen.add(line);
      uniqueLines.push(line);
    }
  }

  return parseRemarksLines(uniqueLines.join('\n'))
    .map((entry, idx) => ({ id: `note-${idx}`, ...entry }))
    .reverse();
};

export const parseRecordRemarks = (record) => {
  if (!record) return [];
  const raw = record.notes || record.lastReason || record.discussionNotes || record.conversationRemarks || '';
  return parseRemarksLines(raw);
};
