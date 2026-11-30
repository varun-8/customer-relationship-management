import React from 'react';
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
import { accents } from '../theme/accents';

const TEMPLATE_ACCENTS = { quote: 'blue', greeting: 'teal', order: 'green', location: 'amber' };

export const WhatsAppTemplateModal = ({ visible, customer, branding, onClose }) => {
  if (!visible || !customer) return null;

  const data = customer.data instanceof Map
    ? Object.fromEntries(customer.data)
    : (customer.data || customer);

  const phone = data.phone || data.mobilePhone || customer.phone || '';
  const name = data.customerName || customer.customerName || 'Valued Customer';
  const customerId = customer.customerId || data.customerId || '';
  const req = data.requirement || customer.requirement || '';
  const quoteVal = data.quotationValue || data.orderValue || customer.quotationValue || '';
  const brandName = branding?.appName || branding?.appShortName || 'Vasantham CRM';
  const tagline = branding?.tagline || 'Tiles & Sanitary Wares';

  const sendWhatsAppMessage = (messageText) => {
    onClose();
    openWhatsAppChat(phone, messageText);
  };

  const templates = [
    {
      id: 'quote',
      title: 'Full Quotation Summary',
      icon: 'receipt-outline',
      description: 'Complete quote details, requirements & pricing breakdown',
      getMessage: () =>
        `🏛️ *${brandName}*\n✨ _${tagline}_\n\nDear *${name}*${customerId ? ` (Ref: #${customerId})` : ''},\n\nThank you for visiting *${brandName}*!\n${req ? `📌 *Requirement:* ${req}\n` : ''}${quoteVal ? `💰 *Quotation Total:* ₹${Number(quoteVal).toLocaleString('en-IN')}\n` : ''}\nWe invite you to visit our live showroom displays. Feel free to reply here for catalogue links or sample requests.\n\nWarm regards,\n*${brandName} Team*`,
    },
    {
      id: 'greeting',
      title: 'Showroom Follow-up & Greeting',
      icon: 'chatbubble-outline',
      description: 'Polite reminder and invitation to showroom',
      getMessage: () =>
        `Hello *${name}*! 👋\n\nGreetings from *${brandName}* (${tagline}).\n\nWe wanted to check if you have any questions regarding your tile and sanitary requirements. Our showroom has new arrivals and premium mockups ready for you to explore!\n\nPlease let us know when you would like to visit.\n\nBest regards,\n*${brandName}*`,
    },
    {
      id: 'order',
      title: 'Order Confirmation & Receipt',
      icon: 'checkmark-circle-outline',
      description: 'Congratulations note on booking the materials',
      getMessage: () =>
        `🎉 *Order Confirmed - ${brandName}*\n\nDear *${name}*,\n\nWe are delighted to confirm your order${quoteVal ? ` of *₹${Number(quoteVal).toLocaleString('en-IN')}*` : ''}!\n\nThank you for choosing ${brandName}. Our dispatch team is preparing your materials with utmost care.\n\nWarm regards,\n*${brandName} Management*`,
    },
    {
      id: 'location',
      title: 'Showroom Location & Visiting Hours',
      icon: 'location-outline',
      description: 'Share Google Maps directions and store contact info',
      getMessage: () =>
        `📍 *Visit ${brandName}*\n\nDear *${name}*,\n\nOur showroom is open from *9:00 AM to 9:00 PM* (Monday to Sunday).\n\nExperience live kitchen & bathroom mockup displays, imported tiles, and luxury sanitary wares.\n\n📞 Call us for assistance anytime.\n*${brandName}*`,
    },
  ];

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.sheetCard}>
          {/* Header */}
          <View style={styles.header}>
            <View style={styles.headerIcon}>
              <Text style={{ fontSize: 20 }}>💬</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>Send WhatsApp Message</Text>
              <Text style={styles.subtitle} numberOfLines={2}>
                To: {name} ({phone})
              </Text>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Text style={styles.closeBtnText}>✕</Text>
            </TouchableOpacity>
          </View>

          {/* Template Options */}
          <ScrollView style={styles.list} contentContainerStyle={{ gap: 10, paddingBottom: 10 }}>
            {templates.map((tpl) => (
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
          <TouchableOpacity style={styles.cancelBtn} onPress={onClose} activeOpacity={0.8}>
            <Text style={styles.cancelBtnText}>Cancel</Text>
          </TouchableOpacity>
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
    maxHeight: '80%',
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
    marginBottom: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  headerIcon: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: '#EFF6FF',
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
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#64748B',
  },
  list: {
    marginBottom: 12,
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
  templateHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  templateTitle: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#0F172A',
    marginBottom: 2,
  },
  sendArrow: {
    fontSize: 16,
    fontWeight: '700',
    color: '#64748B',
  },
  templateDesc: {
    fontSize: 12,
    color: '#475569',
    lineHeight: 16,
  },
  cancelBtn: {
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: '#F8FAFC',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  cancelBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#64748B',
  },
});
