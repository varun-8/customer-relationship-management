import React, { useEffect, useState } from 'react';
import {
  Modal,
  View,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
} from 'react-native';
import { Text } from '../ui/Text';
import Ionicons from '@expo/vector-icons/Ionicons';
import { openWhatsAppChat } from '../utils/contact';
import { apiClient } from '../api/client';
import {
  DEFAULT_STATUS_TEMPLATES,
  STATUS_DISPLAY,
  resolveWhatsAppTemplateKey,
  renderWhatsAppMessageText,
} from '../utils/whatsappTemplates';
import { accents } from '../theme/accents';
import { CloseButton } from '../ui/IconButton';
import { Button } from '../ui/Button';

const TEMPLATE_ACCENTS = { quote: 'blue', greeting: 'teal', order: 'green', location: 'amber' };

export const WhatsAppTemplateModal = ({ visible, customer, branding, onClose }) => {
  const [syncedTemplates, setSyncedTemplates] = useState(DEFAULT_STATUS_TEMPLATES);

  useEffect(() => {
    if (!visible) return;
    let alive = true;
    apiClient.getWhatsAppTemplates().then((tpls) => {
      if (alive && tpls) setSyncedTemplates({ ...DEFAULT_STATUS_TEMPLATES, ...tpls });
    });
    return () => { alive = false; };
  }, [visible]);

  if (!visible || !customer) return null;

  const data = customer.data instanceof Map
    ? Object.fromEntries(customer.data)
    : (customer.data || customer);

  const phone = data.phone || data.mobilePhone || customer.phone || '';
  const name = data.customerName || customer.customerName || 'Valued Customer';
  const brandName = branding?.appName || branding?.appShortName || 'Vasantham CRM';
  const tagline = branding?.tagline || 'Tiles & Sanitary Wares';

  const matchedKey = resolveWhatsAppTemplateKey(customer);
  const matchedMeta = STATUS_DISPLAY[matchedKey] || STATUS_DISPLAY.followup;
  const matchedMessage = renderWhatsAppMessageText(customer, branding, matchedKey, syncedTemplates);

  const sendWhatsAppMessage = (messageText) => {
    onClose();
    openWhatsAppChat(phone, messageText);
  };

  const quickTemplates = [
    {
      id: 'quote',
      title: 'Quotation Summary',
      icon: 'receipt-outline',
      description: 'Send quotation total, products & delivery note',
      getMessage: () => renderWhatsAppMessageText(customer, branding, 'quotation', syncedTemplates),
    },
    {
      id: 'greeting',
      title: 'Scheduled Follow-up',
      icon: 'chatbubble-outline',
      description: 'Friendly showroom check-in & layout invitation',
      getMessage: () => renderWhatsAppMessageText(customer, branding, 'followup', syncedTemplates),
    },
    {
      id: 'order',
      title: 'Order Confirmation',
      icon: 'checkmark-circle-outline',
      description: 'Booking confirmation & warehouse dispatch update',
      getMessage: () => renderWhatsAppMessageText(customer, branding, 'order_confirmed', syncedTemplates),
    },
    {
      id: 'location',
      title: 'Showroom Location & Visiting Hours',
      icon: 'location-outline',
      description: 'Share showroom address, hours & contact info',
      getMessage: () =>
        `📍 *Visit ${brandName}*\n\nDear *${name}*,\n\nOur showroom is open from *9:00 AM to 9:00 PM* (Monday to Sunday).${branding?.address ? `\n📌 Address: ${branding.address}` : ''}\n\nExperience live kitchen & bathroom mockup displays, imported tiles, and luxury sanitary wares (${tagline}).\n\n📞 Call us for assistance anytime.\n*${brandName}*`,
    },
  ];

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.sheetCard}>
          {/* Header */}
          <View style={styles.header}>
            <View style={styles.headerIcon}>
              <Ionicons name="logo-whatsapp" size={22} color="#047857" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>Send WhatsApp Message</Text>
              <Text style={styles.subtitle} numberOfLines={2}>
                To: {name} ({phone})
              </Text>
            </View>
            <CloseButton onPress={onClose} />
          </View>

          <ScrollView style={styles.list} contentContainerStyle={{ gap: 10, paddingBottom: 10 }}>
            {/* Status-Matched Recommended Message */}
            <TouchableOpacity
              style={[styles.recommendedCard, { borderColor: matchedMeta.color, backgroundColor: matchedMeta.bg }]}
              activeOpacity={0.8}
              onPress={() => sendWhatsAppMessage(matchedMessage)}
            >
              <View style={styles.recommendedTop}>
                <View style={[styles.statusBadge, { backgroundColor: matchedMeta.color }]}>
                  <Text style={styles.statusBadgeText}>Auto-Matched: {matchedMeta.label}</Text>
                </View>
                <Ionicons name="send" size={16} color={matchedMeta.color} />
              </View>
              <Text style={styles.recommendedPreview} numberOfLines={4}>
                {matchedMessage}
              </Text>
              <Text style={[styles.tapHint, { color: matchedMeta.color }]}>
                Tap to send this status message on WhatsApp →
              </Text>
            </TouchableOpacity>

            <Text style={styles.sectionLabel}>Other Quick Templates</Text>

            {quickTemplates.map((tpl) => (
              <TouchableOpacity
                key={tpl.id}
                style={styles.templateCard}
                activeOpacity={0.75}
                onPress={() => sendWhatsAppMessage(tpl.getMessage())}
              >
                <View style={[styles.templateIcon, { backgroundColor: (accents[TEMPLATE_ACCENTS[tpl.id]] || accents.teal).soft }]}>
                  <Ionicons name={tpl.icon} size={19} color={(accents[TEMPLATE_ACCENTS[tpl.id]] || accents.teal).strong} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.templateTitle}>{tpl.title}</Text>
                  <Text style={styles.templateDesc}>{tpl.description}</Text>
                </View>
                <Ionicons name="chevron-forward" size={17} color="#94A3B8" />
              </TouchableOpacity>
            ))}
          </ScrollView>

          {/* Cancel Button */}
          <Button title="Cancel" variant="outline" tone="neutral" onPress={onClose} fullWidth />
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    justifyContent: 'flex-end',
  },
  sheetCard: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    maxHeight: '84%',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 8,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 14,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  headerIcon: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: '#ECFDF5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
  },
  subtitle: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
    fontWeight: '600',
  },
  list: {
    marginBottom: 12,
  },
  recommendedCard: {
    borderRadius: 16,
    borderWidth: 1.5,
    padding: 14,
    gap: 8,
  },
  recommendedTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  statusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  statusBadgeText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  recommendedPreview: {
    fontSize: 12.5,
    lineHeight: 18,
    color: '#1E293B',
  },
  tapHint: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    color: '#64748B',
    marginTop: 4,
  },
  templateIcon: {
    width: 38,
    height: 38,
    borderRadius: 11,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  templateCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
  },
  templateTitle: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#0F172A',
    marginBottom: 2,
  },
  templateDesc: {
    fontSize: 12,
    color: '#475569',
    lineHeight: 16,
  },
});
