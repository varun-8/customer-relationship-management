import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Platform, StatusBar } from 'react-native';
import { Text } from './Text';
import Ionicons from '@expo/vector-icons/Ionicons';
import { radius, shadow, tone } from './tokens';

const ToastContext = createContext(null);

const ICONS = { success: 'checkmark-circle', error: 'alert-circle', warning: 'warning', info: 'information-circle' };
const TONES = { success: tone.success, error: tone.danger, warning: tone.warning, info: tone.info };

/**
 * Non-blocking feedback for validation, save results and network problems.
 * Usage: const toast = useToast(); toast.error('Could not save'); toast.success('Saved');
 */
export function ToastProvider({ children }) {
  const [toast, setToast] = useState(null);
  const anim = useRef(new Animated.Value(0)).current;
  const timer = useRef(null);
  const idRef = useRef(0);

  const hide = useCallback(() => {
    clearTimeout(timer.current);
    Animated.timing(anim, { toValue: 0, duration: 180, easing: Easing.in(Easing.cubic), useNativeDriver: true }).start(
      ({ finished }) => finished && setToast(null)
    );
  }, [anim]);

  const show = useCallback(
    (type, message, opts = {}) => {
      if (!message) return;
      clearTimeout(timer.current);
      idRef.current += 1;
      setToast({ id: idRef.current, type, message: String(message), action: opts.action });
      anim.setValue(0);
      Animated.timing(anim, { toValue: 1, duration: 220, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
      timer.current = setTimeout(hide, opts.duration || (type === 'error' ? 5000 : 3000));
    },
    [anim, hide]
  );

  useEffect(() => () => clearTimeout(timer.current), []);

  const api = useMemo(
    () => ({
      success: (m, o) => show('success', m, o),
      error: (m, o) => show('error', m, o),
      warning: (m, o) => show('warning', m, o),
      info: (m, o) => show('info', m, o),
      hide,
    }),
    [show, hide]
  );

  const t = toast ? TONES[toast.type] : null;
  const top = (Platform.OS === 'android' ? StatusBar.currentHeight || 24 : 48) + 8;

  return (
    <ToastContext.Provider value={api}>
      {children}
      {toast ? (
        <Animated.View
          pointerEvents="box-none"
          style={[
            styles.wrap,
            { top, opacity: anim, transform: [{ translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [-16, 0] }) }] },
          ]}
        >
          <Pressable onPress={hide} style={[styles.toast, shadow.lg, { borderLeftColor: t.bg }]} accessibilityRole="alert">
            <Ionicons name={ICONS[toast.type]} size={20} color={t.bg} />
            <Text style={styles.msg} numberOfLines={4}>
              {toast.message}
            </Text>
            {toast.action ? (
              <Pressable
                onPress={() => {
                  hide();
                  toast.action.onPress?.();
                }}
                hitSlop={8}
                style={[styles.action, { backgroundColor: t.soft }]}
              >
                <Text style={[styles.actionText, { color: t.softFg }]}>{toast.action.label}</Text>
              </Pressable>
            ) : null}
          </Pressable>
        </Animated.View>
      ) : null}
    </ToastContext.Provider>
  );
}

const noop = () => {};
const FALLBACK = { success: noop, error: noop, warning: noop, info: noop, hide: noop };
export const useToast = () => useContext(ToastContext) || FALLBACK;

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 14, right: 14, zIndex: 9999, alignItems: 'center' },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#FFFFFF',
    borderRadius: radius.lg,
    borderLeftWidth: 4,
    paddingVertical: 12,
    paddingHorizontal: 14,
    width: '100%',
    maxWidth: 520,
  },
  msg: { flex: 1, fontSize: 13, fontWeight: '600', color: '#0F172A', lineHeight: 18 },
  action: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: radius.sm },
  actionText: { fontSize: 12, fontWeight: '700' },
});
