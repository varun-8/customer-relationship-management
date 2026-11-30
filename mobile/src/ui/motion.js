// Small animation kit built on React Native's Animated (no extra native library).
// Everything honours the phone's "Remove animations" accessibility setting.
import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, Pressable } from 'react-native';

const nativeDriver = Platform.OS !== 'web';
let reduceMotion = false;
AccessibilityInfo.isReduceMotionEnabled?.().then((v) => (reduceMotion = Boolean(v))).catch(() => {});
AccessibilityInfo.addEventListener?.('reduceMotionChanged', (v) => (reduceMotion = Boolean(v)));

const OFFSETS = { bottom: ['translateY', 14], top: ['translateY', -10], right: ['translateX', 28], left: ['translateX', -28], none: ['translateY', 0] };

/** Fades + slides its content in when it appears. Change the `key` to replay (screen and step changes). */
export function FadeSlideIn({ children, from = 'bottom', delay = 0, duration = 260, style }) {
  const progress = useRef(new Animated.Value(reduceMotion ? 1 : 0)).current;
  useEffect(() => {
    if (reduceMotion) return undefined;
    const animation = Animated.timing(progress, { toValue: 1, duration, delay, easing: Easing.out(Easing.cubic), useNativeDriver: nativeDriver });
    animation.start();
    return () => animation.stop();
  }, [progress, delay, duration]);
  const [axis, distance] = OFFSETS[from] || OFFSETS.bottom;
  return (
    <Animated.View
      style={[style, { opacity: progress, transform: [{ [axis]: progress.interpolate({ inputRange: [0, 1], outputRange: [distance, 0] }) }] }]}
    >
      {children}
    </Animated.View>
  );
}

/** Staggered entrance for the first rows of a list; rows further down appear instantly so scrolling stays smooth. */
export function ListItemIn({ index, children, limit = 8 }) {
  const [animate] = useState(() => index < limit);
  if (!animate) return children;
  return (
    <FadeSlideIn delay={index * 35} duration={240}>
      {children}
    </FadeSlideIn>
  );
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/** Pressable that springs down slightly while held. */
export function PressableScale({ children, style, scaleTo = 0.96, onPressIn, onPressOut, ...rest }) {
  const scale = useRef(new Animated.Value(1)).current;
  const spring = (toValue) => Animated.spring(scale, { toValue, speed: 40, bounciness: 6, useNativeDriver: nativeDriver }).start();
  return (
    <AnimatedPressable
      {...rest}
      onPressIn={(e) => {
        if (!reduceMotion) spring(scaleTo);
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        spring(1);
        onPressOut?.(e);
      }}
      style={[style, { transform: [{ scale }] }]}
    >
      {children}
    </AnimatedPressable>
  );
}

/** A bar that grows smoothly to `percent`. */
export function ProgressBar({ percent, color, track = '#E2E8F0', height = 6, style }) {
  const value = useRef(new Animated.Value(0)).current;
  const clamped = Math.max(0, Math.min(100, Number(percent) || 0));
  useEffect(() => {
    // width can't use the native driver; the bar is tiny so this stays cheap
    Animated.timing(value, { toValue: clamped, duration: reduceMotion ? 0 : 420, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
  }, [clamped, value]);
  return (
    <Animated.View style={[{ height, borderRadius: height / 2, backgroundColor: track, overflow: 'hidden' }, style]}>
      <Animated.View style={{ height, borderRadius: height / 2, backgroundColor: color, width: value.interpolate({ inputRange: [0, 100], outputRange: ['0%', '100%'] }) }} />
    </Animated.View>
  );
}
