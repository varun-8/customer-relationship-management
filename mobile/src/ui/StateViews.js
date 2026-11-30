import React from 'react';
import { View, StyleSheet } from 'react-native';
import { Text } from './Text';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Button } from './Button';
import { colors, radius, tone } from './tokens';

/** Friendly empty / offline / error placeholder with optional actions. */
export const EmptyState = React.memo(function EmptyState({
  icon = 'albums-outline',
  title,
  message,
  tone: toneName = 'neutral',
  actions = [],
}) {
  const t = tone[toneName] || tone.neutral;
  return (
    <View style={styles.wrap}>
      <View style={[styles.iconCircle, { backgroundColor: t.soft }]}>
        <Ionicons name={icon} size={30} color={t.softFg} />
      </View>
      <Text style={styles.title}>{title}</Text>
      {message ? <Text style={styles.message}>{message}</Text> : null}
      {actions.length > 0 ? (
        <View style={styles.actions}>
          {actions.map((a) => (
            <Button
              key={a.label}
              title={a.label}
              icon={a.icon}
              onPress={a.onPress}
              variant={a.variant || 'solid'}
              tone={a.tone || 'primary'}
              size="sm"
            />
          ))}
        </View>
      ) : null}
    </View>
  );
});

/** Inline banner for form-level / section-level problems. */
export const InlineNotice = React.memo(function InlineNotice({ type = 'error', message, onRetry }) {
  if (!message) return null;
  const t = type === 'error' ? tone.danger : type === 'warning' ? tone.warning : tone.info;
  return (
    <View style={[styles.notice, { backgroundColor: t.soft, borderColor: t.bg + '33' }]}>
      <Ionicons name={type === 'error' ? 'alert-circle' : 'information-circle'} size={18} color={t.bg} />
      <Text style={[styles.noticeText, { color: t.softFg }]}>{message}</Text>
      {onRetry ? <Button title="Retry" onPress={onRetry} size="sm" variant="soft" tone={type === 'error' ? 'danger' : 'info'} /> : null}
    </View>
  );
});

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', paddingVertical: 48, paddingHorizontal: 28 },
  iconCircle: { width: 72, height: 72, borderRadius: 36, alignItems: 'center', justifyContent: 'center', marginBottom: 16 },
  title: { fontSize: 17, fontWeight: '700', color: colors.text, letterSpacing: -0.3, textAlign: 'center' },
  message: { fontSize: 13, color: colors.textMuted, lineHeight: 19, textAlign: 'center', marginTop: 6, maxWidth: 300 },
  actions: { flexDirection: 'row', gap: 10, marginTop: 18, flexWrap: 'wrap', justifyContent: 'center' },
  notice: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderRadius: radius.md, padding: 12, marginBottom: 12 },
  noticeText: { flex: 1, fontSize: 12.5, fontWeight: '600', lineHeight: 17 },
});
