import React from 'react';
import { View, Pressable, StyleSheet } from 'react-native';
import { Text } from '../../ui/Text';
import Ionicons from '@expo/vector-icons/Ionicons';
import { accents } from '../../theme/accents';
import { SECTION_LOOK } from './formSections';

/**
 * Four equal numbered steps that always fit the screen (no sideways scrolling), joined by a line that fills
 * as you advance. A tick marks completed steps and a red marker any step with a validation error.
 */
export const FormStepper = React.memo(function FormStepper({ steps, activeIndex, errorIds = [], onSelect }) {
  return (
    <View style={styles.row}>
      {steps.map((step, index) => {
        const label = String(step.shortTitle || step.title).replace(/^\d+\.\s*/, '');
        const look = SECTION_LOOK[step.id] || SECTION_LOOK.contact;
        const accent = accents[look.accent];
        const active = index === activeIndex;
        const done = index < activeIndex;
        const hasError = errorIds.includes(step.id);
        const filled = active || done || hasError;
        const color = hasError ? accents.red.solid : accent.solid;
        return (
          <Pressable
            key={step.id}
            onPress={() => onSelect(step.id)}
            style={styles.step}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            accessibilityLabel={`Step ${index + 1}: ${label}`}
          >
            <View style={styles.track}>
              <View style={[styles.line, index === 0 && styles.lineHidden, index <= activeIndex && { backgroundColor: accents.teal.solid }]} />
              <View style={[styles.halo, active && { backgroundColor: accent.soft, borderColor: accent.line }]}>
                <View style={[styles.circle, filled && { backgroundColor: color, borderColor: color }]}>
                  {hasError ? (
                    <Ionicons name="alert" size={15} color="#FFFFFF" />
                  ) : done ? (
                    <Ionicons name="checkmark" size={15} color="#FFFFFF" />
                  ) : (
                    <Text style={[styles.number, filled && { color: '#FFFFFF' }]}>{index + 1}</Text>
                  )}
                </View>
              </View>
              <View style={[styles.line, index === steps.length - 1 && styles.lineHidden, index < activeIndex && { backgroundColor: accents.teal.solid }]} />
            </View>
            <Text style={[styles.label, active && { color: accent.strong, fontWeight: '700' }, hasError && { color: accents.red.strong }]} numberOfLines={1}>
              {label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
});

const styles = StyleSheet.create({
  row: { flexDirection: 'row', backgroundColor: '#FFFFFF', paddingHorizontal: 6, paddingTop: 10, paddingBottom: 9, borderBottomWidth: 1, borderBottomColor: '#E2E8F0' },
  step: { flex: 1, minWidth: 0, alignItems: 'center', minHeight: 54 },
  track: { flexDirection: 'row', alignItems: 'center', alignSelf: 'stretch' },
  line: { flex: 1, height: 3, backgroundColor: '#E2E8F0' },
  lineHidden: { opacity: 0 },
  halo: { width: 36, height: 36, borderRadius: 18, borderWidth: 1, borderColor: 'transparent', alignItems: 'center', justifyContent: 'center' },
  circle: { width: 28, height: 28, borderRadius: 14, borderWidth: 2, borderColor: '#CBD5E1', backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  number: { fontSize: 12.5, fontWeight: '700', color: '#64748B' },
  label: { fontSize: 11.5, fontWeight: '600', color: '#64748B', marginTop: 4 },
});
