import { useState, useEffect, useMemo, useCallback } from 'react';
import { Modal, View, TouchableOpacity, StyleSheet, ScrollView, ActivityIndicator, Linking, Alert, Platform } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Text, TextInput } from '../../ui/Text';
import { Button } from '../../ui/Button';
import { CloseButton } from '../../ui/IconButton';
import { apiClient } from '../../api/client';
import { openWhatsAppChat } from '../../utils/contact';
import { computeTotals, lineQty, inr, dmy, quotationMessage } from './quoteMath';

const STATUS_LOOK = {
  draft: { label: 'Draft', bg: '#F1F5F9', fg: '#475569' },
  sent: { label: 'Sent', bg: '#EFF6FF', fg: '#1D4ED8' },
  accepted: { label: 'Accepted', bg: '#DCFCE7', fg: '#15803D' },
  declined: { label: 'Declined', bg: '#FEE2E2', fg: '#B91C1C' },
};

const newLine = (item, cat, settings) => ({
  item: item._id,
  category: cat._id,
  name: item.name,
  size: item.size || '',
  unit: item.unit || cat.unit || 'nos',
  rate: String(item.price),
  areaBased: Boolean(cat.areaBased),
  coveragePerUnit: item.coveragePerUnit || 0,
  wastagePct: String(cat.areaBased ? (cat.defaultWastagePct ?? settings.defaultWastagePct ?? 0) : 0),
  area: '',
  qty: '1',
  discountPct: '',
  taxPct: String(item.taxPct ?? settings.defaultTaxPct ?? 0),
});

