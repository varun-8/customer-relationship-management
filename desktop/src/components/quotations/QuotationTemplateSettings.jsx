import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  LayoutTemplate,
  Palette,
  FileText,
  Table2,
  Landmark,
  RotateCcw,
  Save,
  Download,
  Printer,
  Check,
  Sparkles,
  FileJson,
} from 'lucide-react';
import { api } from '../../services/api';
import { useBranding } from '../../context/BrandingContext';
import { useToast } from '../../context/ToastContext';
import { QuoteError } from './QuoteError';
import { DEFAULT_TEMPLATE, amountInWords, dmy, inr, mergeTemplate } from './quoteMath';
import { QuotationImportModal } from './QuotationImportModal';
import './quotations.css';

const TITLE_PRESETS = ['QUOTATION', 'ESTIMATE', 'PROFORMA INVOICE', 'PRICE QUOTE'];

const LAYOUT_OPTIONS = [
  {
    id: 'classic',
    name: 'Classic Proforma',
    desc: 'Accent top bar, crisp logo header & structured two-column details.',
  },
  {
    id: 'modern',
    name: 'Modern Banner',
    desc: 'Full-width tinted header band with bold white typography.',
  },
  {
    id: 'minimal',
    name: 'Minimal Architectural',
    desc: 'Clean monochrome table & sharp divider rule with subtle accent.',
  },
];

const EDITOR_SECTIONS = [
  { id: 'layout', label: 'Layout & Style', icon: Palette },
  { id: 'header', label: 'Header & Info', icon: FileText },
  { id: 'table', label: 'Items & Totals', icon: Table2 },
  { id: 'footer', label: 'Payment & Sign', icon: Landmark },
];

const buildSampleQuote = (settings, withTax, withRooms = true) => {
  const prefix = settings?.prefix || 'QT-';
  const today = new Date();
  const valid = new Date(today);
  valid.setDate(valid.getDate() + (Number(settings?.validityDays) || 15));
  const iso = (d) => d.toISOString().slice(0, 10);

  const lines = [
    {
      room: withRooms ? 'Living Room Floor' : '',
      category: 'Tiles',
      name: 'Statuario Carrara Vitrified Floor Tile',
      size: '1200x600 mm',
      unit: 'box',
      area: 480,
      wastagePct: 10,
      coveragePerUnit: 15.5,
      qty: 35,
      rate: 1680,
      discountPct: withTax ? 5 : 0,
      taxPct: withTax ? 18 : 0,
      amount: withTax ? 55860 : 58800,
    },
    {
      room: withRooms ? 'Master Bathroom' : '',
      category: 'Sanitary Ware',
      name: 'Wall-Hung Rimless WC with Soft-Close Seat',
      size: 'White Gloss',
      unit: 'nos',
      area: 0,
      wastagePct: 0,
      coveragePerUnit: 0,
      qty: 3,
      rate: 14500,
      discountPct: 0,
      taxPct: withTax ? 18 : 0,
      amount: 43500,
    },
    {
      room: withRooms ? 'Living Room Floor' : '',
      category: 'Adhesives',
      name: 'Polymer Modified Tile Adhesive (20 kg)',
      size: '20 kg bag',
      unit: 'bag',
      area: 0,
      wastagePct: 0,
      coveragePerUnit: 0,
      qty: 18,
      rate: 460,
      discountPct: 0,
      taxPct: withTax ? 18 : 0,
      amount: 8280,
    },
  ];

  const subtotal = 58800 + 43500 + 8280;
  const lineDiscountTotal = withTax ? 2940 : 0;
  const overallDiscount = withTax ? 2500 : 0;
  const discountTotal = lineDiscountTotal + overallDiscount;
  const netAfterDisc = subtotal - discountTotal;
  const taxTotal = withTax ? Math.round(netAfterDisc * 0.18) : 0;
  const total = Math.round(netAfterDisc + taxTotal);

  return {
    number: `${prefix}00128`,
    customerId: 'VST-1042',
    customerName: 'Sivaraman Builders',
    phone: '+91 98401 77889',
    siteLocation: 'Plot 18, Anna Nagar East, Madurai',
    salesperson: 'Karthik Raja',
    status: 'sent',
    createdAt: today.toISOString(),
    validUntil: iso(valid),
    lines,
    subtotal,
    lineDiscountTotal,
    overallDiscount,
    discountTotal,
    discountPct: subtotal > 0 ? Math.round((discountTotal / subtotal) * 1000) / 10 : 0,
    taxTotal,
    total,
    notes: 'Delivery scheduled in 2 phases. Unloading by customer team at site.',
    terms: settings?.terms || '',
  };
};

