import React from 'react';
import { View, Pressable, StyleSheet, useWindowDimensions } from 'react-native';
import { Text } from '../../ui/Text';
import Ionicons from '@expo/vector-icons/Ionicons';
import { getRecordData, getDealValue, formatCompactINR, formatDay } from '../../utils/records';
import { toLocalDateStr } from '../../utils/date';
import { accents } from '../../theme/accents';

// Column widths are flex ratios so the table fits a 360dp phone without sideways scrolling.
const COL = { customer: 1.75, status: 1.3, value: 0.95 };

export const SORT_DEFAULT = { key: null, dir: 'asc' };

const sorters = {
  customer: (a, b) => String(getRecordData(a).customerName || '').localeCompare(String(getRecordData(b).customerName || '')),
  status: (a, b) => String(getRecordData(a).status || '').localeCompare(String(getRecordData(b).status || '')),
  value: (a, b) => getDealValue(getRecordData(a)) - getDealValue(getRecordData(b)),
};

/** Returns a sorted copy; with no sort key the server order (newest first) is kept. */
export const sortLeads = (leads, sort) => {
  if (!sort?.key || !sorters[sort.key]) return leads;
  const sign = sort.dir === 'desc' ? -1 : 1;
  return [...leads].sort((a, b) => sign * sorters[sort.key](a, b));
};

/** Tap cycles: first direction -> reverse -> original order. Money starts high-to-low. */
export const nextSort = (current, key) => {
  const first = key === 'value' ? 'desc' : 'asc';
  if (current.key !== key) return { key, dir: first };
  if (current.dir === first) return { key, dir: first === 'asc' ? 'desc' : 'asc' };
  return SORT_DEFAULT;
};

const HeaderCell = ({ id, label, flex, align, sort, onSort }) => {
  const active = sort.key === id;
  return (
    <Pressable
      onPress={() => onSort(id)}
      style={[styles.headCell, { flex }, align === 'right' && { justifyContent: 'flex-end' }]}
      accessibilityRole="button"
      accessibilityLabel={`Sort by ${label}`}
      hitSlop={6}
    >
      <View style={[styles.headPill, active && styles.headPillActive]}>
        <Text style={[styles.headText, active && styles.headTextActive]} numberOfLines={1}>
          {label}
        </Text>
        <Ionicons
          name={active ? (sort.dir === 'asc' ? 'arrow-up' : 'arrow-down') : 'swap-vertical'}
          size={11}
          color={active ? accents.teal.strong : '#94A3B8'}
        />
      </View>
    </Pressable>
  );
};

export const LeadTableHeader = React.memo(function LeadTableHeader({ sort, onSort }) {
  return (
    <View style={styles.header}>
      <HeaderCell id="customer" label="CUSTOMER" flex={COL.customer} sort={sort} onSort={onSort} />
      <HeaderCell id="status" label="STATUS" flex={COL.status} sort={sort} onSort={onSort} />
      <HeaderCell id="value" label="VALUE" flex={COL.value} align="right" sort={sort} onSort={onSort} />
    </View>
  );
});