export function MobileQuotationModal({ visible, customer, onClose }) {
  const data = customer?.data instanceof Map ? Object.fromEntries(customer.data) : (customer?.data || {});
  const phone = data.mobilePhone || data.phone || '';
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [catalog, setCatalog] = useState({ categories: [], items: [], settings: {} });
  const [quotes, setQuotes] = useState([]);
  const [mode, setMode] = useState('list'); // list | build
  const [activeCat, setActiveCat] = useState('');
  const [search, setSearch] = useState('');
  const [lines, setLines] = useState([]);
  const [discountType, setDiscountType] = useState('percent');
  const [discountValue, setDiscountValue] = useState('');
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(null);

  const load = useCallback(async () => {
    setLoading(true); setError('');
    const [cat, qs] = await Promise.all([apiClient.getCatalog(), apiClient.getCustomerQuotations(customer._id)]);
    if (!cat.success) setError(cat.message || 'Could not load the catalog.');
    else {
      setCatalog(cat.data);
      setActiveCat((c) => c || cat.data.categories[0]?._id || '');
    }
    if (qs.success) setQuotes(qs.data);
    setLoading(false);
  }, [customer?._id]);

  useEffect(() => {
    if (visible && customer) { setMode('list'); setLines([]); setSaved(null); setDiscountValue(''); load(); }
  }, [visible, customer?._id]); // eslint-disable-line react-hooks/exhaustive-deps

  const sym = catalog.settings?.currencySymbol || '₹';
  const catById = useMemo(() => new Map(catalog.categories.map((c) => [c._id, c])), [catalog.categories]);
  const shownItems = catalog.items.filter((i) => i.category === activeCat && (!search.trim() || `${i.name} ${i.size}`.toLowerCase().includes(search.trim().toLowerCase())));
  const totals = useMemo(() => computeTotals(lines, discountType, discountValue), [lines, discountType, discountValue]);
  const approvalNeeded = catalog.settings?.requireApproval && totals.discountPct > (catalog.settings?.approvalThresholdPct ?? 100);

  const setLine = (i, patch) => setLines((p) => p.map((l, k) => (k === i ? { ...l, ...patch } : l)));

  const save = async () => {
    setBusy(true);
    const res = await apiClient.createQuotation({
      customerRef: customer._id,
      discountType,
      discountValue: Number(discountValue) || 0,
      lines: lines.map((l) => ({
        item: l.item, category: l.category, name: l.name, size: l.size, unit: l.unit,
        area: l.areaBased ? Number(l.area) || 0 : 0, wastagePct: Number(l.wastagePct) || 0,
        coveragePerUnit: Number(l.coveragePerUnit) || 0, qty: Number(l.qty) || 0, rate: Number(l.rate) || 0,
        discountPct: Number(l.discountPct) || 0, taxPct: Number(l.taxPct) || 0,
      })),
    });
    setBusy(false);
    if (!res.success) { Alert.alert('Could not save', res.message || 'Try again.'); return null; }
    setSaved(res.data);
    return res.data;
  };

  const share = async (q) => {
    if (q.approval?.status === 'pending') { Alert.alert('Waiting for approval', 'The owner has to approve this discount before it can be sent.'); return; }
    if (q.approval?.status === 'rejected') { Alert.alert('Discount not approved', 'Reduce the discount and make a new quotation.'); return; }
    setBusy(true);
    let cur = q;
    if (q.status === 'draft') {
      const r = await apiClient.setQuotationStatus(q._id, 'sent');
      if (r.success) cur = r.data;
    }
    const url = await apiClient.getQuotationPrintUrl(cur._id);
    const branding = await apiClient.getBranding(true);
    const text = quotationMessage(cur, { appName: branding?.appName || '', phone: branding?.phone || '', sym }) + (url ? `\n\nView / download PDF: ${url}` : '');
    setBusy(false);
    await openWhatsAppChat(phone, text);
    setSaved(cur);
    load();
  };

  const openPrint = async (q) => {
    const url = await apiClient.getQuotationPrintUrl(q._id);
    if (url) Linking.openURL(url).catch(() => Alert.alert('Could not open', url));
    else Alert.alert('Could not open', 'The quotation link is not available right now.');
  };

  const canSave = lines.length > 0 && lines.every((l) => lineQty(l) > 0 && Number(l.rate) >= 0);

  const renderList = () => (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 10 }}>
      <Button title="New quotation" icon="add" onPress={() => { setMode('build'); setSaved(null); setLines([]); }} fullWidth disabled={catalog.categories.length === 0} />
      {catalog.categories.length === 0 && <Text style={s.muted}>No product categories yet. The owner can set them up in the desktop Settings → Catalog & Quotes.</Text>}
      {quotes.length === 0 && catalog.categories.length > 0 && <Text style={s.muted}>No quotations for this customer yet.</Text>}
      {quotes.map((q) => {
        const look = STATUS_LOOK[q.status] || STATUS_LOOK.draft;
        return (
          <View key={q._id} style={s.card}>
            <View style={s.row}>
              <Text style={s.cardTitle}>{q.number}</Text>
              <View style={[s.pill, { backgroundColor: look.bg }]}><Text style={[s.pillText, { color: look.fg }]}>{look.label}</Text></View>
            </View>
            <Text style={s.total}>{inr(q.total, sym)}</Text>
            <Text style={s.muted}>{q.lines?.length || 0} item(s){q.validUntil ? ` · valid until ${dmy(q.validUntil)}` : ''}</Text>
            {q.approval?.status === 'pending' && <Text style={[s.muted, { color: '#B45309' }]}>Waiting for owner approval</Text>}
            {q.approval?.status === 'rejected' && <Text style={[s.muted, { color: '#B91C1C' }]}>Discount not approved</Text>}
            <View style={[s.row, { marginTop: 8, gap: 8 }]}>
              <Button title="PDF" icon="document-text-outline" variant="outline" size="sm" onPress={() => openPrint(q)} />
              <Button title="WhatsApp" icon="logo-whatsapp" tone="whatsapp" variant="soft" size="sm" onPress={() => share(q)} disabled={!phone || busy} />
            </View>
          </View>
        );
      })}
    </ScrollView>
  );

  const renderBuild = () => (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }} keyboardShouldPersistTaps="handled">
      {saved ? (
        <View style={s.card}>
          <Text style={s.cardTitle}>{saved.number} saved</Text>
          <Text style={s.total}>{inr(saved.total, sym)}</Text>
          {saved.approval?.status === 'pending' && <Text style={[s.muted, { color: '#B45309' }]}>The discount is above your limit, so the owner must approve it before you can send it.</Text>}
          <View style={[s.row, { marginTop: 10, gap: 8 }]}>
            <Button title="PDF" icon="document-text-outline" variant="outline" size="sm" onPress={() => openPrint(saved)} />
            <Button title="WhatsApp" icon="logo-whatsapp" tone="whatsapp" size="sm" onPress={() => share(saved)} disabled={!phone || busy} />
          </View>
          <Button title="Back to quotations" variant="ghost" size="sm" onPress={() => { setMode('list'); setSaved(null); load(); }} style={{ marginTop: 6 }} />
        </View>
      ) : (
        <>
          <Text style={s.section}>Add products</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {catalog.categories.map((c) => (
              <TouchableOpacity key={c._id} onPress={() => setActiveCat(c._id)} style={[s.chip, activeCat === c._id && { backgroundColor: c.color || '#2563EB', borderColor: c.color || '#2563EB' }]}>
                <Text style={[s.chipText, activeCat === c._id && { color: '#FFF' }]}>{c.name}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
          <TextInput style={s.input} placeholder="Search items" value={search} onChangeText={setSearch} />
          <View style={{ gap: 6 }}>
            {shownItems.length === 0 && <Text style={s.muted}>No items in this category.</Text>}
            {shownItems.slice(0, 40).map((it) => (
              <TouchableOpacity key={it._id} style={s.itemRow} onPress={() => setLines((p) => [...p, newLine(it, catById.get(it.category), catalog.settings)])}>
                <View style={{ flex: 1 }}>
                  <Text style={s.itemName}>{it.name}</Text>
                  <Text style={s.muted}>{[it.size, `${inr(it.price, sym)} / ${it.unit || catById.get(it.category)?.unit || 'nos'}`].filter(Boolean).join(' · ')}</Text>
                </View>
                <Ionicons name="add-circle" size={26} color="#2563EB" />
              </TouchableOpacity>
            ))}
          </View>

          {lines.length > 0 && <Text style={s.section}>Quotation lines</Text>}
          {lines.map((l, i) => (
            <View key={i} style={s.card}>
              <View style={s.row}>
                <Text style={[s.cardTitle, { flex: 1 }]}>{l.name}{l.size ? ` (${l.size})` : ''}</Text>
                <TouchableOpacity onPress={() => setLines((p) => p.filter((_, k) => k !== i))}><Ionicons name="trash-outline" size={20} color="#DC2626" /></TouchableOpacity>
              </View>
              <View style={[s.row, { gap: 8, marginTop: 8 }]}>
                {l.areaBased ? (
                  <>
                    <Field label="Area" value={l.area} onChangeText={(v) => setLine(i, { area: v })} />
                    <Field label="Wastage %" value={l.wastagePct} onChangeText={(v) => setLine(i, { wastagePct: v })} />
                  </>
                ) : (
                  <Field label="Qty" value={l.qty} onChangeText={(v) => setLine(i, { qty: v })} />
                )}
                <Field label={`Rate (${sym})`} value={l.rate} onChangeText={(v) => setLine(i, { rate: v })} />
                <Field label="Disc %" value={l.discountPct} onChangeText={(v) => setLine(i, { discountPct: v })} />
              </View>
              <Text style={s.muted}>{lineQty(l)} {l.unit} · {inr(totals.lines[i]?.amount, sym)}</Text>
            </View>
          ))}

          {lines.length > 0 && (
            <View style={s.card}>
              <View style={[s.row, { gap: 8 }]}>
                <Field label={discountType === 'percent' ? 'Overall discount %' : `Overall discount (${sym})`} value={discountValue} onChangeText={setDiscountValue} />
                <TouchableOpacity style={s.toggle} onPress={() => setDiscountType((t) => (t === 'percent' ? 'amount' : 'percent'))}>
                  <Text style={s.chipText}>{discountType === 'percent' ? '% → ₹' : '₹ → %'}</Text>
                </TouchableOpacity>
              </View>
              <View style={[s.row, { marginTop: 10 }]}><Text style={s.muted}>Subtotal</Text><Text style={s.cardTitle}>{inr(totals.subtotal, sym)}</Text></View>
              {totals.discountTotal > 0 && <View style={s.row}><Text style={s.muted}>Discount ({totals.discountPct}%)</Text><Text style={s.cardTitle}>-{inr(totals.discountTotal, sym)}</Text></View>}
              {totals.taxTotal > 0 && <View style={s.row}><Text style={s.muted}>{catalog.settings?.taxLabel || 'Tax'}</Text><Text style={s.cardTitle}>{inr(totals.taxTotal, sym)}</Text></View>}
              <View style={s.row}><Text style={s.cardTitle}>Total</Text><Text style={s.total}>{inr(totals.total, sym)}</Text></View>
              {approvalNeeded && <Text style={[s.muted, { color: '#B45309', marginTop: 6 }]}>This discount needs the owner's approval before it can be sent.</Text>}
            </View>
          )}
          <Button title={busy ? 'Saving…' : 'Save quotation'} icon="save-outline" onPress={save} disabled={!canSave || busy} fullWidth />
        </>
      )}
    </ScrollView>
  );

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={s.root}>
        <View style={s.header}>
          <View style={{ flex: 1 }}>
            <Text style={s.title}>{mode === 'build' ? 'New quotation' : 'Quotations'}</Text>
            <Text style={s.muted} numberOfLines={1}>{data.name || data.customerName || customer?.customerId}</Text>
          </View>
          {mode === 'build' && !saved && <Button title="Back" variant="ghost" size="sm" onPress={() => setMode('list')} />}
          <CloseButton onPress={onClose} />
        </View>
        {loading ? <ActivityIndicator style={{ marginTop: 40 }} color="#2563EB" />
          : error ? <Text style={[s.muted, { padding: 16 }]}>{error}</Text>
          : mode === 'build' ? renderBuild() : renderList()}
      </View>
    </Modal>
  );
}

const Field = ({ label, value, onChangeText }) => (
  <View style={{ flex: 1 }}>
    <Text style={s.fieldLabel}>{label}</Text>
    <TextInput style={s.input} value={String(value)} onChangeText={onChangeText} keyboardType="decimal-pad" />
  </View>
);

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#F8FAFC', paddingTop: Platform.OS === 'android' ? 28 : 48 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingBottom: 12, borderBottomWidth: 1, borderBottomColor: '#E2E8F0', backgroundColor: '#FFF' },
  title: { fontSize: 18, fontWeight: '800', color: '#0F172A' },
  muted: { fontSize: 12.5, color: '#64748B' },
  section: { fontSize: 13, fontWeight: '800', color: '#334155', textTransform: 'uppercase', letterSpacing: 0.5 },
  card: { backgroundColor: '#FFF', borderRadius: 14, borderWidth: 1, borderColor: '#E2E8F0', padding: 14, gap: 4 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  cardTitle: { fontSize: 14, fontWeight: '700', color: '#0F172A' },
  total: { fontSize: 20, fontWeight: '800', color: '#0F172A' },
  pill: { paddingHorizontal: 10, paddingVertical: 3, borderRadius: 999 },
  pillText: { fontSize: 11.5, fontWeight: '800' },
  chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, borderWidth: 1, borderColor: '#CBD5E1', backgroundColor: '#FFF' },
  chipText: { fontSize: 13, fontWeight: '700', color: '#334155' },
  input: { backgroundColor: '#FFF', borderWidth: 1, borderColor: '#CBD5E1', borderRadius: 10, paddingHorizontal: 12, paddingVertical: 9, fontSize: 14, color: '#0F172A' },
  fieldLabel: { fontSize: 11, fontWeight: '700', color: '#64748B', marginBottom: 3 },
  itemRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#FFF', borderRadius: 12, borderWidth: 1, borderColor: '#E2E8F0', padding: 12 },
  itemName: { fontSize: 14, fontWeight: '700', color: '#0F172A' },
  toggle: { paddingHorizontal: 12, paddingVertical: 10, borderRadius: 10, borderWidth: 1, borderColor: '#CBD5E1', marginTop: 14 },
});
