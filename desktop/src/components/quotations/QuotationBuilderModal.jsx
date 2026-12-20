import { QuoteError } from './QuoteError';
import React, { useEffect, useMemo, useState, useCallback } from 'react';
import { createPortal } from 'react-dom';
import {
  X, FileText, Search, Plus, Trash2, Ruler, Download, Printer, MessageCircle, CheckCircle2, XCircle,
  ShieldAlert, ShieldCheck, Copy, PackageOpen, Save, Clock, PenTool, Link2,
} from 'lucide-react';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useBranding } from '../../context/BrandingContext';
import { useToast } from '../../context/ToastContext';
import { useEscapeKey } from '../../hooks/useEscapeKey';
import { SignaturePad } from '../common/SignaturePad';
import { copyText } from '../../utils/clipboard';
import { computeTotals, lineQty, inr, dmy, quotationMessage, whatsappLink } from './quoteMath';
import { downloadQuotationPdf, printQuotationPdf } from './quotationPdf';
import './quotations.css';

const asData = (c) => (c?.data instanceof Map ? Object.fromEntries(c.data) : (c?.data || {}));
let keySeed = 0;
const newKey = () => { keySeed += 1; return `ln${Date.now()}${keySeed}`; };

const fromQuoteLine = (l, categories) => {
  const cat = categories.find((c) => c.name === l.category);
  return {
    key: newKey(), item: l.item, category: l.category || '', areaBased: Boolean(cat?.areaBased) || l.area > 0,
    useArea: l.area > 0, name: l.name, size: l.size || '', unit: l.unit || 'nos', area: l.area || '', wastagePct: l.wastagePct ?? 0,
    coveragePerUnit: l.coveragePerUnit || 0, qty: l.qty, rate: l.rate, discountPct: l.discountPct || 0, taxPct: l.taxPct || 0,
  };
};

export const QuotationBuilderModal = ({ customer, quote: initialQuote, seed, onClose, onSaved }) => {
  useEscapeKey(true, onClose);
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
  const customerPhone = quotePhone || quote?.phone || cData.phone || seed?.phone || '';

  useEscapeKey(showSignModal, () => !signing && setShowSignModal(false));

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
        key: newKey(), item: it._id, category: cat?.name || '', areaBased, useArea: areaBased,
        name: it.name, size: it.size || '', unit: it.unit || cat?.unit || 'nos', area: '', wastagePct: cat?.defaultWastagePct ?? settings.defaultWastagePct ?? 0,
        coveragePerUnit: it.coveragePerUnit || 0, qty: 1, rate: it.price,
        discountPct: 0, taxPct: it.taxPct ?? settings.defaultTaxPct ?? 0,
      }];
    });
  };
  const addCustom = () => setLines((p) => [...p, { key: newKey(), category: '', areaBased: true, useArea: false, name: '', size: '', unit: 'nos', area: '', wastagePct: settings.defaultWastagePct ?? 10, coveragePerUnit: 0, qty: 1, rate: '', discountPct: 0, taxPct: settings.defaultTaxPct ?? 0 }]);
  const patch = (key, p) => setLines((prev) => prev.map((l) => (l.key === key ? { ...l, ...p } : l)));
  const remove = (key) => setLines((prev) => prev.filter((l) => l.key !== key));

  const live = useMemo(() => computeTotals(lines.map((l) => ({ ...l, area: l.useArea ? l.area : 0 })), discountType, discountValue), [lines, discountType, discountValue]);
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
      item: l.item, category: l.category, name: l.name, size: l.size, unit: l.unit, area: l.useArea ? Number(l.area) || 0 : 0,
      wastagePct: Number(l.wastagePct) || 0, coveragePerUnit: Number(l.coveragePerUnit) || 0, qty: Number(l.qty) || 0,
      rate: Number(l.rate || 0), discountPct: Number(l.discountPct) || 0, taxPct: Number(l.taxPct) || 0,
    })),
    discountType, discountValue: Number(discountValue) || 0, validUntil, notes, terms,
  });

  const save = useCallback(async () => {
    setError(null);
    const res = quote?._id ? await api.updateQuotation(quote._id, payload()) : await api.createQuotation(payload());
    setQuote(res.data);
    onSaved && onSaved(res.data);
    return res.data;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quote, lines, discountType, discountValue, validUntil, notes, terms, documentTitle, quotePhone, siteLocation, salesperson, customer]);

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
    await downloadQuotationPdf(q, branding, settings);
    toast.success(`${q.number} was downloaded as a PDF.`, 'Quotation');
  });
  const onPrint = () => run('print', async () => {
    const q = readOnly ? quote : await save();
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

  const whyNot = lines.length === 0 ? 'Add at least one product to the quotation.' : lines.some((l) => !l.name.trim()) ? 'Every line needs a name.' : lines.some((l) => l.rate !== '' && Number(l.rate) < 0) ? 'Price must be 0 or more.' : lines.some((l) => !(lineQty({ ...l, area: l.useArea ? l.area : 0 }) > 0)) ? 'Every line needs a quantity or an area above 0.' : '';
  const canSave = lines.length > 0 && lines.every((l) => l.name.trim() && Number(l.rate || 0) >= 0 && lineQty({ ...l, area: l.useArea ? l.area : 0 }) > 0);
  const isSigned = Boolean(quote?.signature?.signedAt);
  const canESign = !isSigned && quote?.status !== 'declined' && approval !== 'pending' && approval !== 'rejected' && (readOnly || canSave);

  return createPortal(
    <div className="qb-backdrop" onClick={onClose} role="presentation">
      <div className="qb-modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <header className="qb-head">
          <div className="qb-head-main">
            <span className="qb-icon"><FileText size={20} /></span>
            <div>
              <h3>{quote ? quote.number : 'New quotation'}{quote && <span className={`qb-status qb-status-${quote.status}`}>{quote.status}</span>}</h3>
              <p>{customerName || 'Choose a customer'}{customerPhone ? ` · ${customerPhone}` : ''}{quote?.validUntil ? ` · valid until ${dmy(quote.validUntil)}` : ''}</p>
            </div>
          </div>
          <button type="button" className="qb-x" onClick={onClose} aria-label="Close"><X size={18} /></button>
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
                <div className="qb-card-title">Items <span>{lines.length}</span></div>
                {(readOnly ? quote.lines : lines).length === 0 ? (
                  <div className="qb-empty"><FileText size={22} /><b>No items yet</b><span>Pick products above to build the quotation.</span></div>
                ) : readOnly ? (
                  <div className="qb-ro">
                    {quote.lines.map((l, i) => (
                      <div key={i} className="qb-ro-row">
                        <div><b>{l.name}</b><span>{[l.category, l.size].filter(Boolean).join(' · ')}{l.area > 0 ? ` · ${l.area} area + ${l.wastagePct}% wastage` : ''}</span></div>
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
                          </div>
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
                <div className="qb-total"><span>Total</span><b>{inr(view.total, sym)}</b></div>
                {view.discountTotal > 0 && <p className="qb-save-note">Customer saves {inr(view.discountTotal, sym)} ({view.discountPct}%)</p>}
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
            {readOnly && (
              <button type="button" className="qb-btn" onClick={() => onSaved && onSaved(null, { duplicate: quote })}><Copy size={15} /> Duplicate</button>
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
    </div>,
    document.body
  );
};
