import React from 'react';
import { StyleSheet } from 'react-native';
import { Text } from './Text';
import Ionicons from '@expo/vector-icons/Ionicons';
import { PressableScale } from './motion';

const LOOKS = {
  neutral: { bg: '#F1F5F9', line: '#E2E8F0', ink: '#475569' },
  primary: { bg: '#EFF6FF', line: '#BFDBFE', ink: '#2563EB' },
  plain: { bg: 'transparent', line: 'transparent', ink: '#475569' },
};

const touchPadding = (size) => Math.max(4, Math.ceil((48 - size) / 2));

/** A round button that holds only an icon. `label` is what a screen reader announces. */
export const IconButton = React.memo(function IconButton({ icon, label, onPress, look = 'neutral', size = 36, iconSize, color, style }) {
  const l = LOOKS[look] || LOOKS.neutral;
  return (
    <PressableScale
      onPress={onPress}
      scaleTo={0.9}
      hitSlop={touchPadding(size)}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={[styles.base, { width: size, height: size, borderRadius: size / 2, backgroundColor: l.bg, borderColor: l.line }, style]}
    >
      <Ionicons name={icon} size={iconSize || Math.round(size * 0.52)} color={color || l.ink} />
    </PressableScale>
  );
});

/** The one close button used by every sheet, dialog and picker. */
export const CloseButton = React.memo(function CloseButton({ onPress, label = 'Close', size = 36, style }) {
  return <IconButton icon="close" label={label} onPress={onPress} size={size} style={style} />;
});

/** The small "clear what I typed" button that sits inside a text field. */
export const ClearButton = React.memo(function ClearButton({ onPress, label = 'Clear text', style }) {
  return (
    <PressableScale onPress={onPress} scaleTo={0.85} hitSlop={12} accessibilityRole="button" accessibilityLabel={label} style={[styles.clear, style]}>
      <Ionicons name="close-circle" size={19} color="#94A3B8" />
    </PressableScale>
  );
});

/** A text link with a proper arrow icon, for example "All specs >". */
export const LinkButton = React.memo(function LinkButton({ title, onPress, icon, iconRight = 'chevron-forward', color = '#2563EB', style, textStyle }) {
  return (
    <PressableScale onPress={onPress} scaleTo={0.95} hitSlop={12} accessibilityRole="button" accessibilityLabel={title} style={[styles.link, style]}>
      {icon ? <Ionicons name={icon} size={15} color={color} /> : null}
      <Text style={[styles.linkText, { color }, textStyle]} numberOfLines={1}>
        {title}
      </Text>
      {iconRight ? <Ionicons name={iconRight} size={14} color={color} /> : null}
    </PressableScale>
  );
});

const styles = StyleSheet.create({
  base: { alignItems: 'center', justifyContent: 'center', borderWidth: 1 },
  clear: { width: 28, height: 28, alignItems: 'center', justifyContent: 'center' },
  link: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  linkText: { fontSize: 12.5, fontWeight: '700' },
});
