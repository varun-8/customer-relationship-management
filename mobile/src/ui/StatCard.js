import React from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { radius, shadow } from './tokens';

const TONES = {
  teal: { fg: '#0F766E', soft: '#ECFEF8', ring: '#99F6E4' },
  blue: { fg: '#2563EB', soft: '#EFF6FF', ring: '#BFDBFE' },
  red: { fg: '#DC2626', soft: '#FEF2F2', ring: '#FECACA' },
  green: { fg: '#16A34A', soft: '#F0FDF4', ring: '#BBF7D0' },
  amber: { fg: '#B45309', soft: '#FFFBEB', ring: '#FDE68A' },
  purple: { fg: '#7C3AED', soft: '#F5F3FF', ring: '#DDD6FE' },
  slate: { fg: '#334155', soft: '#F1F5F9', ring: '#CBD5E1' },
};

/**
 * One stat card for every screen (leads, follow-ups, KPI).
 *  layout="stack": icon chip on top, big value, label, optional sub-chip  (3-up rows)
 *  layout="row":   icon + label/sub on the left, value on the right       (2-up grids, tappable filters)
 */
export const StatCard = React.memo(function StatCard({
  icon,
  glyph,
  label,
  value,
  sub,
  tone = 'teal',
  layout = 'stack',
  selected = false,
  onPress,
  style,
}) {
  const t = TONES[tone] || TONES.teal;
  const Wrapper = onPress ? Pressable : View;
  // View takes a plain style; Pressable takes a (state) => style function
  const resolve = (base, pressedStyle) =>
    onPress ? ({ pressed }) => [base, pressed && pressedStyle] : base;
  const wrapperProps = onPress
    ? { onPress, accessibilityRole: 'button', accessibilityLabel: `${label}: ${value}`, accessibilityState: { selected } }
    : {};

  const iconNode = (
    <View style={[styles.iconChip, { backgroundColor: selected ? '#FFFFFF' : t.soft }]}>
      {glyph ? (
        <Text style={[styles.glyph, { color: t.fg }]}>{glyph}</Text>
      ) : (
        <Ionicons name={icon} size={16} color={t.fg} />
      )}
    </View>
  );

  if (layout === 'row') {
    return (
      <Wrapper
        {...wrapperProps}
        style={resolve([
          styles.card,
          shadow.sm,
          styles.rowCard,
          selected && { backgroundColor: t.soft, borderColor: t.fg },
          style,
        ], { opacity: 0.9, transform: [{ scale: 0.99 }] })}
      >
        {iconNode}
        <View style={styles.rowText}>
          <Text style={[styles.rowLabel, selected && { color: t.fg }]} numberOfLines={1}>
            {label}
          </Text>
          {sub ? (
            <Text style={styles.rowSub} numberOfLines={1}>
              {sub}
            </Text>
          ) : null}
        </View>
        <View style={[styles.rowValueWrap, { backgroundColor: selected ? '#FFFFFF' : '#F1F5F9' }]}>
          <Text style={[styles.rowValue, { color: selected ? t.fg : '#0F172A' }]} numberOfLines={1}>
            {value}
          </Text>
        </View>
      </Wrapper>
    );
  }

  return (
    <Wrapper
      {...wrapperProps}
      style={resolve([
        styles.card,
        shadow.md,
        styles.stackCard,
        selected && { borderColor: t.fg },
        style,
      ], { opacity: 0.92, transform: [{ scale: 0.99 }] })}
    >
      <View style={[styles.accent, { backgroundColor: t.fg }]} />
      <View style={styles.stackTop}>
        {iconNode}
        <Text style={styles.stackLabel} numberOfLines={1}>
          {label}
        </Text>
      </View>
      <Text
        style={[styles.stackValue, { color: '#0F172A' }]}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.65}
      >
        {value}
      </Text>
      {sub ? (
        <View style={[styles.subChip, { backgroundColor: t.soft }]}>
          <Text style={[styles.subText, { color: t.fg }]} numberOfLines={1}>
            {sub}
          </Text>
        </View>
      ) : null}
    </Wrapper>
  );
});

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: '#EAF0F7',
    overflow: 'hidden',
  },
  iconChip: { width: 32, height: 32, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  glyph: { fontSize: 15, fontWeight: '900' },

  // stack
  stackCard: { flex: 1, paddingVertical: 12, paddingHorizontal: 11, minHeight: 112, justifyContent: 'space-between' },
  accent: { position: 'absolute', left: 0, right: 0, top: 0, height: 3 },
  stackTop: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  stackLabel: { flex: 1, fontSize: 10, fontWeight: '800', color: '#64748B', letterSpacing: 0.6, textTransform: 'uppercase' },
  stackValue: { fontSize: 23, fontWeight: '900', letterSpacing: -0.7, marginTop: 8, fontVariant: ['tabular-nums'] },
  subChip: { alignSelf: 'flex-start', marginTop: 8, paddingHorizontal: 8, paddingVertical: 3, borderRadius: radius.pill },
  subText: { fontSize: 10.5, fontWeight: '800' },

  // row
  rowCard: { flex: 1, flexDirection: 'row', alignItems: 'center', paddingVertical: 10, paddingHorizontal: 11, minHeight: 62, gap: 9 },
  rowText: { flex: 1, minWidth: 0 },
  rowLabel: { fontSize: 12.5, fontWeight: '800', color: '#1E293B', letterSpacing: -0.2 },
  rowSub: { fontSize: 10.5, fontWeight: '600', color: '#64748B', marginTop: 2 },
  rowValueWrap: { minWidth: 38, height: 34, paddingHorizontal: 8, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  rowValue: { fontSize: 16, fontWeight: '900', fontVariant: ['tabular-nums'] },
});
