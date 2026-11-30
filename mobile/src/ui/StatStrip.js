import React from 'react';
import { View, StyleSheet } from 'react-native';
import { Text } from './Text';
import Ionicons from '@expo/vector-icons/Ionicons';
import { accents } from '../theme/accents';
import { FadeSlideIn, PressableScale } from './motion';

/**
 * A row of equal, colour-coded stat tiles, used by Leads, Follow-ups and Shift KPI.
 * Equal columns mean it fits any phone width without cutting labels off.
 * items: [{ key, label, value, sub?, color?: accent name, icon?, selected?, onPress? }]
 */
export const StatStrip = React.memo(function StatStrip({ items, style }) {
  const dense = items.length > 3;
  return (
    <View style={[styles.row, dense && styles.rowDense, style]}>
      {items.map((item, index) => {
        const accent = accents[item.color] || accents.teal;
        const on = Boolean(item.selected);
        // the number itself is coloured only when it needs attention (overdue, due today) or is the chosen tab
        const needsAttention = (item.color === 'red' || item.color === 'amber') && String(item.value) !== '0';
        const valueColor = on || needsAttention ? accent.strong : '#0F172A';
        const body = (
          <>
            <View style={styles.head}>
              {item.icon && !dense ? (
                <View style={[styles.iconChip, { backgroundColor: accent.soft }]}>
                  <Ionicons name={item.icon} size={12} color={accent.strong} />
                </View>
              ) : null}
              <Text style={[styles.label, dense && styles.labelDense, on && { color: accent.strong, fontWeight: '700' }]} numberOfLines={1}>
                {item.label}
              </Text>
            </View>
            <Text
              style={[styles.value, dense && styles.valueDense, { color: valueColor }]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.65}
            >
              {item.value}
            </Text>
            {item.sub ? (
              <Text style={styles.sub} numberOfLines={1}>
                {item.sub}
              </Text>
            ) : null}
            {dense ? <View style={[styles.topMark, { backgroundColor: accent.solid }]} /> : null}
            {on ? <View style={[styles.indicator, { backgroundColor: accent.solid }]} /> : null}
          </>
        );
        const tile = [
          styles.tile,
          dense && styles.tileDense,
          on && { backgroundColor: accent.soft, borderColor: accent.solid },
        ];
        return (
          <FadeSlideIn key={item.key || item.label} delay={index * 45} style={styles.slot}>
            {item.onPress ? (
              <PressableScale
                onPress={item.onPress}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                accessibilityLabel={`${item.label}: ${item.value}`}
                style={tile}
              >
                {body}
              </PressableScale>
            ) : (
              <View style={tile}>{body}</View>
            )}
          </FadeSlideIn>
        );
      })}
    </View>
  );
});

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 8 },
  rowDense: { gap: 6 },
  slot: { flex: 1, minWidth: 0 },
  tile: { flexGrow: 1, borderRadius: 14, borderWidth: 1, borderColor: '#E2E8F0', backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center', paddingVertical: 10, paddingHorizontal: 4, minHeight: 80, overflow: 'hidden', shadowColor: '#0F172A', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.04, shadowRadius: 3, elevation: 1 },
  tileDense: { paddingHorizontal: 2, minHeight: 68 },
  topMark: { position: 'absolute', top: 0, alignSelf: 'center', width: 18, height: 3, borderBottomLeftRadius: 3, borderBottomRightRadius: 3 },
  labelDense: { fontSize: 11 },
  indicator: { position: 'absolute', left: 14, right: 14, bottom: 0, height: 3, borderTopLeftRadius: 3, borderTopRightRadius: 3 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, maxWidth: '100%' },
  iconChip: { width: 20, height: 20, borderRadius: 7, alignItems: 'center', justifyContent: 'center' },
  label: { fontSize: 11.5, fontWeight: '600', color: '#475569', flexShrink: 1 },
  value: { fontSize: 22, fontWeight: '700', letterSpacing: -0.4, marginTop: 4, fontVariant: ['tabular-nums'] },
  valueDense: { fontSize: 20 },
  sub: { fontSize: 11, fontWeight: '500', color: '#64748B', marginTop: 1 },
});
