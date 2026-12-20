import { useState, useEffect, useMemo, useCallback } from 'react';
import { Modal, View, TouchableOpacity, StyleSheet, ScrollView, ActivityIndicator, Linking, Platform } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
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

// Plain-words version of whatever the server or the network said
const explain = (message = '', action = 'do that') => {
  if (/server error|network|failed to fetch|abort|timed out|connection|can't reach|cannot reach/i.test(message)) {
    return { icon: 'cloud-offline-outline', title: 'Cannot reach the CRM', text: `Check that the phone is on the showroom Wi-Fi and the desktop CRM is running, then try to ${action} again.`, retry: true, warn: true };
  }
  return { icon: 'alert-circle-outline', title: `Could not ${action}`, text: message || 'Something went wrong. Please try again.', retry: false };
};

const ErrorPanel = ({ error, action, onRetry, onDismiss, big }) => {
  if (!error) return null;
  const d = explain(error, action);
  const c = d.warn ? { bg: '#FFFBEB', line: '#FDE68A', ic: '#B45309', fg: '#78350F' } : { bg: '#FEF2F2', line: '#FECACA', ic: '#B91C1C', fg: '#7F1D1D' };
  return (
    <View style={[s.err, { backgroundColor: c.bg, borderColor: c.line }, big && s.errBig]} accessibilityRole="alert">
      <Ionicons name={d.icon} size={big ? 34 : 22} color={c.ic} />
      <View style={{ flex: 1, alignItems: big ? 'center' : 'flex-start' }}>
        <Text style={[s.errTitle, { color: c.ic }]}>{d.title}</Text>
        <Text style={[s.errText, { color: c.fg, textAlign: big ? 'center' : 'left' }]}>{d.text}</Text>
        {onRetry && (d.retry || big) && (
          <TouchableOpacity onPress={onRetry} style={[s.errBtn, { borderColor: c.line }]}><Ionicons name="refresh" size={14} color={c.ic} /><Text style={[s.errBtnText, { color: c.ic }]}>Try again</Text></TouchableOpacity>
        )}
      </View>
      {onDismiss && !big && <TouchableOpacity onPress={onDismiss} hitSlop={10}><Ionicons name="close" size={18} color={c.ic} /></TouchableOpacity>}
    </View>
  );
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
  qty: cat.areaBased ? '0' : '1',
  discountPct: '',
  taxPct: String(item.taxPct ?? settings.defaultTaxPct ?? 0),
});

