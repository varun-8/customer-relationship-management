import React from 'react';
import { View, Text, Image, Pressable, ActivityIndicator, StyleSheet, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, radius } from '../../ui/tokens';

/**
 * Adaptive app header.
 *  - compact phones (< 360dp): avatar only, tighter spacing
 *  - regular phones: avatar + first name
 *  - tablets / wide (>= 600dp): larger logo + type, content capped for readability
 * Top safe-area is handled by the parent container, so this component only draws the bar.
 */

const IconButton = React.memo(function IconButton({ icon, onPress, label, busy, size = 40, tint = '#334155' }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={6}
      style={({ pressed }) => [
        styles.iconBtn,
        { width: size, height: size, borderRadius: size / 2 },
        pressed && { backgroundColor: '#E8EEF6', transform: [{ scale: 0.95 }] },
      ]}
    >
      {busy ? <ActivityIndicator size="small" color={colors.primary} /> : <Ionicons name={icon} size={20} color={tint} />}
    </Pressable>
  );
});

export const AppHeader = React.memo(function AppHeader({
  title,
  logoSource,
  showBack = false,
  onBack,
  isOnline = true,
  refreshing = false,
  onRefresh,
  onOpenSettings,
  userName = '',
  isOwner = false,
  backLabel = 'Back',
}) {
  const { width } = useWindowDimensions();
  const compact = width < 360;
  const wide = width >= 600;

  const initial = (userName || '?').trim().charAt(0).toUpperCase();
  const firstName = (userName || '').trim().split(' ')[0];
  const accent = isOwner ? '#B45309' : colors.primary;
  const accentBg = isOwner ? '#FEF3C7' : colors.primaryBg;

  const logoSize = wide ? 44 : 38;

  return (
    <View style={[styles.bar, wide && styles.barWide]}>
      <View style={[styles.inner, wide && { maxWidth: 760 }]}>
        {/* Left: back button on inner screens, brand logo on home screens */}
        <View style={styles.left}>
          {showBack ? (
            <Pressable
              onPress={onBack}
              accessibilityRole="button"
              accessibilityLabel={backLabel}
              hitSlop={6}
              style={({ pressed }) => [styles.backBtn, pressed && { backgroundColor: '#E8EEF6', transform: [{ scale: 0.97 }] }]}
            >
              <Ionicons name="chevron-back" size={20} color="#0F172A" />
              {!compact ? <Text style={styles.backText}>{backLabel}</Text> : null}
            </Pressable>
          ) : (
            <View style={[styles.logoWrap, { width: logoSize, height: logoSize, borderRadius: logoSize * 0.3 }]}>
              <Image source={logoSource} style={styles.logo} resizeMode="contain" />
            </View>
          )}

          <View style={styles.titleCol}>
            <Text style={[styles.title, wide && { fontSize: 19 }]} numberOfLines={1}>
              {title}
            </Text>
            <Pressable
              onPress={onRefresh}
              accessibilityRole="button"
              accessibilityLabel={isOnline ? 'Online. Tap to refresh' : 'Offline. Tap to retry'}
              hitSlop={8}
              style={[styles.statusChip, isOnline ? styles.statusOnline : styles.statusOffline]}
            >
              <View style={[styles.dot, { backgroundColor: isOnline ? '#10B981' : '#EF4444' }]} />
              <Text style={[styles.statusText, { color: isOnline ? '#047857' : '#B91C1C' }]}>
                {isOnline ? 'Online' : 'Offline'}
              </Text>
            </Pressable>
          </View>
        </View>

        {/* Right: refresh + account */}
        <View style={styles.right}>
          <IconButton icon="refresh" label="Refresh data" onPress={onRefresh} busy={refreshing} />

          <Pressable
            onPress={onOpenSettings}
            accessibilityRole="button"
            accessibilityLabel={`Account and settings for ${userName || 'user'}`}
            hitSlop={6}
            style={({ pressed }) => [styles.account, { backgroundColor: accentBg }, pressed && { opacity: 0.85 }]}
          >
            <View style={[styles.avatar, { backgroundColor: accent }]}>
              <Text style={styles.avatarText}>{initial}</Text>
            </View>
            {!compact && firstName ? (
              <View style={styles.accountMeta}>
                <Text style={styles.accountName} numberOfLines={1}>
                  {firstName}
                </Text>
                <Text style={[styles.accountRole, { color: accent }]} numberOfLines={1}>
                  {isOwner ? 'Owner' : 'Sales'}
                </Text>
              </View>
            ) : null}
            <Ionicons name="chevron-down" size={14} color={accent} style={{ marginLeft: 2 }} />
          </Pressable>
        </View>
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  bar: {
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E6ECF4',
    paddingHorizontal: 14,
    paddingVertical: 10,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 3,
    zIndex: 10,
  },
  barWide: { paddingHorizontal: 24, alignItems: 'center' },
  inner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
    gap: 8,
  },
  left: { flexDirection: 'row', alignItems: 'center', flex: 1, minWidth: 0, gap: 10 },
  right: { flexDirection: 'row', alignItems: 'center', gap: 6 },

  logoWrap: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E6ECF4',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 3,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 3,
    elevation: 1,
  },
  logo: { width: '100%', height: '100%', borderRadius: 8 },

  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 40,
    paddingLeft: 6,
    paddingRight: 12,
    borderRadius: radius.pill,
    backgroundColor: '#F1F5F9',
  },
  backText: { fontSize: 13.5, fontWeight: '700', color: '#0F172A', marginLeft: 1 },

  titleCol: { flexShrink: 1, minWidth: 0, justifyContent: 'center' },
  title: { fontSize: 16.5, fontWeight: '900', color: '#0F172A', letterSpacing: -0.3 },
  statusChip: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    marginTop: 3,
    paddingHorizontal: 8,
    paddingVertical: 2.5,
    borderRadius: radius.pill,
    borderWidth: 1,
  },
  statusOnline: { backgroundColor: '#ECFDF5', borderColor: '#A7F3D0' },
  statusOffline: { backgroundColor: '#FEF2F2', borderColor: '#FECACA' },
  dot: { width: 6, height: 6, borderRadius: 3, marginRight: 5 },
  statusText: { fontSize: 10.5, fontWeight: '800', letterSpacing: 0.1 },

  iconBtn: { alignItems: 'center', justifyContent: 'center', backgroundColor: '#F1F5F9' },

  account: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 40,
    paddingLeft: 4,
    paddingRight: 8,
    borderRadius: radius.pill,
    maxWidth: 150,
  },
  avatar: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: '#FFFFFF', fontSize: 14, fontWeight: '900' },
  accountMeta: { marginLeft: 7, flexShrink: 1 },
  accountName: { fontSize: 12.5, fontWeight: '800', color: '#0F172A', lineHeight: 15 },
  accountRole: { fontSize: 10, fontWeight: '800', lineHeight: 12, letterSpacing: 0.2 },
});
