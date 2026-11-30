import React from 'react';
import { View, StyleSheet } from 'react-native';
import { Text } from './Text';
import Ionicons from '@expo/vector-icons/Ionicons';
import { radius, shadow } from './tokens';
import { accents, statusBadgeStyle } from '../theme/accents';

/**
 * Two-column details table: a titled card, a quiet label column and wrapping values.
 * rows: [{ key, label, value: string | string[], emphasis?: boolean, kind?: 'status' | 'money' }]
 * Empty values show a dash.
 */
export const InfoTable = React.memo(function InfoTable({ title, icon, accent: accentName = 'teal', rows, style }) {
  if (!rows || rows.length === 0) return null;
  const accent = accents[accentName] || accents.teal;
  return (
    <View style={[styles.card, shadow.sm, style]}>
      <View style={styles.head}>
        <View style={[styles.headIcon, { backgroundColor: accent.soft }]}>
          <Ionicons name={icon} size={15} color={accent.strong} />
        </View>
        <Text style={styles.headTitle}>{title}</Text>
      </View>

      {rows.map((row, index) => {
        const isList = Array.isArray(row.value);
        const isEmpty = isList ? row.value.length === 0 : !row.value;
        const badge = row.kind === 'status' && !isEmpty ? statusBadgeStyle(row.value) : null;
        return (
          <View key={row.key} style={styles.row}>
            <View style={styles.labelCell}>
              <Text style={styles.label}>{row.label}</Text>
            </View>
            <View style={styles.valueCell}>
              {isEmpty ? (
                <Text style={styles.empty}>—</Text>
              ) : isList ? (
                <View style={styles.chips}>
                  {row.value.map((item, i) => (
                    <View key={`${item}-${i}`} style={styles.chip}>
                      <Text style={styles.chipText}>{item}</Text>
                    </View>
                  ))}
                </View>
              ) : badge ? (
                <View style={[styles.badge, { backgroundColor: badge.bg, borderColor: badge.border }]}>
                  <View style={[styles.badgeDot, { backgroundColor: badge.dot }]} />
                  <Text style={[styles.badgeText, { color: badge.text }]}>{row.value}</Text>
                </View>
              ) : (
                <Text style={[styles.value, row.emphasis && styles.valueStrong, row.kind === 'money' && styles.money]} selectable>
                  {row.value}
                </Text>
              )}
            </View>
          </View>
        );
      })}
    </View>
  );
});

const styles = StyleSheet.create({
  card: { backgroundColor: '#FFFFFF', borderRadius: radius.lg, borderWidth: 1, borderColor: '#E2E8F0', overflow: 'hidden', marginBottom: 12 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 9, paddingHorizontal: 12, paddingVertical: 11 },
  headIcon: { width: 28, height: 28, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  headTitle: { flex: 1, fontSize: 14, fontWeight: '700', color: '#0F172A', letterSpacing: -0.2 },
  row: { flexDirection: 'row', borderTopWidth: 1, borderTopColor: '#F1F5F9' },
  labelCell: { width: '40%', paddingVertical: 10, paddingHorizontal: 12, justifyContent: 'center', backgroundColor: '#F8FAFC' },
  label: { fontSize: 11.5, fontWeight: '600', color: '#64748B', lineHeight: 15 },
  valueCell: { flex: 1, paddingVertical: 10, paddingHorizontal: 12, justifyContent: 'center' },
  value: { fontSize: 13, fontWeight: '600', color: '#0F172A', lineHeight: 18 },
  valueStrong: { fontWeight: '700' },
  money: { fontSize: 14, fontWeight: '700', color: '#0F172A', fontVariant: ['tabular-nums'] },
  empty: { fontSize: 13, color: '#94A3B8' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 5 },
  chip: { borderWidth: 1, borderColor: '#E2E8F0', backgroundColor: '#F8FAFC', borderRadius: radius.pill, paddingHorizontal: 9, paddingVertical: 3 },
  chipText: { fontSize: 11.5, fontWeight: '600', color: '#334155' },
  badge: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 5, borderWidth: 1, borderRadius: radius.pill, paddingHorizontal: 9, paddingVertical: 3 },
  badgeDot: { width: 6, height: 6, borderRadius: 3 },
  badgeText: { fontSize: 12, fontWeight: '700' },
});
