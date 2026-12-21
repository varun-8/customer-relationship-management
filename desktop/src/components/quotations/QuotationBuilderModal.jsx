import { QuoteError } from './QuoteError';
import React, { useEffect, useMemo, useState, useCallback } from 'react';
import { createPortal } from 'react-dom';
import {
  X, FileText, Search, Plus, Trash2, Ruler, Download, Printer, MessageCircle, CheckCircle2, XCircle,
  ShieldAlert, ShieldCheck, Copy, PackageOpen, Save, Clock, PenTool, Link2, GitBranch, IndianRupee, BookmarkPlus,
} from 'lucide-react';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useBranding } from '../../context/BrandingContext';
import { useToast } from '../../context/ToastContext';
import { useEscapeKey } from '../../hooks/useEscapeKey';
import { SignaturePad } from '../common/SignaturePad';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { copyText } from '../../utils/clipboard';
import { computeTotals, lineQty, inr, dmy, quotationMessage, whatsappLink } from './quoteMath';
import './quotations.css';

const asData = (c) => (c?.data instanceof Map ? Object.fromEntries(c.data) : (c?.data || {}));
let keySeed = 0;
const newKey = () => { keySeed += 1; return `ln${Date.now()}${keySeed}`; };

const fromQuoteLine = (l, categories) => {
  const cat = categories.find((c) => c.name === l.category);
  return {
    key: newKey(), item: l.item, room: l.room || '', category: l.category || '', areaBased: Boolean(cat?.areaBased) || l.area > 0,
    useArea: l.area > 0, name: l.name, size: l.size || '', unit: l.unit || 'nos', area: l.area || '', wastagePct: l.wastagePct ?? 0,
    coveragePerUnit: l.coveragePerUnit || 0, qty: l.qty, rate: l.rate, discountPct: l.discountPct || 0, taxPct: l.taxPct || 0,
  };
};

