import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import {
  StatusBar,
  StyleSheet,
  View,
  FlatList,
  TouchableOpacity,
  ScrollView,
  RefreshControl,
  ActivityIndicator,
  Alert,
  Modal,
  Platform,
  Linking,
  Image,
  Animated,
  Dimensions,
  KeyboardAvoidingView,
  AppState,
  BackHandler,
  Easing,
} from 'react-native';
import { Text, TextInput } from './src/ui/Text';
import Ionicons from '@expo/vector-icons/Ionicons';
import { colors } from './src/theme/colors';
import { typography } from './src/theme/typography';
import { apiClient, FALLBACK_SCHEMA } from './src/api/client';
import { DynamicFieldRenderer } from './src/components/DynamicFieldRenderer';
import { PROFILES } from './src/components/profile/ProfileSelectorModal';
import { MobileFollowupSheet } from './src/components/followups/MobileFollowupSheet';
import { MobileFollowupLogModal } from './src/components/followups/MobileFollowupLogModal';
import { MobileLostSaleModal } from './src/components/lost-sales/MobileLostSaleModal';
import { WhatsAppTemplateModal } from './src/components/WhatsAppTemplateModal';
import { MobileShiftKpiModal } from './src/components/kpi/MobileShiftKpiModal';
import { MobileQrScannerModal } from './src/components/pairing/MobileQrScannerModal';
import { MobileLoginScreen } from './src/components/auth/MobileLoginScreen';
import { MobileSettingsModal } from './src/components/settings/MobileSettingsModal';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from './src/ui/Button';
import { StatStrip } from './src/ui/StatStrip';
import { QuickActions } from './src/ui/QuickActions';
import { BottomNav } from './src/components/layout/BottomNav';
import { FormStepper } from './src/components/form/FormStepper';
import { AppHeader, HEADER_TOP_COLOR } from './src/components/layout/AppHeader';
import { EmptyState } from './src/ui/StateViews';
import { useToast } from './src/ui/Toast';
import { useAutoReconnect } from './src/api/useAutoReconnect';
import { statusBadgeStyle, accents } from './src/theme/accents';
import { FadeSlideIn, ListItemIn } from './src/ui/motion';
import { ContactButtons } from './src/ui/ContactButtons';
import { SectionBanner } from './src/components/form/SectionBanner';
import { SECTION_LOOK, hasValue } from './src/components/form/formSections';
import { callPhone, openWhatsAppChat } from './src/utils/contact';
import { toLocalDateStr } from './src/utils/date';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { InfoTable } from './src/ui/InfoTable';
import { LeadTableHeader, LeadTableRow, leadTableStyles, sortLeads, nextSort, SORT_DEFAULT } from './src/components/leads/LeadTable';
import { getRecordData, isSameStaff, formatFieldValue } from './src/utils/records';

const APP_LOGO = require('./assets/logo.png');

const CONFETTI_COLORS = ['#2563EB', '#2563EB', '#B45309', '#2563EB', '#475569', '#B45309', '#B45309', '#2563EB'];
const CONFETTI_PIECES = Array.from({ length: 26 }).map((_, i) => ({
  id: i,
  left: (i * 3.7) + (Math.sin(i) * 3),
  width: (i % 3 === 0) ? 10 : (i % 2 === 0 ? 8 : 6),
  height: (i % 2 === 0) ? 14 : 9,
  color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
  rot: ((i * 53) % 360) + 180,
  radius: (i % 3 === 0) ? 2 : 4,
}));

const formatShortDate = (dateStr) => {
  if (!dateStr) return '';
  try {
    const parts = String(dateStr).split('T')[0].split('-');
    if (parts.length === 3) {
      const monthIndex = parseInt(parts[1], 10) - 1;
      const day = parseInt(parts[2], 10);
      const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      if (months[monthIndex]) {
        return `${day} ${months[monthIndex]}`;
      }
    }
    return dateStr;
  } catch (e) {
    return dateStr;
  }
};

const formatStatusLabel = (status) => {
  if (!status) return 'Follow-up';
  if (status === 'Future Requirement') return 'Future Req.';
  return status;
};

const getStatusBadgeStyle = statusBadgeStyle;

const getRequirementChipStyle = (val) => {
  const v = (val || '').toLowerCase();
  if (v.includes('tile')) return { bg: '#EFF6FF', border: '#BFDBFE', text: '#2563EB', dot: '#2563EB' };
  if (v.includes('sanitary') || v.includes('bath') || v.includes('toilet') || v.includes('basin')) return { bg: '#EFF6FF', border: '#BFDBFE', text: '#2563EB', dot: '#2563EB' };
  if (v.includes('cp') || v.includes('tap') || v.includes('faucet') || v.includes('shower')) return { bg: '#EFF6FF', border: '#BFDBFE', text: '#2563EB', dot: '#2563EB' };
  if (v.includes('adhesive') || v.includes('grout')) return { bg: '#F1F5F9', border: '#CBD5E1', text: '#475569', dot: '#475569' };
  return { bg: '#FFFBEB', border: '#FDE68A', text: '#B45309', dot: '#B45309' };
};

const renderRequirementPills = (req) => {
  if (!req) return null;
  const arr = Array.isArray(req)
    ? req
    : String(req).split(',').map((s) => s.trim()).filter(Boolean);

  if (arr.length === 0) return null;

  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 }}>
      {arr.map((item, idx) => {
        const style = getRequirementChipStyle(item);
        return (
          <View
            key={idx}
            style={{
              backgroundColor: style.bg,
              borderColor: style.border,
              borderWidth: 1,
              paddingHorizontal: 10,
              paddingVertical: 4.5,
              borderRadius: 8,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 5,
            }}
          >
            <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: style.dot }} />
            <Text style={{ fontSize: 12, fontWeight: '700', color: style.text }}>
              {item}
            </Text>
          </View>
        );
      })}
    </View>
  );
};

const getBrandingIconEmoji = (iconName) => {
  switch (iconName) {
    case 'Box': return '📦';
    case 'Layers': return '📚';
    case 'Building': return '🏢';
    case 'Sparkles': return '✨';
    case 'Gem': return '💎';
    case 'ShoppingBag': return '🛍️';
    case 'Store': return '🏬';
    case 'Briefcase': return '💼';
    case 'Shield': return '🛡️';
    default: return '🏢';
  }
};

// Premium Vector-Style Line-Art Navigation Icons
const SECTIONS = [
  {
    id: 'contact',
    title: 'Profile & Contact',
    shortTitle: '1. Contact',
    fieldNames: ['customerId', 'entryDate', 'customerName', 'phone', 'location', 'leadSource', 'salesperson', 'customerType'],
  },
  {
    id: 'requirements',
    title: 'Project Requirements',
    shortTitle: '2. Project',
    fieldNames: ['houseStage', 'requirement', 'approxQuantity', 'tileBudget', 'sanitaryRequirement', 'adhesiveRequirement'],
  },
  {
    id: 'quotation',
    title: 'Quotation & Financials',
    shortTitle: '3. Quotation',
    fieldNames: ['quotationValue', 'quotationDate', 'status', 'orderValue', 'crossSell'],
  },
  {
    id: 'followup',
    title: 'Follow-up & Notes',
    shortTitle: '4. Follow-up',
    fieldNames: ['nextFollowUp', 'lastFollowUp', 'followUpCount', 'lastReason'],
  },
];

// Professional Executive Lead / Customer Saved Confirmation Modal Component with Cool Celebration Animation
function LeadSuccessCelebrationModal({ visible, customer, orderValue, isOrder = false, onClose, branding }) {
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
      <Animated.View style={[styles.celebrationOverlay, { opacity: opacityAnim }]}>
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

        <Animated.View style={[styles.celebrationCard, { transform: [{ scale: scaleAnim }] }]}>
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
                  <Text style={{ color: '#FFFFFF', fontSize: 18, fontWeight: '700' }}>★</Text>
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
              <TouchableOpacity
                style={styles.celebrationWhatsAppActionBtn}
                activeOpacity={0.8}
                onPress={handleShareWhatsApp}
              >
                <Text style={styles.celebrationWhatsAppActionBtnText}>
                  {isOrder ? 'Share Order on WhatsApp' : 'Share Welcome on WhatsApp'}
                </Text>
              </TouchableOpacity>
            ) : null}

            <TouchableOpacity
              style={styles.celebrationContinueBtn}
              activeOpacity={0.7}
              onPress={onClose}
            >
              <Text style={styles.celebrationContinueBtnText}>Continue to CRM</Text>
            </TouchableOpacity>
          </View>
        </Animated.View>
      </Animated.View>
    </Modal>
  );
}

// Custom Professional Lead Updated Confirmation Modal
function LeadUpdateSuccessModal({ visible, leadName, customerId, onDone }) {
  const scaleAnim = React.useRef(new Animated.Value(0.85)).current;
  const opacityAnim = React.useRef(new Animated.Value(0)).current;

  React.useEffect(() => {
    if (visible) {
      scaleAnim.setValue(0.85);
      opacityAnim.setValue(0);
      Animated.parallel([
        Animated.timing(opacityAnim, { toValue: 1, duration: 200, useNativeDriver: true }),
        Animated.spring(scaleAnim, { toValue: 1, friction: 6, tension: 70, useNativeDriver: true }),
      ]).start();
    }
  }, [visible]);

  if (!visible) return null;

  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={onDone}>
      <Animated.View style={[styles.celebrationOverlay, { opacity: opacityAnim }]}>
        <Animated.View style={[styles.celebrationCard, { transform: [{ scale: scaleAnim }], maxWidth: 340, padding: 22, alignItems: 'center' }]}>
          {/* Executive Verified Shield */}
          <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: '#EFF6FF', borderWidth: 1.5, borderColor: '#BFDBFE', alignItems: 'center', justifyContent: 'center', marginBottom: 12 }}>
            <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: '#2563EB', alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ color: '#FFFFFF', fontSize: 17, fontWeight: '700' }}>✓</Text>
            </View>
          </View>

          <Text style={{ fontSize: 18, fontWeight: '700', color: '#0F172A', textAlign: 'center', letterSpacing: -0.3 }}>
            Lead Profile Updated
          </Text>

          <Text style={{ fontSize: 13, fontWeight: '600', color: '#64748B', textAlign: 'center', marginTop: 6, lineHeight: 18 }}>
            Details for <Text style={{ color: '#0F172A', fontWeight: '700' }}>"{leadName || 'Customer'}"</Text> have been updated and synchronized with showroom database.
          </Text>

          {customerId ? (
            <View style={{ marginTop: 12, backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: '#E2E8F0', borderRadius: 8, paddingVertical: 5, paddingHorizontal: 12 }}>
              <Text style={{ fontSize: 11.5, fontWeight: '700', color: '#2563EB', fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace' }}>
                Ref #{customerId}
              </Text>
            </View>
          ) : null}

          <TouchableOpacity
            style={{ marginTop: 18, width: '100%', backgroundColor: '#0F172A', borderRadius: 12, paddingVertical: 13, alignItems: 'center', justifyContent: 'center' }}
            onPress={onDone}
            activeOpacity={0.8}
          >
            <Text style={{ color: '#FFFFFF', fontSize: 13.5, fontWeight: '700', letterSpacing: 0.2 }}>
              Done & View Lead
            </Text>
          </TouchableOpacity>
        </Animated.View>
      </Animated.View>
    </Modal>
  );
}

// Professional Vector Logout Icon (Door Frame + Exit Arrow)
function LogoutVectorIcon({ size = 20, color = '#DC2626' }) {
  return (
    <View style={{ width: size, height: size, justifyContent: 'center', alignItems: 'center' }}>
      {/* Door frame */}
      <View
        style={{
          position: 'absolute',
          left: 1,
          top: 1,
          bottom: 1,
          width: size * 0.45,
          borderWidth: 1.8,
          borderColor: color,
          borderRightWidth: 0,
          borderRadius: 2.5,
        }}
      />
      {/* Arrow stem */}
      <View
        style={{
          position: 'absolute',
          left: size * 0.28,
          width: size * 0.52,
          height: 1.8,
          backgroundColor: color,
          borderRadius: 1,
        }}
      />
      {/* Arrow top head */}
      <View
        style={{
          position: 'absolute',
          right: 1.5,
          top: size * 0.5 - 4.5,
          width: 5.5,
          height: 1.8,
          backgroundColor: color,
          borderRadius: 1,
          transform: [{ rotate: '45deg' }],
        }}
      />
      {/* Arrow bottom head */}
      <View
        style={{
          position: 'absolute',
          right: 1.5,
          bottom: size * 0.5 - 4.5,
          width: 5.5,
          height: 1.8,
          backgroundColor: color,
          borderRadius: 1,
          transform: [{ rotate: '-45deg' }],
        }}
      />
    </View>
  );
}

// Executive Logout Confirmation Modal Component
function LogoutConfirmationModal({ visible, currentProfile, onClose, onConfirmLogout }) {
  if (!visible) return null;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.logoutModalOverlay}>
        <View style={styles.logoutModalCard}>
          <View style={styles.logoutModalIconBadge}>
            <LogoutVectorIcon size={24} color="#DC2626" />
          </View>

          <Text style={styles.logoutModalTitle}>Sign Out</Text>
          <Text style={styles.logoutModalSubtitle}>
            Are you sure you want to end your current session? You will need your credentials to sign in again.
          </Text>

          {currentProfile ? (
            <View style={styles.logoutModalProfileCard}>
              <View style={styles.profileAvatarMini}>
                <Text style={{ fontSize: 13, fontWeight: '700', color: '#2563EB' }}>{String(currentProfile.name || '?').charAt(0).toUpperCase()}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.logoutModalProfileName} numberOfLines={1}>
                  {currentProfile.name}
                </Text>
                <Text style={styles.logoutModalProfileRole}>
                  {currentProfile.roleTitle || (currentProfile.role === 'owner' ? 'Showroom Owner' : 'Sales Executive')}
                </Text>
              </View>
            </View>
          ) : null}

          <View style={styles.logoutModalActionsRow}>
            <TouchableOpacity
              style={styles.logoutModalCancelBtn}
              onPress={onClose}
              activeOpacity={0.75}
            >
              <Text style={styles.logoutModalCancelBtnText}>Cancel</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.logoutModalConfirmBtn}
              onPress={onConfirmLogout}
              activeOpacity={0.8}
            >
              <Text style={styles.logoutModalConfirmBtnText}>Log Out</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

