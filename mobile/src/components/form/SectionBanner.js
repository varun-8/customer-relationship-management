import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { accents } from '../../theme/accents';
import { ProgressBar } from '../../ui/motion';
import { SECTION_LOOK } from './formSections';

/** Heading of the current form step, with how much of it is filled in. */
export const SectionBanner = React.memo(function SectionBanner({ sectionId, stepNumber, stepCount, filled, total }) {
  const look = SECTION_LOOK[sectionId] || SECTION_LOOK.contact;
  const accent = accents[look.accent];
  const percent = total > 0 ? (filled / total) * 100 : 0;
  return (
    <View style={styles.banner}>
      <View style={styles.top}>
        <View style={[styles.icon, { backgroundColor: accent.soft }]}>
          <Ionicons name={look.icon} size={18} color={accent.strong} />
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
      <ProgressBar percent={percent} color={accent.solid} track="#E9EEF2" height={4} style={{ marginTop: 11 }} />
      <Text style={styles.count}>
        {filled} of {total} fields filled
      </Text>
    </View>
  );
});

const styles = StyleSheet.create({
  banner: { borderRadius: 14, padding: 12, marginBottom: 10, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E2E8F0' },
  top: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  icon: { width: 36, height: 36, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1, minWidth: 0 },
  heading: { fontSize: 15, fontWeight: '700', color: '#0F172A', letterSpacing: -0.2 },
  hint: { fontSize: 12, fontWeight: '500', color: '#64748B', marginTop: 1 },
  step: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999, backgroundColor: '#F1F5F9' },
  stepText: { fontSize: 12, fontWeight: '700', color: '#475569' },
  count: { fontSize: 11, fontWeight: '600', color: '#64748B', marginTop: 6 },
});
