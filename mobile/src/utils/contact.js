import { Alert, Linking } from 'react-native';
import { parsePhone } from './phone';

const tell = (title, message) => Alert.alert(title, message);

/** Opens the phone dialer with the number filled in (no call permission needed). */
export async function callPhone(raw) {
  const { dial } = parsePhone(raw);
  if (!dial) {
    tell('No phone number', 'This customer has no phone number saved.');
    return false;
  }
  try {
    await Linking.openURL(`tel:${dial}`);
    return true;
  } catch (e) {
    tell('Cannot place calls', `This device could not open the dialer. Number: ${dial}`);
    return false;
  }
}

/**
 * Opens a WhatsApp chat, optionally with a prepared message.
 * Opens the app directly (works with WhatsApp and WhatsApp Business); falls back to the wa.me link.
 * openURL is tried straight away because canOpenURL reports "false" on Android 11+ without extra manifest entries.
 */
export async function openWhatsAppChat(raw, message = '') {
  const { valid, intl } = parsePhone(raw);
  if (!valid) {
    tell('Check the phone number', raw ? `"${raw}" is not a complete mobile number.` : 'This customer has no phone number saved.');
    return false;
  }
  const text = message ? encodeURIComponent(message) : '';
  const links = [
    `whatsapp://send?phone=${intl}${text ? `&text=${text}` : ''}`,
    `https://wa.me/${intl}${text ? `?text=${text}` : ''}`,
  ];
  for (const link of links) {
    try {
      await Linking.openURL(link);
      return true;
    } catch (e) {
      // try the next way of opening WhatsApp
    }
  }
  tell('WhatsApp not available', 'Install WhatsApp on this phone and try again.');
  return false;
}
