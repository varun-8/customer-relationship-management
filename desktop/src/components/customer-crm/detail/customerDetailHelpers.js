import { isConfirmedStatus, isLostStatus } from '../../../utils/status';

export const STANDARD_FIELD_KEYS = [
  'customerId', 'entryDate', 'date', 'customerName', 'name', 'phone', 'mobileNumber', 'mobilePhone',
  'location', 'city', 'leadSource', 'referrer', 'salesperson', 'customerType',
  'houseStage', 'requirement', 'approxQuantity', 'tileBudget', 'adhesiveRequirement',
  'quotationValue', 'quotationDate', 'status', 'orderValue', 'crossSell',
  'nextFollowUp', 'lastFollowUp', 'followUpCount', 'lastReason', 'notes',
];

export const getStatusStyle = (status) => {
  if (isConfirmedStatus(status)) {
    return { bg: '#ECFDF5', text: '#059669', border: '#A7F3D0', label: 'Order Confirmed', dot: '#10B981' };
  }
  if (isLostStatus(status)) {
    return { bg: '#FEF2F2', text: '#DC2626', border: '#FECDD3', label: 'Lost Opportunity', dot: '#EF4444' };
  }
  return { bg: '#F8FAFC', text: '#1E293B', border: '#E2E8F0', label: status || 'Active Follow-up', dot: '#475569' };
};

export const formatCurrency = (val) => {
  if (val === undefined || val === null || val === '') return '—';
  const num = Number(val);
  if (Number.isNaN(num) || num === 0) return '₹ 0';
  return `₹ ${num.toLocaleString('en-IN')}`;
};

export const parseActivityTimeline = (notesStr = '') => {
  if (!notesStr) return [];
  const entries = [];
  String(notesStr).split('\n').forEach((line) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    const match = trimmed.match(/^\[([\d-]+)\]\s*(.*?):\s*(.*)$/);
    if (match) {
      entries.push({ date: match[1], outcome: match[2], text: match[3] });
    } else {
      entries.push({ date: '', outcome: 'Discussion Remark', text: trimmed });
    }
  });
  return entries.reverse();
};