const Toggle = ({ label, hint, checked, onChange }) => (
  <label className={`qt-toggle ${checked ? 'is-on' : ''}`}>
    <span className="qt-toggle-copy">
      <b>{label}</b>
      {hint && <small>{hint}</small>}
    </span>
    <span className="qt-switch">
      <input type="checkbox" checked={Boolean(checked)} onChange={(e) => onChange(e.target.checked)} />
      <span className="qt-knob" />
    </span>
  </label>
);

export const QuotationTemplateSettings = () => {
  const toast = useToast();
  const { branding } = useBranding();

  const [settings, setSettings] = useState(null);
  const [tpl, setTpl] = useState(DEFAULT_TEMPLATE);
  const [terms, setTerms] = useState('');
  const [footerNote, setFooterNote] = useState('');
  const [section, setSection] = useState('layout');
  const [sampleWithTax, setSampleWithTax] = useState(true);
  const [sampleWithRooms, setSampleWithRooms] = useState(true);
  const [previewZoom, setPreviewZoom] = useState(100);
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);
  const [pdfBusy, setPdfBusy] = useState('');
  const [showImportModal, setShowImportModal] = useState(false);
  const [savedFlag, setSavedFlag] = useState(false);
  const savedTimerRef = useRef(null);

  useEffect(() => () => {
    if (savedTimerRef.current) clearTimeout(savedTimerRef.current);
  }, []);

  const load = useCallback(async () => {
    setErr(null);
    try {
      const res = await api.getQuotationSettings();
      const s = res.data || {};
      setSettings(s);
      setTpl(mergeTemplate(s));
      setTerms(s.terms || '');
      setFooterNote(s.footerNote || '');
    } catch (e) {
      setErr(e);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const setField = (key, val) => setTpl((prev) => ({ ...prev, [key]: val }));

  const resetDefaults = () => {
    setTpl({ ...DEFAULT_TEMPLATE });
    toast.info('Template options reset to default. Save to apply everywhere.', 'Quotation Template');
  };

  const handleSave = async () => {
    setBusy(true);
    setErr(null);
    try {
      const res = await api.updateQuotationSettings({
        template: tpl,
        terms,
        footerNote,
      });
      const nextSettings = res.data || {};
      setSettings(nextSettings);
      setTpl(mergeTemplate(nextSettings));
      setTerms(nextSettings.terms || '');
      setFooterNote(nextSettings.footerNote || '');
      setSavedFlag(true);
      if (savedTimerRef.current) clearTimeout(savedTimerRef.current);
      savedTimerRef.current = setTimeout(() => setSavedFlag(false), 3000);
      toast.success('Quotation template saved. Desktop PDFs and mobile print links use it immediately.', 'Quotation Template');
    } catch (e) {
      setErr(e);
    } finally {
      setBusy(false);
    }
  };

  const mergedPreviewSettings = useMemo(() => ({
    ...(settings || {}),
    terms,
    footerNote,
    template: tpl,
  }), [settings, terms, footerNote, tpl]);

  const sampleQuote = useMemo(
    () => buildSampleQuote(mergedPreviewSettings, sampleWithTax, sampleWithRooms),
    [mergedPreviewSettings, sampleWithTax, sampleWithRooms]
  );

  const previewRoomGroups = useMemo(() => {
    const hasRooms = sampleQuote.lines.some((l) => String(l.room || '').trim());
    if (!hasRooms) return null;
    const map = new Map();
    sampleQuote.lines.forEach((l) => {
      const key = String(l.room || '').trim() || 'General Items';
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(l);
    });
    return Array.from(map.entries()).map(([room, items]) => ({
      room,
      items,
      subtotal: items.reduce((s, x) => s + Number(x.amount || 0), 0),
    }));
  }, [sampleQuote]);

  const handleSamplePdf = async (mode) => {
    setPdfBusy(mode);
    try {
      const { downloadQuotationPdf, printQuotationPdf } = await import('./quotationPdf');
      if (mode === 'print') {
        await printQuotationPdf(sampleQuote, branding || {}, mergedPreviewSettings);
      } else {
        await downloadQuotationPdf(sampleQuote, branding || {}, mergedPreviewSettings);
        toast.success('Sample quotation PDF downloaded.', 'Preview');
      }
    } catch (e) {
      toast.error(e.message || 'Could not generate sample PDF');
    } finally {
      setPdfBusy('');
    }
  };

  if (!settings) {
    return err ? (
      <QuoteError variant="block" error={err} action="load the quotation template" onRetry={load} />
    ) : (
      <div className="cs-shell">
        <div className="tab-skeleton-pulse" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ height: 48, borderRadius: 12, background: '#e2e8f0' }} />
          <div style={{ height: 320, borderRadius: 14, background: '#f1f5f9' }} />
        </div>
      </div>
    );
  }

  const activeColor = '#111111';
  const sym = settings.currencySymbol || '₹';
  const showTaxCol = tpl.showTaxCol === 'always' || (tpl.showTaxCol !== 'never' && (sampleQuote.taxTotal > 0));
  const paymentEntries = tpl.showPaymentDetails
    ? [
        tpl.bankName && ['Bank', tpl.bankName],
        tpl.accountName && ['Account', tpl.accountName],
        tpl.accountNumber && ['A/C No.', tpl.accountNumber],
        tpl.ifscCode && ['IFSC', tpl.ifscCode],
        tpl.upiId && ['UPI ID', tpl.upiId],
      ].filter(Boolean)
    : [];

  return (
    <div className="qt-root">
      {/* Header card */}
      <div className="qt-top">
        <div className="qt-top-title">
          <div className="qt-top-icon"><LayoutTemplate size={19} /></div>
          <div>
            <h2>Quotation Template Customizer</h2>
            <p>
              Design how quotations appear in downloaded PDFs, printed copies, and mobile share links. Defaults include all essential showroom &amp; tax details.
            </p>
          </div>
        </div>
        <div className="qt-top-actions">
          {savedFlag && (
            <span className="qt-saved-badge">
              <Check size={14} /> Saved
            </span>
          )}
          <button type="button" className="cs-secondary" onClick={resetDefaults} disabled={busy}>
            <RotateCcw size={14} /> Reset Default
          </button>
            <button type="button" className="cs-secondary" onClick={() => setShowImportModal(true)}>
              <FileJson size={15} /> Endpoints, Prompt &amp; Import
            </button>
            <button type="button" className="cs-primary" onClick={handleSave} disabled={busy}>
              <Save size={15} /> {busy ? 'Saving…' : 'Save Template'}
            </button>
        </div>
      </div>

      {err && <QuoteError error={err} action="save the quotation template" onDismiss={() => setErr(null)} />}

      <div className="qt-grid">
        {/* Left: Controls */}
        <div className="qt-controls">
          <div className="qt-sec-tabs" role="tablist" aria-label="Template Sections">
            {EDITOR_SECTIONS.map((s) => {
              const Icon = s.icon;
              return (
                <button
                  key={s.id}
                  type="button"
                  role="tab"
                  aria-selected={section === s.id}
                  className={section === s.id ? 'is-on' : ''}
                  onClick={() => setSection(s.id)}
                >
                  <Icon size={14} />
                  <span>{s.label}</span>
                </button>
              );
            })}
          </div>

          {section === 'layout' && (
            <div className="qt-card">
              <div className="qt-group">
                <label className="qt-label">Template Layout</label>
                <div className="qt-layouts">
                  {LAYOUT_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      className={`qt-layout-opt ${tpl.layout === opt.id ? 'is-on' : ''}`}
                      onClick={() => setField('layout', opt.id)}
                    >
                      <span className={`qt-mini qt-mini-${opt.id}`} style={{ '--ac': activeColor }}>
                        <i />
                      </span>
                      <b>{opt.name}</b>
                      <small>{opt.desc}</small>
                    </button>
                  ))}
                </div>
              </div>

              <div className="qt-group">
                <label className="qt-label">Color Theme</label>
                <div style={{ padding: '10px 12px', borderRadius: 10, border: '1px solid #E2E8F0', background: '#F8FAFC', fontSize: 12.5, color: '#334155', lineHeight: 1.45 }}>
                  <b>Black &amp; White (Print-Ready Executive Mode)</b> — Quotations render in crisp monochrome with your company logo on PDFs and printable pages.
                </div>
              </div>

              <div className="qt-two-col">
                <label className="cs-field">
                  Paper Size
                  <select value={tpl.paperSize} onChange={(e) => setField('paperSize', e.target.value)}>
                    <option value="a4">A4 (210 × 297 mm)</option>
                    <option value="letter">US Letter (8.5 × 11 in)</option>
                  </select>
                </label>
                <div className="cs-field">
                  Document Status Pill
                  <Toggle
                    label="Show status badge"
                    hint="Displays Draft / Sent / Accepted"
                    checked={tpl.showWatermarkStatus}
                    onChange={(v) => setField('showWatermarkStatus', v)}
                  />
                </div>
              </div>

              <Toggle
                label="Compact item rows"
                hint="Reduces vertical padding in tables so longer quotations fit on fewer pages"
                checked={tpl.compactRows}
                onChange={(v) => setField('compactRows', v)}
              />
            </div>
          )}

          {section === 'header' && (
            <div className="qt-card">
              <div className="qt-group">
                <label className="qt-label">Document Title</label>
                <div className="qt-chips-row">
                  {TITLE_PRESETS.map((t) => (
                    <button
                      key={t}
                      type="button"
                      className={`qt-chip-btn ${tpl.documentTitle === t ? 'is-on' : ''}`}
                      onClick={() => setField('documentTitle', t)}
                    >
                      {t}
                    </button>
                  ))}
                </div>
                <div className="qt-two-col" style={{ marginTop: 10 }}>
                  <label className="cs-field">
                    Custom Title
                    <input
                      value={tpl.documentTitle}
                      maxLength={40}
                      onChange={(e) => setField('documentTitle', e.target.value)}
                      placeholder="QUOTATION"
                    />
                  </label>
                  <label className="cs-field">
                    Subtitle (optional)
                    <input
                      value={tpl.documentSubtitle}
                      maxLength={80}
                      onChange={(e) => setField('documentSubtitle', e.target.value)}
                      placeholder="e.g. Material Supply Estimate"
                    />
                  </label>
                </div>
              </div>

              <div className="qt-two-col">
                <label className="cs-field">
                  Showroom Email (optional)
                  <input
                    value={tpl.headerEmail}
                    maxLength={100}
                    onChange={(e) => setField('headerEmail', e.target.value)}
                    placeholder="sales@yourshowroom.com"
                  />
                </label>
                <label className="cs-field">
                  Website (optional)
                  <input
                    value={tpl.headerWebsite}
                    maxLength={120}
                    onChange={(e) => setField('headerWebsite', e.target.value)}
                    placeholder="www.yourshowroom.com"
                  />
                </label>
              </div>

              <div className="qt-group">
                <label className="qt-label">Header &amp; Customer Details Shown</label>
                <div className="qt-toggle-grid">
                  <Toggle label="Showroom Logo" checked={tpl.showLogo} onChange={(v) => setField('showLogo', v)} />
                  <Toggle label="Showroom Tagline" checked={tpl.showTagline} onChange={(v) => setField('showTagline', v)} />
                  <Toggle label="Showroom Address" checked={tpl.showAddress} onChange={(v) => setField('showAddress', v)} />
                  <Toggle label="Showroom Phone" checked={tpl.showPhone} onChange={(v) => setField('showPhone', v)} />
                  <Toggle label="Showroom GSTIN / Tax ID" checked={tpl.showGstin} onChange={(v) => setField('showGstin', v)} />
                  <Toggle label="Customer ID" checked={tpl.showCustomerId} onChange={(v) => setField('showCustomerId', v)} />
                  <Toggle label="Customer Phone" checked={tpl.showPreparedForPhone} onChange={(v) => setField('showPreparedForPhone', v)} />
                  <Toggle label="Site Location" checked={tpl.showSiteLocation} onChange={(v) => setField('showSiteLocation', v)} />
                  <Toggle label="Prepared By (Salesperson)" checked={tpl.showSalesperson} onChange={(v) => setField('showSalesperson', v)} />
                  <Toggle label="Valid Until Date" checked={tpl.showValidUntil} onChange={(v) => setField('showValidUntil', v)} />
                </div>
              </div>
            </div>
          )}

          {section === 'table' && (
            <div className="qt-card">
              <div className="qt-group">
                <label className="qt-label">Line Item Details &amp; Columns</label>
                <div className="qt-toggle-grid">
                  <Toggle label="Product Category" hint="e.g. Tiles, Sanitary Ware" checked={tpl.showItemCategory} onChange={(v) => setField('showItemCategory', v)} />
                  <Toggle label="Size / Specification" hint="e.g. 1200x600 mm" checked={tpl.showItemSize} onChange={(v) => setField('showItemSize', v)} />
                  <Toggle label="Area &amp; Wastage %" hint="Shows sq.ft + wastage calculation" checked={tpl.showAreaDetails} onChange={(v) => setField('showAreaDetails', v)} />
                  <Toggle label="Coverage per Unit" hint="Shows sq.ft / box when set" checked={tpl.showCoverageInfo} onChange={(v) => setField('showCoverageInfo', v)} />
                  <Toggle label="Discount Column" hint="Shows per-item Disc. %" checked={tpl.showDiscountCol} onChange={(v) => setField('showDiscountCol', v)} />
                </div>
              </div>

              <div className="qt-group">
                <label className="qt-label">Tax Column ({settings.taxLabel || 'GST'})</label>
                <div className="qt-seg">
                  {[
                    { id: 'auto', label: 'Auto (when tax > 0)' },
                    { id: 'always', label: 'Always show' },
                    { id: 'never', label: 'Hide column' },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      className={tpl.showTaxCol === opt.id ? 'is-on' : ''}
                      onClick={() => setField('showTaxCol', opt.id)}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="qt-group">
                <label className="qt-label">Summary Enhancements</label>
                <div className="qt-toggle-grid">
                  <Toggle
                    label="Total Amount in Words"
                    hint="e.g. Rupees One Lakh Twenty Three Thousand Only"
                    checked={tpl.showAmountInWords}
                    onChange={(v) => setField('showAmountInWords', v)}
                  />
                  <Toggle
                    label="Customer Savings Callout"
                    hint="Highlights total rupees & % saved on discounts"
                    checked={tpl.showSavingsBadge}
                    onChange={(v) => setField('showSavingsBadge', v)}
                  />
                </div>
              </div>
            </div>
          )}

          {section === 'footer' && (
            <div className="qt-card">
              <div className="qt-group">
                <Toggle
                  label="Show Payment / Bank &amp; UPI Details"
                  hint="Helps customers pay booking advances quickly"
                  checked={tpl.showPaymentDetails}
                  onChange={(v) => setField('showPaymentDetails', v)}
                />
                {tpl.showPaymentDetails && (
                  <div className="qt-two-col" style={{ marginTop: 10 }}>
                    <label className="cs-field">Bank Name<input value={tpl.bankName} maxLength={80} onChange={(e) => setField('bankName', e.target.value)} placeholder="e.g. HDFC Bank" /></label>
                    <label className="cs-field">Account Name<input value={tpl.accountName} maxLength={80} onChange={(e) => setField('accountName', e.target.value)} placeholder="Vasantham Tiles" /></label>
                    <label className="cs-field">Account Number<input value={tpl.accountNumber} maxLength={40} onChange={(e) => setField('accountNumber', e.target.value)} placeholder="50200012345678" /></label>
                    <label className="cs-field">IFSC Code<input value={tpl.ifscCode} maxLength={25} onChange={(e) => setField('ifscCode', e.target.value)} placeholder="HDFC0001234" /></label>
                    <label className="cs-field wide">UPI ID<input value={tpl.upiId} maxLength={80} onChange={(e) => setField('upiId', e.target.value)} placeholder="vasanthamtiles@hdfcbank" /></label>
                  </div>
                )}
              </div>

              <div className="qt-group">
                <label className="qt-label">Notes &amp; Terms</label>
                <div className="qt-toggle-grid" style={{ marginBottom: 10 }}>
                  <Toggle label="Show Customer Notes" checked={tpl.showNotes} onChange={(v) => setField('showNotes', v)} />
                  <Toggle label="Show Terms &amp; Conditions" checked={tpl.showTerms} onChange={(v) => setField('showTerms', v)} />
                </div>
                <div className="qt-two-col">
                  <label className="cs-field">
                    Terms Section Heading
                    <input value={tpl.termsHeading} maxLength={60} onChange={(e) => setField('termsHeading', e.target.value)} />
                  </label>
                  <label className="cs-field">
                    Footer Note
                    <input value={footerNote} maxLength={300} onChange={(e) => setFooterNote(e.target.value)} placeholder="Thank you for choosing us." />
                  </label>
                </div>
                <label className="cs-field" style={{ marginTop: 10 }}>
                  Default Terms &amp; Conditions
                  <textarea rows={4} value={terms} maxLength={2000} onChange={(e) => setTerms(e.target.value)} />
                </label>
              </div>

              <div className="qt-group">
                <label className="qt-label">Signature Blocks</label>
                <div className="qt-toggle-grid" style={{ marginBottom: 10 }}>
                  <Toggle label="Customer Acceptance Signature" checked={tpl.showCustomerSignature} onChange={(v) => setField('showCustomerSignature', v)} />
                  <Toggle label="Authorized Signatory Block" checked={tpl.showSignatory} onChange={(v) => setField('showSignatory', v)} />
                </div>
                <div className="qt-two-col">
                  {tpl.showCustomerSignature && (
                    <label className="cs-field">
                      Customer Signature Label
                      <input value={tpl.customerSignatureLabel} maxLength={60} onChange={(e) => setField('customerSignatureLabel', e.target.value)} />
                    </label>
                  )}
                  {tpl.showSignatory && (
                    <>
                      <label className="cs-field">
                        Signatory Heading (optional)
                        <input value={tpl.signatoryName} maxLength={80} onChange={(e) => setField('signatoryName', e.target.value)} placeholder={`For ${branding?.appName || 'Showroom'}`} />
                      </label>
                      <label className="cs-field">
                        Signatory Role Label
                        <input value={tpl.signatoryLabel} maxLength={60} onChange={(e) => setField('signatoryLabel', e.target.value)} />
                      </label>
                    </>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Right: Sticky Live Preview */}
        <div className="qt-preview-col">
          <div className="qt-preview-bar">
            <span className="qt-preview-tag">
              <Sparkles size={13} /> Live Preview
            </span>
            <div className="qt-preview-tools">
              <button
                type="button"
                className={`qt-mini-btn ${sampleWithRooms ? 'is-on' : ''}`}
                onClick={() => setSampleWithRooms((v) => !v)}
                aria-pressed={sampleWithRooms}
                title="Toggle room-wise headers and subtotals in the sample preview"
              >
                {sampleWithRooms ? 'Rooms: On' : 'Rooms: Off'}
              </button>
              <button
                type="button"
                className={`qt-mini-btn ${sampleWithTax ? 'is-on' : ''}`}
                onClick={() => setSampleWithTax((v) => !v)}
                aria-pressed={sampleWithTax}
                title="Switch sample quote between Tax + Discount and Simple Estimate"
              >
                {sampleWithTax ? 'With Tax & Disc.' : 'Simple'}
              </button>
              <div className="qt-zoom-group" role="group" aria-label="Preview zoom">
                {[80, 100, 120].map((z) => (
                  <button
                    key={z}
                    type="button"
                    className={`qt-mini-btn ${previewZoom === z ? 'is-on' : ''}`}
                    onClick={() => setPreviewZoom(z)}
                    aria-pressed={previewZoom === z}
                    aria-label={`Zoom preview to ${z}%`}
                  >
                    {z}%
                  </button>
                ))}
              </div>
              <button type="button" className="qt-mini-btn" onClick={() => handleSamplePdf('print')} disabled={Boolean(pdfBusy)} aria-label="Print sample quotation PDF">
                <Printer size={13} /> {pdfBusy === 'print' ? 'Opening…' : 'Print'}
              </button>
              <button type="button" className="qt-mini-btn" onClick={() => handleSamplePdf('download')} disabled={Boolean(pdfBusy)} aria-label="Download sample quotation PDF">
                <Download size={13} /> {pdfBusy === 'download' ? 'Building…' : 'Test PDF'}
              </button>
            </div>
          </div>

          <div className="qt-paper-wrap">
            <div
              className="qt-paper-zoom"
              style={{
                width: `${previewZoom}%`,
                fontSize: `${(previewZoom / 100) * 100}%`,
              }}
            >
            <div className={`qt-paper layout-${tpl.layout} ${tpl.compactRows ? 'is-compact' : ''}`} style={{ '--ac': activeColor }}>
              {tpl.layout === 'classic' && <div className="qtp-strip" />}

              <div className="qtp-head">
                <div className="qtp-brand">
                  {tpl.showLogo && (
                    <div className="qtp-logo">
                      {branding?.logoImage ? <img src={branding.logoImage} alt="Logo" /> : <span>{branding?.appShortName?.slice(0, 2) || 'VS'}</span>}
                    </div>
                  )}
                  <div className="qtp-brand-text">
                    <h3>{branding?.appName || 'Vasantham Tiles & Sanitary Wares'}</h3>
                    {tpl.showTagline && branding?.tagline && <p>{branding.tagline}</p>}
                    {tpl.showAddress && branding?.address && <p>{branding.address}</p>}
                    <p>
                      {[
                        tpl.showPhone && branding?.phone ? `Phone: ${branding.phone}` : '',
                        tpl.showGstin && branding?.gstin ? `${settings.taxLabel || 'GSTIN'}: ${branding.gstin}` : '',
                        tpl.headerEmail,
                        tpl.headerWebsite,
                      ].filter(Boolean).join(' · ')}
                    </p>
                  </div>
                </div>
                <div className="qtp-title-box">
                  <strong>{tpl.documentTitle || 'QUOTATION'}</strong>
                  {tpl.documentSubtitle && <span>{tpl.documentSubtitle}</span>}
                  {tpl.showWatermarkStatus && <em>SENT</em>}
                </div>
              </div>

              <div className="qtp-body">
                <div className="qtp-meta-grid">
                  <div className="qtp-box qtp-box-accent">
                    <label>Prepared For</label>
                    <b>{sampleQuote.customerName}</b>
                    {tpl.showCustomerId && <span>ID: {sampleQuote.customerId}</span>}
                    {tpl.showPreparedForPhone && <span>{sampleQuote.phone}</span>}
                    {tpl.showSiteLocation && <span>{sampleQuote.siteLocation}</span>}
                  </div>
                  <div className="qtp-box">
                    <label>Quotation Details</label>
                    <div className="qtp-kv">
                      <span>Quotation No.</span><b>{sampleQuote.number}</b>
                      <span>Date</span><b>{dmy(sampleQuote.createdAt.slice(0, 10))}</b>
                      {tpl.showValidUntil && <><span>Valid Until</span><b>{dmy(sampleQuote.validUntil)}</b></>}
                      {tpl.showSalesperson && <><span>Prepared By</span><b>{sampleQuote.salesperson}</b></>}
                      <span>Items</span><b>{sampleQuote.lines.length}</b>
                    </div>
                  </div>
                </div>

                <table className="qtp-table">
                  <thead>
                    <tr>
                      <th className="c">#</th>
                      <th>Item &amp; Specifications</th>
                      <th className="r">Qty</th>
                      <th className="r">Rate</th>
                      {tpl.showDiscountCol && <th className="r">Disc.</th>}
                      {showTaxCol && <th className="r">{settings.taxLabel || 'Tax'}</th>}
                      <th className="r">Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    {previewRoomGroups
                      ? (() => {
                          let rowIdx = 0;
                          const colSpan = 5 + (tpl.showDiscountCol ? 1 : 0) + (showTaxCol ? 1 : 0);
                          return previewRoomGroups.map((grp) => (
                            <React.Fragment key={grp.room}>
                              <tr className="qtp-room-row">
                                <td colSpan={colSpan}>
                                  <div className="qtp-room-head">
                                    <span>{grp.room}</span>
                                    <span>Subtotal: {inr(grp.subtotal, sym)}</span>
                                  </div>
                                </td>
                              </tr>
                              {grp.items.map((l) => {
                                rowIdx += 1;
                                return (
                                  <tr key={`${grp.room}-${rowIdx}`}>
                                    <td className="c">{rowIdx}</td>
                                    <td>
                                      <b>{l.name}</b>
                                      {(tpl.showItemCategory || (tpl.showItemSize && l.size)) && (
                                        <small>
                                          {[tpl.showItemCategory && l.category, tpl.showItemSize && l.size].filter(Boolean).join(' · ')}
                                        </small>
                                      )}
                                      {tpl.showAreaDetails && l.area > 0 && (
                                        <small>{l.area} sq.ft + {l.wastagePct}% wastage</small>
                                      )}
                                      {tpl.showCoverageInfo && l.coveragePerUnit > 0 && (
                                        <small>Coverage: {l.coveragePerUnit} sq.ft/{l.unit}</small>
                                      )}
                                    </td>
                                    <td className="r">{l.qty} {l.unit}</td>
                                    <td className="r">{inr(l.rate, sym)}</td>
                                    {tpl.showDiscountCol && <td className="r">{l.discountPct > 0 ? `${l.discountPct}%` : '—'}</td>}
                                    {showTaxCol && <td className="r">{l.taxPct > 0 ? `${l.taxPct}%` : '—'}</td>}
                                    <td className="r"><b>{inr(l.amount, sym)}</b></td>
                                  </tr>
                                );
                              })}
                            </React.Fragment>
                          ));
                        })()
                      : sampleQuote.lines.map((l, idx) => (
                          <tr key={idx}>
                            <td className="c">{idx + 1}</td>
                            <td>
                              <b>{l.name}</b>
                              {(tpl.showItemCategory || (tpl.showItemSize && l.size)) && (
                                <small>
                                  {[tpl.showItemCategory && l.category, tpl.showItemSize && l.size].filter(Boolean).join(' · ')}
                                </small>
                              )}
                              {tpl.showAreaDetails && l.area > 0 && (
                                <small>{l.area} sq.ft + {l.wastagePct}% wastage</small>
                              )}
                              {tpl.showCoverageInfo && l.coveragePerUnit > 0 && (
                                <small>Coverage: {l.coveragePerUnit} sq.ft/{l.unit}</small>
                              )}
                            </td>
                            <td className="r">{l.qty} {l.unit}</td>
                            <td className="r">{inr(l.rate, sym)}</td>
                            {tpl.showDiscountCol && <td className="r">{l.discountPct > 0 ? `${l.discountPct}%` : '—'}</td>}
                            {showTaxCol && <td className="r">{l.taxPct > 0 ? `${l.taxPct}%` : '—'}</td>}
                            <td className="r"><b>{inr(l.amount, sym)}</b></td>
                          </tr>
                        ))}
                  </tbody>
                </table>

                <div className="qtp-sum-grid">
                  <div className="qtp-left-stack">
                    {tpl.showAmountInWords && (
                      <div className="qtp-words">
                        <label>Amount in Words</label>
                        <b>{amountInWords(sampleQuote.total, sym)}</b>
                      </div>
                    )}
                    {tpl.showSavingsBadge && sampleQuote.discountTotal > 0 && (
                      <div className="qtp-save">
                        Customer saves {inr(sampleQuote.discountTotal, sym)} ({sampleQuote.discountPct}%)
                      </div>
                    )}
                    {paymentEntries.length > 0 && (
                      <div className="qtp-pay">
                        <label>Payment &amp; Bank Details</label>
                        {paymentEntries.map(([k, v]) => (
                          <div key={k}><span>{k}</span><b>{v}</b></div>
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="qtp-totals">
                    <div><span>Subtotal</span><span>{inr(sampleQuote.subtotal, sym)}</span></div>
                    {sampleQuote.lineDiscountTotal > 0 && <div><span>Item Discounts</span><span>−{inr(sampleQuote.lineDiscountTotal, sym)}</span></div>}
                    {sampleQuote.overallDiscount > 0 && <div><span>Extra Discount</span><span>−{inr(sampleQuote.overallDiscount, sym)}</span></div>}
                    {(sampleQuote.taxTotal > 0 || tpl.showTaxCol === 'always') && (
                      <div><span>{settings.taxLabel || 'Tax'}</span><span>{inr(sampleQuote.taxTotal, sym)}</span></div>
                    )}
                    <div className="qtp-grand"><span>Grand Total</span><b>{inr(sampleQuote.total, sym)}</b></div>
                  </div>
                </div>

                {tpl.showNotes && (
                  <div className="qtp-sec">
                    <label>Notes</label>
                    <p>{sampleQuote.notes}</p>
                  </div>
                )}
                {tpl.showTerms && terms && (
                  <div className="qtp-sec">
                    <label>{tpl.termsHeading || 'Terms & Conditions'}</label>
                    <p>{terms}</p>
                  </div>
                )}

                {(tpl.showCustomerSignature || tpl.showSignatory) && (
                  <div className={`qtp-sigs ${tpl.showCustomerSignature && tpl.showSignatory ? 'is-two' : ''}`}>
                    {tpl.showCustomerSignature && (
                      <div className="qtp-sig">
                        <b>{tpl.customerSignatureLabel || 'Customer Acceptance'}</b>
                        <span>Signature &amp; Date</span>
                      </div>
                    )}
                    {tpl.showSignatory && (
                      <div className="qtp-sig is-right">
                        <b>{tpl.signatoryName || `For ${branding?.appName || 'Showroom'}`}</b>
                        <span>{tpl.signatoryLabel || 'Authorized Signatory'}</span>
                      </div>
                    )}
                  </div>
                )}

                <div className="qtp-foot">
                  <span>{footerNote || ''}</span>
                  <span>{sampleQuote.number}</span>
                </div>
              </div>
            </div>
            </div>
          </div>
        </div>
      </div>

      {showImportModal && (
        <QuotationImportModal
          initialTab="endpoints"
          onClose={() => setShowImportModal(false)}
          onTemplateImported={(nextSettings) => {
            if (nextSettings) {
              setSettings(nextSettings);
              setTpl(mergeTemplate(nextSettings));
            }
          }}
        />
      )}
    </div>
  );
};
