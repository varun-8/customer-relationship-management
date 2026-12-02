import React from 'react';
import { ActivityIndicator, View, StyleSheet } from 'react-native';
import { Text } from './Text';
import Ionicons from '@expo/vector-icons/Ionicons';
import { radius, shadow, tone as tones } from './tokens';
import { PressableScale } from './motion';

const SIZES = {
  sm: { height: 38, px: 13, font: 12.5, icon: 16, gap: 6, corner: radius.btnSm },
  md: { height: 48, px: 12, font: 14, icon: 18, gap: 8, corner: radius.btn },
  lg: { height: 52, px: 20, font: 15, icon: 19, gap: 8, corner: radius.btn },
};

/**
 * One button for the whole app.
 * variant: solid (the main action) | soft (tinted) | outline (secondary) | ghost (text only)
 * tone:    primary | success | danger | warning | info | neutral | call | whatsapp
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
    border = t.line;
  }
  if (variant === 'outline') {
    bg = '#FFFFFF';
    fg = tone === 'neutral' ? '#334155' : t.softFg;
    border = tone === 'neutral' ? '#CBD5E1' : t.line;
  }
  if (variant === 'ghost') {
    bg = 'transparent';
    fg = t.softFg;
    border = 'transparent';
  }

  return (
    <PressableScale
      onPress={inactive ? undefined : onPress}
      disabled={inactive}
      scaleTo={0.97}
      android_ripple={{ color: variant === 'solid' ? 'rgba(255,255,255,0.22)' : 'rgba(15,23,42,0.08)' }}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel || title}
      accessibilityState={{ disabled: inactive, busy: loading }}
      hitSlop={6}
      style={[
        styles.base,
        { minHeight: s.height, paddingHorizontal: s.px, borderRadius: s.corner, backgroundColor: bg, borderColor: border },
        variant === 'solid' && !inactive && [shadow.sm, { shadowColor: t.bg, shadowOpacity: 0.22, shadowRadius: 6, elevation: 2 }],
        fullWidth && styles.fullWidth,
        inactive && styles.inactive,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={fg} />
      ) : (
        <View style={[styles.row, { gap: s.gap }]}>
          {icon ? <Ionicons name={icon} size={s.icon} color={fg} /> : null}
          {title ? (
            <Text style={[styles.text, { color: fg, fontSize: s.font }, textStyle]} numberOfLines={1}>
              {title}
            </Text>
          ) : null}
          {iconRight ? <Ionicons name={iconRight} size={s.icon} color={fg} /> : null}
        </View>
      )}
    </PressableScale>
  );
});

const styles = StyleSheet.create({
  // overflow keeps the Android ripple inside the rounded corners
  base: { borderWidth: 1, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  fullWidth: { alignSelf: 'stretch' },
  inactive: { opacity: 0.55 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', maxWidth: '100%' },
  text: { fontWeight: '700', letterSpacing: -0.1, flexShrink: 1 },
});
