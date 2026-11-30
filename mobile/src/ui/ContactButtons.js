import React from 'react';
import { View, StyleSheet } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { PressableScale } from './motion';
import { accents } from '../theme/accents';
import { callPhone, openWhatsAppChat } from '../utils/contact';

/**
 * Round Call (soft blue) and WhatsApp (soft green) buttons used wherever a customer is listed.
 * onWhatsApp can override the default, e.g. to show the message templates first.
 */
export const ContactButtons = React.memo(function ContactButtons({ phone, name = 'customer', onWhatsApp, size = 38, style }) {
  if (!phone) return null;
  const circle = { width: size, height: size, borderRadius: size / 2 };
  return (
    <View style={[styles.row, style]}>
      <PressableScale
        onPress={() => callPhone(phone)}
        accessibilityRole="button"
        accessibilityLabel={`Call ${name}`}
        hitSlop={5}
        scaleTo={0.9}
        style={[styles.button, circle, { backgroundColor: accents.blue.soft, borderColor: accents.blue.line }]}
      >
        <Ionicons name="call" size={Math.round(size * 0.45)} color={accents.blue.strong} />
      </PressableScale>
      <PressableScale
        onPress={() => (onWhatsApp ? onWhatsApp() : openWhatsAppChat(phone))}
        accessibilityRole="button"
        accessibilityLabel={`WhatsApp ${name}`}
        hitSlop={5}
        scaleTo={0.9}
        style={[styles.button, circle, { backgroundColor: accents.green.soft, borderColor: accents.green.line }]}
      >
        <Ionicons name="logo-whatsapp" size={Math.round(size * 0.52)} color={accents.green.strong} />
      </PressableScale>
    </View>
  );
});

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 10 },
  button: { alignItems: 'center', justifyContent: 'center', borderWidth: 1 },
});
