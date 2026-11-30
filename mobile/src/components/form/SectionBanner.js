import React from 'react';
import { View, StyleSheet } from 'react-native';
import { Text } from '../../ui/Text';
import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { accents, navy } from '../../theme/accents';
import { ProgressBar } from '../../ui/motion';
import { SECTION_LOOK } from './formSections';

/** Heading of the current form step, with how much of it is filled in. */
export const SectionBanner = React.memo(function SectionBanner({ sectionId, stepNumber, stepCount, filled, total }) {
  const look = SECTION_LOOK[sectionId] || SECTION_LOOK.contact;
  const percent = total > 0 ? (filled / total) * 100 : 0;
  return (
    <LinearGradient colors={navy.gradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.banner}>
      <View style={styles.top}>
        <View style={[styles.icon, { backgroundColor: accents.green.strong }]}>
          <Ionicons name={look.icon} size={18} color="#FFFFFF" />
        </View>
        <View style={styles.text}>
          <Text style={styles.heading}>{look.heading}</Text>
          <Text style={styles.hint}>{look.hint}</Text>
        </View>
        <View style={styles.step}>
          <Text style={styles.stepText}>
            {stepNumber}/{stepCount}
          </Text>
        </View>
      </View>
      <ProgressBar percent={percent} color="#3B82F6" track="rgba(255,255,255,0.14)" height={4} style={{ marginTop: 11 }} />
      <Text style={styles.count}>
        {filled} of {total} fields filled
      </Text>
    </LinearGradient>
  );
});

const styles = StyleSheet.create({
  banner: { borderRadius: 14, padding: 12, marginBottom: 10, backgroundColor: '#0F172A', borderWidth: 0, borderColor: '#E2E8F0' },
  top: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  icon: { width: 36, height: 36, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1, minWidth: 0 },
  heading: { fontSize: 15, fontWeight: '700', color: '#FFFFFF', letterSpacing: -0.2 },
  hint: { fontSize: 12, fontWeight: '500', color: '#94A3B8', marginTop: 1 },
  step: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.10)' },
  stepText: { fontSize: 12, fontWeight: '700', color: '#BFDBFE' },
  count: { fontSize: 11, fontWeight: '600', color: '#CBD5E1', marginTop: 6 },
});
