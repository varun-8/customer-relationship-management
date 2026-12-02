import React from 'react';
import { Animated, Dimensions, Easing, Alert, Modal, View, StyleSheet } from 'react-native';
import { openWhatsAppChat } from '../../utils/contact';
import { styles as shared } from './celebrationStyles';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Text } from '../../ui/Text';
import { Button } from '../../ui/Button';
import { Platform } from 'react-native';

export const CONFETTI_COLORS = ['#2563EB', '#2563EB', '#B45309', '#2563EB', '#475569', '#B45309', '#B45309', '#2563EB'];

export const CONFETTI_PIECES = Array.from({ length: 26 }).map((_, i) => ({
  id: i,
  left: (i * 3.7) + (Math.sin(i) * 3),
  width: (i % 3 === 0) ? 10 : (i % 2 === 0 ? 8 : 6),
  height: (i % 2 === 0) ? 14 : 9,
  color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
  rot: ((i * 53) % 360) + 180,
  radius: (i % 3 === 0) ? 2 : 4,
}));

// Professional Executive Lead / Customer Saved Confirmation Modal Component with Cool Celebration Animation
export function LeadSuccessCelebrationModal({ visible, customer, orderValue, isOrder = false, onClose, branding }) {
  const scaleAnim = React.useRef(new Animated.Value(0.85)).current;
  const opacityAnim = React.useRef(new Animated.Value(0)).current;
  const glowAnim = React.useRef(new Animated.Value(0)).current;

  // Particle confetti animation states
  const confettiAnims = React.useRef(
    CONFETTI_PIECES.map(() => ({
      y: new Animated.Value(-60),
      x: new Animated.Value(0),
      rot: new Animated.Value(0),
      opacity: new Animated.Value(0),
    }))
  ).current;

  React.useEffect(() => {
    if (visible) {
      scaleAnim.setValue(0.8);
      opacityAnim.setValue(0);

      Animated.parallel([
        Animated.timing(opacityAnim, {
          toValue: 1,
          duration: 250,
          useNativeDriver: true,
        }),
        Animated.spring(scaleAnim, {
          toValue: 1,
          friction: 5,
          tension: 75,
          useNativeDriver: true,
        }),
      ]).start();

      if (isOrder) {
        const screenHeight = Dimensions.get('window').height;

        // Animate each confetti particle
        confettiAnims.forEach((anim, idx) => {
          anim.y.setValue(-40 - (idx * 15));
          anim.x.setValue((Math.random() - 0.5) * 40);
          anim.rot.setValue(0);
          anim.opacity.setValue(1);

          const delay = (idx % 8) * 80;
          const duration = 2200 + ((idx % 5) * 250);

          Animated.sequence([
            Animated.delay(delay),
            Animated.parallel([
              Animated.timing(anim.y, {
                toValue: screenHeight * 0.9,
                duration,
                easing: Easing.bezier(0.25, 0.1, 0.25, 1),
                useNativeDriver: true,
              }),
              Animated.timing(anim.rot, {
                toValue: 1,
                duration,
                easing: Easing.linear,
                useNativeDriver: true,
              }),
              Animated.sequence([
                Animated.timing(anim.x, {
                  toValue: (idx % 2 === 0 ? 1 : -1) * (24 + (idx * 2)),
                  duration: duration * 0.5,
                  useNativeDriver: true,
                }),
                Animated.timing(anim.x, {
                  toValue: (idx % 2 === 0 ? -1 : 1) * (24 + (idx * 2)),
                  duration: duration * 0.5,
                  useNativeDriver: true,
                }),
              ]),
              Animated.sequence([
                Animated.delay(duration - 600),
                Animated.timing(anim.opacity, {
                  toValue: 0,
                  duration: 600,
                  useNativeDriver: true,
                }),
              ]),
            ]),
          ]).start();
        });

        // Pulsing glow loop
        Animated.loop(
          Animated.sequence([
            Animated.timing(glowAnim, {
              toValue: 1,
              duration: 900,
              easing: Easing.out(Easing.ease),
              useNativeDriver: true, isInteraction: false,
            }),
            Animated.timing(glowAnim, {
              toValue: 0,
              duration: 900,
              easing: Easing.in(Easing.ease),
              useNativeDriver: true, isInteraction: false,
            }),
          ])
        ).start();
      }
    }
  }, [visible, isOrder]);

  if (!visible) return null;

  const customerData = customer ? (customer.data || customer) : null;
  const data = (customerData instanceof Map)
    ? Object.fromEntries(customerData)
    : (customerData || {});
  const name = data.customerName || 'Valued Client';
  const val = orderValue || data.orderValue || data.quotationValue || data.tileBudget;
  const phone = data.phone || data.mobilePhone;
  const customerId = customer?.customerId || data.customerId || 'CUS-LEAD';
  const customerType = data.customerType || 'Building Owner';
  const salesperson = data.salesperson || '';

  const handleShareWhatsApp = () => {
    if (!phone) {
      Alert.alert('No Phone', 'No phone number is registered for this customer.');
      return;
    }
    const msg = isOrder
      ? `*Order Confirmed - ${branding?.appName || 'Vasantham CRM'}*\n\nDear *${name}* (Ref #${customerId}),\n\nWe are pleased to confirm your order${val ? ` of *₹ ${Number(val).toLocaleString('en-IN')}*` : ''}!\n\nThank you for choosing ${branding?.appName || 'Vasantham Tiles & Sanitary Wares'}. Our showroom fulfillment team is processing your requirements.`
      : `*Welcome to ${branding?.appName || 'Vasantham CRM'}*\n\nDear *${name}* (Ref #${customerId}),\n\nThank you for reaching out to ${branding?.appName || 'Vasantham Tiles & Sanitary Wares'}! Your inquiry has been registered with our team.\n\nFeel free to connect with us for tile designs, 3D layouts, and quotation updates.`;

    openWhatsAppChat(phone, msg);
  };

  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={onClose}>
      <Animated.View style={[shared.celebrationOverlay, { opacity: opacityAnim }]}>
        {/* Dynamic Falling Confetti Particles for Order Confirmed Celebration */}
        {isOrder && (
          <View pointerEvents="none" style={StyleSheet.absoluteFill}>
            {CONFETTI_PIECES.map((piece, idx) => {
              const anim = confettiAnims[idx];
              if (!anim) return null;
              const spin = anim.rot.interpolate({
                inputRange: [0, 1],
                outputRange: ['0deg', `${piece.rot}deg`],
              });

              return (
                <Animated.View
                  key={piece.id}
                  style={{
                    position: 'absolute',
                    left: `${piece.left}%`,
                    width: piece.width,
                    height: piece.height,
                    backgroundColor: piece.color,
                    borderRadius: piece.radius,
                    opacity: anim.opacity,
                    transform: [
                      { translateY: anim.y },
                      { translateX: anim.x },
                      { rotate: spin },
                    ],
                  }}
                />
              );
            })}
          </View>
        )}

        <Animated.View style={[shared.celebrationCard, { transform: [{ scale: scaleAnim }] }]}>
          {/* Executive Glowing Header Badge */}
          {isOrder ? (
            <View style={{ alignItems: 'center', marginBottom: 12 }}>
              <Animated.View
                style={{
                  position: 'absolute',
                  width: 72,
                  height: 72,
                  borderRadius: 36,
                  backgroundColor: '#FFFBEB',
                  opacity: glowAnim.interpolate({ inputRange: [0, 1], outputRange: [0.3, 0.8] }),
                  transform: [{ scale: glowAnim.interpolate({ inputRange: [0, 1], outputRange: [1, 1.25] }) }],
                }}
              />
              <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: '#FFFBEB', borderWidth: 2, borderColor: '#FDE68A', alignItems: 'center', justifyContent: 'center' }}>
                <View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: '#B45309', alignItems: 'center', justifyContent: 'center' }}>
                  <Ionicons name="star" size={18} color="#FFFFFF" />
                </View>
              </View>
            </View>
          ) : null}

          <View
            style={[
              styles.celebrationBadgeChip,
              isOrder
                ? { backgroundColor: '#FFFBEB', borderColor: '#FDE68A' }
                : { backgroundColor: '#EFF6FF', borderColor: '#DBEAFE' },
            ]}
          >
            <Text
              style={[
                styles.celebrationBadgeChipText,
                isOrder ? { color: '#B45309' } : { color: '#2563EB' },
              ]}
            >
              {isOrder ? 'ORDER CONFIRMED • DEAL WON' : 'LEAD REGISTERED • PIPELINE ACTIVE'}
            </Text>
          </View>

          <Text style={styles.celebrationMainTitle}>
            {isOrder ? 'Order Confirmed!' : 'Customer Registered'}
          </Text>
          <Text style={styles.celebrationSubtitleText}>
            {isOrder
              ? 'Congratulations! Deal locked into showroom sales.'
              : 'Lead profile saved successfully into showroom pipeline.'}
          </Text>

          {/* Snapshot Summary Box */}
          <View style={styles.celebrationSnapshotCard}>
            <View style={styles.celebrationDataRow}>
              <Text style={styles.celebrationRowLabel}>Client</Text>
              <Text style={styles.celebrationRowValueBold} numberOfLines={1}>
                {name}
              </Text>
            </View>

            <View style={styles.celebrationDataRow}>
              <Text style={styles.celebrationRowLabel}>Customer ID</Text>
              <Text style={styles.celebrationIdText}>
                #{customerId}
              </Text>
            </View>

            {phone ? (
              <View style={styles.celebrationDataRow}>
                <Text style={styles.celebrationRowLabel}>Phone</Text>
                <Text style={styles.celebrationRowValueRegular}>
                  {phone}
                </Text>
              </View>
            ) : null}

            <View style={styles.celebrationDataRow}>
              <Text style={styles.celebrationRowLabel}>Category</Text>
              <Text style={styles.celebrationRowValueRegular}>
                {customerType}
              </Text>
            </View>

            {salesperson ? (
              <View style={styles.celebrationDataRow}>
                <Text style={styles.celebrationRowLabel}>Staff Assigned</Text>
                <Text style={styles.celebrationRowValueRegular}>
                  {salesperson}
                </Text>
              </View>
            ) : null}

            {val && Number(val) > 0 ? (
              <View style={[styles.celebrationDataRow, { borderBottomWidth: 0, paddingTop: 10 }]}>
                <Text style={styles.celebrationRowLabel}>
                  {isOrder ? 'Order Value' : 'Estimated Value'}
                </Text>
                <Text style={styles.celebrationAmountText}>
                  ₹ {Number(val).toLocaleString('en-IN')}
                </Text>
              </View>
            ) : null}
          </View>

          {/* Action Buttons */}
          <View style={{ gap: 10, width: '100%', marginTop: 8 }}>
            {phone ? (
              <Button
                title={isOrder ? 'Share Order on WhatsApp' : 'Share Welcome on WhatsApp'}
                icon="logo-whatsapp"
                tone="whatsapp"
                fullWidth
                onPress={handleShareWhatsApp}
              />
            ) : null}

            <Button title="Continue to CRM" variant="ghost" tone="neutral" fullWidth onPress={onClose} />
          </View>
        </Animated.View>
      </Animated.View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  celebrationBadgeChip: {
    backgroundColor: '#DBEAFE',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#BFDBFE',
    marginBottom: 8,
  },
  celebrationBadgeChipText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#2563EB',
    letterSpacing: 0.5,
  },
  celebrationMainTitle: {
    fontSize: 22,
    fontWeight: '700',
    color: '#0F172A',
    letterSpacing: -0.3,
    textAlign: 'center',
  },
  celebrationSubtitleText: {
    fontSize: 12.5,
    color: '#64748B',
    textAlign: 'center',
    marginTop: 4,
    lineHeight: 17,
  },
  celebrationSnapshotCard: {
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 14,
    width: '100%',
    marginVertical: 16,
  },
  celebrationDataRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 7,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  celebrationRowLabel: {
    fontSize: 12,
    color: '#64748B',
    fontWeight: '600',
  },
  celebrationRowValueBold: {
    fontSize: 13,
    color: '#0F172A',
    fontWeight: '700',
    maxWidth: '65%',
    textAlign: 'right',
  },
  celebrationRowValueRegular: {
    fontSize: 13,
    color: '#334155',
    fontWeight: '600',
    maxWidth: '65%',
    textAlign: 'right',
  },
  celebrationIdText: {
    fontSize: 12,
    color: '#2563EB',
    fontWeight: '700',
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
  },
  celebrationAmountText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#2563EB',
  },
});
