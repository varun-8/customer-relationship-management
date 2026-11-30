import React from 'react';
import { Pressable, ActivityIndicator, View, StyleSheet } from 'react-native';
import { Text } from './Text';
import Ionicons from '@expo/vector-icons/Ionicons';
import { radius, shadow, tone as tones } from './tokens';

const SIZES = {
  sm: { height: 38, px: 14, font: 12.5, icon: 15 },
  md: { height: 48, px: 18, font: 14, icon: 17 },
  lg: { height: 54, px: 22, font: 15, icon: 19 },
};

/**
 * One button for the whole app.
 * variant: solid | soft | outline | ghost
 * tone:    primary | success | danger | warning | info | neutral
 */
export const Button = React.memo(function Button({
  title,
  onPress,
  variant = 'solid',
  tone = 'primary',
  size = 'md',
  icon,
  iconRight,
  loading = false,
  disabled = false,
  fullWidth = false,
  style,
  textStyle,
  accessibilityLabel,
}) {
  const t = tones[tone] || tones.primary;
  const s = SIZES[size] || SIZES.md;
  const inactive = disabled || loading;

  let bg = t.bg;
  let fg = t.fg;
  let border = t.border;
  if (variant === 'soft') {
    bg = t.soft;
    fg = t.softFg;
    border = 'transparent';
  }
  if (variant === 'outline') {
    bg = '#FFFFFF';
    fg = tone === 'neutral' ? '#334155' : t.bg;
    border = '#E2E8F0';
  }
  if (variant === 'ghost') {
    bg = 'transparent';
    fg = t.softFg;
    border = 'transparent';
  }

  return (
    <Pressable
      onPress={inactive ? undefined : onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel || title}
      accessibilityState={{ disabled: inactive, busy: loading }}
      hitSlop={6}
      style={({ pressed }) => [
        styles.base,
        { height: s.height, paddingHorizontal: s.px, backgroundColor: bg, borderColor: border },
        variant === 'solid' && !inactive && shadow.sm,
        fullWidth && { alignSelf: 'stretch' },
        pressed && !inactive && { opacity: 0.88, transform: [{ scale: 0.985 }] },
        inactive && { opacity: 0.55 },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={fg} />
      ) : (
        <View style={styles.row}>
          {icon ? <Ionicons name={icon} size={s.icon} color={fg} style={{ marginRight: title ? 7 : 0 }} /> : null}
          {title ? (
            <Text style={[styles.text, { color: fg, fontSize: s.font }, textStyle]} numberOfLines={1}>
              {title}
            </Text>
          ) : null}
          {iconRight ? <Ionicons name={iconRight} size={s.icon} color={fg} style={{ marginLeft: 7 }} /> : null}
        </View>
      )}
    </Pressable>
  );
});

const styles = StyleSheet.create({
  base: {
    borderRadius: radius.lg,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  text: { fontWeight: '700', letterSpacing: -0.1 },
});
