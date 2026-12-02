import { statusBadgeStyle } from '../theme/accents';
import { View } from 'react-native';
import { Text } from '../ui/Text';
import { toLocalDateStr } from './date';
import { isSameStaff, formatFieldValue } from './records';
import { SECTION_LOOK } from '../components/form/formSections';
import { SECTIONS } from '../constants/leadSections';

export const formatShortDate = (dateStr) => {
  if (!dateStr) return '';
  try {
    const parts = String(dateStr).split('T')[0].split('-');
    if (parts.length === 3) {
      const monthIndex = parseInt(parts[1], 10) - 1;
      const day = parseInt(parts[2], 10);
      const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      if (months[monthIndex]) {
        return `${day} ${months[monthIndex]}`;
      }
    }
    return dateStr;
  } catch (e) {
    return dateStr;
  }
};

export const formatStatusLabel = (status) => {
  if (!status) return 'Follow-up';
  if (status === 'Future Requirement') return 'Future Req.';
  return status;
};

export const getStatusBadgeStyle = statusBadgeStyle;

export const getRequirementChipStyle = (val) => {
  const v = (val || '').toLowerCase();
  if (v.includes('tile')) return { bg: '#EFF6FF', border: '#BFDBFE', text: '#2563EB', dot: '#2563EB' };
  if (v.includes('sanitary') || v.includes('bath') || v.includes('toilet') || v.includes('basin')) return { bg: '#EFF6FF', border: '#BFDBFE', text: '#2563EB', dot: '#2563EB' };
  if (v.includes('cp') || v.includes('tap') || v.includes('faucet') || v.includes('shower')) return { bg: '#EFF6FF', border: '#BFDBFE', text: '#2563EB', dot: '#2563EB' };
  if (v.includes('adhesive') || v.includes('grout')) return { bg: '#F1F5F9', border: '#CBD5E1', text: '#475569', dot: '#475569' };
  return { bg: '#FFFBEB', border: '#FDE68A', text: '#B45309', dot: '#B45309' };
};

export const renderRequirementPills = (req) => {
  if (!req) return null;
  const arr = Array.isArray(req)
    ? req
    : String(req).split(',').map((s) => s.trim()).filter(Boolean);

  if (arr.length === 0) return null;

  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 }}>
      {arr.map((item, idx) => {
        const style = getRequirementChipStyle(item);
        return (
          <View
            key={idx}
            style={{
              backgroundColor: style.bg,
              borderColor: style.border,
              borderWidth: 1,
              paddingHorizontal: 10,
              paddingVertical: 4.5,
              borderRadius: 8,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 5,
            }}
          >
            <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: style.dot }} />
            <Text style={{ fontSize: 12, fontWeight: '700', color: style.text }}>
              {item}
            </Text>
          </View>
        );
      })}
    </View>
  );
};

// Starting values for a new lead: the published form's defaults (the same ones the desktop form applies)
export const buildNewLeadDefaults = (schema, profile) => {
  const values = {};
  (schema?.fields || [])
    .filter((f) => f.active !== false)
    .forEach((f) => {
      if (f.defaultValue !== null && f.defaultValue !== undefined && f.defaultValue !== '') values[f.name] = f.defaultValue;
    });
  values.entryDate = values.entryDate || toLocalDateStr();
  values.status = values.status || 'New Lead';
  values.customerType = values.customerType || 'Building Owner';
  values.requirement = values.requirement || ['Tiles'];
  if (profile?.role === 'employee') {
    const options = schema?.fields?.find((f) => f.name === 'salesperson')?.options || [];
    const own = options.find((o) => isSameStaff(o?.value ?? o, profile.name));
    values.salesperson = own ? own.value ?? own : profile.name;
  }
  return values;
};

export const DETAIL_TABLE_LOOK = Object.fromEntries(
  Object.entries(SECTION_LOOK).map(([id, look]) => [id, { icon: `${look.icon}-outline`, accent: look.accent }])
);

export const EMPHASISED = ['phone', 'salesperson', 'status', 'quotationValue', 'orderValue', 'nextFollowUp'];

// Rows come from the PUBLISHED form, so labels, order, custom and removed fields always match the desktop
export const buildDetailRows = (section, fields, data) => {
  const mapped = SECTIONS.flatMap((s) => s.fieldNames);
  return fields
    .filter((f) => section.fieldNames.includes(f.name) || (section.id === 'followup' && !mapped.includes(f.name)))
    .filter((f) => f.name !== 'customerId' && f.name !== 'customerName')
    .filter((f) => f.name !== 'orderValue' || data.status === 'Order Confirmed')
    .map((f) => ({
      key: f.id || f.name,
      label: f.label || f.name,
      value: formatFieldValue(f, f.name === 'phone' ? data.mobilePhone || data.phone : data[f.name]),
      emphasis: EMPHASISED.includes(f.name),
      kind: f.name === 'status' ? 'status' : f.type === 'currency' ? 'money' : undefined,
    }));
};
