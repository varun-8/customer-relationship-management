import React from 'react';
import { Animated, Modal, View, Platform } from 'react-native';
import { styles as shared } from './celebrationStyles';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Text } from '../../ui/Text';
import { Button } from '../../ui/Button';

// Custom Professional Lead Updated Confirmation Modal
export function LeadUpdateSuccessModal({ visible, leadName, customerId, onDone }) {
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
      <Animated.View style={[shared.celebrationOverlay, { opacity: opacityAnim }]}>
        <Animated.View style={[shared.celebrationCard, { transform: [{ scale: scaleAnim }], maxWidth: 340, padding: 22, alignItems: 'center' }]}>
          {/* Executive Verified Shield */}
          <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: '#EFF6FF', borderWidth: 1.5, borderColor: '#BFDBFE', alignItems: 'center', justifyContent: 'center', marginBottom: 12 }}>
            <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: '#2563EB', alignItems: 'center', justifyContent: 'center' }}>
              <Ionicons name="checkmark" size={20} color="#FFFFFF" />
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

          <Button title="Done & View Lead" iconRight="arrow-forward" fullWidth onPress={onDone} />
        </Animated.View>
      </Animated.View>
    </Modal>
  );
}
