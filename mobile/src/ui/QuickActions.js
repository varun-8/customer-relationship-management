import React from 'react';
import { View, StyleSheet } from 'react-native';
import { Text } from './Text';
import Ionicons from '@expo/vector-icons/Ionicons';
import { radius } from './tokens';
import { accents } from '../theme/accents';
import { PressableScale } from './motion';

/**
 * Row of equal Android-style actions (icon above label), so labels never wrap.
 * actions: [{ key, label, icon, onPress, color?: accent name }]
 */
export const QuickActions = React.memo(function QuickActions({ actions, style }) {
  return (
    <View style={[styles.row, style]}>
      {actions.map((a) => {
        const accent = accents[a.color] || accents.teal;
        // one clear primary action (brand, filled); contact actions are soft tints that still read as call / WhatsApp
        const solid = !a.color || a.color === 'teal';
        const ink = solid ? '#FFFFFF' : accent.strong;
        return (
          <PressableScale
            key={a.key}
            onPress={a.onPress}
            accessibilityRole="button"
            accessibilityLabel={a.label}
            style={[styles.action, solid ? { backgroundColor: accent.solid, borderColor: accent.solid } : { backgroundColor: accent.soft, borderColor: accent.line }]}
          >
            <Ionicons name={a.icon} size={20} color={ink} />
            <Text style={[styles.label, { color: ink }]} numberOfLines={1}>
              {a.label}
            </Text>
          </PressableScale>
        );
      })}
    </View>
  );
});

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 8 },
  action: { flex: 1, minWidth: 0, height: 56, borderRadius: radius.md, borderWidth: 1, alignItems: 'center', justifyContent: 'center', gap: 4 },
  label: { fontSize: 12, fontWeight: '700' },
});