export const LeadTableRow = React.memo(function LeadTableRow({ item, index, onSelect, getStatusStyle, formatStatus }) {
  const narrow = useWindowDimensions().width < 340;
  const data = getRecordData(item);
  const statusStyle = getStatusStyle(data.status);
  const statusLabel = formatStatus(data.status);
  const value = getDealValue(data);
  const followUp = data.nextFollowUp;
  const closed = /confirmed|won|lost/i.test(data.status || '');
  const today = toLocalDateStr();
  // follow-up date badge: red = overdue, amber = today, quiet = later
  const due = closed || !followUp ? null : followUp < today ? accents.red : followUp === today ? accents.amber : null;

  return (
    <Pressable
      onPress={() => onSelect(item)}
      android_ripple={{ color: accents.teal.line }}
      style={({ pressed }) => [styles.row, index % 2 === 1 && styles.rowAlt, pressed && styles.rowPressed]}
      accessibilityRole="button"
      accessibilityLabel={`${data.customerName || 'Customer'}, ${statusLabel}`}
    >
      {/* status colour strip */}
      <View style={[styles.strip, { backgroundColor: statusStyle.bar }]} />
      <View style={{ flex: COL.customer, paddingRight: 6 }}>
        <Text style={styles.name} numberOfLines={2}>
          {data.customerName || 'Unnamed Customer'}
        </Text>
        <Text style={styles.sub} numberOfLines={1}>
          {data.phone || item.customerId}
          {data.location ? ` · ${data.location}` : ''}
        </Text>
      </View>
      <View style={{ flex: COL.status, paddingRight: 6 }}>
        <View style={[styles.pill, { backgroundColor: statusStyle.bg, borderColor: statusStyle.border }]}>
          <Text style={[styles.pillText, narrow && styles.pillTextNarrow, { color: statusStyle.text }]} numberOfLines={2}>
            {statusLabel}
          </Text>
        </View>
      </View>
      <View style={{ flex: COL.value, alignItems: 'flex-end' }}>
        <Text style={[styles.value, !(value > 0) && styles.valueEmpty]} numberOfLines={1}>
          {value > 0 ? formatCompactINR(value) : '—'}
        </Text>
        <View style={[styles.due, due && { backgroundColor: due.soft, borderColor: due.line }]}>
          <Text style={[styles.dueText, { color: due ? due.strong : '#64748B' }]} numberOfLines={1}>
            {closed ? 'Closed' : followUp ? formatDay(followUp) : 'No date'}
          </Text>
        </View>
      </View>
    </Pressable>
  );
});

export const leadTableStyles = StyleSheet.create({
  // wraps header + FlatList so they read as one table card
  frame: { flex: 1, backgroundColor: '#FFFFFF', borderTopLeftRadius: 16, borderTopRightRadius: 16, overflow: 'hidden', borderWidth: 1, borderBottomWidth: 0, borderColor: '#E2E8F0' },
});

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#F8FAFC', borderBottomWidth: 1, borderBottomColor: '#E2E8F0', paddingLeft: 10, paddingRight: 6, paddingVertical: 7 },
  headCell: { flexDirection: 'row', alignItems: 'center' },
  headPill: { flexDirection: 'row', alignItems: 'center', gap: 3, paddingHorizontal: 4, paddingVertical: 4, borderRadius: 7 },
  headPillActive: { backgroundColor: accents.teal.soft },
  headText: { fontSize: 11, fontWeight: '700', color: '#475569', letterSpacing: 0.5 },
  headTextActive: { color: accents.teal.strong },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 60, paddingVertical: 9, paddingLeft: 14, paddingRight: 10, borderBottomWidth: 1, borderBottomColor: '#F1F5F9', backgroundColor: '#FFFFFF' },
  rowAlt: { backgroundColor: '#F8FAFC' },
  rowPressed: { backgroundColor: accents.teal.soft },
  strip: { position: 'absolute', left: 0, top: 8, bottom: 8, width: 3, borderTopRightRadius: 3, borderBottomRightRadius: 3 },
  name: { fontSize: 13, fontWeight: '700', color: '#0F172A', letterSpacing: -0.2 },
  sub: { fontSize: 11, fontWeight: '500', color: '#64748B', marginTop: 2 },
  pill: { alignSelf: 'flex-start', borderWidth: 1, borderRadius: 8, paddingHorizontal: 7, paddingVertical: 3, maxWidth: '100%' },
  pillTextNarrow: { fontSize: 9.5, letterSpacing: -0.2 },
  pillText: { fontSize: 10.5, fontWeight: '700', lineHeight: 12 },
  value: { fontSize: 13, fontWeight: '700', color: '#0F172A', fontVariant: ['tabular-nums'] },
  valueEmpty: { color: '#94A3B8' },
  due: { marginTop: 3, paddingHorizontal: 5, paddingVertical: 1, borderRadius: 6, borderWidth: 1, borderColor: 'transparent' },
  dueText: { fontSize: 11, fontWeight: '700' },
});
