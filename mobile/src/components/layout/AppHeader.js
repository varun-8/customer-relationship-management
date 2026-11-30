import React, { useEffect, useRef } from 'react';
import { View, Image, ActivityIndicator, StyleSheet, useWindowDimensions, Animated, Easing, Platform } from 'react-native';
import { Text } from '../../ui/Text';
import { LinearGradient } from 'expo-linear-gradient';
import Ionicons from '@expo/vector-icons/Ionicons';
import { radius } from '../../ui/tokens';
import { accents, navy } from '../../theme/accents';
import { PressableScale } from '../../ui/motion';

/** Colour behind the system status bar; also the top of the header gradient, so the two join seamlessly. */
export const HEADER_TOP_COLOR = navy.deep;

/**
 * Adaptive app header on the navy gradient of the desktop sidebar.
 *  - compact phones (< 360dp): avatar only, tighter spacing
 *  - phones from 400dp: avatar + first name (narrower ones keep the avatar so the title fits)
 *  - tablets / wide (>= 600dp): larger logo + type, content capped for readability
 * Top safe-area is handled by the parent container, so this component only draws the bar.
 */

const RoundButton = React.memo(function RoundButton({ icon, onPress, label, busy }) {
  return (
    <PressableScale onPress={onPress} accessibilityRole="button" accessibilityLabel={label} hitSlop={6} scaleTo={0.9} style={styles.roundBtn}>
      {busy ? <ActivityIndicator size="small" color="#FFFFFF" /> : <Ionicons name={icon} size={20} color="#FFFFFF" />}
    </PressableScale>
  );
});

// Green dot gently pulses while connected; steady red when offline
const StatusDot = ({ online }) => {
  const pulse = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (!online) {
      pulse.setValue(1);
      return undefined;
    }
    const native = Platform.OS !== 'web';
    // isInteraction: false, otherwise this endless loop makes lists wait forever before rendering more rows
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 0.35, duration: 900, easing: Easing.inOut(Easing.ease), useNativeDriver: native, isInteraction: false }),
        Animated.timing(pulse, { toValue: 1, duration: 900, easing: Easing.inOut(Easing.ease), useNativeDriver: native, isInteraction: false }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [online, pulse]);
  return <Animated.View style={[styles.dot, { backgroundColor: online ? '#34D399' : '#FCA5A5', opacity: pulse }]} />;
};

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
  // inner screens give the title the room: back arrow + avatar only on phones
  const showName = width >= 400 && !(showBack && width < 440);

  const initial = (userName || '?').trim().charAt(0).toUpperCase();
  const firstName = (userName || '').trim().split(' ')[0];
  const logoSize = wide ? 46 : 42;

  return (
    <LinearGradient colors={[HEADER_TOP_COLOR, navy.lift]} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }} style={[styles.bar, wide && styles.barWide]}>
      <View style={[styles.inner, wide && { maxWidth: 760 }]}>
        {/* Left: back button on inner screens, brand logo on home screens */}
        {showBack ? (
          <RoundButton icon="arrow-back" label={backLabel} onPress={onBack} />
        ) : (
          <View style={[styles.logoWrap, { width: logoSize, height: logoSize }]}>
            <Image source={logoSource} style={styles.logo} resizeMode="contain" />
          </View>
        )}

        <View style={styles.titleCol}>
          <Text style={[styles.title, compact && { fontSize: 16 }, wide && { fontSize: 20 }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.82}>
            {title}
          </Text>
          <PressableScale
            onPress={onRefresh}
            accessibilityRole="button"
            accessibilityLabel={isOnline ? 'Online. Tap to refresh' : 'Offline. Tap to retry'}
            hitSlop={8}
            style={[styles.statusChip, !isOnline && styles.statusOffline]}
          >
            <StatusDot online={isOnline} />
            <Text style={styles.statusText}>{isOnline ? 'Online' : 'Offline'}</Text>
          </PressableScale>
        </View>

        <RoundButton icon="refresh" label="Refresh data" onPress={onRefresh} busy={refreshing} />

        <PressableScale
          onPress={onOpenSettings}
          accessibilityRole="button"
          accessibilityLabel={`Account and settings for ${userName || 'user'}`}
          hitSlop={6}
          style={[styles.account, !showName && styles.accountBare]}
        >
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{initial}</Text>
          </View>
          {showName && firstName ? (
            <View style={styles.accountMeta}>
              <Text style={styles.accountName} numberOfLines={1}>
                {firstName}
              </Text>
              <Text style={styles.accountRole} numberOfLines={1}>
                {isOwner ? 'Owner' : 'Sales'}
              </Text>
            </View>
          ) : null}
          {showName ? <Ionicons name="chevron-down" size={14} color="#FFFFFF" style={{ marginLeft: 3 }} /> : null}
        </PressableScale>
      </View>
    </LinearGradient>
  );
});

const styles = StyleSheet.create({
  bar: { paddingHorizontal: 14, paddingTop: 8, paddingBottom: 12, zIndex: 10, elevation: 4, shadowColor: '#0F172A', shadowOffset: { width: 0, height: 3 }, shadowOpacity: 0.16, shadowRadius: 8 },
  barWide: { paddingHorizontal: 24, alignItems: 'center' },
  inner: { flexDirection: 'row', alignItems: 'center', width: '100%', gap: 10, minHeight: 46 },

  logoWrap: { backgroundColor: '#FFFFFF', borderRadius: 13, alignItems: 'center', justifyContent: 'center', padding: 4 },
  logo: { width: '100%', height: '100%', borderRadius: 8 },

  titleCol: { flex: 1, minWidth: 0, justifyContent: 'center' },
  title: { fontSize: 18, fontWeight: '700', color: '#FFFFFF', letterSpacing: -0.3 },
  statusChip: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', marginTop: 3, paddingHorizontal: 8, paddingVertical: 2, borderRadius: radius.pill, backgroundColor: 'rgba(255,255,255,0.10)' },
  statusOffline: { backgroundColor: '#B91C1C' },
  dot: { width: 7, height: 7, borderRadius: 4, marginRight: 5 },
  statusText: { fontSize: 11, fontWeight: '700', color: '#FFFFFF' },

  roundBtn: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.10)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)' },

  account: { flexDirection: 'row', alignItems: 'center', height: 42, paddingLeft: 4, paddingRight: 10, borderRadius: radius.pill, backgroundColor: 'rgba(255,255,255,0.10)', maxWidth: 150 },
  accountBare: { paddingRight: 4 },
  avatar: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: accents.teal.solid },
  avatarText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
  accountMeta: { marginLeft: 7, flexShrink: 1 },
  accountName: { fontSize: 12.5, fontWeight: '700', color: '#FFFFFF', lineHeight: 15 },
  accountRole: { fontSize: 11, fontWeight: '600', color: '#93C5FD', lineHeight: 13 },
});
