import React, { useEffect, useRef } from 'react';
import { View, Pressable, StyleSheet, Animated, Platform, useWindowDimensions } from 'react-native';
import { Text } from '../../ui/Text';
import { LinearGradient } from 'expo-linear-gradient';
import Ionicons from '@expo/vector-icons/Ionicons';
import { shadow } from '../../ui/tokens';
import { accents } from '../../theme/accents';
import { PressableScale } from '../../ui/motion';

/**
 * Android-style bottom navigation: docked to the bottom edge (it never covers list rows), a Material 3
 * "active pill" that grows in behind the selected icon, and a raised centre button for adding a lead.
 * One brand colour marks the current tab; only the badge uses red or amber, to say something needs attention.
 */
const Item = ({ icon, label, active, onPress, badge, badgeUrgent, accent }) => {
  const narrow = useWindowDimensions().width < 340;
  const grow = useRef(new Animated.Value(active ? 1 : 0)).current;
  useEffect(() => {
    Animated.spring(grow, { toValue: active ? 1 : 0, speed: 18, bounciness: 7, useNativeDriver: Platform.OS !== 'web' }).start();
  }, [active, grow]);

  return (
    <Pressable
      onPress={onPress}
      android_ripple={{ color: accent.line, borderless: true }}
      accessibilityRole="tab"
      accessibilityLabel={label}
      accessibilityState={{ selected: active }}
      style={styles.item}
    >
      <View style={styles.iconSlot}>
        <Animated.View
          style={[styles.pill, { backgroundColor: accent.soft, borderColor: accent.line, opacity: grow, transform: [{ scaleX: grow.interpolate({ inputRange: [0, 1], outputRange: [0.5, 1] }) }] }]}
        />
        <Ionicons name={active ? icon : `${icon}-outline`} size={21} color={active ? accent.solid : '#64748B'} />
        {badge > 0 ? (
          <View style={[styles.badge, { backgroundColor: badgeUrgent ? accents.red.solid : accents.amber.solid }]}>
            <Text style={styles.badgeText}>{badge > 99 ? '99+' : badge}</Text>
          </View>
        ) : null}
      </View>
      <Text style={[styles.label, active && { color: accent.strong, fontWeight: '700' }, narrow && styles.labelNarrow]} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
};

export const BottomNav = React.memo(function BottomNav({
  active,
  onLeads,
  onFollowups,
  onAdd,
  onKpi,
  onSettings,
  followupBadge = 0,
  followupUrgent = false,
  bottomInset = 0,
}) {
  return (
    <View style={[styles.bar, { paddingBottom: Math.max(bottomInset, 6) }]}>
      <Item icon="people" label="Leads" accent={accents.teal} active={active === 'list'} onPress={onLeads} />
      <Item icon="calendar" label="Follow-ups" accent={accents.teal} active={active === 'followups'} onPress={onFollowups} badge={followupBadge} badgeUrgent={followupUrgent} />
      <View style={styles.addSlot}>
        <PressableScale onPress={onAdd} accessibilityRole="button" accessibilityLabel="Add new customer" scaleTo={0.9} style={[styles.add, shadow.md]}>
          <LinearGradient colors={accents.teal.gradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.addFill}>
            <Ionicons name="add" size={30} color="#FFFFFF" />
          </LinearGradient>
        </PressableScale>
      </View>
      <Item icon="stats-chart" label="Shift KPI" accent={accents.teal} active={active === 'kpi'} onPress={onKpi} />
      <Item icon="settings" label="Settings" accent={accents.teal} active={active === 'settings'} onPress={onSettings} />
    </View>
  );
});

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'flex-end', backgroundColor: '#FFFFFF', borderTopWidth: 1, borderTopColor: '#E2E8F0', paddingTop: 6, paddingHorizontal: 4, elevation: 8, shadowColor: '#0F172A', shadowOffset: { width: 0, height: -3 }, shadowOpacity: 0.06, shadowRadius: 8 },
  item: { flex: 1, minWidth: 0, alignItems: 'center', justifyContent: 'center', minHeight: 52 },
  iconSlot: { width: 54, height: 30, alignItems: 'center', justifyContent: 'center' },
  pill: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, borderRadius: 15, borderWidth: 1 },
  label: { fontSize: 11, fontWeight: '600', color: '#64748B', marginTop: 3 },
  labelNarrow: { fontSize: 9.5, letterSpacing: -0.2 },
  badge: { position: 'absolute', top: -2, right: 6, minWidth: 17, height: 17, borderRadius: 9, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: '#FFFFFF' },
  badgeText: { fontSize: 10.5, fontWeight: '700', color: '#FFFFFF' },
  addSlot: { width: 68, alignItems: 'center', minHeight: 52, justifyContent: 'flex-end' },
  add: { width: 56, height: 56, borderRadius: 18, marginBottom: 4 },
  addFill: { flex: 1, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
});