// Starting values for a new lead: the published form's defaults (the same ones the desktop form applies)
const buildNewLeadDefaults = (schema, profile) => {
  const values = {};
  (schema?.fields || [])
    .filter((f) => f.active !== false)
    .forEach((f) => {
      if (f.defaultValue !== null && f.defaultValue !== undefined && f.defaultValue !== '') values[f.name] = f.defaultValue;
    });
  values.entryDate = values.entryDate || toLocalDateStr();
  values.status = values.status || 'New Lead';
  values.customerType = values.customerType || 'Building Owner';
  values.requirement = values.requirement || ['Tiles'];
  if (profile?.role === 'employee') {
    const options = schema?.fields?.find((f) => f.name === 'salesperson')?.options || [];
    const own = options.find((o) => isSameStaff(o?.value ?? o, profile.name));
    values.salesperson = own ? own.value ?? own : profile.name;
  }
  return values;
};

const DETAIL_TABLE_LOOK = Object.fromEntries(
  Object.entries(SECTION_LOOK).map(([id, look]) => [id, { icon: `${look.icon}-outline`, accent: look.accent }])
);
const EMPHASISED = ['phone', 'salesperson', 'status', 'quotationValue', 'orderValue', 'nextFollowUp'];

// Rows come from the PUBLISHED form, so labels, order, custom and removed fields always match the desktop
const buildDetailRows = (section, fields, data) => {
  const mapped = SECTIONS.flatMap((s) => s.fieldNames);
  return fields
    .filter((f) => section.fieldNames.includes(f.name) || (section.id === 'followup' && !mapped.includes(f.name)))
    .filter((f) => f.name !== 'customerId' && f.name !== 'customerName')
    .filter((f) => f.name !== 'orderValue' || data.status === 'Order Confirmed')
    .map((f) => ({
      key: f.id || f.name,
      label: f.label || f.name,
      value: formatFieldValue(f, f.name === 'phone' ? data.mobilePhone || data.phone : data[f.name]),
      emphasis: EMPHASISED.includes(f.name),
      kind: f.name === 'status' ? 'status' : f.type === 'currency' ? 'money' : undefined,
    }));
};

