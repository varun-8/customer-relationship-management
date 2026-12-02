import { useEffect, useState } from 'react';
import { View, Modal, ScrollView, StyleSheet, KeyboardAvoidingView, Platform, Pressable } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Text, TextInput } from '../../ui/Text';
import { Button } from '../../ui/Button';
import { CloseButton } from '../../ui/IconButton';
import { accents } from '../../theme/accents';
import { apiClient } from '../../api/client';

const FALLBACK_TYPES = ['Architect', 'Engineer', 'Mason', 'Contractor', 'Builder', 'Interior Designer', 'Other'];

/**
 * Add an architect / engineer / mason on the spot while saving a lead. If their mobile number is already
 * listed, that person is chosen instead. A referrer added here waits for the owner to confirm them.
 * `onChosen(code)` runs for both cases.
 */
export function ReferrerQuickAddModal({ visible, onClose, onChosen }) {
  const [types, setTypes] = useState(FALLBACK_TYPES);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [type, setType] = useState('Architect');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!visible) return;
    setName('');
    setPhone('');
    setError('');
    setBusy(false);
    apiClient
      .getReferrerOptions()
      .then((res) => {
        const list = res?.data?.types;
        if (Array.isArray(list) && list.length > 0) {
          setTypes(list);
          setType(list[0]);
        }
      })
      .catch(() => {});
  }, [visible]);

  const save = async () => {
    setError('');
    if (!name.trim()) return setError("Enter the person's name.");
    if (phone.replace(/\D/g, '').length < 10) return setError('Enter a 10-digit mobile number.');
    setBusy(true);
    const res = await apiClient.createReferrer({ name: name.trim(), phone: phone.trim(), type });
    setBusy(false);
    if (res?.success && res.data?.code) return onChosen(res.data.code, res.message);
    if (res?.existing?.code) return onChosen(res.existing.code, `${res.existing.name} is already listed, so they were chosen.`);
    setError(res?.message || 'Could not add this referrer.');
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.overlay}>
        <Pressable style={styles.backdrop} onPress={busy ? undefined : onClose} accessibilityLabel="Close" />
        <View style={styles.sheet}>
          <View style={styles.head}>
            <View style={styles.headIcon}>
              <Ionicons name="person-add-outline" size={20} color={accents.blue.strong} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>New referrer</Text>
              <Text style={styles.sub}>Architect, engineer or mason who sent this customer</Text>
            </View>
            <CloseButton onPress={onClose} />
          </View>

          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.body}>
            {error ? (
              <View style={styles.error}>
                <Ionicons name="alert-circle" size={16} color="#B91C1C" />
                <Text style={styles.errorText}>{error}</Text>
              </View>
            ) : null}

            <Text style={styles.label}>Name</Text>
            <TextInput style={styles.input} value={name} onChangeText={setName} placeholder="e.g. Er. Anand Kumar" placeholderTextColor="#94A3B8" autoCapitalize="words" />

            <Text style={styles.label}>Mobile number</Text>
            <TextInput style={styles.input} value={phone} onChangeText={setPhone} placeholder="10-digit number" placeholderTextColor="#94A3B8" keyboardType="phone-pad" maxLength={14} />

            <Text style={styles.label}>Type</Text>
            <View style={styles.chips}>
              {types.map((t) => {
                const on = t === type;
                return (
                  <Pressable key={t} onPress={() => setType(t)} accessibilityRole="button" accessibilityState={{ selected: on }} style={[styles.chip, on && styles.chipOn]}>
                    {on ? <Ionicons name="checkmark" size={13} color={accents.blue.strong} /> : null}
                    <Text style={[styles.chipText, on && styles.chipTextOn]}>{t}</Text>
                  </Pressable>
                );
              })}
            </View>
            <Text style={styles.note}>The owner confirms new referrers before any commission is paid.</Text>
          </ScrollView>

          <View style={styles.foot}>
            <Button title="Cancel" variant="outline" tone="neutral" onPress={onClose} disabled={busy} style={{ flex: 1 }} />
            <Button title="Add referrer" icon="checkmark-circle" onPress={save} loading={busy} style={{ flex: 1.6 }} />
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(15,23,42,0.55)' },
  sheet: { backgroundColor: '#FFFFFF', borderTopLeftRadius: 22, borderTopRightRadius: 22, maxHeight: '88%', overflow: 'hidden' },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, borderBottomWidth: 1, borderBottomColor: '#E2E8F0', backgroundColor: '#F8FAFC' },
  headIcon: { width: 38, height: 38, borderRadius: 12, backgroundColor: accents.blue.soft, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 16, fontWeight: '700', color: '#0F172A' },
  sub: { fontSize: 12, color: '#64748B', marginTop: 1 },
  body: { padding: 16, gap: 6 },
  label: { fontSize: 11.5, fontWeight: '700', color: '#334155', textTransform: 'uppercase', letterSpacing: 0.4, marginTop: 8, marginBottom: 4 },
  input: { height: 48, borderWidth: 1.5, borderColor: '#CBD5E1', borderRadius: 12, paddingHorizontal: 14, fontSize: 15, color: '#0F172A', backgroundColor: '#FFFFFF' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, borderWidth: 1, borderColor: '#CBD5E1', backgroundColor: '#FFFFFF' },
  chipOn: { backgroundColor: accents.blue.soft, borderColor: accents.blue.solid },
  chipText: { fontSize: 13, fontWeight: '600', color: '#475569' },
  chipTextOn: { color: accents.blue.strong, fontWeight: '700' },
  note: { fontSize: 12, color: '#64748B', marginTop: 10 },
  error: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10, borderRadius: 10, backgroundColor: '#FEF2F2', borderWidth: 1, borderColor: '#FECACA' },
  errorText: { flex: 1, fontSize: 12.5, fontWeight: '600', color: '#B91C1C' },
  foot: { flexDirection: 'row', gap: 10, padding: 16, borderTopWidth: 1, borderTopColor: '#E2E8F0' },
});