export function MobileQuotationModal({ visible, customer, onClose }) {
  const insets = useSafeAreaInsets();
  const data = customer?.data instanceof Map ? Object.fromEntries(customer.data) : (customer?.data || {});
  const phone = data.mobilePhone || data.phone || '';
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState({ message: '', action: '' });
  const [catalog, setCatalog] = useState({ categories: [], items: [], settings: {} });
  const [quotes, setQuotes] = useState([]);
  const [mode, setMode] = useState('list'); // list | build
  const [activeCat, setActiveCat] = useState('');
  const [search, setSearch] = useState('');
  const [lines, setLines] = useState([]);
  const [discountType, setDiscountType] = useState('percent');
  const [discountValue, setDiscountValue] = useState('');
  const [notes, setNotes] = useState('');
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
    else if (cat.success) setActionError({ message: qs.message || 'Could not load the earlier quotations.', action: 'load the earlier quotations' });
    setLoading(false);
  }, [customer?._id]);

  useEffect(() => {
    if (visible && customer) { setMode('list'); setLines([]); setSaved(null); setDiscountValue(''); setNotes(''); setActionError({ message: '', action: '' }); load(); }
  }, [visible, customer?._id]); // eslint-disable-line react-hooks/exhaustive-deps

  const sym = catalog.settings?.currencySymbol || '₹';
  const catById = useMemo(() => new Map(catalog.categories.map((c) => [c._id, c])), [catalog.categories]);
  const shownItems = catalog.items.filter((i) => i.category === activeCat && (!search.trim() || `${i.name} ${i.size}`.toLowerCase().includes(search.trim().toLowerCase())));
  const totals = useMemo(() => computeTotals(lines, discountType, discountValue), [lines, discountType, discountValue]);
  const approvalNeeded = catalog.settings?.requireApproval && totals.discountPct > (catalog.settings?.approvalThresholdPct ?? 100);

  // Tapping a product again adds one more of it instead of a duplicate line (area-based products just stay as they are)
  const addItem = (it) => setLines((p) => {
    const at = p.findIndex((l) => l.item && l.item === it._id);
    if (at === -1) return [...p, newLine(it, catById.get(it.category), catalog.settings)];
    if (p[at].areaBased) return p;
    return p.map((l, k) => (k === at ? { ...l, qty: String((Number(l.qty) || 0) + 1) } : l));
  });

  const addCustom = () => setLines((p) => [
    ...p,
    {
      isCustom: true,
      category: '',
      name: '',
      size: '',
      unit: 'nos',
      rate: '',
      areaBased: false,
      coveragePerUnit: 0,
      wastagePct: '0',
      area: '',
      qty: '1',
      discountPct: '',
      taxPct: String(catalog.settings?.defaultTaxPct ?? 0),
    },
  ]);

  const setLine = (i, patch) => setLines((p) => p.map((l, k) => (k === i ? { ...l, ...patch } : l)));

  const save = async () => {
    setBusy(true);
    const res = await apiClient.createQuotation({
      customerRef: customer._id,
      discountType,
      discountValue: Number(discountValue) || 0,
      notes: notes.trim(),
      lines: lines.map((l) => ({
        item: l.item, category: l.category, name: l.name, size: l.size, unit: l.unit || 'nos',
        area: l.areaBased ? Number(l.area) || 0 : 0, wastagePct: Number(l.wastagePct) || 0,
        coveragePerUnit: Number(l.coveragePerUnit) || 0, qty: Number(l.qty) || 0, rate: Number(l.rate) || 0,
        discountPct: Number(l.discountPct) || 0, taxPct: Number(l.taxPct) || 0,
      })),
    });
    setBusy(false);
    if (!res.success) { setActionError({ message: res.message, action: 'save the quotation' }); return null; }
    setActionError({ message: '', action: '' });
    setSaved(res.data);
    return res.data;
  };

  const share = async (q) => {
    if (q.approval?.status === 'pending') { setActionError({ message: 'The owner has to approve this discount before the quotation can be sent.', action: 'send the quotation' }); return; }
    if (q.approval?.status === 'rejected') { setActionError({ message: 'The owner did not approve this discount. Reduce the discount and make a new quotation.', action: 'send the quotation' }); return; }
    setBusy(true);
    let cur = q;
    if (q.status === 'draft') {
      const r = await apiClient.setQuotationStatus(q._id, 'sent');
      if (!r.success) { setBusy(false); setActionError({ message: r.message, action: 'send the quotation' }); return; }
      cur = r.data;
    }
    const url = await apiClient.getQuotationPrintUrl(cur._id);
    if (!url) setActionError({ message: 'The PDF link could not be made, so the message goes without it. You can open the PDF from the list later.', action: 'attach the PDF link' });
    const branding = await apiClient.getBranding(true);
    const text = quotationMessage(cur, { appName: branding?.appName || '', phone: branding?.phone || '', sym }) + (url ? `\n\nView, e-sign or download PDF: ${url}` : '');
    setBusy(false);
    const opened = await openWhatsAppChat(phone, text);
    if (!opened) setActionError({ message: 'WhatsApp did not open. The quotation is saved and marked as sent; open WhatsApp and share it from the list.', action: 'open WhatsApp' });
    setSaved(cur);
    load();
  };

  const openPrint = async (q) => {
    const url = await apiClient.getQuotationPrintUrl(q._id);
    if (!url) { setActionError({ message: 'The quotation link is not available right now. Check the connection and try again.', action: 'open the PDF' }); return; }
    Linking.openURL(url).catch(() => setActionError({ message: 'No browser could open the quotation link.', action: 'open the PDF' }));
  };

  const canSave = lines.length > 0 && lines.every((l) => String(l.name || '').trim() && (l.areaBased ? Number(l.area) > 0 : lineQty(l) > 0) && Number(l.rate || 0) >= 0);

  const renderList = () => (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 10 }}>
      <ErrorPanel error={actionError.message} action={actionError.action} onRetry={load} onDismiss={() => setActionError({ message: '', action: '' })} />
      <Button title="New quotation" icon="add" onPress={() => { setMode('build'); setSaved(null); setLines([]); setNotes(''); }} fullWidth />
      {catalog.categories.length === 0 && <Text style={s.muted}>No product categories yet. The owner can set them up in the desktop Settings → Catalog & Quotes.</Text>}
      {quotes.length === 0 && catalog.categories.length > 0 && (
        <View style={s.empty}>
          <View style={s.emptyIcon}><Ionicons name="document-text-outline" size={26} color="#2563EB" /></View>
          <Text style={s.emptyTitle}>No quotations yet</Text>
          <Text style={s.emptyText}>Pick products from your catalog, set area and wastage, and send a branded quote to {customer?.data?.customerName || data.customerName || 'the customer'} on WhatsApp.</Text>
        </View>
      )}
      {quotes.map((q) => {
        const look = STATUS_LOOK[q.status] || STATUS_LOOK.draft;
        return (
          <View key={q._id} style={[s.card, { borderLeftWidth: 4, borderLeftColor: look.fg }]}>
            <View style={s.row}>
              <Text style={s.cardTitle}>{q.number}</Text>
              <View style={[s.pill, { backgroundColor: look.bg }]}><Text style={[s.pillText, { color: look.fg }]}>{look.label}</Text></View>
            </View>
            <Text style={s.total}>{inr(q.total, sym)}</Text>
            <Text style={s.muted}>{dmy(String(q.createdAt || '').slice(0, 10))} · {q.lines?.length || 0} item(s){q.validUntil ? ` · valid until ${dmy(q.validUntil)}` : ''}</Text>
            {q.approval?.status === 'pending' && <Text style={[s.muted, { color: '#B45309' }]}>Waiting for owner approval</Text>}
            {q.approval?.status === 'rejected' && <Text style={[s.muted, { color: '#B91C1C' }]}>Discount not approved</Text>}
            {q.signature?.signedAt && <Text style={[s.muted, { color: '#15803D', fontWeight: '700' }]}>Digitally signed by {q.signature.signerName || 'Customer'}</Text>}
            <View style={[s.row, { marginTop: 8, gap: 8 }]}>
              <Button title={q.signature?.signedAt ? 'Signed PDF' : 'PDF / E-Sign'} icon="document-text-outline" variant="outline" size="sm" onPress={() => openPrint(q)} />
              <Button title="WhatsApp" icon="logo-whatsapp" tone="whatsapp" variant="soft" size="sm" onPress={() => share(q)} disabled={!phone || busy} />
            </View>
          </View>
        );
      })}
    </ScrollView>
  );

  const renderBuild = () => (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }} keyboardShouldPersistTaps="handled">
      <ErrorPanel error={actionError.message} action={actionError.action} onDismiss={() => setActionError({ message: '', action: '' })} />
      {saved ? (
        <View style={s.card}>
          <Text style={s.cardTitle}>{saved.number} saved</Text>
          <Text style={s.total}>{inr(saved.total, sym)}</Text>
          {saved.approval?.status === 'pending' && <Text style={[s.muted, { color: '#B45309' }]}>The discount is above your limit, so the owner must approve it before you can send it.</Text>}
          <View style={[s.row, { marginTop: 10, gap: 8 }]}>
            <Button title="PDF / E-Sign" icon="document-text-outline" variant="outline" size="sm" onPress={() => openPrint(saved)} />
            <Button title="WhatsApp" icon="logo-whatsapp" tone="whatsapp" size="sm" onPress={() => share(saved)} disabled={!phone || busy} />
          </View>
          <Button title="Back to quotations" variant="ghost" size="sm" onPress={() => { setMode('list'); setSaved(null); load(); }} style={{ marginTop: 6 }} />
        </View>
      ) : (
        <>
          <View style={s.row}>
            <Text style={s.section}>Add products</Text>
            <TouchableOpacity style={s.chip} onPress={addCustom}>
              <Text style={s.chipText}>+ Custom product</Text>
            </TouchableOpacity>
          </View>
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
              <TouchableOpacity key={it._id} style={s.itemRow} onPress={() => addItem(it)}>
                <View style={{ flex: 1 }}>
                  <Text style={s.itemName}>{it.name}</Text>
                  <Text style={s.muted}>{[it.size, `${inr(it.price, sym)} / ${it.unit || catById.get(it.category)?.unit || 'nos'}`].filter(Boolean).join(' · ')}</Text>
                </View>
                {lines.some((l) => l.item === it._id) ? <Ionicons name="checkmark-circle" size={26} color="#16A34A" /> : <Ionicons name="add-circle" size={26} color="#2563EB" />}
              </TouchableOpacity>
            ))}
          </View>

          {lines.length > 0 && <Text style={s.section}>Quotation lines</Text>}
          {lines.map((l, i) => (
            <View key={i} style={s.card}>
              <View style={s.row}>
                {l.isCustom ? (
                  <TextInput
                    style={[s.input, { flex: 1, marginRight: 8 }]}
                    placeholder="Product / item name"
                    value={l.name}
                    onChangeText={(v) => setLine(i, { name: v })}
                  />
                ) : (
                  <Text style={[s.cardTitle, { flex: 1 }]}>{l.name}{l.size ? ` (${l.size})` : ''}</Text>
                )}
                <TouchableOpacity onPress={() => setLines((p) => p.filter((_, k) => k !== i))}><Ionicons name="trash-outline" size={20} color="#DC2626" /></TouchableOpacity>
              </View>
              {l.isCustom && (
                <View style={[s.row, { gap: 8, marginTop: 8 }]}>
                  <View style={{ flex: 1 }}>
                    <Text style={s.fieldLabel}>Size (optional)</Text>
                    <TextInput style={s.input} placeholder="e.g. 600x600" value={l.size} onChangeText={(v) => setLine(i, { size: v })} />
                  </View>
                  <View style={{ width: 92 }}>
                    <Text style={s.fieldLabel}>Unit</Text>
                    <TextInput style={s.input} placeholder="nos" value={l.unit} onChangeText={(v) => setLine(i, { unit: v })} />
                  </View>
                </View>
              )}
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
              <View style={{ marginTop: 8 }}>
                <Text style={s.fieldLabel}>Notes for customer (optional)</Text>
                <TextInput style={s.input} placeholder="Delivery timing, site details..." value={notes} onChangeText={setNotes} />
              </View>
              {approvalNeeded && <Text style={[s.muted, { color: '#B45309', marginTop: 6 }]}>This discount needs the owner's approval before it can be sent.</Text>}
            </View>
          )}
          {lines.length > 0 && !canSave && <Text style={[s.muted, { color: '#B45309' }]}>Enter a name and quantity/area above 0 for every line.</Text>}
          {lines.length === 0 && <Text style={s.hint}>Tap the + on a product to add it to this quotation.</Text>}
        </>
      )}
    </ScrollView>
  );

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={[s.root, { paddingTop: Math.max(insets.top, 16) }]}>
        <View style={s.header}>
          <View style={{ flex: 1 }}>
            <Text style={s.title}>{mode === 'build' ? 'New quotation' : 'Quotations'}</Text>
            <Text style={s.muted} numberOfLines={1}>{data.name || data.customerName || customer?.customerId}</Text>
          </View>
          {mode === 'build' && !saved && <Button title="Back" variant="ghost" size="sm" onPress={() => setMode('list')} />}
          <CloseButton onPress={onClose} />
        </View>
        {loading ? <ActivityIndicator style={{ marginTop: 40 }} color="#2563EB" />
          : error ? <View style={{ padding: 16 }}><ErrorPanel big error={error} action="load the product catalog" onRetry={load} /></View>
          : mode === 'build' ? renderBuild() : renderList()}
        {!loading && !error && mode === 'build' && !saved && (
          <View style={[s.footer, { paddingBottom: Math.max(insets.bottom, 12) }]}>
            <View style={{ flex: 1 }}>
              <Text style={s.footLabel}>{lines.length === 0 ? 'No items yet' : `${lines.length} item${lines.length === 1 ? '' : 's'}`}</Text>
              <Text style={s.footTotal}>{inr(totals.total, sym)}</Text>
            </View>
            <Button title={busy ? 'Saving…' : 'Save quotation'} icon="save-outline" onPress={save} disabled={!canSave || busy} />
          </View>
        )}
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
  err: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, padding: 12, borderRadius: 12, borderWidth: 1 },
  errBig: { flexDirection: 'column', alignItems: 'center', padding: 24, gap: 8 },
  errTitle: { fontSize: 13.5, fontWeight: '800' },
  errText: { fontSize: 12.5, lineHeight: 18, marginTop: 2 },
  errBtn: { flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'flex-start', marginTop: 8, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 9, borderWidth: 1, backgroundColor: '#FFF' },
  errBtnText: { fontSize: 12.5, fontWeight: '700' },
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
  empty: { alignItems: 'center', backgroundColor: '#FFF', borderRadius: 16, borderWidth: 1, borderColor: '#E2E8F0', paddingVertical: 28, paddingHorizontal: 22, gap: 6 },
  emptyIcon: { width: 54, height: 54, borderRadius: 16, backgroundColor: '#EFF6FF', alignItems: 'center', justifyContent: 'center', marginBottom: 6 },
  emptyTitle: { fontSize: 15, fontWeight: '800', color: '#0F172A' },
  emptyText: { fontSize: 12.5, lineHeight: 19, color: '#64748B', textAlign: 'center' },
  hint: { fontSize: 12.5, color: '#64748B', textAlign: 'center', paddingVertical: 14 },
  footer: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingTop: 12, backgroundColor: '#FFF', borderTopWidth: 1, borderTopColor: '#E2E8F0' },
  footLabel: { fontSize: 11.5, fontWeight: '600', color: '#64748B' },
  footTotal: { fontSize: 20, fontWeight: '800', color: '#0F172A', letterSpacing: -0.4 },
  toggle: { paddingHorizontal: 12, paddingVertical: 10, borderRadius: 10, borderWidth: 1, borderColor: '#CBD5E1', marginTop: 14 },
});