// Memoized lead row: only re-renders when its own record changes (smooth scrolling + cheap background syncs)
const LeadCard = React.memo(function LeadCard({ item, onSelect, onWhatsApp }) {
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

const LeadCardSkeleton = () => {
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

export default function App() {
  const toast = useToast();
  const insets = useSafeAreaInsets();
  // Mobile Startup Connection & Role Authentication State
  const [isPairedState, setIsPairedState] = useState(null); // null (checking) | true | false
  const [authRoleState, setAuthRoleState] = useState(null); // null (role select) | 'sales_executive'

  const [activeScreen, setActiveScreen] = useState('list'); // 'list' | 'followups' | 'add' | 'detail'
  const [editingCustomerId, setEditingCustomerId] = useState(null);
  const [formSection, setFormSection] = useState('contact');
  const [formSchema, setFormSchema] = useState(FALLBACK_SCHEMA);
  const [branding, setBranding] = useState({
    appName: 'Vasantham CRM',
    appShortName: 'Vasantham',
    tagline: 'Tiles & Sanitary Wares CRM',
    logoType: 'image',
    logoIcon: 'Box',
    logoImage: '',
    primaryColor: '#2563EB',
  });
  const [customers, setCustomers] = useState([]);
  const [selectedCustomer, setSelectedCustomer] = useState(null);
  const [formData, setFormData] = useState({});
  const [errors, setErrors] = useState({});
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [leadView, setLeadView] = useState('table'); // 'table' | 'cards' (remembered on this phone)
  const [leadSort, setLeadSort] = useState(SORT_DEFAULT);

  useEffect(() => {
    AsyncStorage.getItem('vasantham_leads_view')
      .then((v) => v === 'cards' && setLeadView('cards'))
      .catch(() => {});
  }, []);

  const changeLeadView = (view) => {
    setLeadView(view);
    AsyncStorage.setItem('vasantham_leads_view', view).catch(() => {});
  };
  const handleSortLeads = useCallback((key) => setLeadSort((current) => nextSort(current, key)), []);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [isOnline, setIsOnline] = useState(true);
  // true while the signed-in account still uses a password that is built into the app
  const [passwordWarning, setPasswordWarning] = useState(false);
  const [existingCustomerAlert, setExistingCustomerAlert] = useState(null);
  const [checkingMobilePhone, setCheckingMobilePhone] = useState(false);

  // Active Staff / Owner Profile State
  const [profiles, setProfiles] = useState(PROFILES);
  const [currentProfile, setCurrentProfile] = useState(PROFILES[0]);
  const isOwner = currentProfile?.role === 'owner';
  const [showLogoutModal, setShowLogoutModal] = useState(false);
  const [ownerStaffFilter, setOwnerStaffFilter] = useState('all');

  // Follow-up Management State
  const [followups, setFollowups] = useState([]);
  const [followupCounts, setFollowupCounts] = useState({ today: 0, upcoming: 0, overdue: 0, hot: 0, total: 0 });
  const [followupTab, setFollowupTab] = useState('today');
  const [followupTempFilter, setFollowupTempFilter] = useState('all');
  const [loadingFollowups, setLoadingFollowups] = useState(false);
  const [loggingFollowupItem, setLoggingFollowupItem] = useState(null);
  const [markingLostItem, setMarkingLostItem] = useState(null);

  // Celebration Animation Modal State
  const [showOrderCelebration, setShowOrderCelebration] = useState(false);
  const [celebrationData, setCelebrationData] = useState(null);
  const [updatedLeadModal, setUpdatedLeadModal] = useState({ visible: false, leadName: '', customerId: '', customer: null });
  const [whatsAppModalCustomer, setWhatsAppModalCustomer] = useState(null);

  // Server IP & Diagnostic Settings Modal
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [showQrScanner, setShowQrScanner] = useState(false);
  const [autoDetecting, setAutoDetecting] = useState(false);
  const [serverHost, setServerHost] = useState('');
  const [connectionStatus, setConnectionStatus] = useState(null);
  const [testingConn, setTestingConn] = useState(false);

  // Daily KPI State
  const [showKpiModal, setShowKpiModal] = useState(false);
  const [kpiStaff, setKpiStaff] = useState('');
  const [kpiVisits, setKpiVisits] = useState('0');
  const [kpiQuotes, setKpiQuotes] = useState('0');
  const [kpiOrders, setKpiOrders] = useState('0');
  const [kpiFollowups, setKpiFollowups] = useState('0');
  const [kpiTotalBills, setKpiTotalBills] = useState('0');
  const [kpiSalesValue, setKpiSalesValue] = useState('0');
  const [kpiOldCustomers, setKpiOldCustomers] = useState(false);
  const [kpiEngineerCalls, setKpiEngineerCalls] = useState(false);
  const [kpiCrossSell, setKpiCrossSell] = useState(false);
  const [kpiNotes, setKpiNotes] = useState('');
  const [submittingKpi, setSubmittingKpi] = useState(false);

  const [startupMessage, setStartupMessage] = useState('');
  const searchTimeoutRef = useRef(null);
  const previousStepRef = useRef(0);
  const stepDirectionRef = useRef('right');
  const searchRef = useRef('');
  const staffOptionsRef = useRef([]);
  const sigRef = useRef({ customers: '', followups: '', schema: '', branding: '' });
  const syncingRef = useRef(false);

  const handleSearchChange = (text) => {
    setSearch(text);
    searchRef.current = text;
    if (searchTimeoutRef.current) {
      clearTimeout(searchTimeoutRef.current);
    }
    searchTimeoutRef.current = setTimeout(() => {
      loadCustomers(text);
    }, 250);
  };

  // Sign the saved user back in once the desktop is reachable
  const restoreSession = useCallback(async () => {
    const savedRole = await apiClient.getSavedAuthRole();
    const savedUser = await apiClient.getSavedUser();
    if (savedRole !== 'owner' && savedRole !== 'employee' && savedRole !== 'sales_executive') return;
    if (!(await apiClient.getToken())) return; // no sign-in key: ask for the password
    setPasswordWarning(Boolean(savedUser?.usesDefaultPassword));
    if (savedUser) {
      const isOwner = savedUser.role === 'owner' || savedUser.role === 'admin' || savedRole === 'owner';
      setCurrentProfile({
        id: isOwner ? 'owner' : `staff_${savedUser._id}`,
        name: savedUser.name,
        email: savedUser.email,
        role: isOwner ? 'owner' : 'employee',
        phone: savedUser.phone || '',
        icon: isOwner ? '👑' : '💼',
        roleTitle: isOwner ? 'Showroom Owner' : 'Sales Executive',
        subtitle: isOwner ? 'Full Showroom Command' : 'Showroom Sales & Leads',
        color: isOwner ? '#B45309' : '#2563EB',
        bg: isOwner ? '#FFFBEB' : '#EFF6FF',
        border: isOwner ? '#FDE68A' : '#BFDBFE',
      });
    }
    setAuthRoleState(savedRole === 'owner' ? 'owner' : 'employee');
  }, []);

  // Initial connection check on app startup
  useEffect(() => {
    let isMounted = true;
    const checkInitialPairing = async () => {
      try {
        const checkRes = await apiClient.checkIsPairedAndOnline((message) => isMounted && setStartupMessage(message));
        if (checkRes && checkRes.isPaired) {
          if (checkRes.host) setServerHost(checkRes.host);
          if (isMounted) {
            setIsPairedState(true);
            setIsOnline(true);
            setShowQrScanner(false);
          }
          await restoreSession();
        } else {
          // If connection is not made on startup, open scanner automatically
          if (isMounted) {
            setIsPairedState(false);
            setIsOnline(false);
            setShowQrScanner(true);
          }
        }
      } catch (e) {
        if (isMounted) {
          setIsPairedState(false);
          setIsOnline(false);
          setShowQrScanner(true);
        }
      }
    };
    checkInitialPairing();

    return () => {
      isMounted = false;
    };
  }, []);

  const handleConnectedServer = useCallback(async (connectedHost) => {
    if (connectedHost) {
      setServerHost(connectedHost);
      await apiClient.setApiBase(connectedHost);
      await apiClient.setPairedStatus(true);
    }
    setIsPairedState(true);
    setIsOnline(true);
    setShowQrScanner(false);
    // Show login screen immediately after successful connection
    setAuthRoleState(null);
  }, []);

  const handleLoginSuccess = useCallback(async ({ role, profile, user, token }) => {
    setPasswordWarning(Boolean(user?.usesDefaultPassword));
    const activeRole = role || (profile?.role === 'owner' ? 'owner' : 'employee');
    setAuthRoleState(activeRole);
    if (profile) {
      setCurrentProfile(profile);
    }
    // via the ref: initData is declared further down, so it must not appear in this dependency list
    await initDataRef.current(true);
  }, []);

  const handleDisconnectServer = useCallback(async () => {
    await apiClient.clearPairing();
    setIsPairedState(false);
    setAuthRoleState(null);
  }, []);

  // everything belonging to the signed-in person leaves the screen when they are signed out
  const clearSession = () => {
    setAuthRoleState(null);
    setActiveScreen('list');
    setEditingCustomerId(null);
    setSelectedCustomer(null);
    setFormData({});
    setErrors({});
    setCustomers([]);
    setFollowups([]);
    sigRef.current = { ...sigRef.current, customers: '', customerList: null, followups: '' };
    setShowLogoutModal(false);
    setShowSettingsModal(false);
    setShowKpiModal(false);
    setLoggingFollowupItem(null);
    setMarkingLostItem(null);
    setWhatsAppModalCustomer(null);
    setPasswordWarning(false);
  };

  const handleLogoutRole = async () => {
    setShowLogoutModal(false);
    await apiClient.logout();
    clearSession();
  };

  // The desktop stopped accepting this sign-in (password changed there, account switched off, or expired)
  const clearSessionRef = useRef(clearSession);
  clearSessionRef.current = clearSession;
  useEffect(
    () =>
      apiClient.onAuthRequired(async (message) => {
        await apiClient.logout();
        clearSessionRef.current();
        toast.warning(message);
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  // Periodic Device Heartbeat Registration on Desktop Server
  useEffect(() => {
    if (!authRoleState) return;
    apiClient.sendDeviceHeartbeat(currentProfile, 'Mobile CRM Online');

    const interval = setInterval(() => {
      if (isOnline && authRoleState) {
        apiClient.sendDeviceHeartbeat(currentProfile, 'Active Session');
      }
    }, 20000);

    return () => clearInterval(interval);
  }, [currentProfile, isOnline, authRoleState]);

  const loadBranding = useCallback(async () => {
    try {
      const b = await apiClient.getBranding(true);
      if (b && b.appName) {
        const sig = JSON.stringify(b);
        if (sig !== sigRef.current.branding) {
          sigRef.current.branding = sig;
          setBranding(b);
        }
      }
    } catch (e) {
      console.warn('Branding fetch warning:', e.message);
    }
  }, []);

  const loadFormSchema = useCallback(async () => {
    try {
      const schema = await apiClient.getActiveForm(true);
      if (!schema) {
        // Server unreachable: keep the current live schema, never fall back mid-session
        setIsOnline(false);
        return;
      }
      if (schema.fields && schema.fields.length > 0) {
        const sig = JSON.stringify(schema);
        if (sig !== sigRef.current.schema) {
          sigRef.current.schema = sig;
          const uniqueFields = schema.fields
            .filter((f, idx, self) => self.findIndex((x) => x.name === f.name) === idx)
            .map((f) =>
              f.name === 'salesperson' && staffOptionsRef.current.length > 0
                ? { ...f, options: staffOptionsRef.current }
                : f
            );
          setFormSchema({ ...schema, fields: uniqueFields });
        }
        setIsOnline(true);
      }
    } catch (e) {
      console.warn('Schema fetch warning:', e.message);
      setIsOnline(false);
    }
  }, []);

  const loadCustomers = useCallback(async (searchQuery = '') => {
    try {
      const list = await apiClient.getCustomers(searchQuery);
      if (list === null) {
        // Network failure: keep the list on screen and flag offline instead of wiping data
        setIsOnline(false);
        return;
      }
      if (list === sigRef.current.customerList) {
        setIsOnline(true);
        return;
      }
      sigRef.current.customerList = list;
      const sig = `${searchQuery}|${JSON.stringify(list)}`;
      if (sig !== sigRef.current.customers) {
        sigRef.current.customers = sig;
        setCustomers(list);
      }
      if (list.length === 0 && !searchQuery) {
        setFollowups([]);
        setFollowupCounts({ today: 0, upcoming: 0, overdue: 0, hot: 0, total: 0, totalPipelineValue: 0 });
      }
      setIsOnline(true);
    } catch (e) {
      console.warn('Customers fetch warning:', e.message);
      setIsOnline(false);
    }
  }, []);

  const loadFollowups = useCallback(async (
    tab = followupTab,
    temp = 'all',
    staff = (currentProfile?.role === 'owner' ? 'all' : (currentProfile?.name || 'all')),
    silent = false
  ) => {
    if (!silent) setLoadingFollowups(true);
    try {
      const params = { tab };
      if (temp && temp !== 'all') params.temperature = temp;
      if (staff && staff !== 'all') params.salesperson = staff;
      const res = await apiClient.getFollowupsList(params);
      if (res && res.success) {
        // Ensure closed/won and lost sales are hidden from the active follow-up queue
        const activeList = (res.data || []).filter((f) => {
          const s = (f.status || '').toLowerCase();
          const isConfirmed = f.status === 'Order Confirmed' || s === 'order confirmed' || s.includes('confirmed') || s.includes('won');
          const isLost = s.includes('lost');
          return !isConfirmed && !isLost && s !== 'archived';
        });
        const sig = JSON.stringify([tab, temp, staff, activeList, res.counts]);
        if (sig !== sigRef.current.followups) {
          sigRef.current.followups = sig;
          setFollowups(activeList);
          if (res.counts) setFollowupCounts(res.counts);
        }
        if (res.offline !== undefined) {
          setIsOnline(!res.offline);
        }
      }
    } catch (e) {
      console.warn('Follow-ups fetch warning:', e.message);
    } finally {
      if (!silent) setLoadingFollowups(false);
    }
  }, [followupTab, currentProfile]);

  const loadStaffProfiles = useCallback(async () => {
    try {
      const res = await apiClient.getUsers();
      if (res && res.success && Array.isArray(res.data) && res.data.length > 0) {
        const rawUsers = res.data;
        const colorPalette = [
          { color: '#2563EB', bg: '#EFF6FF', border: '#BFDBFE' },
          { color: '#2563EB', bg: '#EFF6FF', border: '#BFDBFE' },
          { color: '#475569', bg: '#F1F5F9', border: '#CBD5E1' },
          { color: '#B45309', bg: '#FFFBEB', border: '#FDE68A' },
          { color: '#2563EB', bg: '#EFF6FF', border: '#BFDBFE' },
          { color: '#2563EB', bg: '#EFF6FF', border: '#BFDBFE' },
        ];

        const mappedProfiles = [];

        // 1. Ensure Showroom Owner is at the top
        const ownerUser = rawUsers.find((u) => u.role === 'owner');
        mappedProfiles.push({
          id: ownerUser ? ownerUser._id : 'owner',
          name: ownerUser ? ownerUser.name : 'Showroom Owner',
          email: ownerUser ? ownerUser.email : 'owner@vasantham.com',
          role: 'owner',
          icon: '👑',
          roleTitle: 'Showroom Owner',
          subtitle: 'All Showroom Leads & Team Control',
          color: '#B45309',
          bg: '#FFFBEB',
          border: '#FDE68A',
        });

        // 2. Add all active employees
        const employeeUsers = rawUsers.filter((u) => u.role !== 'owner' && u.active !== false);
        employeeUsers.forEach((u, idx) => {
          const theme = colorPalette[idx % colorPalette.length];
          mappedProfiles.push({
            id: u._id,
            name: u.name,
            email: u.email,
            role: 'employee',
            icon: '👤',
            roleTitle: 'Sales Executive',
            subtitle: u.phone || 'Assigned Pipeline',
            color: theme.color,
            bg: theme.bg,
            border: theme.border,
          });
        });

        setProfiles(mappedProfiles);

        // If current profile was updated or deleted
        setCurrentProfile((prev) => {
          if (!prev) return mappedProfiles[0];
          const matched = mappedProfiles.find(
            (p) => p.id === prev.id || p.email === prev.email || p.name === prev.name
          );
          if (!matched) return mappedProfiles[0];
          if (prev.id === matched.id && prev.name === matched.name && prev.role === matched.role) {
            return prev;
          }
          return matched;
        });

        // Dynamically update salesperson options in form schema
        const staffOptions = [...new Set(employeeUsers.map((u) => u.name))].map((name) => ({ label: name, value: name }));
        if (staffOptions.length > 0) {
          staffOptionsRef.current = staffOptions;
          setFormSchema((prevSchema) => {
            if (!prevSchema || !prevSchema.fields) return prevSchema;
            const updatedFields = prevSchema.fields.map((field) => {
              if (field.name === 'salesperson') {
                return {
                  ...field,
                  options: staffOptions,
                };
              }
              return field;
            });
            return { ...prevSchema, fields: updatedFields };
          });
        }
      }
    } catch (e) {
      console.warn('Staff profiles fetch warning:', e.message);
    }
  }, []);

  const initData = useCallback(async (showFullLoader = false) => {
    if (showFullLoader) setLoading(true);
    try {
      await Promise.allSettled([
        loadBranding(),
        loadFormSchema(),
        loadStaffProfiles(),
        loadCustomers(searchRef.current),
        loadFollowups(),
      ]);
      // Online/offline state is owned by the individual loaders (they flag failures themselves)
    } catch (err) {
      console.warn('Background sync warning:', err.message);
    } finally {
      setLoading(false);
    }
  }, [loadBranding, loadFormSchema, loadStaffProfiles, loadCustomers, loadFollowups]);

  // Lightweight sync: only the data that changes during a shift (leads + follow-ups).
  // Search-aware, silent (no spinners) and never overlaps a previous sync.
  const syncLiveData = useCallback(async () => {
    if (syncingRef.current) return;
    syncingRef.current = true;
    try {
      const staff = currentProfile?.role === 'owner' ? 'all' : (currentProfile?.name || 'all');
      await Promise.allSettled([
        loadCustomers(searchRef.current),
        loadFollowups(followupTab, 'all', staff, true),
      ]);
    } finally {
      syncingRef.current = false;
    }
  }, [loadCustomers, loadFollowups, followupTab, currentProfile]);

  // Keep latest callbacks in refs so the polling effect is never torn down (and never re-shows the full loader)
  const syncLiveRef = useRef(syncLiveData);
  const initDataRef = useRef(initData);
  syncLiveRef.current = syncLiveData;
  initDataRef.current = initData;

  const handleAutoConnected = async (host) => {
    setServerHost(host);
    setIsOnline(true);
    if (isPairedState === false) {
      setShowQrScanner(false);
      await restoreSession();
      setIsPairedState(true);
    } else if (authRoleState) {
      initDataRef.current(false);
    }
    toast.success('Connected to the desktop CRM');
  };
  const autoConnect = useAutoReconnect(isPairedState === false || (isPairedState === true && !isOnline), handleAutoConnected);

  useEffect(() => {
    if (!authRoleState) return;

    // 1. Full load once after authentication
    initDataRef.current(true);

    let fastTimer = null;
    let slowTimer = null;
    const startTimers = () => {
      if (!fastTimer) fastTimer = setInterval(() => syncLiveRef.current(), 12000);
      // Branding, form schema and staff list rarely change: refresh them once a minute
      if (!slowTimer) {
        slowTimer = setInterval(() => {
          Promise.allSettled([loadBranding(), loadFormSchema(), loadStaffProfiles()]);
        }, 60000);
      }
    };
    const stopTimers = () => {
      clearInterval(fastTimer);
      clearInterval(slowTimer);
      fastTimer = null;
      slowTimer = null;
    };

    if (AppState.currentState === 'active') startTimers();

    // 2. Pause polling while backgrounded (saves battery/data) and resync on return
    const appStateSub = AppState.addEventListener('change', (nextAppState) => {
      if (nextAppState === 'active') {
        initDataRef.current(false);
        startTimers();
      } else {
        stopTimers();
      }
    });

    return () => {
      appStateSub.remove();
      stopTimers();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authRoleState]);

  // Opening the form pulls the latest published schema, so Form Builder changes show up straight away
  useEffect(() => {
    if (activeScreen === 'add' && authRoleState) loadFormSchema();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeScreen]);

  // Pre-fill a NEW lead with the form's defaults; anything already typed is kept
  useEffect(() => {
    if (activeScreen !== 'add' || editingCustomerId) return;
    setFormData((prev) => ({ ...buildNewLeadDefaults(formSchema, currentProfile), ...prev }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeScreen, editingCustomerId, formSchema]);

  // When active screen switches to followups or list, immediately refresh live counts & records
  useEffect(() => {
    if (!authRoleState) return;
    if (activeScreen === 'followups') {
      loadFollowups();
    } else if (activeScreen === 'list') {
      loadCustomers(search);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeScreen, authRoleState]);

  // When profile changes, re-fetch followups for that staff member
  const currentStaffKey = `${currentProfile?.role}_${currentProfile?.id || currentProfile?.name || 'all'}`;
  useEffect(() => {
    if (!authRoleState) return;
    loadFollowups();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentStaffKey, authRoleState]);

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      await Promise.allSettled([
        loadBranding(),
        loadFormSchema(),
        loadStaffProfiles(),
        loadCustomers(search),
        loadFollowups(),
      ]);
    } catch (err) {
      console.warn('Pull-to-refresh note:', err.message);
    } finally {
      setRefreshing(false);
    }
  };

  const handleSelectCustomer = (item) => {
    setSelectedCustomer(item);
    setActiveScreen('detail');
  };

  const renderLeadItem = useCallback(
    ({ item, index }) => (
      <ListItemIn index={index}>
        <LeadCard item={item} onSelect={handleSelectCustomer} onWhatsApp={setWhatsAppModalCustomer} />
      </ListItemIn>
    ),
    []
  );

  const renderLeadTableItem = useCallback(
    ({ item, index }) => (
      <ListItemIn index={index}>
        <LeadTableRow item={item} index={index} onSelect={handleSelectCustomer} getStatusStyle={getStatusBadgeStyle} formatStatus={formatStatusLabel} />
      </ListItemIn>
    ),
    []
  );

  // ALWAYS clears the edit link: a "new" lead must never save over the customer edited before it
  const openNewLead = () => {
    setEditingCustomerId(null);
    setFormData({});
    setErrors({});
    setExistingCustomerAlert(null);
    setFormSection('contact');
    setActiveScreen('add');
  };

  const closeLeadForm = () => {
    const wasEditing = Boolean(editingCustomerId);
    setEditingCustomerId(null);
    setFormData({});
    setErrors({});
    setExistingCustomerAlert(null);
    setActiveScreen(wasEditing && selectedCustomer ? 'detail' : 'list');
  };

  // Android hardware/gesture Back: step back inside the app instead of closing it (pop-ups handle their own)
  useEffect(() => {
    if (Platform.OS !== 'android') return undefined;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!authRoleState) return false;
      if (activeScreen === 'add') {
        closeLeadForm();
        return true;
      }
      if (activeScreen === 'detail' || activeScreen === 'followups') {
        setActiveScreen('list');
        return true;
      }
      return false; // on the Leads screen Back leaves the app, as Android users expect
    });
    return () => subscription.remove();
  }, [activeScreen, authRoleState, editingCustomerId, selectedCustomer]);

  const handleEditCustomer = (customer) => {
    if (!customer) return;
    const customerData = customer.data instanceof Map ? Object.fromEntries(customer.data) : (customer.data || customer);
    setFormData({ ...customerData });
    setEditingCustomerId(customer._id || customer.customerId);
    setErrors({});
    setExistingCustomerAlert(null);
    setFormSection('contact');
    setActiveScreen('add');
  };

  const openWhatsApp = (phoneOrCustomer, customerName = '', requirement = '', extraInfo = {}) => {
    if (typeof phoneOrCustomer === 'object' && phoneOrCustomer !== null) {
      setWhatsAppModalCustomer(phoneOrCustomer);
      return;
    }

    let phone = '';
    let name = '';
    let req = '';
    let customerId = '';
    let approxQuantity = '';
    let quotationValue = '';
    let tileBudget = '';
    let sanitaryRequirement = '';
    let adhesiveRequirement = '';
    let salesperson = '';
    let nextFollowUp = '';
    let status = '';

    if (typeof phoneOrCustomer === 'object' && phoneOrCustomer !== null) {
      const c = phoneOrCustomer;
      const d = c.data instanceof Map ? Object.fromEntries(c.data) : (c.data || c);
      phone = d.phone || c.phone || '';
      name = d.customerName || c.customerName || '';
      customerId = d.customerId || c.customerId || '';
      req = d.requirement || c.requirement || '';
      approxQuantity = d.approxQuantity || c.approxQuantity || '';
      quotationValue = d.quotationValue || c.quotationValue || '';
      tileBudget = d.tileBudget || c.tileBudget || '';
      sanitaryRequirement = d.sanitaryRequirement || c.sanitaryRequirement || '';
      adhesiveRequirement = d.adhesiveRequirement || c.adhesiveRequirement || '';
      salesperson = d.salesperson || c.salesperson || currentProfile?.name || '';
      nextFollowUp = d.nextFollowUp || c.nextFollowUp || '';
      status = d.status || c.status || '';
    } else {
      phone = phoneOrCustomer || '';
      name = customerName || '';
      req = requirement || '';
      if (typeof extraInfo === 'object' && extraInfo !== null) {
        customerId = extraInfo.customerId || '';
        approxQuantity = extraInfo.approxQuantity || '';
        quotationValue = extraInfo.quotationValue || '';
        tileBudget = extraInfo.tileBudget || '';
        sanitaryRequirement = extraInfo.sanitaryRequirement || '';
        adhesiveRequirement = extraInfo.adhesiveRequirement || '';
        salesperson = extraInfo.salesperson || currentProfile?.name || '';
        nextFollowUp = extraInfo.nextFollowUp || '';
        status = extraInfo.status || '';
      }
    }

    if (!phone) {
      Alert.alert('No Phone Number', 'This customer record does not have a phone number.');
      return;
    }

    const brandName = branding.appName || branding.appShortName || 'BuildCRM Showroom';
    const brandTagline = branding.tagline || 'Excellence in Tiles & Sanitary Solutions';

    // Construct professional, structured showroom business message
    const lines = [
      `🏛️ *${brandName}*`,
      `✨ _${brandTagline}_`,
      '',
      `Dear *${name || 'Valued Customer'}*${customerId ? ` (Ref: #${customerId})` : ''},`,
      '',
      `Thank you for connecting with *${brandName}*! Here is the summary of your project & inquiry details:`,
      '',
    ];

    if (req) {
      lines.push(`📌 *Tile Requirements:* ${req}${approxQuantity ? ` (${approxQuantity} sq.ft)` : ''}`);
    }
    if (sanitaryRequirement) {
      lines.push(`🚿 *Sanitary Ware:* ${sanitaryRequirement}`);
    }
    if (adhesiveRequirement) {
      lines.push(`🧱 *Adhesives & Grouts:* ${adhesiveRequirement}`);
    }
    if (quotationValue && Number(quotationValue) > 0) {
      lines.push(`💰 *Quotation Shared:* ₹${Number(quotationValue).toLocaleString('en-IN')}`);
    } else if (tileBudget && Number(tileBudget) > 0) {
      lines.push(`💵 *Estimated Budget:* ₹${Number(tileBudget).toLocaleString('en-IN')}`);
    }
    if (status) {
      lines.push(`🏷️ *Current Stage:* ${status}`);
    }
    if (nextFollowUp) {
      lines.push(`📅 *Next Follow-up / Appointment:* ${nextFollowUp}`);
    }
    if (salesperson) {
      lines.push(`👨‍💼 *Dedicated Sales Representative:* ${salesperson}`);
    }

    lines.push('');
    lines.push(`We invite you to experience our live showroom displays and premium mockups.`);
    lines.push(`Please feel free to reply directly here for samples, catalogue links, or pricing inquiries.`);
    lines.push('');
    lines.push(`Warm regards,`);
    lines.push(`*${brandName} Team*`);

    const textMsg = lines.join('\n');
    openWhatsAppChat(phone, textMsg);
  };

  const handleTestConnection = async () => {
    setTestingConn(true);
    setConnectionStatus(null);
    const res = await apiClient.testConnection(serverHost);
    setTestingConn(false);
    if (res.success) {
      setConnectionStatus({ success: true, message: 'Connected to Desktop Server!' });
      setIsOnline(true);
      setIsPairedState(true);
      setShowQrScanner(false);
      await apiClient.setApiBase(res.host || serverHost);
      await apiClient.setPairedStatus(true);
      await loadFormSchema();
      await loadCustomers();
      await loadBranding();
      await loadStaffProfiles();
    } else {
      setConnectionStatus({
        success: false,
        message: `Could not connect: ${res.error || 'Server unreachable'}. Verify your PC is on the same Wi-Fi.`,
      });
      setIsOnline(false);
    }
  };

  const handleQrConnected = async (scannedUrl) => {
    setServerHost(scannedUrl);
    await apiClient.setApiBase(scannedUrl);
    await apiClient.setPairedStatus(true);
    setIsPairedState(true);
    setIsOnline(true);
    setShowQrScanner(false);
    setShowSettingsModal(false);
    setConnectionStatus({ success: true, message: `Connected to Desktop Server at ${scannedUrl}!` });
    apiClient.sendDeviceHeartbeat(currentProfile, 'Paired via QR Code');
    Alert.alert(
      '🎉 Paired Successfully!',
      `Mobile CRM is now connected to your Desktop server at:\n${scannedUrl}\n\nConnection saved. You will connect automatically next time!`,
      [{ text: 'Great!', style: 'default' }]
    );
    await initData(true);
  };

  const handleAutoDetect = async () => {
    setAutoDetecting(true);
    setConnectionStatus({ success: false, message: '🔍 Scanning local Wi-Fi subnets for Desktop CRM...' });
    try {
      const res = await apiClient.autoDetectServer((statusText) => {
        setConnectionStatus({ success: false, message: statusText });
      });
      if (res.success) {
        setServerHost(res.host);
        await apiClient.setApiBase(res.host);
        await apiClient.setPairedStatus(true);
        setIsOnline(true);
        setIsPairedState(true);
        setShowQrScanner(false);
        setShowSettingsModal(false);
        setConnectionStatus({ success: true, message: `Connected to Desktop CRM at ${res.host}!` });
        apiClient.sendDeviceHeartbeat(currentProfile, 'Auto-Discovered & Paired');
        Alert.alert(
          '🎯 Desktop Server Discovered!',
          `Automatically connected to CRM server at:\n${res.host}\n\nConnection saved!`,
          [{ text: 'Sync Now', onPress: () => initData(true) }]
        );
        await initData(true);
      } else {
        setConnectionStatus({ success: false, message: res.error || 'Desktop server not found on Wi-Fi.' });
        Alert.alert(
          '📡 Auto-Detection Result',
          'Could not find the Desktop server on this subnet. Please open Desktop CRM and scan the pairing QR code.',
          [
            { text: 'Scan QR Code', onPress: () => { setShowSettingsModal(false); setShowQrScanner(true); } },
            { text: 'OK', style: 'cancel' },
          ]
        );
      }
    } catch (e) {
      setConnectionStatus({ success: false, message: e.message || 'Auto-detection failed.' });
    } finally {
      setAutoDetecting(false);
    }
  };

  const handleFieldChange = (name, value) => {
    setFormData((prev) => ({ ...prev, [name]: value }));

    if (name === 'phone') {
      const clean = String(value).replace(/[^0-9]/g, '');
      if (clean.length >= 10) {
        setCheckingMobilePhone(true);
        apiClient.lookupCustomerByPhone(clean)
          .then((res) => {
            setCheckingMobilePhone(false);
            if (res && res.success && res.exists && res.customer) {
              setExistingCustomerAlert(res.customer);
            } else {
              setExistingCustomerAlert(null);
            }
          })
          .catch(() => {
            setCheckingMobilePhone(false);
          });
      } else {
        setExistingCustomerAlert(null);
      }
    }

    if (errors[name]) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[name];
        return next;
      });
    }
  };

  const validateCurrentSection = (sectionId) => {
    const activeFields = (formSchema?.fields || []).filter((f) => f.active);
    const sec = SECTIONS.find((s) => s.id === sectionId);
    if (!sec) return true;

    const sectionFields = activeFields.filter((f) => sec.fieldNames.includes(f.name));
    const secErrors = {};

    sectionFields.forEach((field) => {
      const val = formData[field.name];
      const isMissing = val === undefined || val === null || String(val).trim() === '' || (Array.isArray(val) && val.length === 0);
      if (field.required && isMissing && field.type !== 'auto_number') {
        secErrors[field.name] = `${field.label || field.name} is required`;
      }

      if (field.name === 'phone' && val) {
        const clean = String(val).replace(/[^0-9]/g, '');
        if (clean.length < 10) {
          secErrors[field.name] = 'Mobile number must contain at least 10 digits';
        }
      }
    });

    if (Object.keys(secErrors).length > 0) {
      setErrors((prev) => ({ ...prev, ...secErrors }));
      return false;
    }
    return true;
  };

  const handleCreateCustomer = async () => {
    const activeFields = (formSchema?.fields || []).filter((f) => f.active);
    const newErrors = {};

    const payload = {
      ...formData,
      entryDate: formData.entryDate || toLocalDateStr(),
      status: formData.status || 'New Lead',
      customerType: formData.customerType || 'Building Owner',
      salesperson: formData.salesperson || (currentProfile.role === 'employee' ? currentProfile.name : (profiles.find((p) => p.role === 'employee')?.name || '')),
    };

    let firstFailingSection = null;

    activeFields.forEach((field) => {
      const val = payload[field.name];
      const isMissing = val === undefined || val === null || String(val).trim() === '' || (Array.isArray(val) && val.length === 0);
      if (field.required && isMissing && field.type !== 'auto_number') {
        newErrors[field.name] = `${field.label || field.name} is required`;
        if (!firstFailingSection) {
          const sec = SECTIONS.find((s) => s.fieldNames.includes(field.name));
          if (sec) firstFailingSection = sec.id;
        }
      }

      // Phone digit validation if provided
      if (field.name === 'phone' && val) {
        const clean = String(val).replace(/[^0-9]/g, '');
        if (clean.length < 10) {
          newErrors[field.name] = 'Mobile number must contain at least 10 digits';
          if (!firstFailingSection) firstFailingSection = 'contact';
        }
      }
    });

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      if (firstFailingSection) {
        setFormSection(firstFailingSection);
      }
      const count = Object.keys(newErrors).length;
      toast.warning(`${count} required ${count === 1 ? 'field needs' : 'fields need'} attention. Check the highlighted inputs.`);
      return;
    }

    setSubmitting(true);
    try {
      let res;
      if (editingCustomerId) {
        res = await apiClient.updateCustomer(editingCustomerId, payload);
      } else {
        res = await apiClient.createCustomer(payload);
      }

      if (res && res.success && res.data) {
        if (editingCustomerId) {
          setEditingCustomerId(null);
          if (payload.status === 'Lost') {
            setMarkingLostItem(res.data);
          } else {
            setUpdatedLeadModal({
              visible: true,
              leadName: payload.customerName || 'Lead',
              customerId: res.data.customerId || '',
              customer: res.data,
            });
          }
        } else {
          if (payload.status === 'Lost') {
            setMarkingLostItem(res.data);
            setActiveScreen('list');
          } else {
            setCelebrationData({
              customer: res.data,
              orderValue: payload.orderValue || payload.quotationValue || payload.tileBudget,
              isOrder: payload.status === 'Order Confirmed',
            });
            setShowOrderCelebration(true);
            setActiveScreen('list');
          }
        }

        setFormData({});
        setErrors({});
        setExistingCustomerAlert(null);
        await loadCustomers();
        await loadFollowups();
      } else {
        const isConnErr = (res?.message || '').toLowerCase().includes('connection') || (res?.message || '').toLowerCase().includes('network') || (res?.message || '').toLowerCase().includes('server error');
        if (isConnErr) {
          setIsOnline(false);
          toast.error(
            `Can't reach the desktop CRM. Your entries are kept — check Wi-Fi and try again.`,
            { action: { label: 'Retry', onPress: handleCreateCustomer }, duration: 7000 }
          );
        } else {
          const serverErrors = res?.errors || {};
          if (Object.keys(serverErrors).length > 0) {
            setErrors(serverErrors);
            const firstErrKey = Object.keys(serverErrors)[0];
            const sec = SECTIONS.find((s) => s.fieldNames.includes(firstErrKey));
            if (sec) setFormSection(sec.id);
          }
          const errorDetails = Object.keys(serverErrors).length > 0
            ? Object.values(serverErrors)[0]
            : (res?.message || (editingCustomerId ? 'Could not update customer' : 'Could not register customer'));
          toast.error(`${editingCustomerId ? 'Update failed' : 'Registration failed'}: ${errorDetails}`);
        }
      }
    } catch (e) {
      setIsOnline(false);
      toast.error(`Connection failed: ${e.message}. Your entries are kept.`, {
        action: { label: 'Retry', onPress: handleCreateCustomer },
        duration: 7000,
      });
    } finally {
      setSubmitting(false);
    }
  };

  const loadTodayMobileKpi = async (targetStaff = null) => {
    try {
      const today = toLocalDateStr();
      const defaultStaff = profiles.find((p) => p.role === 'employee')?.name || '';
      const staffParam = targetStaff || (currentProfile.role === 'employee' ? currentProfile.name : (kpiStaff || defaultStaff));
      const res = await apiClient.getKPIAutoFill({ date: today, staffName: staffParam });
      if (res && res.success && res.data) {
        const auto = res.data.autoValues || {};
        setKpiVisits(String(auto.walkins?.visits || 0));
        setKpiQuotes(String(auto.walkins?.quotes || 0));
        setKpiOrders(String(auto.walkins?.orders || 0));
        setKpiFollowups(String(auto.followUpsCount || 0));
        setKpiTotalBills(String(auto.ordersCount || 0));
        setKpiSalesValue(String(auto.salesValue || 0));
        setKpiOldCustomers(Boolean(auto.oldCustomers));
        setKpiEngineerCalls(Boolean(auto.engineerCalls));
        setKpiCrossSell(Boolean(auto.crossSell));
      }
    } catch (e) {
      console.warn('KPI auto-fetch error:', e.message);
    }
  };

  const activeFields = (formSchema?.fields || []).filter((f) => f.active);

  // Filter customers by employee (for Owner) or type (for Employee) - matches Desktop directory
  const filteredCustomers = useMemo(
    () =>
      customers.filter((c) => {
        const d = getRecordData(c);
        // Owner: optionally narrowed to one salesperson
        if (currentProfile.role === 'owner') {
          return ownerStaffFilter === 'all' || isSameStaff(d.salesperson, ownerStaffFilter);
        }
        // Employee: own leads, optionally by customer type
        if (currentProfile.role === 'employee') {
          if (!isSameStaff(d.salesperson, currentProfile.name)) return false;
          return typeFilter === 'all' || d.customerType === typeFilter;
        }
        return true;
      }),
    [customers, currentProfile, ownerStaffFilter, typeFilter]
  );
  const tableLeads = useMemo(() => sortLeads(filteredCustomers, leadSort), [filteredCustomers, leadSort]);

  // Calculate Metrics from active non-lost pipeline (scoped by role)
  const totalPipeline = customers.reduce((acc, c) => {
    const d = c.data instanceof Map ? Object.fromEntries(c.data) : (c.data || c);
    const s = (d.status || c.status || '').toLowerCase();
    if (s.includes('lost')) return acc;
    if (currentProfile?.role === 'employee') {
      if (!isSameStaff(d.salesperson, currentProfile.name)) return acc;
    }
    return acc + (Number(d.quotationValue) || Number(d.tileBudget) || 0);
  }, 0);

  // customer type is information, not a warning: always neutral
  const getBadgeStyle = () => ({ bg: '#F1F5F9', text: '#334155', border: '#E2E8F0' });

  const currentSectionIndex = SECTIONS.findIndex((s) => s.id === formSection);
  if (previousStepRef.current !== currentSectionIndex) {
    stepDirectionRef.current = currentSectionIndex > previousStepRef.current ? 'right' : 'left';
    previousStepRef.current = currentSectionIndex;
  }

  // 1. Loading check on app startup
  if (isPairedState === null) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#F8FAFC' }}>
        <ActivityIndicator size="large" color="#2563EB" />
        <Text style={{ marginTop: 14, fontSize: 14, fontWeight: '700', color: '#475569' }}>
          Connecting to Vasantham CRM Desktop...
        </Text>
        {startupMessage ? (
          <Text style={{ marginTop: 6, fontSize: 12, fontWeight: '500', color: '#64748B' }}>{startupMessage}</Text>
        ) : null}
      </View>
    );
  }

  // 2. If NOT paired/connected to Desktop -> Show Minimalist QR Scanner Directly
  if (isPairedState === false) {
    return (
      <View style={{ flex: 1, backgroundColor: '#F8FAFC' }}>
        <MobileQrScannerModal
          visible={true}
          isMainScreen={true}
          autoStatus={autoConnect}
          onConnected={handleConnectedServer}
        />
      </View>
    );
  }

  // 3. If Paired but NO Role Selected -> Show Credential Login Gate
  if (authRoleState === null) {
    return (
      <View style={{ flex: 1, backgroundColor: '#F8FAFC' }}>
        <MobileLoginScreen
          onLoginSuccess={handleLoginSuccess}
          onDisconnectServer={handleDisconnectServer}
          onOpenQrScanner={() => setShowQrScanner(true)}
          serverHost={serverHost}
        />
        <MobileQrScannerModal
          visible={showQrScanner}
          onClose={() => setShowQrScanner(false)}
          onConnected={handleConnectedServer}
        />
      </View>
    );
  }

  // 4. Sales Executive Role -> Render Full CRM Application
  return (
    <View style={styles.safeArea}>
        <StatusBar
          barStyle="light-content"
          backgroundColor={HEADER_TOP_COLOR}
          translucent={false}
        />
      <View style={{ height: Math.max(insets.top, Platform.OS === 'android' ? (StatusBar.currentHeight || 0) : 0) || 28, backgroundColor: HEADER_TOP_COLOR }} />

      {/* Top Universal Showroom Navigation Header (adaptive) */}
      <AppHeader
        title={
          activeScreen === 'add'
            ? (editingCustomerId ? 'Edit Lead' : 'New Customer')
            : activeScreen === 'detail'
              ? 'Customer Profile'
              : (branding.appShortName || branding.appName || 'Vasantham')
        }
        logoSource={
          branding.logoImage && branding.logoImage.trim() !== '' ? { uri: branding.logoImage } : APP_LOGO
        }
        showBack={activeScreen === 'add' || activeScreen === 'detail'}
        backLabel={activeScreen === 'add' && !editingCustomerId ? 'Leads' : 'Back'}
        onBack={activeScreen === 'add' ? closeLeadForm : () => setActiveScreen('list')}
        isOnline={isOnline}
        refreshing={refreshing}
        onRefresh={onRefresh}
        onOpenSettings={() => setShowSettingsModal(true)}
        userName={currentProfile?.name || ''}
        isOwner={isOwner}
      />

      {passwordWarning && activeScreen === 'list' ? (
        <View style={styles.passwordBanner}>
          <Ionicons name="key-outline" size={16} color="#92400E" />
          <Text style={styles.passwordBannerText}>
            Your password is built into the app. Change it on the desktop (Employees); the new one works here too.
          </Text>
          <TouchableOpacity onPress={() => setPasswordWarning(false)} hitSlop={10} accessibilityRole="button" accessibilityLabel="Dismiss password reminder">
            <Ionicons name="close" size={17} color="#92400E" />
          </TouchableOpacity>
        </View>
      ) : null}

      {/* Offline Disconnected Alert Banner */}
      {!isOnline && (
        <View style={styles.offlineBanner}>
          <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1, gap: 6 }}>
            <Ionicons name="cloud-offline-outline" size={15} color="#B91C1C" />
            <Text style={styles.offlineBannerText} numberOfLines={1}>
              Offline ({serverHost ? serverHost.replace('http://', '').replace('/api', '') : 'No Server'})
            </Text>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Button title="Scan QR" icon="qr-code-outline" size="sm" onPress={() => setShowQrScanner(true)} />
            <Button title="Fix IP" size="sm" variant="outline" tone="neutral" onPress={() => setShowSettingsModal(true)} />
          </View>
        </View>
      )}

      {activeScreen === 'list' && (
        <FadeSlideIn key="screen-list" from="left" duration={220} style={styles.screenBody}>

          {/* ── Search Bar ── */}
          <View style={styles.searchRow}>
            <View style={styles.searchInputContainer}>
              <Ionicons name="search" size={17} color="#94A3B8" style={{ marginRight: 8 }} />
              <TextInput
                style={styles.searchInput}
                placeholder="Search name, phone, ID…"
                placeholderTextColor="#94A3B8"
                value={search}
                onChangeText={handleSearchChange}
              />
              {search ? (
                <TouchableOpacity
                  onPress={() => { setSearch(''); searchRef.current = ''; loadCustomers(''); }}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <View style={styles.searchClearBtn}>
                    <Text style={{ fontSize: 11, color: '#64748B', fontWeight: '700' }}>✕</Text>
                  </View>
                </TouchableOpacity>
              ) : null}
            </View>
            <View style={styles.viewSwitch}>
              {[['table', 'list', 'Table view'], ['cards', 'albums', 'Card view']].map(([view, icon, label]) => (
                <TouchableOpacity
                  key={view}
                  style={[styles.viewSwitchBtn, leadView === view && styles.viewSwitchBtnActive]}
                  onPress={() => changeLeadView(view)}
                  accessibilityRole="button"
                  accessibilityLabel={label}
                  accessibilityState={{ selected: leadView === view }}
                >
                  <Ionicons name={icon} size={17} color={leadView === view ? '#FFFFFF' : '#64748B'} />
                </TouchableOpacity>
              ))}
            </View>
          </View>

          {/* ── Enhanced Executive Stat Tiles (Preserving Brand Teal & Slate Theme) ── */}
          {(() => {
            const isOwner = currentProfile.role === 'owner';
            const roleCustomers = isOwner
              ? customers
              : customers.filter((c) => {
                  const d = c.data instanceof Map ? Object.fromEntries(c.data) : (c.data || c);
                  return isSameStaff(d.salesperson, currentProfile.name);
                });
            const displayPipeline = roleCustomers.reduce((sum, c) => {
              const d = c.data instanceof Map ? Object.fromEntries(c.data) : (c.data || c);
              const val = Number(d.orderValue || d.quotationValue || d.tileBudget || 0);
              return sum + (isNaN(val) ? 0 : val);
            }, 0);
            const urgentCount = followupCounts.overdue + followupCounts.today;
            const inProgressCount = roleCustomers.filter((c) => {
              const d = c.data instanceof Map ? Object.fromEntries(c.data) : (c.data || c);
              const s = (d.status || c.status || '').toLowerCase();
              return s.includes('quot') || s.includes('confirm') || s.includes('negot') || s.includes('contact');
            }).length;
            const pipelineStr = displayPipeline >= 100000
              ? `₹${(displayPipeline / 100000).toFixed(1)}L`
              : `₹${displayPipeline.toLocaleString('en-IN')}`;

            return (
              <StatStrip
                style={styles.statTileRow}
                items={[
                  { key: 'pipeline', label: 'Pipeline', value: pipelineStr, sub: `${roleCustomers.length} ${roleCustomers.length === 1 ? 'deal' : 'deals'}`, color: 'teal', icon: 'trending-up' },
                  { key: 'leads', label: 'Leads', value: String(roleCustomers.length), sub: `${inProgressCount} active`, color: 'blue', icon: 'people' },
                  {
                    key: 'due',
                    label: 'Due',
                    value: String(urgentCount),
                    sub: urgentCount > 0 ? (followupCounts.overdue > 0 ? `${followupCounts.overdue} overdue` : 'today') : 'All clear',
                    color: urgentCount === 0 ? 'green' : followupCounts.overdue > 0 ? 'red' : 'amber',
                    icon: urgentCount > 0 ? 'alarm' : 'checkmark-done',
                    onPress: () => {
                      setActiveScreen('followups');
                      loadFollowups();
                    },
                  },
                ]}
              />
            );
          })()}

          {/* ── Filter Tab Bar ── */}
          <View style={styles.filterTabBar}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterTabBarContent}>
              {currentProfile.role === 'owner' ? (
                [...new Set(['all', ...profiles.filter((p) => p.role === 'employee').map((p) => p.name)])].map((staff) => {
                  const isSelected = ownerStaffFilter === staff;
                  const count = staff === 'all'
                    ? customers.length
                    : customers.filter((c) => {
                        const d = c.data instanceof Map ? Object.fromEntries(c.data) : (c.data || c);
                        return isSameStaff(d.salesperson, staff);
                      }).length;
                  return (
                    <TouchableOpacity
                      key={staff}
                      onPress={() => setOwnerStaffFilter(staff)}
                      style={[styles.filterTab, isSelected && styles.filterTabActive]}
                      activeOpacity={0.75}
                    >
                      <Text style={[styles.filterTabText, isSelected && styles.filterTabTextActive]}>
                        {staff === 'all' ? 'All Staff' : staff.split(' ')[0]}
                      </Text>
                      <View style={[styles.filterTabBadge, isSelected && styles.filterTabBadgeActive]}>
                        <Text style={[styles.filterTabBadgeText, isSelected && styles.filterTabBadgeTextActive]}>{count}</Text>
                      </View>
                    </TouchableOpacity>
                  );
                })
              ) : (
                [['all', 'All'], ['Building Owner', 'Owner'], ['Architect', 'Architect'], ['Mason', 'Mason']].map(([type, label]) => {
                  const isSelected = typeFilter === type;
                  const count = type === 'all'
                    ? filteredCustomers.length
                    : customers.filter((c) => {
                        const d = c.data instanceof Map ? Object.fromEntries(c.data) : (c.data || c);
                        return d.customerType === type
                          && isSameStaff(d.salesperson, currentProfile.name);
                      }).length;
                  return (
                    <TouchableOpacity
                      key={type}
                      onPress={() => setTypeFilter(type)}
                      style={[styles.filterTab, isSelected && styles.filterTabActive]}
                      activeOpacity={0.75}
                    >
                      <Text style={[styles.filterTabText, isSelected && styles.filterTabTextActive]}>{label}</Text>
                      <View style={[styles.filterTabBadge, isSelected && styles.filterTabBadgeActive]}>
                        <Text style={[styles.filterTabBadgeText, isSelected && styles.filterTabBadgeTextActive]}>{count}</Text>
                      </View>
                    </TouchableOpacity>
                  );
                })
              )}
            </ScrollView>
          </View>

          {/* ── Customer List ── */}
          {loading ? (
            <View style={{ paddingTop: 4 }}>
              {[0, 1, 2, 3, 4].map((i) => (
                <LeadCardSkeleton key={i} />
              ))}
            </View>
          ) : (
            <View style={leadView === 'table' ? leadTableStyles.frame : { flex: 1 }}>
            {leadView === 'table' && <LeadTableHeader sort={leadSort} onSort={handleSortLeads} />}
            <FlatList
              key={leadView}
              data={leadView === 'table' ? tableLeads : filteredCustomers}
              keyExtractor={(item, index) => item._id || item.customerId || String(index)}
              showsVerticalScrollIndicator={false}
              contentContainerStyle={{ paddingBottom: 16 }}
              initialNumToRender={8}
              maxToRenderPerBatch={8}
              updateCellsBatchingPeriod={50}
              windowSize={9}
              keyboardShouldPersistTaps="handled"
              removeClippedSubviews={Platform.OS === 'android'}
              refreshControl={
                <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />
              }
              ListEmptyComponent={
                isOnline ? (
                  <EmptyState
                    icon={search ? 'search-outline' : 'people-outline'}
                    title={search ? 'No matches found' : 'No customers yet'}
                    message={search ? `Nothing matches "${search}". Try a name, phone or ID.` : 'Tap the + button to register your first customer.'}
                  />
                ) : (
                  <EmptyState
                    icon="cloud-offline-outline"
                    tone="danger"
                    title="Can't reach the desktop CRM"
                    message="Make sure the desktop app is running and both devices are on the same Wi-Fi."
                    actions={[
                      { label: 'Scan QR', icon: 'qr-code-outline', onPress: () => setShowQrScanner(true) },
                      { label: 'Server IP', icon: 'settings-outline', variant: 'outline', tone: 'neutral', onPress: () => setShowSettingsModal(true) },
                      { label: 'Retry', icon: 'refresh', variant: 'soft', onPress: onRefresh },
                    ]}
                  />
                )
              }
              renderItem={leadView === 'table' ? renderLeadTableItem : renderLeadItem}
            />
            </View>
          )}
        </FadeSlideIn>
      )}

      {/* Screen: Follow-up & Lead Nurturing Hub */}
      {activeScreen === 'followups' && (
        <FadeSlideIn key="screen-followups" from="right" duration={220} style={{ flex: 1 }}>
        <MobileFollowupSheet
          followups={followups}
          customers={customers}
          counts={followupCounts}
          loading={loadingFollowups}
          refreshing={refreshing}
          onRefresh={onRefresh}
          activeTab={followupTab}
          onTabChange={(tab) => {
            setFollowupTab(tab);
            loadFollowups(tab);
          }}
          currentProfile={currentProfile}
          onLogActivity={(item) => setLoggingFollowupItem(item)}
          onRecordLost={(item) => setMarkingLostItem(item)}
          openWhatsApp={openWhatsApp}
          isOnline={isOnline}
        />
        </FadeSlideIn>
      )}

      {/* Screen: Customer Add Form */}
      {activeScreen === 'add' && (
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          keyboardVerticalOffset={Platform.OS === 'ios' ? 64 : 0}
        >
          <FadeSlideIn key="screen-form" from="bottom" style={styles.formScreen}>
            <FormStepper
              steps={SECTIONS}
              activeIndex={currentSectionIndex}
              errorIds={SECTIONS.filter((sec) => sec.fieldNames.some((n) => Boolean(errors[n]))).map((sec) => sec.id)}
              onSelect={setFormSection}
            />

            {/* Active Section Form Fields */}
            <ScrollView
              key={formSection}
              style={styles.formScrollView}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              {/* Section Error Notice */}
              {SECTIONS[currentSectionIndex]?.fieldNames.some((f) => Boolean(errors[f])) && (
                <View style={styles.formSectionErrorBanner}>
                  <Ionicons name="alert-circle-outline" size={16} color="#DC2626" />
                  <Text style={styles.formSectionErrorBannerText}>
                    Please fill in the required fields highlighted in red below.
                  </Text>
                </View>
              )}

              {/* Real-time Existing Customer Auto-Detection Banner */}
              {existingCustomerAlert && (
                <View style={styles.existingCustomerBanner}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.existingCustomerBannerTitle}>
                        Existing Customer Detected
                      </Text>
                      <Text style={styles.existingCustomerBannerSubtitle} numberOfLines={1}>
                        {existingCustomerAlert.customerName} (#{existingCustomerAlert.customerId}) • {existingCustomerAlert.customerType}
                      </Text>
                    </View>
                  </View>

                  <TouchableOpacity
                    style={styles.autoFillProfileBtn}
                    onPress={() => {
                      setFormData((prev) => ({
                        ...prev,
                        customerName: existingCustomerAlert.customerName || prev.customerName,
                        customerType: existingCustomerAlert.customerType || prev.customerType,
                        location: existingCustomerAlert.location || prev.location,
                        leadSource: 'Existing Customer',
                        salesperson: existingCustomerAlert.salesperson || prev.salesperson,
                        isRepeatCustomer: true,
                      }));
                    }}
                    activeOpacity={0.8}
                  >
                    <Text style={styles.autoFillProfileBtnText}>Auto-fill Profile</Text>
                  </TouchableOpacity>
                </View>
              )}

              <FadeSlideIn from={stepDirectionRef.current} duration={220}>
              {(() => {
                const counted = activeFields.filter(
                  (f) => SECTIONS[currentSectionIndex]?.fieldNames.includes(f.name) && !f.readOnly && f.type !== 'auto_number' && !(f.name === 'orderValue' && formData.status !== 'Order Confirmed')
                );
                return (
                  <SectionBanner
                    sectionId={formSection}
                    stepNumber={currentSectionIndex + 1}
                    stepCount={SECTIONS.length}
                    filled={counted.filter((f) => hasValue(formData[f.name])).length}
                    total={counted.length}
                  />
                );
              })()}

              {/* Dynamic Field Inputs for this Section */}
              <View style={styles.inputsCard}>
                {(() => {
                  const currentSec = SECTIONS.find((s) => s.id === formSection);
                  const allMappedFieldNames = SECTIONS.flatMap((s) => s.fieldNames);
                  let sectionFields = activeFields.filter((f) => currentSec?.fieldNames.includes(f.name));

                  // Append any dynamically added custom fields on the final section so they are never missed
                  if (currentSec?.id === 'followup') {
                    const unmappedFields = activeFields.filter((f) => !allMappedFieldNames.includes(f.name));
                    sectionFields = [...sectionFields, ...unmappedFields];
                  }

                  // Only show orderValue if status is Order Confirmed
                  sectionFields = sectionFields.filter((f) => {
                    if (f.name === 'orderValue' && formData.status !== 'Order Confirmed') {
                      return false;
                    }
                    return true;
                  });

                  return sectionFields.map((field) => (
                    <DynamicFieldRenderer
                      key={field.id || field.name}
                      field={field}
                      value={formData[field.name]}
                      error={errors[field.name]}
                      onChange={(val) => handleFieldChange(field.name, val)}
                      accent={SECTION_LOOK[formSection]?.accent}
                    />
                  ));
                })()}
              </View>
              </FadeSlideIn>

              <View style={{ height: 16 }} />
            </ScrollView>

            <View style={[styles.formFooter, { paddingBottom: Math.max(10, insets.bottom) }]}>
              <View style={styles.formNavButtonsRow}>
                {currentSectionIndex > 0 ? (
                  <Button
                    title="Previous"
                    icon="arrow-back"
                    variant="outline"
                    tone="neutral"
                    style={{ flex: 1 }}
                    onPress={() => setFormSection(SECTIONS[currentSectionIndex - 1].id)}
                  />
                ) : null}

                {currentSectionIndex < SECTIONS.length - 1 ? (
                  <Button
                    title="Next"
                    iconRight="arrow-forward"
                    style={{ flex: 1.4 }}
                    onPress={() => {
                      if (!validateCurrentSection(formSection)) {
                        toast.warning('Please complete the highlighted fields to continue.');
                        return;
                      }
                      setFormSection(SECTIONS[currentSectionIndex + 1].id);
                    }}
                  />
                ) : (
                  <Button
                    title={editingCustomerId ? 'Save Changes' : 'Save Customer'}
                    icon="checkmark-circle"
                    tone="success"
                    style={{ flex: 1.4 }}
                    loading={submitting}
                    onPress={handleCreateCustomer}
                  />
                )}
              </View>
            </View>
          </FadeSlideIn>
        </KeyboardAvoidingView>
      )}

      {/* Screen: Customer Details (Ultra-Modern Executive Detail Screen) */}
      {activeScreen === 'detail' && selectedCustomer && (
        <ScrollView style={styles.detailScrollView} showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 60 }}>
          {(() => {
            const data = selectedCustomer.data instanceof Map
              ? Object.fromEntries(selectedCustomer.data)
              : (selectedCustomer.data || selectedCustomer);
            const initial = (data.customerName || 'C').charAt(0).toUpperCase();
            const badgeStyle = getBadgeStyle(data.customerType);
            const statusStyle = getStatusBadgeStyle(data.status);
            const phone = data.mobilePhone || data.phone || '';

            // Registered date
            const regDate = selectedCustomer.createdAt || selectedCustomer.entryDate || data.entryDate;
            const regDateStr = regDate ? formatShortDate(regDate) : 'Recent';

            // Parse discussion history to construct a vertical activity timeline
            const notesStr = data.notes || '';
            const lines = notesStr.split('\n');
            const activityTimeline = [];
            lines.forEach((line) => {
              if (!line.trim()) return;
              const match = line.match(/^\[([\d-]+)\]\s*(.*?):\s*(.*)$/);
              if (match) {
                activityTimeline.push({
                  date: match[1],
                  outcome: match[2],
                  notes: match[3],
                });
              } else {
                activityTimeline.push({
                  date: '',
                  outcome: 'Activity Logged',
                  notes: line,
                });
              }
            });
            activityTimeline.reverse();

            const formatTimelineDate = (dateStr) => {
              if (!dateStr) return '';
              try {
                const parts = dateStr.split('-');
                if (parts.length === 3) {
                  const monthIndex = parseInt(parts[1], 10) - 1;
                  const day = parseInt(parts[2], 10);
                  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
                  if (months[monthIndex]) {
                    return `${day} ${months[monthIndex]} ${parts[0]}`;
                  }
                }
                return dateStr;
              } catch (e) {
                return dateStr;
              }
            };

            return (
              <FadeSlideIn key={`profile-${selectedCustomer.customerId}`} from="right">
                <View style={{ height: 12 }} />
                {/* 2. Hero Customer Identity Card (Web CRM Inspired) */}
                <View style={styles.detailHeroCard}>
                  <View style={styles.detailHeroHeaderRow}>
                    <View style={styles.detailAvatar}>
                      <Text style={styles.detailAvatarText}>{initial}</Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.detailCustomerName} numberOfLines={3}>
                        {data.customerName || 'Customer Profile'}
                      </Text>
                      <View style={styles.detailIdLocationRow}>
                        <View style={styles.detailIdPill}>
                          <Text style={styles.detailIdPillText}>#{selectedCustomer.customerId || 'CUS-000000'}</Text>
                        </View>
                        {data.location ? (
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
                            <Ionicons name="location-outline" size={12} color="#64748B" />
                            <Text style={styles.detailLocationText} numberOfLines={1}>{data.location}</Text>
                          </View>
                        ) : null}
                      </View>
                    </View>
                    <TouchableOpacity
                      style={styles.heroEditBtn}
                      onPress={() => handleEditCustomer(selectedCustomer)}
                      accessibilityRole="button"
                      accessibilityLabel="Edit customer"
                    >
                      <Ionicons name="create-outline" size={19} color="#2563EB" />
                    </TouchableOpacity>
                  </View>

                  {/* Classification & Status Badges */}
                  <View style={styles.detailBadgesRow}>
                    <View style={[styles.typePill, { backgroundColor: badgeStyle.bg, borderColor: badgeStyle.border }]}>
                      <Text style={[styles.typePillText, { color: badgeStyle.text }]}>
                        {data.customerType || 'Building Owner'}
                      </Text>
                    </View>
                    <View style={[styles.statusPill, { backgroundColor: statusStyle.bg, borderColor: statusStyle.border }]}>
                      <View style={[styles.statusDot, { backgroundColor: statusStyle.dot }]} />
                      <Text style={[styles.statusPillText, { color: statusStyle.text }]}>
                        {formatStatusLabel(data.status)}
                      </Text>
                    </View>
                  </View>

                  {/* Subtitle Details Line */}
                  <View style={styles.detailSubtitleRow}>
                    <Text style={styles.detailSubtitleText}>
                      Registered: <Text style={styles.detailSubtitleBold}>{regDateStr}</Text>
                      {'  •  '}
                      Staff: <Text style={styles.detailSubtitleBold}>{data.salesperson || 'Showroom Team'}</Text>
                    </Text>
                  </View>

                  <QuickActions
                    style={{ marginTop: 14 }}
                    actions={[
                      ...(phone
                        ? [
                            { key: 'call', label: 'Call', icon: 'call', color: 'blue', onPress: () => callPhone(phone) },
                            { key: 'wa', label: 'WhatsApp', icon: 'logo-whatsapp', color: 'green', onPress: () => openWhatsApp({ ...data, phone, customerId: selectedCustomer.customerId }) },
                          ]
                        : []),
                      { key: 'log', label: 'Log Activity', icon: 'chatbubble-ellipses', color: 'teal', onPress: () => setLoggingFollowupItem(selectedCustomer) },
                    ]}
                  />
                </View>

                {/* 4. Details tables, generated from the published form (same fields as the desktop) */}
                {SECTIONS.map((section) => (
                  <InfoTable
                    key={section.id}
                    title={section.title}
                    {...DETAIL_TABLE_LOOK[section.id]}
                    style={{ marginHorizontal: 12 }}
                    rows={buildDetailRows(section, activeFields, data)}
                  />
                ))}

                {/* Section C: Activity Timeline (Vertical History List) */}
                <View style={styles.cleanDetailSectionCard}>
                  <View style={styles.cleanSectionHeader}>
                    <View style={[styles.cleanSectionIconBadge, { backgroundColor: '#EFF6FF' }]}>
                      <Ionicons name="time-outline" size={15} color="#2563EB" />
                    </View>
                    <Text style={styles.cleanSectionTitle}>Activity Timeline</Text>
                  </View>

                  {activityTimeline.length > 0 ? (
                    <View style={styles.timelineContainer}>
                      <View style={styles.timelineVerticalLine} />

                      {activityTimeline.map((act, index) => {
                        const outcomeLower = act.outcome.toLowerCase();
                        const isPositive = outcomeLower.includes('won') || outcomeLower.includes('confirmed') || outcomeLower.includes('order');
                        const isNegative = outcomeLower.includes('lost') || outcomeLower.includes('postponed');
                        const dotColor = isPositive ? '#2563EB' : isNegative ? '#DC2626' : '#2563EB';
                        const dotBg = isPositive ? '#EFF6FF' : isNegative ? '#FEF2F2' : '#EFF6FF';

                        return (
                          <View key={index} style={styles.timelineItem}>
                            <View style={[styles.timelineBullet, { backgroundColor: dotBg, borderColor: dotColor }]}>
                              <View style={[styles.timelineBulletInner, { backgroundColor: dotColor }]} />
                            </View>

                            <View style={styles.timelineContent}>
                              <View style={styles.timelineHeaderRow}>
                                <Text style={[styles.timelineTitle, { color: dotColor }]}>
                                  {act.outcome}
                                </Text>
                                {act.date ? (
                                  <Text style={styles.timelineDate}>
                                    {formatTimelineDate(act.date)}
                                  </Text>
                                ) : null}
                              </View>
                              <Text style={styles.timelineNotes}>"{act.notes.trim()}"</Text>
                            </View>
                          </View>
                        );
                      })}
                    </View>
                  ) : (
                    <View style={{ paddingVertical: 12, alignItems: 'center' }}>
                      <Text style={{ fontSize: 11.5, color: '#94A3B8', fontStyle: 'italic' }}>
                        No history notes logged yet. Log callbacks or visits to begin your customer activity timeline.
                      </Text>
                    </View>
                  )}

                  {data.lastReason && data.lastReason.trim() !== '' && (
                    <View style={styles.timelineObjectiveBox}>
                      <Text style={styles.timelineObjectiveLabel}>Latest Target Objective:</Text>
                      <Text style={styles.timelineObjectiveVal}>
                        {data.lastReason.split(': ').slice(1).join(': ') || data.lastReason}
                      </Text>
                    </View>
                  )}
                </View>

                <Button
                  title="Edit customer"
                  icon="create-outline"
                  onPress={() => handleEditCustomer(selectedCustomer)}
                  fullWidth
                  style={{ marginHorizontal: 12, marginTop: 4 }}
                />
              </FadeSlideIn>
            );
          })()}
        </ScrollView>
      )}

      {/* Modern Showroom System & Server Settings Modal */}
      <MobileSettingsModal
        visible={showSettingsModal}
        onClose={() => setShowSettingsModal(false)}
        serverHost={serverHost}
        setServerHost={setServerHost}
        isOnline={isOnline}
        currentProfile={currentProfile}
        onOpenQrScanner={() => setShowQrScanner(true)}
        onAutoDetect={handleAutoDetect}
        autoDetecting={autoDetecting}
        onTestConnection={handleTestConnection}
        testingConn={testingConn}
        connectionStatus={connectionStatus}
        onSwitchProfile={() => setShowLogoutModal(true)}
        onDisconnectServer={handleDisconnectServer}
        onReloadData={() => initData(true)}
        onLogout={handleLogoutRole}
        branding={branding}
      />

      {/* QR Code Scanner Viewfinder Modal */}
      <MobileQrScannerModal
        visible={showQrScanner}
        onClose={() => setShowQrScanner(false)}
        onConnected={handleQrConnected}
      />

      {/* Professional Lead Registered & Order Confirmed Modal */}
      <LeadSuccessCelebrationModal
        visible={showOrderCelebration}
        customer={celebrationData?.customer}
        orderValue={celebrationData?.orderValue}
        isOrder={celebrationData?.isOrder}
        onClose={() => setShowOrderCelebration(false)}
        branding={branding}
      />

      {/* Professional Lead Updated Confirmation Modal */}
      <LeadUpdateSuccessModal
        visible={updatedLeadModal.visible}
        leadName={updatedLeadModal.leadName}
        customerId={updatedLeadModal.customerId}
        onDone={() => {
          if (updatedLeadModal.customer) {
            setSelectedCustomer(updatedLeadModal.customer);
            setActiveScreen('detail');
          }
          setUpdatedLeadModal({ visible: false, leadName: '', customerId: '', customer: null });
        }}
      />

      {/* Daily Shift Performance Snapshot for Mobile (Auto-Fetched) */}
      <MobileShiftKpiModal
        visible={showKpiModal}
        onClose={() => setShowKpiModal(false)}
        currentProfile={currentProfile}
        profiles={profiles}
        branding={branding}
      />

      {/* Executive Logout Confirmation Modal */}
      <LogoutConfirmationModal
        visible={showLogoutModal}
        currentProfile={currentProfile}
        onClose={() => setShowLogoutModal(false)}
        onConfirmLogout={handleLogoutRole}
      />

      {/* Follow-up Activity Logger Modal */}
      <MobileFollowupLogModal
        visible={Boolean(loggingFollowupItem)}
        followUp={loggingFollowupItem}
        onClose={() => setLoggingFollowupItem(null)}
        onSaved={() => {
          loadFollowups();
          loadCustomers();
        }}
        onOpenLostSale={(item) => setMarkingLostItem(item)}
      />

      {/* Lost Sale & Competitor Analysis Modal */}
      <MobileLostSaleModal
        visible={Boolean(markingLostItem)}
        customer={markingLostItem}
        onClose={() => setMarkingLostItem(null)}
        onSaved={() => {
          loadFollowups();
          loadCustomers();
        }}
      />

      {/* WhatsApp Smart Message Templates Picker */}
      <WhatsAppTemplateModal
        visible={Boolean(whatsAppModalCustomer)}
        customer={whatsAppModalCustomer}
        branding={branding}
        onClose={() => setWhatsAppModalCustomer(null)}
      />

      {activeScreen !== 'detail' && activeScreen !== 'add' && (
        <BottomNav
          active={showSettingsModal ? 'settings' : showKpiModal ? 'kpi' : activeScreen}
          onLeads={() => setActiveScreen('list')}
          onFollowups={() => {
            setActiveScreen('followups');
            loadFollowups();
          }}
          onAdd={openNewLead}
          onKpi={() => {
            loadTodayMobileKpi();
            setShowKpiModal(true);
          }}
          onSettings={() => setShowSettingsModal(true)}
          followupBadge={followupCounts.overdue > 0 ? followupCounts.overdue : followupCounts.today}
          followupUrgent={followupCounts.overdue > 0}
          bottomInset={insets.bottom}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  passwordBanner: { flexDirection: 'row', alignItems: 'center', gap: 9, paddingHorizontal: 14, paddingVertical: 9, backgroundColor: '#FFFBEB', borderBottomWidth: 1, borderBottomColor: '#FDE68A' },
  passwordBannerText: { flex: 1, fontSize: 12, fontWeight: '600', color: '#92400E', lineHeight: 16 },
  safeArea: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    paddingTop: 0,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
    zIndex: 10,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  headerHamburgerBtn: {
    width: 34,
    height: 34,
    borderRadius: 9,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 9,
  },
  hamburgerLine: {
    height: 2,
    backgroundColor: '#334155',
    borderRadius: 1,
    marginVertical: 1.5,
    width: 15,
  },
  brandBadge: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 2,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 3,
    elevation: 1,
  },
  brandBadgeLogoImage: {
    width: '100%',
    height: '100%',
    borderRadius: 8,
  },
  brandBadgeText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 17,
  },
  headerBrandTitle: {
    color: '#0F172A',
    fontFamily: typography.fontHeading,
    fontWeight: '700',
    fontSize: 16.5,
    letterSpacing: -0.3,
  },
  headerStatusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4.5,
    marginTop: 2,
    paddingHorizontal: 6.5,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 1,
    alignSelf: 'flex-start',
  },
  headerStatusPillOnline: {
    backgroundColor: '#EFF6FF',
    borderColor: '#BFDBFE',
  },
  headerStatusPillOffline: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FECACA',
  },
  onlineDot: {
    width: 5.5,
    height: 5.5,
    borderRadius: 3,
    backgroundColor: '#2563EB',
  },
  onlineStatusText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#2563EB',
    letterSpacing: 0.2,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  headerProfilePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingLeft: 4,
    paddingRight: 10,
    paddingVertical: 4,
    borderRadius: 20,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.03,
    shadowRadius: 3,
    elevation: 1,
  },
  profileAvatarMini: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerProfilePillText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0F172A',
  },
  headerProfileDropdownIcon: {
    fontSize: 10.5,
    color: '#94A3B8',
    fontWeight: '700',
    marginLeft: 1,
  },
  headerLogoutBtn: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerBackBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6.5,
    borderRadius: 8,
    backgroundColor: '#0F172A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerBackBtnText: {
    color: '#FFFFFF',
    fontSize: 11.5,
    fontWeight: '700',
  },
  formScreen: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  formFooter: {
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    paddingHorizontal: 12,
    paddingTop: 10,
  },
  heroEditBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 6,
  },
  screenBody: {
    flex: 1,
    backgroundColor: '#F1F5F9',
    paddingTop: 14,
    paddingHorizontal: 14,
  },
  // Search Bar
  viewSwitch: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 4,
    gap: 2,
    height: 48,
    alignItems: 'center',
  },
  viewSwitchBtn: { width: 36, height: 38, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  viewSwitchBtnActive: { backgroundColor: '#2563EB' },
  searchRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 10,
  },
  searchInputContainer: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 14,
    paddingHorizontal: 12,
    height: 48,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 12,
    elevation: 2,
    minWidth: 0,
  },
  searchIcon: {
    fontSize: 14,
    marginRight: 8,
    opacity: 0.6,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    color: '#0F172A',
    fontWeight: '500',
    minWidth: 0,
  },
  searchClearBtn: {
    padding: 4,
  },
  searchClearText: {
    fontSize: 12,
    color: '#64748B',
    fontWeight: '700',
  },
  searchFilterBtn: {
    width: 34,
    height: 34,
    borderRadius: 11,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Executive Floating Stat Tiles (Teal & Slate Theme)
  statTileRow: {
    marginBottom: 12,
  },
  statTile: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 108,
    overflow: 'hidden',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 12,
    elevation: 2,
  },
  statTileTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    width: '100%',
    marginBottom: 2,
  },
  statTileIconBadge: {
    width: 20,
    height: 20,
    borderRadius: 6,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statTileIconGlyph: {
    fontSize: 11,
    fontWeight: '700',
  },
  statTileLabel: {
    fontFamily: typography.fontHeading,
    fontSize: 10.5,
    fontWeight: '700',
    color: '#94A3B8',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    textAlign: 'center',
    flex: 1,
  },
  statTileValue: {
    fontFamily: typography.fontHeading,
    fontSize: 22,
    fontWeight: '700',
    color: '#0F172A',
    letterSpacing: -0.6,
    marginVertical: 3,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
  statTileSubBadge: {
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'stretch',
  },
  statTileSubText: {
    fontFamily: typography.fontFamily,
    fontSize: 10.5,
    fontWeight: '700',
    textAlign: 'center',
  },
  // Filter Tab Bar
  filterTabBar: {
    marginBottom: 12,
  },
  filterTabBarContent: {
    gap: 6,
    paddingVertical: 2,
    paddingHorizontal: 2,
  },
  filterTab: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  filterTabActive: {
    backgroundColor: '#2563EB',
    borderColor: '#2563EB',
  },
  filterTabText: {
    fontSize: 12,
    color: '#475569',
    fontWeight: '600',
  },
  filterTabTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  filterTabBadge: {
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: 6,
    minWidth: 18,
    alignItems: 'center',
  },
  filterTabBadgeActive: {
    backgroundColor: 'rgba(255,255,255,0.22)',
  },
  filterTabBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#475569',
  },
  filterTabBadgeTextActive: {
    color: '#FFFFFF',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 50,
    gap: 10,
  },
  loadingText: {
    fontSize: 13,
    color: '#64748B',
    fontWeight: '600',
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 60,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
  },
  emptySubtitle: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 4,
    textAlign: 'center',
    paddingHorizontal: 20,
    lineHeight: 18,
  },
  offlineBanner: {
    backgroundColor: '#FEF2F2',
    borderBottomWidth: 1,
    borderBottomColor: '#FECACA',
    paddingVertical: 8,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  offlineBannerText: {
    fontSize: 11.5,
    color: '#B91C1C',
    fontWeight: '700',
  },
  offlineBannerAction: {
    fontSize: 11.5,
    color: '#DC2626',
    fontWeight: '700',
    marginLeft: 6,
  },
  retryConnectionBtn: {
    marginTop: 14,
    backgroundColor: '#2563EB',
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 12,
  },
  retryConnectionBtnText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '700',
  },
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
  leadChevronWrap: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#F8FAFC',
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 4,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  activeTabUnderline: {
    width: 16,
    height: 2.5,
    borderRadius: 1.5,
    backgroundColor: '#2563EB',
    marginTop: 2,
  },
  // Existing Customer Auto-Detection Banner (Mobile Form)
  existingCustomerBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFBEB',
    borderWidth: 1.5,
    borderColor: '#FDE68A',
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
    gap: 10,
  },
  existingCustomerBannerTitle: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#B45309',
  },
  existingCustomerBannerSubtitle: {
    fontSize: 11,
    color: '#B45309',
    marginTop: 2,
    fontWeight: '600',
  },
  autoFillProfileBtn: {
    backgroundColor: '#B45309',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
    shadowColor: '#B45309',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 3,
    elevation: 2,
  },
  autoFillProfileBtnText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  cardNextFollowUpPill: {
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  cardNextFollowUpText: {
    fontSize: 11,
    color: '#2563EB',
    fontWeight: '700',
  },
  cardQuickActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  cardQuickCallBtn: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#DBEAFE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardQuickWABtn: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    backgroundColor: '#DBEAFE',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardActionBtnLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#2563EB',
  },
  cardActionBtnLabelGreen: {
    fontSize: 11,
    fontWeight: '700',
    color: '#2563EB',
  },
  // Form Screen Styles
  // ── Form Styles ──
  formTopHeaderBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 16,
    paddingTop: Platform.OS === 'ios' ? 16 : 14,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 3,
    elevation: 1,
  },
  formHeaderIconCircle: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: '#EFF6FF',
    borderWidth: 1.5,
    borderColor: '#BFDBFE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  formHeaderTitle: {
    fontFamily: typography.fontHeading,
    fontSize: 17,
    fontWeight: '700',
    color: '#0F172A',
    letterSpacing: -0.3,
  },
  formHeaderSub: {
    fontFamily: typography.fontFamily,
    fontSize: 11,
    color: '#64748B',
    fontWeight: '500',
    marginTop: 2,
  },
  formCloseBtn: {
    backgroundColor: '#F8FAFC',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  formCloseBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#475569',
  },
  progressBarWrapper: {
    height: 4,
    backgroundColor: '#F1F5F9',
    overflow: 'hidden',
  },
  progressBarFill: {
    height: '100%',
    backgroundColor: '#2563EB',
    borderRadius: 2,
  },
  sectionTabBar: {
    backgroundColor: '#F8FAFC',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  sectionTabChip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 2,
    elevation: 1,
  },
  sectionTabChipActive: {
    backgroundColor: '#EFF6FF',
    borderColor: '#2563EB',
    shadowColor: '#2563EB',
    shadowOpacity: 0.1,
  },
  sectionTabChipCompleted: {
    backgroundColor: '#EFF6FF',
    borderColor: '#BFDBFE',
  },
  sectionTabChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#475569',
  },
  sectionTabChipTextActive: {
    color: '#2563EB',
    fontWeight: '700',
  },
  sectionTabChipTextCompleted: {
    color: '#2563EB',
    fontWeight: '600',
  },
  sectionTabChipError: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FECACA',
  },
  sectionTabChipTextError: {
    color: '#DC2626',
    fontWeight: '700',
  },
  sectionTabErrorDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#DC2626',
    marginLeft: 4,
  },
  formSectionErrorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 12,
  },
  formSectionErrorBannerText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
    color: '#B91C1C',
    lineHeight: 16,
  },
  formScrollView: {
    flex: 1,
    padding: 0,
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 12,
    paddingTop: 12,
  },
  sectionBannerBox: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 14,
    marginBottom: 12,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 1.5,
  },
  sectionBannerIconCircle: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#DBEAFE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionBannerTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
    letterSpacing: -0.2,
  },
  sectionStepCounterBadge: {
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
  },
  sectionStepCounterText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#2563EB',
  },
  sectionBannerSubtitle: {
    fontSize: 11.5,
    color: '#64748B',
    marginTop: 3,
    fontWeight: '500',
  },
  inputsCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 14,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 12,
    elevation: 2,
    paddingBottom: 2,
  },
  formNavButtonsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  prevSectionBtn: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 3,
    elevation: 1,
  },
  prevSectionBtnText: {
    color: '#334155',
    fontSize: 14,
    fontWeight: '700',
  },
  nextSectionBtn: {
    flex: 1,
    backgroundColor: '#2563EB',
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#2563EB',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.25,
    shadowRadius: 6,
    elevation: 3,
  },
  nextSectionBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  submitFinalBtn: {
    flex: 1,
    backgroundColor: '#2563EB',
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#2563EB',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.25,
    shadowRadius: 6,
    elevation: 3,
  },
  submitFinalBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
    letterSpacing: 0.1,
  },
  // Customer Detail Screen Styles — Ultra-Modern Mobile Overhaul
  // ── Detail Screen ──
  detailScrollView: {
    flex: 1,
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 14,
    paddingTop: 8,
  },
  detailNavBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
    paddingTop: 4,
  },
  detailNavBackBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 4,
    elevation: 1.5,
    gap: 4,
  },
  detailNavBackIcon: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0F172A',
    marginTop: -2,
  },
  detailNavBackText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#334155',
  },
  detailNavRightGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  detailNavEditBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 22,
    borderWidth: 1.5,
    borderColor: '#BFDBFE',
    shadowColor: '#2563EB',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.12,
    shadowRadius: 4,
    elevation: 2,
  },
  detailNavEditIcon: {
    fontSize: 13,
    color: '#2563EB',
    fontWeight: '700',
  },
  detailNavEditText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#2563EB',
    letterSpacing: 0.1,
  },
  detailNavIconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  detailHeroCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 18,
    marginBottom: 12,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.07,
    shadowRadius: 12,
    elevation: 3,
  },
  detailHeroHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  detailAvatar: {
    width: 48,
    height: 48,
    borderRadius: 18,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0,
    shadowRadius: 8,
    elevation: 0,
  },
  detailAvatarText: {
    fontSize: 22,
    fontWeight: '700',
    color: '#2563EB',
  },
  detailCustomerName: {
    fontSize: 16.5,
    fontWeight: '700',
    color: '#0F172A',
    letterSpacing: -0.4,
    lineHeight: 22,
  },
  detailIdLocationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 5,
    flexWrap: 'wrap',
  },
  detailIdPill: {
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 7,
    borderWidth: 1,
    borderColor: '#DBEAFE',
  },
  detailIdPillText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#2563EB',
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
  },
  detailLocationText: {
    fontSize: 12,
    color: '#64748B',
    fontWeight: '600',
  },
  detailBadgesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 14,
    flexWrap: 'wrap',
  },
  detailSubtitleRow: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  detailSubtitleText: {
    fontSize: 12.5,
    color: '#64748B',
    fontWeight: '500',
  },
  detailSubtitleBold: {
    color: '#0F172A',
    fontWeight: '700',
  },
  typePill: {
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 20,
    borderWidth: 1,
  },
  typePillText: {
    fontSize: 11.5,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 20,
    borderWidth: 1,
    gap: 6,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  statusPillText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  detailHeroActionsRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 16,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  detailActionBtnCall: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    paddingVertical: 11,
    paddingHorizontal: 8,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
  },
  detailActionBtnCallText: {
    color: '#0F172A',
    fontWeight: '700',
    fontSize: 12.5,
  },
  detailActionBtnWhatsApp: {
    flex: 1.2,
    backgroundColor: '#EFF6FF',
    paddingVertical: 11,
    paddingHorizontal: 8,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    borderWidth: 1.5,
    borderColor: '#BFDBFE',
  },
  detailActionBtnWhatsAppText: {
    color: '#2563EB',
    fontWeight: '700',
    fontSize: 12.5,
  },
  detailActionBtnLog: {
    flex: 1.3,
    backgroundColor: '#EFF6FF',
    paddingVertical: 11,
    paddingHorizontal: 8,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    borderWidth: 1.5,
    borderColor: '#BFDBFE',
  },
  detailActionBtnLogText: {
    color: '#2563EB',
    fontWeight: '700',
    fontSize: 12.5,
  },
  // ── Detail Metric Tiles Grid ──
  statTilesGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    marginBottom: 12,
    rowGap: 10,
  },
  statTileItem: {
    width: '48.5%',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 14,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 5,
    elevation: 1.5,
  },
  statTileHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginBottom: 7,
  },
  statTileEmoji: {
    fontSize: 13,
  },
  statTileLabel: {
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 0.6,
    color: '#94A3B8',
    textTransform: 'uppercase',
  },
  statTileValue: {
    fontSize: 17,
    fontWeight: '700',
    color: '#0F172A',
    letterSpacing: -0.4,
  },
  statTileSubtext: {
    fontSize: 11,
    color: '#94A3B8',
    fontWeight: '600',
    marginTop: 4,
  },
  // ── Detail Section Cards ──
  cleanDetailSectionCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 12,
    padding: 16,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 1.5,
  },
  cleanSectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    marginBottom: 12,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  cleanSectionIconBadge: {
    width: 28,
    height: 28,
    borderRadius: 9,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cleanSectionIcon: {
    fontSize: 15,
  },
  cleanSectionTitle: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#475569',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    flex: 1,
  },
  cleanSectionBody: {
    paddingHorizontal: 0,
    paddingVertical: 2,
  },
  cleanDetailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: '#F8FAFC',
  },
  cleanRowLabel: {
    fontSize: 12,
    color: '#64748B',
    fontWeight: '600',
  },
  cleanRowValue: {
    fontSize: 13,
    color: '#0F172A',
    fontWeight: '700',
    flex: 1.3,
    textAlign: 'right',
  },
  cleanRowValueBold: {
    fontSize: 13,
    color: '#0F172A',
    fontWeight: '700',
    flex: 1.3,
    textAlign: 'right',
  },
  discussionCardBody: {
    padding: 16,
  },
  discussionSpeechBubble: {
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: 14,
    padding: 12,
    marginBottom: 10,
  },
  discussionSpeechText: {
    fontSize: 13,
    color: '#B45309',
    lineHeight: 18,
    fontStyle: 'italic',
    fontWeight: '500',
  },
  discussionMetaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  discussionMetaText: {
    fontSize: 11.5,
    color: '#64748B',
    fontWeight: '600',
  },
  detailBottomActionsRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 8,
    marginBottom: 24,
  },
  detailBottomEditBtn: {
    flex: 1,
    backgroundColor: '#2563EB',
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 6,
    shadowColor: '#2563EB',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 3,
  },
  detailBottomEditText: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '700',
  },
  detailBottomBackBtn: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 6,
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 1,
  },
  detailBottomBackBtnText: {
    color: '#334155',
    fontSize: 13.5,
    fontWeight: '700',
  },
  // Diagnostic Settings Modal Styles
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 20,
    width: '100%',
    maxWidth: 380,
  },
  modalHeading: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.text,
  },
  modalSubheading: {
    fontSize: 12,
    color: colors.textMuted,
    marginTop: 3,
    lineHeight: 16,
  },
  modalInputLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.text,
    marginBottom: 5,
  },
  modalTextInput: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 13,
    color: colors.text,
  },
  statusAlert: {
    padding: 8,
    borderRadius: 6,
    borderWidth: 1,
    marginTop: 6,
  },
  modalCancelBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 8,
    alignItems: 'center',
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.border,
  },
  modalSaveBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 8,
    alignItems: 'center',
    backgroundColor: colors.primary,
  },
  // Celebration Modal Styles
  celebrationOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.75)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  celebrationCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 24,
    width: '100%',
    maxWidth: 360,
    alignItems: 'center',
    shadowColor: '#2563EB',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.25,
    shadowRadius: 20,
    elevation: 10,
    borderWidth: 1.5,
    borderColor: '#BFDBFE',
  },
  celebrationTrophyBox: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  celebrationAura: {
    position: 'absolute',
    width: 90,
    height: 90,
    borderRadius: 45,
    backgroundColor: 'rgba(16, 185, 129, 0.15)',
  },
  celebrationTrophyCircle: {
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: '#EFF6FF',
    borderWidth: 2,
    borderColor: '#BFDBFE',
    alignItems: 'center',
    justifyContent: 'center',
  },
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
  celebrationWhatsAppActionBtn: {
    backgroundColor: '#2563EB',
    paddingVertical: 13,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#2563EB',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 4,
  },
  celebrationWhatsAppActionBtnText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 13.5,
  },
  celebrationContinueBtn: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  celebrationContinueBtnText: {
    color: '#334155',
    fontWeight: '700',
    fontSize: 13,
  },

  // Executive Logout Confirmation Modal Styles
  logoutModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  logoutModalCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 22,
    width: '100%',
    maxWidth: 340,
    alignItems: 'center',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.15,
    shadowRadius: 20,
    elevation: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  logoutModalIconBadge: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#FEF2F2',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  logoutModalTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0F172A',
    letterSpacing: -0.2,
    marginBottom: 6,
  },
  logoutModalSubtitle: {
    fontSize: 12.5,
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 18,
    marginBottom: 16,
  },
  logoutModalProfileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    width: '100%',
    marginBottom: 18,
  },
  logoutModalAvatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoutModalProfileName: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#0F172A',
  },
  logoutModalProfileRole: {
    fontSize: 11,
    fontWeight: '600',
    color: '#64748B',
    marginTop: 1,
  },
  logoutModalActionsRow: {
    flexDirection: 'row',
    gap: 10,
    width: '100%',
  },
  logoutModalCancelBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 10,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoutModalCancelBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#475569',
  },
  logoutModalConfirmBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 10,
    backgroundColor: '#DC2626',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#DC2626',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 3,
  },
  logoutModalConfirmBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FFFFFF',
  },

  // Static Logged-In Identity Badge in Header
  headerProfileBadgeStatic: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 22,
    paddingLeft: 4,
    paddingRight: 8,
    paddingVertical: 3.5,
    gap: 6,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.03,
    shadowRadius: 3,
    elevation: 1,
  },
  headerProfileBadgeName: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0F172A',
    letterSpacing: -0.2,
  },
  headerRoleMicroPill: {
    paddingHorizontal: 5,
    paddingVertical: 1.5,
    borderRadius: 5,
    borderWidth: 1,
  },
  headerRoleMicroPillOwner: {
    backgroundColor: '#FFFBEB',
    borderColor: '#FDE68A',
  },
  headerRoleMicroPillStaff: {
    backgroundColor: '#EFF6FF',
    borderColor: '#DBEAFE',
  },
  headerRoleMicroPillText: {
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  confettiPiece: {
    position: 'absolute',
    top: -20,
  },
  // Mobile KPI Modal Styles
  headerKpiBtn: {
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#BFDBFE',
    marginRight: 2,
  },
  headerKpiBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#2563EB',
  },
  kpiAutoFillBtn: {
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    borderRadius: 10,
    paddingVertical: 9,
    paddingHorizontal: 12,
    alignItems: 'center',
    marginVertical: 6,
  },
  kpiAutoFillBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#2563EB',
  },
  kpiInputLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#334155',
    marginBottom: 5,
    marginTop: 6,
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  kpiSubLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#64748B',
    marginBottom: 4,
  },
  kpiNumberInput: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 7,
    fontSize: 13,
    fontWeight: '700',
    color: '#0F172A',
    textAlign: 'center',
  },
  kpiStaffChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 16,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  kpiStaffChipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  kpiStaffChipText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#475569',
  },
  kpiStaffChipTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  kpiToggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 8,
  },
  kpiToggleRowActive: {
    backgroundColor: '#EFF6FF',
    borderColor: '#BFDBFE',
  },
  kpiToggleLabel: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#334155',
    flex: 1,
  },
  kpiToggleBadge: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#64748B',
    backgroundColor: '#E2E8F0',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  kpiToggleBadgeActive: {
    color: '#2563EB',
    backgroundColor: '#DBEAFE',
  },
  // Profile Switcher Bar Styles
  profileBar: {
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  profileBarBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  profileAvatar: {
    width: 32,
    height: 32,
    borderRadius: 9,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  profileNameText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F172A',
  },
  profileRoleBadge: {
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 4,
    borderWidth: 1,
  },
  profileRoleBadgeText: {
    fontSize: 10.5,
    fontWeight: '700',
  },
  profileContextText: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 1,
  },
  profileSwitchPill: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  profileSwitchPillText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#2563EB',
  },
  // Floating Glassmorphic Dock Styles matching Mockup
  floatingDockWrapper: {
    position: 'absolute',
    bottom: Platform.OS === 'ios' ? 24 : 14,
    left: 0,
    right: 0,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
    zIndex: 999,
  },
  floatingDockContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    borderRadius: 36,
    paddingHorizontal: 8,
    paddingVertical: 8,
    width: '100%',
    maxWidth: 440,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.08,
    shadowRadius: 18,
    elevation: 10,
  },
  dockTab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  dockItemCapsule: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 6,
    paddingHorizontal: 0,
    minWidth: 62,
  },
  dockTabLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: '#94A3B8',
    marginTop: 3,
    letterSpacing: -0.2,
  },
  dockTabLabelActive: {
    color: '#2563EB',
    fontWeight: '700',
    fontSize: 11,
  },
  dockBadge: {
    position: 'absolute',
    top: -5,
    right: -8,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
    elevation: 4,
  },
  dockBadgeText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  dockCenterHeroBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  dockCenterHeroCircle: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: '#2563EB',
    borderWidth: 3,
    borderColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#2563EB',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 8,
    elevation: 6,
  },
  dockCenterHeroPlus: {
    color: '#FFFFFF',
    fontSize: 26,
    fontWeight: '400',
    lineHeight: 28,
  },
  // QR Code & Mobile Pairing Styles
  headerQrScanBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  offlineBannerQrBtn: {
    backgroundColor: '#2563EB',
    paddingHorizontal: 8,
    paddingVertical: 3.5,
    borderRadius: 6,
  },
  offlineBannerQrBtnText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
  },
  offlineBannerActionBtn: {
    paddingHorizontal: 6,
    paddingVertical: 3.5,
  },
  settingsQrCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#EFF6FF',
    borderWidth: 1.5,
    borderColor: '#BFDBFE',
    borderRadius: 12,
    padding: 12,
    marginBottom: 10,
    gap: 12,
    shadowColor: '#2563EB',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
    elevation: 1,
  },
  settingsQrIconBox: {
    width: 42,
    height: 42,
    borderRadius: 10,
    backgroundColor: '#DBEAFE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  settingsQrTitle: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#1D4ED8',
  },
  settingsQrSub: {
    fontSize: 11,
    color: '#2563EB',
    marginTop: 2,
    fontWeight: '600',
  },
  settingsAutoDetectBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingVertical: 9,
    paddingHorizontal: 12,
  },
  settingsAutoDetectText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#334155',
  },

  /* ── Activity Timeline Styles ── */
  timelineContainer: {
    marginTop: 8,
    position: 'relative',
  },
  timelineVerticalLine: {
    position: 'absolute',
    left: 9,
    top: 10,
    bottom: 10,
    width: 2,
    backgroundColor: '#E2E8F0',
  },
  timelineItem: {
    flexDirection: 'row',
    marginBottom: 16,
    alignItems: 'flex-start',
  },
  timelineBullet: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
    marginRight: 10,
  },
  timelineBulletInner: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  timelineContent: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  timelineHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  timelineTitle: {
    fontSize: 12.5,
    fontWeight: '700',
    letterSpacing: -0.1,
  },
  timelineDate: {
    fontSize: 11,
    color: '#64748B',
    fontWeight: '700',
  },
  timelineNotes: {
    fontSize: 12.5,
    color: '#475569',
    fontWeight: '500',
    lineHeight: 18,
  },
  timelineObjectiveBox: {
    marginTop: 10,
    padding: 10,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FFFBEB',
    borderRadius: 8,
    borderLeftWidth: 3,
    borderLeftColor: '#B45309',
  },
  timelineObjectiveLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#B45309',
    letterSpacing: 0.1,
    marginBottom: 2,
  },
  timelineObjectiveVal: {
    fontSize: 12,
    color: '#B45309',
    fontWeight: '600',
    lineHeight: 17,
  },
});
