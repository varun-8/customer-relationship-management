import React, { useRef, useEffect } from 'react';
import { getStatusBadgeStyle, formatStatusLabel } from '../../utils/leadHelpers';
import { TouchableOpacity, View, Animated, Easing } from 'react-native';
import { Text } from '../../ui/Text';
import Ionicons from '@expo/vector-icons/Ionicons';
import { ContactButtons } from '../../ui/ContactButtons';
import { StyleSheet, Platform } from 'react-native';

// Memoized lead row: only re-renders when its own record changes (smooth scrolling + cheap background syncs)
export const LeadCard = React.memo(function LeadCard({ item, onSelect, onWhatsApp }) {
  const data = item.data instanceof Map ? Object.fromEntries(item.data) : (item.data || item);
  const initial = (data.customerName || 'C').charAt(0).toUpperCase();
  const statusStyle = getStatusBadgeStyle(data.status);
  const phone = data.mobilePhone || data.phone || '';
  const customerType = data.customerType || '';
  const quotationVal = Number(data.quotationValue || data.orderValue || data.tileBudget || 0);
  const quotationStr = quotationVal > 0
    ? (quotationVal >= 100000 ? `₹${(quotationVal / 100000).toFixed(1)}L` : `₹${quotationVal.toLocaleString('en-IN')}`)
    : null;
  const location = data.location || data.city || '';
  const salesperson = data.salesperson || '';

  return (
    <TouchableOpacity
      style={styles.leadCard}
      activeOpacity={0.75}
      onPress={() => onSelect(item)}
    >
      <View style={[styles.leadAccentBar, { backgroundColor: statusStyle.bar }]} />

      {/* Avatar */}
      <View style={[styles.leadAvatar, { backgroundColor: statusStyle.bg, borderColor: statusStyle.border }]}>
        <Text style={[styles.leadAvatarText, { color: statusStyle.dot }]}>{initial}</Text>
      </View>

      {/* Info block */}
      <View style={styles.leadInfoCol}>
        {/* Row 1: Name + Status */}
        <View style={styles.leadHeaderRow}>
          <Text style={styles.leadName} numberOfLines={3}>
            {data.customerName || 'Unnamed Customer'}
          </Text>
          <View style={[styles.leadStatusPill, { backgroundColor: statusStyle.bg, borderColor: statusStyle.border }]}>
            <View style={[styles.leadStatusDot, { backgroundColor: statusStyle.dot }]} />
            <Text style={[styles.leadStatusText, { color: statusStyle.text }]}>
              {formatStatusLabel(data.status)}
            </Text>
          </View>
        </View>

        {/* Row 2: Type badge + value badge + location */}
        <View style={styles.leadMetaRow}>
          {customerType ? (
            <View style={styles.leadTypeBadge}>
              <Text style={styles.leadTypeBadgeText}>{customerType}</Text>
            </View>
          ) : null}
          {quotationStr ? (
            <View style={styles.leadValueBadge}>
              <Text style={styles.leadValueBadgeText}>{quotationStr}</Text>
            </View>
          ) : null}
          {location ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3, flexShrink: 1 }}>
                <Ionicons name="location-outline" size={11} color="#64748B" />
                <Text style={styles.leadLocationText} numberOfLines={1}>{location}</Text>
              </View>
          ) : null}
        </View>

        {/* Row 3: ID + phone or salesperson */}
        <View style={styles.leadFooterRow}>
          <Text style={styles.leadIdText}>#{item.customerId || 'CUS-000000'}</Text>
          {phone ? (
            <View style={styles.leadPhoneChip}>
              <Ionicons name="call-outline" size={9} color="#64748B" />
              <Text style={styles.leadPhone} numberOfLines={1}>{phone}</Text>
            </View>
          ) : salesperson ? (
            <Text style={styles.leadPhone} numberOfLines={1}>{salesperson}</Text>
          ) : null}
        </View>
      </View>

      <ContactButtons
        phone={phone}
        name={data.customerName}
        onWhatsApp={onWhatsApp ? () => onWhatsApp({ ...data, phone, customerId: item.customerId }) : undefined}
        size={36}
        style={styles.leadContacts}
      />
    </TouchableOpacity>
  );

});

export const LeadCardSkeleton = () => {
  const pulse = useRef(new Animated.Value(0.45)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 750, easing: Easing.inOut(Easing.quad), useNativeDriver: true, isInteraction: false }),
        Animated.timing(pulse, { toValue: 0.45, duration: 750, easing: Easing.inOut(Easing.quad), useNativeDriver: true, isInteraction: false }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);
  return (
    <Animated.View style={[styles.leadCard, { opacity: pulse, paddingVertical: 14, paddingLeft: 14 }]}>
      <View style={[styles.leadAvatar, { backgroundColor: '#E2E8F0', borderColor: '#E2E8F0' }]} />
      <View style={{ flex: 1 }}>
        <View style={{ height: 13, width: '55%', borderRadius: 6, backgroundColor: '#E2E8F0', marginBottom: 9 }} />
        <View style={{ height: 10, width: '80%', borderRadius: 5, backgroundColor: '#F1F5F9', marginBottom: 7 }} />
        <View style={{ height: 10, width: '35%', borderRadius: 5, backgroundColor: '#F1F5F9' }} />
      </View>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  // ── Premium Lead Card ──
  leadCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingVertical: 12,
    paddingRight: 10,
    paddingLeft: 12,
    marginBottom: 8,
  },
  leadAccentBar: {
    width: 3,
    alignSelf: 'stretch',
    borderTopLeftRadius: 0,
    borderBottomLeftRadius: 0,
    marginRight: 0,
    position: 'absolute',
    left: 0,
    top: 10,
    bottom: 10,
    borderTopRightRadius: 4,
    borderBottomRightRadius: 4,
  },
  leadContacts: { flexDirection: 'column', gap: 8, marginLeft: 8 },
  leadAvatar: {
    width: 42,
    height: 42,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
    borderWidth: 1.5,
  },
  leadAvatarText: {
    fontSize: 17,
    fontWeight: '700',
  },
  leadInfoCol: {
    flex: 1,
  },
  leadHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
    marginBottom: 5,
  },
  leadName: {
    fontSize: 14.5,
    fontWeight: '700',
    color: '#0F172A',
    letterSpacing: -0.2,
    flex: 1,
  },
  leadMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    flexWrap: 'wrap',
    marginBottom: 5,
  },
  leadTypeBadge: {
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  leadTypeBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#334155',
    letterSpacing: 0.1,
  },
  leadValueBadge: {
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  leadValueBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#2563EB',
  },
  leadLocationText: {
    fontSize: 11,
    color: '#64748B',
    fontWeight: '500',
  },
  leadFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  leadIdText: {
    fontSize: 11,
    color: '#94A3B8',
    fontWeight: '600',
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
  },
  leadPhoneChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  leadPhone: {
    fontSize: 11,
    color: '#64748B',
    fontWeight: '600',
  },
  leadStatusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 8,
    borderWidth: 1,
    gap: 4,
  },
  leadStatusDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
  },
  leadStatusText: {
    fontSize: 11,
    fontWeight: '700',
  },
});