export const QuotationBuilderModal = ({ customer, quote: initialQuote, seed, onClose, onSaved }) => {
  const toast = useToast();
  const { user } = useAuth();
  const { branding } = useBranding();
  const isOwner = user?.role === 'owner' || user?.role === 'admin';

  const [catalog, setCatalog] = useState(null); // { categories, items, settings }
  const [loadError, setLoadError] = useState(null);
  const [loadTick, setLoadTick] = useState(0);
  const loadCatalog = () => { setLoadError(null); setLoadTick((t) => t + 1); };
  const [quote, setQuote] = useState(initialQuote || null);
  const readOnly = Boolean(quote && quote.status !== 'draft');

  const cData = asData(customer);
  const customerName = quote?.customerName || cData.customerName || seed?.customerName || '';

  const [lines, setLines] = useState([]);
  const [additionalCharges, setAdditionalCharges] = useState([]);
  const [discountType, setDiscountType] = useState('percent');
  const [discountValue, setDiscountValue] = useState('');
  const [validUntil, setValidUntil] = useState('');
  const [notes, setNotes] = useState('');
  const [terms, setTerms] = useState('');
  const [documentTitle, setDocumentTitle] = useState('');
  const [quotePhone, setQuotePhone] = useState(quote?.phone || cData.phone || seed?.phone || '');
  const [siteLocation, setSiteLocation] = useState(quote?.siteLocation || cData.location || seed?.siteLocation || '');
  const [salesperson, setSalesperson] = useState(quote?.salesperson || cData.salesperson || seed?.salesperson || user?.name || '');
  const [activeCat, setActiveCat] = useState('all');
  const [search, setSearch] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState(null);
  const [showSignModal, setShowSignModal] = useState(false);
  const [sigImage, setSigImage] = useState('');
  const [signerName, setSignerName] = useState(customerName || '');
  const [signerPhone, setSignerPhone] = useState(quotePhone || '');
  const [signing, setSigning] = useState(false);
  const [signErr, setSignErr] = useState('');
  const [showOrderModal, setShowOrderModal] = useState(false);
  const [advanceInput, setAdvanceInput] = useState('');
  const [paymentMode, setPaymentMode] = useState('UPI');
  const [orderNotes, setOrderNotes] = useState('');
  const [confirmingOrder, setConfirmingOrder] = useState(false);
  const [orderErr, setOrderErr] = useState('');
  const [savingToCatalogKey, setSavingToCatalogKey] = useState('');
  const [saveCatByLine, setSaveCatByLine] = useState({});
  const [showDiscardConfirm, setShowDiscardConfirm] = useState(false);
  const [initialSnap, setInitialSnap] = useState(null);
  const customerPhone = quotePhone || quote?.phone || cData.phone || seed?.phone || '';

  const currentSnap = useMemo(
    () =>
      JSON.stringify({
        lines: lines.map((l) => [l.name, l.room, l.qty, l.area, l.rate, l.discountPct, l.taxPct]),
        additionalCharges: additionalCharges.map((c) => [c.label, c.amount]),
        discountType,
        discountValue,
        notes,
        terms,
        documentTitle,
      }),
    [lines, additionalCharges, discountType, discountValue, notes, terms, documentTitle]
  );

  useEffect(() => {
    if (catalog && initialSnap === null) {
      setInitialSnap(currentSnap);
    }
  }, [catalog, initialSnap, currentSnap]);

  const isDirty = !readOnly && initialSnap !== null && initialSnap !== currentSnap;
  const requestClose = useCallback(() => {
    if (isDirty) setShowDiscardConfirm(true);
    else onClose();
  }, [isDirty, onClose]);

  useEscapeKey(!showSignModal && !showOrderModal && !showDiscardConfirm, requestClose);

  useEscapeKey(showSignModal, () => !signing && setShowSignModal(false));
  useEscapeKey(showOrderModal, () => !confirmingOrder && setShowOrderModal(false));

  useEffect(() => {
    let live = true;
    api.getCatalog().then((res) => {
      if (!live) return;
      const data = res?.data;
      if (!data) { setLoadError(new Error('The server sent back an empty catalog. Try again.')); return; }
      setCatalog(data);
      const src = initialQuote || seed;
      if (src) {
        setLines((src.lines || []).map((l) => fromQuoteLine(l, data.categories)));
        setAdditionalCharges((src.additionalCharges || []).map((c) => ({ key: newKey(), label: c.label || '', amount: c.amount ? String(c.amount) : '' })));
        setDiscountType(src.discountType || 'percent');
        setDiscountValue(src.discountValue ? String(src.discountValue) : '');
        setNotes(src.notes || '');
        setTerms(src.terms ?? data.settings.terms ?? '');
        setDocumentTitle(src.documentTitle || '');
        setQuotePhone(src.phone || cData.phone || '');
        setSiteLocation(src.siteLocation || cData.location || '');
        setSalesperson(src.salesperson || cData.salesperson || user?.name || '');
        if (initialQuote?.validUntil) {
          setValidUntil(initialQuote.validUntil);
        } else {
          const d = new Date();
          d.setDate(d.getDate() + (data.settings.validityDays || 15));
          setValidUntil(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`);
        }
      } else {
        setTerms(data.settings.terms || '');
        const d = new Date();
        d.setDate(d.getDate() + (data.settings.validityDays || 15));
        setValidUntil(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`);
      }
    }).catch((e) => live && setLoadError(e));
    return () => { live = false; };
  }, [initialQuote, seed, loadTick]);

  const settings = catalog?.settings || {};
  const sym = settings.currencySymbol || '₹';
  const categories = catalog?.categories || [];
  const catById = useMemo(() => new Map(categories.map((c) => [String(c._id), c])), [categories]);

  const visibleItems = useMemo(() => {
    if (!catalog) return [];
    const q = search.trim().toLowerCase();
    return catalog.items.filter((it) => (activeCat === 'all' || String(it.category) === activeCat)
      && (!q || `${it.name} ${it.size} ${it.sku}`.toLowerCase().includes(q))).slice(0, 60);
  }, [catalog, activeCat, search]);

  const addItem = (it) => {
    const cat = catById.get(String(it.category));
    setLines((prev) => {
      const hit = prev.find((l) => l.item === it._id && !l.useArea);
      if (hit && !cat?.areaBased) return prev.map((l) => (l.key === hit.key ? { ...l, qty: Number(l.qty || 0) + 1 } : l));
      const areaBased = Boolean(cat?.areaBased);
      return [...prev, {
        key: newKey(), item: it._id, room: '', category: cat?.name || '', areaBased, useArea: areaBased,
        name: it.name, size: it.size || '', unit: it.unit || cat?.unit || 'nos', area: '', wastagePct: cat?.defaultWastagePct ?? settings.defaultWastagePct ?? 0,
        coveragePerUnit: it.coveragePerUnit || 0, qty: 1, rate: it.price,
        discountPct: 0, taxPct: it.taxPct ?? settings.defaultTaxPct ?? 0,
      }];
    });
  };
  const addCustom = () => setLines((p) => [...p, { key: newKey(), room: '', category: '', areaBased: true, useArea: false, name: '', size: '', unit: 'nos', area: '', wastagePct: settings.defaultWastagePct ?? 10, coveragePerUnit: 0, qty: 1, rate: '', discountPct: 0, taxPct: settings.defaultTaxPct ?? 0 }]);

  const totalTileSqft = useMemo(
    () =>
      lines.reduce((sum, l) => {
        if (!l.useArea) return sum;
        const a = Number(l.area) || 0;
        const w = Number(l.wastagePct) || 0;
        return sum + a * (1 + w / 100);
      }, 0),
    [lines]
  );

  const addAdhesiveAndGrout = () => {
    const area = Math.round(totalTileSqft);
    if (area <= 0) {
      toast.warning('Enter sq.ft area on at least one tile line first.');
      return;
    }
    const adhesiveBags = Math.max(1, Math.ceil(area / 40));
    const groutPacks = Math.max(1, Math.ceil(area / 35));
    const defaultTax = settings.defaultTaxPct ?? 18;
    setLines((prev) => [
      ...prev,
      {
        key: newKey(),
        room: 'Installation Materials',
        category: 'Adhesive',
        areaBased: false,
        useArea: false,
        name: `Tile Adhesive (20kg) — est. for ${area} sq.ft`,
        size: '20 kg',
        unit: 'bags',
        area: 0,
        wastagePct: 0,
        coveragePerUnit: 40,
        qty: adhesiveBags,
        rate: '',
        discountPct: 0,
        taxPct: defaultTax,
      },
      {
        key: newKey(),
        room: 'Installation Materials',
        category: 'Grout',
        areaBased: false,
        useArea: false,
        name: `Tile Grout (1kg) — est. for ${area} sq.ft`,
        size: '1 kg',
        unit: 'packs',
        area: 0,
        wastagePct: 0,
        coveragePerUnit: 35,
        qty: groutPacks,
        rate: '',
        discountPct: 0,
        taxPct: defaultTax,
      },
    ]);
    toast.success(`Added ${adhesiveBags} adhesive bag(s) & ${groutPacks} grout pack(s) for ${area} sq.ft. Enter rates.`);
  };
  const patch = (key, p) => setLines((prev) => prev.map((l) => (l.key === key ? { ...l, ...p } : l)));
  const remove = (key) => setLines((prev) => prev.filter((l) => l.key !== key));

  const addCharge = (label = '') => setAdditionalCharges((p) => [...p, { key: newKey(), label, amount: '' }]);
  const patchCharge = (key, patchObj) => setAdditionalCharges((p) => p.map((c) => (c.key === key ? { ...c, ...patchObj } : c)));
  const removeCharge = (key) => setAdditionalCharges((p) => p.filter((c) => c.key !== key));

  const saveLineToCatalog = async (line) => {
    const catId = saveCatByLine[line.key] || categories[0]?._id;
    if (!catId || !line.name.trim()) {
      toast.warning('Enter an item name and choose a category first.');
      return;
    }
    setSavingToCatalogKey(line.key);
    try {
      const cat = catById.get(String(catId));
      const res = await api.createCatalogItem({
        category: catId,
        name: line.name.trim(),
        size: line.size || '',
        unit: line.unit || cat?.unit || 'nos',
        price: Number(line.rate || 0),
        taxPct: line.taxPct === '' || line.taxPct === undefined ? null : Number(line.taxPct),
        coveragePerUnit: Number(line.coveragePerUnit) || 0,
        active: true,
      });
      const created = res?.data;
      if (created?._id) {
        patch(line.key, { item: created._id, category: cat?.name || '' });
        setCatalog((prev) => (prev ? { ...prev, items: [...prev.items, created] } : prev));
        toast.success(`"${created.name}" saved to ${cat?.name || 'Catalog'}.`, 'Catalog Updated');
      }
    } catch (e) {
      toast.error(e?.message || 'Could not save item to catalog.');
    } finally {
      setSavingToCatalogKey('');
    }
  };

  const live = useMemo(
    () => computeTotals(lines.map((l) => ({ ...l, area: l.useArea ? l.area : 0 })), discountType, discountValue, additionalCharges),
    [lines, discountType, discountValue, additionalCharges]
  );
  const view = readOnly ? quote : { ...live, lines: live.lines };
  const needsApproval = settings.requireApproval && live.discountPct > Number(settings.approvalThresholdPct || 0);
  const approval = quote?.approval?.status;

  const payload = () => ({
    customerRef: customer?._id || quote?.customerRef,
    customerId: customer?.customerId || quote?.customerId,
    phone: quotePhone,
    siteLocation,
    salesperson,
    documentTitle,
    lines: lines.map((l) => ({
      item: l.item, room: l.room || '', category: l.category, name: l.name, size: l.size, unit: l.unit, area: l.useArea ? Number(l.area) || 0 : 0,
      wastagePct: Number(l.wastagePct) || 0, coveragePerUnit: Number(l.coveragePerUnit) || 0, qty: Number(l.qty) || 0,
      rate: Number(l.rate || 0), discountPct: Number(l.discountPct) || 0, taxPct: Number(l.taxPct) || 0,
    })),
    additionalCharges: additionalCharges
      .filter((c) => c.label.trim() && Number(c.amount) > 0)
      .map((c) => ({ label: c.label.trim(), amount: Number(c.amount) || 0 })),
    discountType, discountValue: Number(discountValue) || 0, validUntil, notes, terms,
  });

  const save = useCallback(async () => {
    setError(null);
    const res = quote?._id ? await api.updateQuotation(quote._id, payload()) : await api.createQuotation(payload());
    setQuote(res.data);
    onSaved && onSaved(res.data);
    return res.data;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quote, lines, additionalCharges, discountType, discountValue, validUntil, notes, terms, documentTitle, quotePhone, siteLocation, salesperson, customer]);

  const run = async (name, fn) => {
    setBusy(name); setError(null);
    try { await fn(); } catch (e) { setError(e); } finally { setBusy(''); }
  };

  const onSaveDraft = () => run('save', async () => {
    const q = await save();
    toast.success(q.approval?.status === 'pending' ? `${q.number} saved. The discount is waiting for the owner to approve it.` : `${q.number} saved as a draft.`, 'Quotation');
  });
  const onPdf = () => run('pdf', async () => {
    const q = readOnly ? quote : await save();
    const { downloadQuotationPdf } = await import('./quotationPdf');
    await downloadQuotationPdf(q, branding, settings);
    toast.success(`${q.number} was downloaded as a PDF.`, 'Quotation');
  });
  const onPrint = () => run('print', async () => {
    const q = readOnly ? quote : await save();
    const { printQuotationPdf } = await import('./quotationPdf');
    await printQuotationPdf(q, branding, settings);
  });
  const onWhatsApp = () => run('wa', async () => {
    let q = readOnly ? quote : await save();
    if (q.status === 'draft') {
      if (q.approval?.status === 'pending') throw Object.assign(new Error('The discount on this quotation is waiting for the owner to approve it. You can send it once it is approved.'), { status: 403 });
      if (q.approval?.status === 'rejected') throw Object.assign(new Error('The owner did not approve this discount. Reduce the discount and save again.'), { status: 403 });
      q = (await api.setQuotationStatus(q._id, 'sent')).data;
      setQuote(q); onSaved && onSaved(q);
    }
    const { downloadQuotationPdf } = await import('./quotationPdf');
    await downloadQuotationPdf(q, branding, settings);
    const text = quotationMessage(q, { appName: branding.appName, phone: branding.phone, sym });
    const win = window.open(whatsappLink(customerPhone, text), '_blank', 'noopener');
    if (!win) { toast.warning?.('The PDF was downloaded, but the browser blocked WhatsApp from opening. Allow pop-ups for this app and press WhatsApp again.', 'WhatsApp blocked'); return; }
    toast.info('The quotation PDF was downloaded. Attach it in the WhatsApp chat that opened.', 'WhatsApp');
  });
  const onStatus = (status) => run(status, async () => {
    const q = (await api.setQuotationStatus(quote._id, status)).data;
    setQuote(q); onSaved && onSaved(q);
    toast.success(`${q.number} marked ${status}.`, 'Quotation');
  });
  const onDecide = (decision) => run(decision, async () => {
    const q = (await api.decideQuotationApproval(quote._id, decision)).data;
    setQuote(q); onSaved && onSaved(q);
    toast.success(decision === 'approved' ? 'Discount approved.' : 'Discount rejected.', 'Quotation');
  });

  const onOpenESign = () => run('sign', async () => {
    let q = quote;
    if (!readOnly) {
      q = await save();
    }
    if (q.approval?.status === 'pending') throw Object.assign(new Error('The discount needs owner approval before this quotation can be signed.'), { status: 403 });
    if (q.approval?.status === 'rejected') throw Object.assign(new Error('The discount was rejected. Reduce the discount first.'), { status: 403 });
    setSignerName(q.customerName || customerName || '');
    setSignerPhone(q.phone || customerPhone || '');
    setSigImage('');
    setSignErr('');
    setShowSignModal(true);
  });

  const submitSignature = async () => {
    if (!signerName.trim()) { setSignErr('Enter the signer name.'); return; }
    if (!sigImage) { setSignErr('Please draw the signature above.'); return; }
    setSigning(true); setSignErr('');
    try {
      const res = await api.signQuotation(quote._id, {
        signatureImage: sigImage,
        signerName: signerName.trim(),
        signerPhone: signerPhone.trim(),
        signedVia: 'desktop',
      });
      setQuote(res.data);
      onSaved && onSaved(res.data);
      setShowSignModal(false);
      toast.success(`${res.data.number} digitally signed & accepted.`, 'E-Sign Complete');
    } catch (e) {
      setSignErr(e?.message || 'Could not save signature.');
    } finally {
      setSigning(false);
    }
  };

  const onCopySignLink = () => run('link', async () => {
    const q = readOnly ? quote : await save();
    const res = await api.getQuotationPrintLink(q._id);
    const relPath = res?.data?.path;
    if (!relPath) throw new Error('Could not generate quotation link.');
    const origin = window.location.origin && !window.location.origin.startsWith('file:')
      ? window.location.origin
      : (localStorage.getItem('vasantham_api_origin') || 'http://localhost:5000');
    const fullUrl = `${origin.replace(/\/$/, '')}${relPath}`;
    await copyText(fullUrl);
    toast.success('Customer view & e-sign link copied to clipboard.', 'Link Copied');
  });

  const onCreateRevision = () => run('revise', async () => {
    const res = await api.reviseQuotation(quote._id);
    toast.success(`Revision ${res.data.number} created.`, 'Revision Created');
    onSaved && onSaved(res.data, { openQuote: res.data });
  });

  const onSubmitConfirmOrder = async () => {
    const adv = Number(advanceInput || 0);
    if (!Number.isFinite(adv) || adv < 0 || adv > (quote?.total || 0)) {
      setOrderErr(`Enter an advance amount between 0 and ${inr(quote?.total || 0, sym)}.`);
      return;
    }
    setConfirmingOrder(true);
    setOrderErr('');
    try {
      const res = await api.confirmOrderFromQuotation(quote._id, {
        advancePaid: adv,
        paymentMode,
        notes: orderNotes.trim(),
      });
      setQuote(res.data);
      onSaved && onSaved(res.data);
      setShowOrderModal(false);
      toast.success(
        `${res.data.number} converted to Order Confirmed${res.customerUpdated ? ' and customer record updated' : ''}.`,
        'Order Confirmed'
      );
    } catch (e) {
      setOrderErr(e?.message || 'Could not confirm order.');
    } finally {
      setConfirmingOrder(false);
    }
  };

  const whyNot = lines.length === 0 ? 'Add at least one product to the quotation.' : lines.some((l) => !l.name.trim()) ? 'Every line needs a name.' : lines.some((l) => l.rate !== '' && Number(l.rate) < 0) ? 'Price must be 0 or more.' : lines.some((l) => !(lineQty({ ...l, area: l.useArea ? l.area : 0 }) > 0)) ? 'Every line needs a quantity or an area above 0.' : '';
  const canSave = lines.length > 0 && lines.every((l) => l.name.trim() && Number(l.rate || 0) >= 0 && lineQty({ ...l, area: l.useArea ? l.area : 0 }) > 0);
  const isSigned = Boolean(quote?.signature?.signedAt);
  const isOrderConfirmed = Boolean(quote?.orderConfirmation?.confirmedAt);
  const canESign = !isSigned && !isOrderConfirmed && quote?.status !== 'declined' && approval !== 'pending' && approval !== 'rejected' && (readOnly || canSave);
  const canConfirmOrder = readOnly && quote?.status === 'accepted' && !isOrderConfirmed;
  const revDelta = quote?.previousTotal !== null && quote?.previousTotal !== undefined
    ? Math.round((Number(quote?.total) || 0) - Number(quote.previousTotal))
    : null;

  return createPortal(
    <div className="qb-backdrop" onClick={requestClose} role="presentation">
      <div className="qb-modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <header className="qb-head">
          <div className="qb-head-main">
            <span className="qb-icon"><FileText size={20} /></span>
            <div>
              <h3>{quote ? quote.number : 'New quotation'}{quote && <span className={`qb-status qb-status-${quote.status}`}>{quote.status}</span>}</h3>
              <p>{customerName || 'Choose a customer'}{customerPhone ? ` · ${customerPhone}` : ''}{quote?.validUntil ? ` · valid until ${dmy(quote.validUntil)}` : ''}</p>
            </div>
          </div>
          <button type="button" className="qb-x" onClick={requestClose} aria-label="Close"><X size={18} /></button>
        </header>

        {loadError ? (
          <div className="qb-body"><QuoteError variant="block" error={loadError} action="load the product catalog" onRetry={loadCatalog} /></div>
        ) : !catalog ? (
          <div className="qb-body"><p className="qb-muted">Loading the catalog…</p></div>
        ) : (
          <div className="qb-body">
            <div className="qb-left">
              {!readOnly && (
                <section className="qb-card">
                  <div className="qb-picker-head">
                    <div className="qb-search"><Search size={15} /><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search items, size or code" /></div>
                    <button type="button" className="qb-ghost" onClick={addCustom}><Plus size={14} /> Custom item</button>
                  </div>
                  <div className="qb-cats">
                    <button type="button" className={`qb-cat ${activeCat === 'all' ? 'is-on' : ''}`} onClick={() => setActiveCat('all')}>All</button>
                    {categories.map((c) => (
                      <button type="button" key={c._id} className={`qb-cat ${activeCat === String(c._id) ? 'is-on' : ''}`} style={{ '--cat': c.color }} onClick={() => setActiveCat(String(c._id))}>
                        <i />{c.name}
                      </button>
                    ))}
                  </div>
                  <div className="qb-items">
                    {visibleItems.length === 0 ? (
                      <div className="qb-empty"><PackageOpen size={22} /><b>No items here yet</b><span>{catalog.items.length === 0 ? 'Add products in Settings → Catalog & Quotes, or use “Custom item”.' : 'Try another category or search.'}</span></div>
                    ) : visibleItems.map((it) => {
                      const cat = catById.get(String(it.category));
                      return (
                        <button type="button" key={it._id} className="qb-item" style={{ '--cat': cat?.color || '#2563EB' }} onClick={() => addItem(it)}>
                          <span className="qb-item-name">{it.name}</span>
                          <span className="qb-item-meta">{[cat?.name, it.size].filter(Boolean).join(' · ')}</span>
                          <b>{inr(it.price, sym)}<small>/{it.unit || cat?.unit || 'nos'}</small></b>
                          <Plus size={14} className="qb-item-add" />
                        </button>
                      );
                    })}
                  </div>
                </section>
              )}

              <section className="qb-card">
                <div className="qb-card-title" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                  <span>Items <span>{lines.length}</span></span>
                  {!readOnly && totalTileSqft > 0 && (
                    <button
                      type="button"
                      className="qb-ghost"
                      style={{ fontSize: 11.5, padding: '4px 10px' }}
                      onClick={addAdhesiveAndGrout}
                      title="Estimate adhesive bags (1/40 sq.ft) & grout packs (1/35 sq.ft) from tile area"
                    >
                      + Auto Adhesive &amp; Grout ({Math.round(totalTileSqft)} sq.ft)
                    </button>
                  )}
                </div>
                <datalist id="qb-room-presets">
                  <option value="Living Floor" />
                  <option value="Bedroom Floor" />
                  <option value="Kitchen Wall & Floor" />
                  <option value="Master Bath" />
                  <option value="Common Bath" />
                  <option value="Balcony / Sitout" />
                  <option value="Parking / Outdoor" />
                  <option value="Elevation" />
                  <option value="Installation Materials" />
                </datalist>
                {(readOnly ? quote.lines : lines).length === 0 ? (
                  <div className="qb-empty"><FileText size={22} /><b>No items yet</b><span>Pick products above to build the quotation.</span></div>
                ) : readOnly ? (
                  <div className="qb-ro">
                    {quote.lines.map((l, i) => (
                      <div key={i} className="qb-ro-row">
                        <div><b>{l.name}</b><span>{[l.room, l.category, l.size].filter(Boolean).join(' · ')}{l.area > 0 ? ` · ${l.area} area + ${l.wastagePct}% wastage` : ''}</span></div>
                        <span>{l.qty} {l.unit} × {inr(l.rate, sym)}{l.discountPct > 0 ? ` (−${l.discountPct}%)` : ''}</span>
                        <b>{inr(l.amount, sym)}</b>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="qb-lines">
                    {lines.map((l) => {
                      const resolved = lineQty({ ...l, area: l.useArea ? l.area : 0 });
                      const amount = resolved * (Number(l.rate) || 0) * (1 - (Number(l.discountPct) || 0) / 100);
                      return (
                        <div key={l.key} className="qb-line">
                          <div className="qb-line-top">
                            {l.item ? (
                              <div className="qb-line-name"><b>{l.name}</b><span>{[l.category, l.size].filter(Boolean).join(' · ')}</span></div>
                            ) : (
                              <div className="qb-line-custom">
                                <input value={l.name} onChange={(e) => patch(l.key, { name: e.target.value })} placeholder="Item name" />
                                <input value={l.size} onChange={(e) => patch(l.key, { size: e.target.value })} placeholder="Size" />
                                <input value={l.unit} onChange={(e) => patch(l.key, { unit: e.target.value })} placeholder="Unit" className="qb-w70" />
                              </div>
                            )}
                            <b className="qb-line-amt">{inr(amount, sym)}</b>
                            <button type="button" className="qb-del" onClick={() => remove(l.key)} aria-label="Remove item"><Trash2 size={15} /></button>
                          </div>
                          <div className="qb-line-fields">
                            {(l.areaBased || l.useArea) && (
                              <label className="qb-toggle"><input type="checkbox" checked={l.useArea} onChange={(e) => patch(l.key, { useArea: e.target.checked })} /><Ruler size={13} /> By area</label>
                            )}
                            {l.useArea ? (
                              <>
                                <label>Area<input type="number" min="0" value={l.area} onChange={(e) => patch(l.key, { area: e.target.value })} placeholder="sq.ft" /></label>
                                <label>Wastage %<input type="number" min="0" max="100" value={l.wastagePct} onChange={(e) => patch(l.key, { wastagePct: e.target.value })} /></label>
                                {l.item && <label>Covers / {l.unit}<input type="number" min="0" step="0.01" value={l.coveragePerUnit} onChange={(e) => patch(l.key, { coveragePerUnit: e.target.value })} /></label>}
                                <div className="qb-calc"><em>You need</em><b>{resolved || 0} {l.unit}</b></div>
                              </>
                            ) : (
                              <label>Qty<input type="number" min="0" value={l.qty} onChange={(e) => patch(l.key, { qty: e.target.value })} /></label>
                            )}
                            <label>Rate ({sym})<input type="number" min="0" value={l.rate} onChange={(e) => patch(l.key, { rate: e.target.value })} /></label>
                            <label>Disc %<input type="number" min="0" max="100" value={l.discountPct} onChange={(e) => patch(l.key, { discountPct: e.target.value })} /></label>
                            <label>{settings.taxLabel || 'Tax'} %<input type="number" min="0" max="100" value={l.taxPct} onChange={(e) => patch(l.key, { taxPct: e.target.value })} /></label>
                            <label>Room / Area<input list="qb-room-presets" value={l.room || ''} onChange={(e) => patch(l.key, { room: e.target.value })} placeholder="e.g. Living Floor" style={{ minWidth: 110 }} /></label>
                          </div>
                          {!l.item && isOwner && categories.length > 0 && (
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 8, paddingTop: 8, borderTop: '1px dashed #E2E8F0', flexWrap: 'wrap' }}>
                              <select
                                className="cs-select"
                                style={{ height: 30, fontSize: 12, padding: '0 8px' }}
                                value={saveCatByLine[l.key] || categories[0]?._id || ''}
                                onChange={(e) => setSaveCatByLine((p) => ({ ...p, [l.key]: e.target.value }))}
                              >
                                {categories.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
                              </select>
                              <button
                                type="button"
                                className="cs-secondary"
                                style={{ height: 30, fontSize: 12, padding: '0 10px' }}
                                disabled={!l.name.trim() || savingToCatalogKey === l.key}
                                onClick={() => saveLineToCatalog(l)}
                              >
                                <BookmarkPlus size={13} /> {savingToCatalogKey === l.key ? 'Saving…' : 'Save to catalog'}
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>

            <aside className="qb-right">
              <section className="qb-card qb-sum">
                <div className="qb-card-title">Summary</div>
                <div className="qb-row"><span>Subtotal</span><b>{inr(view.subtotal, sym)}</b></div>
                {view.lineDiscountTotal > 0 && <div className="qb-row"><span>Item discounts</span><b>−{inr(view.lineDiscountTotal, sym)}</b></div>}
                {!readOnly && (
                  <div className="qb-disc">
                    <span>Extra discount</span>
                    <div className="qb-seg">
                      <button type="button" className={discountType === 'percent' ? 'is-on' : ''} onClick={() => setDiscountType('percent')}>%</button>
                      <button type="button" className={discountType === 'amount' ? 'is-on' : ''} onClick={() => setDiscountType('amount')}>{sym}</button>
                    </div>
                    <input type="number" min="0" value={discountValue} onChange={(e) => setDiscountValue(e.target.value)} placeholder="0" />
                  </div>
                )}
                {view.overallDiscount > 0 && <div className="qb-row"><span>Extra discount</span><b>−{inr(view.overallDiscount, sym)}</b></div>}
                {view.taxTotal > 0 && <div className="qb-row"><span>{settings.taxLabel || 'Tax'}</span><b>{inr(view.taxTotal, sym)}</b></div>}
                {readOnly && (quote.additionalCharges || []).filter((c) => c?.label && Number(c.amount) > 0).map((c, idx) => (
                  <div key={idx} className="qb-row"><span>{c.label}</span><b>{inr(c.amount, sym)}</b></div>
                ))}
                {!readOnly && (
                  <div style={{ marginTop: 8, paddingTop: 8, borderTop: '1px dashed #E2E8F0', display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6, flexWrap: 'wrap' }}>
                      <span style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: '#64748B' }}>Additional Charges</span>
                      <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                        {['Delivery', 'Unloading', 'Grouting'].map((preset) => (
                          <button key={preset} type="button" onClick={() => addCharge(preset)} style={{ border: '1px solid #CBD5E1', background: '#F8FAFC', color: '#334155', borderRadius: 6, padding: '2px 7px', fontSize: 11, fontWeight: 700, cursor: 'pointer' }}>
                            + {preset}
                          </button>
                        ))}
                      </div>
                    </div>
                    {additionalCharges.map((ch) => (
                      <div key={ch.key} style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                        <input
                          value={ch.label}
                          maxLength={80}
                          placeholder="Charge label"
                          onChange={(e) => patchCharge(ch.key, { label: e.target.value })}
                          style={{ flex: 1, minWidth: 0, height: 32, padding: '0 8px', border: '1.5px solid #E2E8F0', borderRadius: 8, fontSize: 12.5 }}
                        />
                        <input
                          type="number"
                          min="0"
                          value={ch.amount}
                          placeholder={sym}
                          onChange={(e) => patchCharge(ch.key, { amount: e.target.value })}
                          style={{ width: 82, height: 32, padding: '0 8px', border: '1.5px solid #E2E8F0', borderRadius: 8, fontSize: 12.5, textAlign: 'right' }}
                        />
                        <button type="button" className="qb-del" onClick={() => removeCharge(ch.key)} aria-label="Remove charge" style={{ width: 26, height: 26 }}>
                          <Trash2 size={13} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
                <div className="qb-total"><span>Total</span><b>{inr(view.total, sym)}</b></div>
                {view.discountTotal > 0 && <p className="qb-save-note">Customer saves {inr(view.discountTotal, sym)} ({view.discountPct}%)</p>}
                {revDelta !== null && revDelta !== 0 && (
                  <p className="qb-save-note" style={{ color: revDelta > 0 ? '#B45309' : '#047857' }}>
                    {revDelta > 0 ? `+${inr(revDelta, sym)}` : `−${inr(Math.abs(revDelta), sym)}`} vs previous revision ({inr(quote.previousTotal, sym)})
                  </p>
                )}
                {isOrderConfirmed && (
                  <div style={{ marginTop: 10, padding: '9px 11px', borderRadius: 10, background: '#ECFDF5', border: '1px solid #A7F3D0', display: 'flex', flexDirection: 'column', gap: 3, fontSize: 12 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', color: '#047857', fontWeight: 700 }}>
                      <span>Advance Paid {quote.orderConfirmation.paymentMode ? `(${quote.orderConfirmation.paymentMode})` : ''}</span>
                      <span>{inr(quote.orderConfirmation.advancePaid, sym)}</span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', color: '#B45309', fontWeight: 700 }}>
                      <span>Balance Due</span>
                      <span>{inr(quote.orderConfirmation.balanceDue, sym)}</span>
                    </div>
                  </div>
                )}
              </section>

              {(needsApproval || (approval && approval !== 'not_required')) && (
                <section className={`qb-approval is-${approval === 'pending' || (!quote && needsApproval && !isOwner) ? 'pending' : approval || 'approved'}`}>
                  {approval === 'approved' ? <ShieldCheck size={18} /> : approval === 'rejected' ? <XCircle size={18} /> : <ShieldAlert size={18} />}
                  <div>
                    <b>
                      {approval === 'approved' ? 'Discount approved' : approval === 'rejected' ? 'Discount rejected' : isOwner ? 'Large discount' : 'Owner approval needed'}
                    </b>
                    <span>
                      {approval === 'approved' && `${quote.approval.decidedBy ? `By ${quote.approval.decidedBy}. ` : ''}You can send this quotation.`}
                      {approval === 'rejected' && 'Reduce the discount and save again.'}
                      {approval === 'pending' && (isOwner ? `${quote.approval.requestedBy || 'A salesperson'} asked for ${view.discountPct}% off (limit ${settings.approvalThresholdPct}%).` : 'You can send it after the owner approves it.')}
                      {!approval && needsApproval && (isOwner ? `This is above the ${settings.approvalThresholdPct}% limit. As the owner it is approved automatically.` : `Above the ${settings.approvalThresholdPct}% limit. Save it and the owner will be asked to approve.`)}
                      {approval === 'not_required' && needsApproval && `Above the ${settings.approvalThresholdPct}% limit. Save to ask for approval.`}
                    </span>
                    {isOwner && approval === 'pending' && (
                      <div className="qb-approve">
                        <button type="button" className="qb-ok" disabled={Boolean(busy)} onClick={() => onDecide('approved')}>Approve</button>
                        <button type="button" className="qb-no" disabled={Boolean(busy)} onClick={() => onDecide('rejected')}>Reject</button>
                      </div>
                    )}
                  </div>
                </section>
              )}

              <section className="qb-card">
                <div className="qb-card-title">Quote &amp; Client Details</div>
                <label className="qb-field">Document title (optional)
                  <input value={documentTitle} disabled={readOnly} onChange={(e) => setDocumentTitle(e.target.value)} placeholder={settings.template?.documentTitle || 'QUOTATION'} maxLength={40} />
                </label>
                <label className="qb-field">Customer phone
                  <input value={quotePhone} disabled={readOnly} onChange={(e) => setQuotePhone(e.target.value)} placeholder="10-digit phone" maxLength={30} />
                </label>
                <label className="qb-field">Site location
                  <input value={siteLocation} disabled={readOnly} onChange={(e) => setSiteLocation(e.target.value)} placeholder="Project / site address" maxLength={160} />
                </label>
                <label className="qb-field">Prepared by (Salesperson)
                  <input value={salesperson} disabled={readOnly} onChange={(e) => setSalesperson(e.target.value)} placeholder="Salesperson name" maxLength={80} />
                </label>
                <label className="qb-field">Valid until
                  <input type="date" value={validUntil} disabled={readOnly} onChange={(e) => setValidUntil(e.target.value)} />
                </label>
                <label className="qb-field">Notes for the customer
                  <textarea rows={2} value={notes} disabled={readOnly} onChange={(e) => setNotes(e.target.value)} placeholder="Delivery timing, site details…" />
                </label>
                <label className="qb-field">Terms &amp; conditions
                  <textarea rows={4} value={terms} disabled={readOnly} onChange={(e) => setTerms(e.target.value)} />
                </label>
              </section>

              {isSigned && (
                <section className="qb-approval is-approved">
                  <ShieldCheck size={18} />
                  <div style={{ flex: 1 }}>
                    <b>Digitally Signed &amp; Accepted</b>
                    <span>
                      Signed by {quote.signature.signerName || customerName}
                      {quote.signature.signedAt ? ` on ${new Date(quote.signature.signedAt).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}` : ''}
                      {quote.signature.signedVia ? ` (${quote.signature.signedVia.replace('_', ' ')})` : ''}
                    </span>
                    {quote.signature.customerImage && (
                      <div style={{ marginTop: 8, padding: 8, background: '#fff', borderRadius: 8, border: '1px solid #A7F3D0', display: 'inline-block' }}>
                        <img src={quote.signature.customerImage} alt="Customer signature" style={{ maxHeight: 54, maxWidth: 180, display: 'block', objectFit: 'contain' }} />
                      </div>
                    )}
                  </div>
                </section>
              )}
            </aside>
          </div>
        )}

        {error && <div className="qb-foot-error"><QuoteError error={error} action="complete that step" onDismiss={() => setError(null)} /></div>}

        {!readOnly && whyNot && catalog && <p className="cs-hint" style={{ padding: '8px 24px 0' }}>{whyNot}</p>}
        {!readOnly && !whyNot && !customerPhone && catalog && <p className="cs-hint" style={{ padding: '8px 24px 0' }}>This customer has no phone number, so WhatsApp is switched off. PDF and saving still work.</p>}
        <footer className="qb-foot">
          <div className="qb-foot-left">
            {readOnly && quote.status === 'sent' && (
              <>
                <button type="button" className="qb-btn qb-btn-ok" disabled={Boolean(busy)} onClick={() => onStatus('accepted')}><CheckCircle2 size={15} /> Accepted</button>
                <button type="button" className="qb-btn qb-btn-no" disabled={Boolean(busy)} onClick={() => onStatus('declined')}><XCircle size={15} /> Declined</button>
              </>
            )}
            {readOnly && !isOrderConfirmed && (
              <>
                <button type="button" className="qb-btn" disabled={Boolean(busy)} onClick={onCreateRevision} title="Create next revision (R1, R2...) linked to this quotation">
                  <GitBranch size={15} /> {busy === 'revise' ? 'Creating…' : 'Create Revision'}
                </button>
                <button type="button" className="qb-btn" onClick={() => onSaved && onSaved(null, { duplicate: quote })}><Copy size={15} /> Duplicate</button>
              </>
            )}
            {readOnly && isOrderConfirmed && (
              <button type="button" className="qb-btn" onClick={() => onSaved && onSaved(null, { duplicate: quote })}><Copy size={15} /> Duplicate</button>
            )}
            {canConfirmOrder && (
              <button
                type="button"
                className="qb-btn qb-btn-ok"
                disabled={Boolean(busy)}
                onClick={() => {
                  setAdvanceInput('');
                  setOrderNotes('');
                  setOrderErr('');
                  setShowOrderModal(true);
                }}
              >
                <IndianRupee size={15} /> Confirm Order
              </button>
            )}
          </div>
          <div className="qb-foot-right">
            <button type="button" className="qb-btn" onClick={onCopySignLink} disabled={Boolean(busy) || (!readOnly && !canSave)} title="Copy view & e-sign link for customer">
              <Link2 size={15} /> {busy === 'link' ? 'Copying…' : 'Sign Link'}
            </button>
            <button type="button" className="qb-btn" onClick={onPrint} disabled={Boolean(busy) || (!readOnly && !canSave)}><Printer size={15} /> {busy === 'print' ? 'Opening…' : 'Print'}</button>
            <button type="button" className="qb-btn" onClick={onPdf} disabled={Boolean(busy) || (!readOnly && !canSave)}><Download size={15} /> {busy === 'pdf' ? 'Preparing…' : 'PDF'}</button>
            <button type="button" className="qb-btn qb-btn-wa" onClick={onWhatsApp} disabled={Boolean(busy) || (!readOnly && !canSave) || !customerPhone}><MessageCircle size={15} /> {busy === 'wa' ? 'Opening…' : readOnly ? 'WhatsApp' : 'Send on WhatsApp'}</button>
            {canESign && (
              <button type="button" className="qb-btn qb-btn-ok" onClick={onOpenESign} disabled={Boolean(busy)}>
                <PenTool size={15} /> {busy === 'sign' ? 'Preparing…' : 'E-Sign & Accept'}
              </button>
            )}
            {!readOnly && (
              <button type="button" className="qb-btn qb-btn-primary" onClick={onSaveDraft} disabled={Boolean(busy) || !canSave}>
                {needsApproval && !isOwner ? <Clock size={15} /> : <Save size={15} />} {busy === 'save' ? 'Saving…' : needsApproval && !isOwner ? 'Save & ask approval' : 'Save draft'}
              </button>
            )}
          </div>
        </footer>
      </div>

      {showSignModal && (
        <div className="cs-modal-backdrop" style={{ zIndex: 100025 }} onClick={() => !signing && setShowSignModal(false)} role="presentation">
          <div className="cs-modal" style={{ maxWidth: 480 }} onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
            <header>
              <h3>Customer E-Sign &amp; Accept</h3>
              <button type="button" className="qb-x" onClick={() => !signing && setShowSignModal(false)} aria-label="Close"><X size={18} /></button>
            </header>
            <div className="cs-body">
              <div className="cs-note">
                Quotation <b>{quote?.number}</b> · Grand Total <b>{inr(quote?.total ?? view.total, sym)}</b>. Signing marks this quotation as accepted and embeds the signature on the PDF.
              </div>
              <div className="cs-form">
                <label className="cs-field">
                  Signer Name *
                  <input value={signerName} maxLength={80} onChange={(e) => setSignerName(e.target.value)} placeholder="Customer full name" />
                </label>
                <label className="cs-field">
                  Signer Phone
                  <input value={signerPhone} maxLength={30} onChange={(e) => setSignerPhone(e.target.value)} placeholder="Optional" />
                </label>
                <div className="cs-field wide">
                  Draw Customer Signature *
                  <SignaturePad value={sigImage} onChange={setSigImage} height={150} placeholder="Customer signs here with mouse, trackpad, or touch" />
                </div>
              </div>
              {signErr && <p className="cs-err" style={{ margin: 0 }}>{signErr}</p>}
            </div>
            <footer>
              <button type="button" className="cs-secondary" onClick={() => setShowSignModal(false)} disabled={signing}>Cancel</button>
              <button type="button" className="cs-primary" style={{ background: '#059669' }} onClick={submitSignature} disabled={signing}>
                <PenTool size={14} /> {signing ? 'Signing…' : 'Accept & Sign Quotation'}
              </button>
            </footer>
          </div>
        </div>
      )}
      {showOrderModal && (
        <div className="cs-modal-backdrop" style={{ zIndex: 100026 }} onClick={() => !confirmingOrder && setShowOrderModal(false)} role="presentation">
          <div className="cs-modal" style={{ maxWidth: 460 }} onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
            <header>
              <h3>Confirm Order &amp; Advance</h3>
              <button type="button" className="qb-x" onClick={() => !confirmingOrder && setShowOrderModal(false)} aria-label="Close"><X size={18} /></button>
            </header>
            <div className="cs-body">
              <div className="cs-note">
                Converts <b>{quote?.number}</b> into <b>Order Confirmed</b> for <b>{customerName}</b> ({inr(quote?.total || 0, sym)}) and updates the customer record &amp; referrer commission.
              </div>
              <div className="cs-form">
                <label className="cs-field">
                  Advance Paid ({sym})
                  <input type="number" min="0" max={quote?.total || 0} value={advanceInput} onChange={(e) => setAdvanceInput(e.target.value)} placeholder="0" />
                </label>
                <label className="cs-field">
                  Payment Mode
                  <select value={paymentMode} onChange={(e) => setPaymentMode(e.target.value)}>
                    <option value="UPI">UPI</option>
                    <option value="Bank Transfer">Bank Transfer</option>
                    <option value="Cash">Cash</option>
                    <option value="Card">Card</option>
                    <option value="Cheque">Cheque</option>
                  </select>
                </label>
                <label className="cs-field wide">
                  Payment / Dispatch Notes (optional)
                  <input value={orderNotes} maxLength={300} onChange={(e) => setOrderNotes(e.target.value)} placeholder="e.g. Phase 1 floor tiles delivery next Tuesday" />
                </label>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 12px', borderRadius: 10, background: '#F8FAFC', border: '1px solid #E2E8F0', fontSize: 13.5, fontWeight: 700 }}>
                <span>Balance Due After Advance</span>
                <span style={{ color: '#B45309' }}>{inr(Math.max(0, Math.round((quote?.total || 0) - (Number(advanceInput) || 0))), sym)}</span>
              </div>
              {orderErr && <p className="cs-err" style={{ margin: 0 }}>{orderErr}</p>}
            </div>
            <footer>
              <button type="button" className="cs-secondary" onClick={() => setShowOrderModal(false)} disabled={confirmingOrder}>Cancel</button>
              <button type="button" className="cs-primary" style={{ background: '#059669' }} onClick={onSubmitConfirmOrder} disabled={confirmingOrder}>
                <CheckCircle2 size={14} /> {confirmingOrder ? 'Confirming…' : 'Confirm Order'}
              </button>
            </footer>
          </div>
        </div>
      )}
      <ConfirmDialog
        isOpen={showDiscardConfirm}
        title="Discard Unsaved Changes?"
        message="You have unsaved items or edits on this quotation. Close without saving?"
        confirmLabel="Discard"
        tone="warning"
        onCancel={() => setShowDiscardConfirm(false)}
        onConfirm={() => {
          setShowDiscardConfirm(false);
          onClose();
        }}
      />
    </div>,
    document.body
  );
};
