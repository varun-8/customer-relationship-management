import { QuoteError } from './QuoteError';
import { createPortal } from 'react-dom';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Plus, FileText, Download, Printer, LayoutTemplate, Search, Trash2, Copy, Check, X, FileSpreadsheet, MessageCircle, FileX, FileJson } from 'lucide-react';
import { useBranding } from '../../context/BrandingContext';
import { useToast } from '../../context/ToastContext';
import { useEscapeKey } from '../../hooks/useEscapeKey';
import { useLiveEvents } from '../../hooks/useLiveEvents';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { LostSaleModal } from '../lost-sales/LostSaleModal';
import { QuotationImportModal } from './QuotationImportModal';
import { notifyError } from './quoteErrors';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { QuotationBuilderModal } from './QuotationBuilderModal';
import { inr, dmy, whatsappLink } from './quoteMath';
import './quotations.css';

const FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'approval', label: 'Needs approval' },
  { id: 'expiring', label: 'Expiring / Expired' },
  { id: 'draft', label: 'Draft' },
  { id: 'sent', label: 'Sent' },
  { id: 'accepted', label: 'Accepted' },
  { id: 'declined', label: 'Declined' },
];

const csvCell = (val) => {
  const s = String(val ?? '');
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** List of quotations. With a customer it shows that customer's quotes and can start a new one. */
const asData = (c) => (c?.data instanceof Map ? Object.fromEntries(c.data) : (c?.data || {}));

const localDateStr = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const validityState = (validUntil, status) => {
  if (!validUntil || status === 'accepted' || status === 'declined') return null;
  const today = localDateStr();
  if (validUntil < today) return 'expired';
  const soonDate = new Date();
  soonDate.setDate(soonDate.getDate() + 3);
  if (validUntil <= localDateStr(soonDate)) return 'expiring';
  return null;
};

/** Pick who the quotation is for (queries the full customer database, not just Page 1). */
const CustomerPicker = ({ onPick, onClose }) => {
  useEscapeKey(true, onClose);
  const [q, setQ] = useState('');
  const [list, setList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');

  useEffect(() => {
    let live = true;
    setLoading(true);
    const timer = setTimeout(async () => {
      try {
        const res = await api.getCustomers({ search: q.trim(), limit: 40, page: 1 });
        if (!live) return;
        setList(Array.isArray(res?.data) ? res.data : []);
        setErr('');
      } catch (e) {
        if (live) setErr(e?.message || 'Could not load customers');
      } finally {
        if (live) setLoading(false);
      }
    }, q.trim() ? 180 : 0);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [q]);

  return createPortal(
    <div className="cs-modal-backdrop" onClick={onClose} role="presentation">
      <div className="cs-modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <header><h3>Who is this quotation for?</h3><button type="button" className="qb-x" onClick={onClose} aria-label="Close">×</button></header>
        <div className="cs-body">
          <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, phone or customer ID" style={{ padding: '10px 12px', border: '1px solid #CBD5E1', borderRadius: 10, fontSize: 14 }} />
          {err ? (
            <p className="qb-error">{err}</p>
          ) : loading ? (
            <p className="qb-muted">Searching customers…</p>
          ) : list.length === 0 ? (
            <p className="qb-muted">{!q.trim() ? 'No customers yet. Add a customer first from Customers & Leads.' : 'No customer matches that search.'}</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 360, overflowY: 'auto' }}>
              {list.map((c) => { const d = asData(c); return (
                <button type="button" key={c._id || c.customerId} className="cs-secondary" style={{ justifyContent: 'space-between', textAlign: 'left' }} onClick={() => onPick(c)}>
                  <span><b>{d.customerName || 'Unnamed'}</b></span><span className="qp-sub" style={{ margin: 0 }}>{[d.phone, c.customerId].filter(Boolean).join(' · ')}</span>
                </button>
              ); })}
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};

export const QuotationsPanel = ({ customer = null, onOpenTemplateSettings }) => {
  const { user } = useAuth();
  const isOwner = user?.role === 'owner' || user?.role === 'admin';
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [salespersonFilter, setSalespersonFilter] = useState('all');
  const [monthFilter, setMonthFilter] = useState('');
  const [builder, setBuilder] = useState(null); // { quote?, seed?, customer? } | {}
  const [picking, setPicking] = useState(false);
  const [downloading, setDownloading] = useState('');
  const [rowBusy, setRowBusy] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [lostQuoteCustomer, setLostQuoteCustomer] = useState(null);
  const [importModalTab, setImportModalTab] = useState(null);
  const branding = useBranding();
  const toast = useToast();

  // Downloads or prints the branded PDF straight from the list (PDF code loads only when first needed)
  const handlePdfAction = async (e, r, mode = 'download') => {
    e.stopPropagation();
    setDownloading(`${mode}:${r._id}`);
    try {
      const [{ downloadQuotationPdf, printQuotationPdf }, cat] = await Promise.all([import('./quotationPdf'), api.getCatalog()]);
      if (mode === 'print') {
        await printQuotationPdf(r, branding, cat.data?.settings || {});
      } else {
        await downloadQuotationPdf(r, branding, cat.data?.settings || {});
        toast.success(`${r.number} was downloaded as a PDF.`, 'Quotation');
      }
    } catch (err) { notifyError(toast, err, mode === 'print' ? 'print the PDF' : 'download the PDF'); } finally { setDownloading(''); }
  };

  const load = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const params = customer?._id ? { customerRef: customer._id } : {};
      const res = await api.getQuotations(params);
      setRows(res.data || []);
    } catch (e) { setError(e); } finally { setLoading(false); }
  }, [customer?._id]);
  useEffect(() => { load(); }, [load]);
  useLiveEvents(['quotations'], load);
  useEffect(() => {
    window.addEventListener('vasantham_manual_refresh', load);
    return () => window.removeEventListener('vasantham_manual_refresh', load);
  }, [load]);

  const pending = rows.filter((r) => r.approval?.status === 'pending').length;
  const expiringCount = rows.filter((r) => ['expired', 'expiring'].includes(validityState(r.validUntil, r.status))).length;

  const salespersonOptions = useMemo(() => {
    const names = new Set();
    rows.forEach((r) => {
      const sp = String(r.salesperson || r.createdBy?.name || '').trim();
      if (sp) names.add(sp);
    });
    return Array.from(names).sort((a, b) => a.localeCompare(b));
  }, [rows]);

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      if (filter === 'approval' && r.approval?.status !== 'pending') return false;
      if (filter === 'expiring' && !['expired', 'expiring'].includes(validityState(r.validUntil, r.status))) return false;
      if (!['all', 'approval', 'expiring'].includes(filter) && r.status !== filter) return false;
      if (salespersonFilter !== 'all') {
        const sp = String(r.salesperson || r.createdBy?.name || '').trim();
        if (sp !== salespersonFilter) return false;
      }
      if (monthFilter && String(r.createdAt || '').slice(0, 7) !== monthFilter) return false;
      if (q) {
        const hay = `${r.number || ''} ${r.customerName || ''} ${r.phone || ''} ${r.salesperson || ''} ${r.siteLocation || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [rows, filter, search, salespersonFilter, monthFilter]);

  const hasActiveFilters = filter !== 'all' || Boolean(search.trim()) || salespersonFilter !== 'all' || Boolean(monthFilter);

  const onSaved = (q, extra) => {
    if (extra?.duplicate) { setBuilder({ seed: extra.duplicate }); return; }
    if (extra?.openQuote) { load(); setBuilder({ quote: extra.openQuote }); return; }
    load();
  };

  const handleQuickApproval = async (e, r, decision) => {
    e.stopPropagation();
    setRowBusy(`${decision}:${r._id}`);
    try {
      await api.decideQuotationApproval(r._id, decision);
      toast.success(decision === 'approved' ? `${r.number} discount approved.` : `${r.number} discount rejected.`, 'Approval');
      load();
    } catch (err) {
      notifyError(toast, err, decision === 'approved' ? 'approve the discount' : 'reject the discount');
    } finally {
      setRowBusy('');
    }
  };

  const handleQuickDuplicate = (e, r) => {
    e.stopPropagation();
    setBuilder({ seed: r });
  };

  const handleDeleteConfirm = async () => {
    if (!confirmDelete) return;
    setDeleting(true);
    try {
      await api.deleteQuotation(confirmDelete._id);
      toast.success(`${confirmDelete.number} deleted.`, 'Quotation');
      setConfirmDelete(null);
      load();
    } catch (err) {
      notifyError(toast, err, 'delete the quotation');
    } finally {
      setDeleting(false);
    }
  };

  const handleExportCsv = () => {
    if (shown.length === 0) {
      toast.info('No quotations match the current filters to export.');
      return;
    }
    const headers = [
      'Quotation No', 'Revision', 'Date', 'Customer', 'Phone', 'Site Location',
      'Salesperson', 'Items', 'Subtotal', 'Discount', 'Discount %', 'Tax',
      'Additional Charges', 'Grand Total', 'Valid Until', 'Status', 'Approval',
      'Signed', 'Order Confirmed', 'Advance Paid', 'Balance Due',
    ];
    const lines = [headers.map(csvCell).join(',')];
    shown.forEach((r) => {
      lines.push([
        r.number,
        r.revision ? `R${r.revision}` : 'Original',
        dmy(r.createdAt?.slice(0, 10)),
        r.customerName,
        r.phone,
        r.siteLocation,
        r.salesperson || r.createdBy?.name || '',
        r.lines?.length || 0,
        r.subtotal || 0,
        r.discountTotal || 0,
        r.discountPct || 0,
        r.taxTotal || 0,
        r.chargesTotal || 0,
        r.total || 0,
        dmy(r.validUntil),
        r.status,
        r.approval?.status || 'not_required',
        r.signature?.signedAt ? `Yes (${r.signature.signerName || ''})` : 'No',
        r.orderConfirmation?.confirmedAt ? 'Yes' : 'No',
        r.orderConfirmation?.advancePaid || 0,
        r.orderConfirmation?.balanceDue || 0,
      ].map(csvCell).join(','));
    });
    const blob = new Blob([`\uFEFF${lines.join('\r\n')}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Quotations_${localDateStr()}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast.success(`Exported ${shown.length} quotation${shown.length === 1 ? '' : 's'} to CSV.`, 'Export');
  };

  const sentValue = rows.filter((r) => r.status === 'sent').reduce((t, r) => t + (Number(r.total) || 0), 0);
  const wonValue = rows.filter((r) => r.status === 'accepted').reduce((t, r) => t + (Number(r.total) || 0), 0);
  const decided = rows.filter((r) => r.status === 'accepted' || r.status === 'declined').length;
  const acceptRate = decided > 0 ? Math.round((rows.filter((r) => r.status === 'accepted').length / decided) * 100) : 0;

  return (
    <div className="qp">
      {!customer && !error && !loading && rows.length > 0 && (
        <div className="qp-stats">
          <div className="qp-stat" style={{ '--tone': '#2563EB' }}><span>Quotations</span><b>{rows.length}</b><small>{rows.filter((r) => r.status === 'draft').length === 1 ? '1 draft' : `${rows.filter((r) => r.status === 'draft').length} drafts`}</small></div>
          <div className="qp-stat" style={{ '--tone': '#D97706' }}><span>Awaiting approval</span><b>{pending}</b><small>{pending === 1 ? 'discount needs' : 'discounts need'} the owner</small></div>
          <div className="qp-stat" style={{ '--tone': '#7C3AED' }}><span>Out with customers</span><b>{inr(sentValue)}</b><small>{rows.filter((r) => r.status === 'sent').length} sent</small></div>
          <div className="qp-stat" style={{ '--tone': '#059669' }}><span>Accepted</span><b>{inr(wonValue)}</b><small>{acceptRate}% of decided quotes</small></div>
        </div>
      )}
      <div className="qp-bar">
        <div className="qp-filters">
          {FILTERS.map((f) => (
            <button type="button" key={f.id} className={`qp-pill ${filter === f.id ? 'is-on' : ''}`} onClick={() => setFilter(f.id)}>
              {f.label}
              {f.id === 'approval' && pending > 0 && <b>{pending}</b>}
              {f.id === 'expiring' && expiringCount > 0 && <b>{expiringCount}</b>}
            </button>
          ))}
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {!customer && rows.length > 0 && (
            <button type="button" className="cs-secondary" onClick={handleExportCsv} title="Export filtered quotations as CSV">
              <FileSpreadsheet size={15} /> Export CSV
            </button>
          )}
          {!customer && (
            <button type="button" className="cs-secondary" onClick={() => setImportModalTab('quotation')} title="Import custom quotation JSON, view API endpoints, or copy AI customization prompt">
              <FileJson size={15} /> Import / Prompt
            </button>
          )}
          {!customer && isOwner && onOpenTemplateSettings && (
            <button type="button" className="cs-secondary" onClick={onOpenTemplateSettings}>
              <LayoutTemplate size={15} /> Customize template
            </button>
          )}
          <button type="button" className="cs-primary" onClick={() => (customer ? setBuilder({}) : setPicking(true))}><Plus size={15} /> New quotation</button>
        </div>
      </div>

      {!customer && !loading && rows.length > 0 && (
        <div className="cs-tools">
          <div className="qb-search" style={{ flex: '1 1 240px', maxWidth: 380 }}>
            <Search size={15} />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search quote #, customer name, phone or site..."
            />
            {search && (
              <button type="button" onClick={() => setSearch('')} style={{ border: 0, background: 'transparent', color: '#94A3B8', cursor: 'pointer', padding: 2 }} aria-label="Clear search">
                <X size={14} />
              </button>
            )}
          </div>
          {salespersonOptions.length > 1 && (
            <select className="cs-select" value={salespersonFilter} onChange={(e) => setSalespersonFilter(e.target.value)} aria-label="Filter by salesperson">
              <option value="all">All staff</option>
              {salespersonOptions.map((name) => <option key={name} value={name}>{name}</option>)}
            </select>
          )}
          <input
            type="month"
            className="cs-select"
            value={monthFilter}
            onChange={(e) => setMonthFilter(e.target.value)}
            aria-label="Filter by month"
            title="Filter by quotation month"
          />
          {hasActiveFilters && (
            <button
              type="button"
              className="cs-secondary"
              style={{ height: 34, fontSize: 12 }}
              onClick={() => { setFilter('all'); setSearch(''); setSalespersonFilter('all'); setMonthFilter(''); }}
            >
              Clear filters
            </button>
          )}
        </div>
      )}

      <div className="qp-table-wrap">
        {error ? <QuoteError variant="block" error={error} action="load the quotations" onRetry={load} /> : loading ? (
          <div style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 10 }}>
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="tab-skeleton-pulse" style={{ height: 42, borderRadius: 10, background: '#F1F5F9' }} />
            ))}
          </div>
        ) : shown.length === 0 ? (
          <div className="qp-empty">
            <span className="qp-empty-icon"><FileText size={26} /></span>
            <b>{rows.length === 0 ? 'No quotations yet' : 'Nothing matches these filters'}</b>
            {rows.length === 0 ? (customer ? 'Create the first quotation for this customer.' : 'Pick a customer, add products from your catalog, and send a branded quote on WhatsApp.') : 'Try clearing your search or choosing another filter.'}
            {rows.length === 0 && <button type="button" className="cs-primary" style={{ marginTop: 14 }} onClick={() => (customer ? setBuilder({}) : setPicking(true))}><Plus size={15} /> New quotation</button>}
          </div>
        ) : (
          <table className="qp-table">
            <thead><tr><th>Quotation</th>{!customer && <th>Customer</th>}<th className="qp-c">Items</th><th>Valid until</th><th style={{ textAlign: 'right' }}>Total</th><th style={{ paddingLeft: 28 }}>Status</th><th /></tr></thead>
            <tbody>
              {shown.map((r) => {
                const vState = validityState(r.validUntil, r.status);
                const canDelete = isOwner || r.status === 'draft';
                const delta = r.previousTotal !== null && r.previousTotal !== undefined
                  ? Math.round((Number(r.total) || 0) - Number(r.previousTotal))
                  : null;
                return (
                <tr key={r._id} onClick={() => setBuilder({ quote: r })} style={{ opacity: r.supersededByNumber ? 0.72 : 1 }}>
                  <td>
                    <span className="qp-num">{r.number}</span>
                    {r.revision > 0 && <span className="qp-chip" style={{ marginLeft: 5, fontSize: 10.5, padding: '2px 7px' }}>R{r.revision}</span>}
                    <span className="qp-sub">{dmy(r.createdAt?.slice(0, 10))}{r.supersededByNumber ? ` · Replaced by ${r.supersededByNumber}` : ''}</span>
                  </td>
                  {!customer && <td><b>{r.customerName}</b><span className="qp-sub">{[r.phone, r.salesperson].filter(Boolean).join(' · ')}</span></td>}
                  <td className="qp-c">{r.lines?.length || 0}</td>
                  <td>
                    <span>{dmy(r.validUntil) || '—'}</span>
                    {vState === 'expired' && <span className="qp-chip rejected" style={{ marginLeft: 6 }}>Expired</span>}
                    {vState === 'expiring' && <span className="qp-chip pending" style={{ marginLeft: 6 }}>Expiring soon</span>}
                  </td>
                  <td className="qp-amt">
                    {inr(r.total)}
                    {r.discountTotal > 0 && <span className="qp-sub">{r.discountPct}% off</span>}
                    {delta !== null && delta !== 0 && (
                      <span className="qp-sub" style={{ color: delta > 0 ? '#B45309' : '#047857' }}>
                        {delta > 0 ? `+${inr(delta)}` : `−${inr(Math.abs(delta))}`} vs prev
                      </span>
                    )}
                  </td>
                  <td style={{ paddingLeft: 28 }}>
                    <span className={`qp-chip ${r.status}`}>{r.status}</span>{' '}
                    {r.orderConfirmation?.confirmedAt && (
                      <span className="qp-chip accepted" title={`Advance: ${inr(r.orderConfirmation.advancePaid)} · Balance: ${inr(r.orderConfirmation.balanceDue)}`}>Order confirmed</span>
                    )}{' '}
                    {r.approval?.status === 'pending' && <span className="qp-chip pending">{isOwner ? 'Approve?' : 'Awaiting approval'}</span>}
                    {r.approval?.status === 'rejected' && <span className="qp-chip rejected">Discount rejected</span>}
                  </td>
                  <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                    <div style={{ display: 'inline-flex', gap: 5, alignItems: 'center' }}>
                      {isOwner && r.approval?.status === 'pending' && (
                        <>
                          <button
                            type="button"
                            className="cs-icon-btn"
                            title="Approve discount"
                            style={{ background: '#ECFDF5', borderColor: '#A7F3D0', color: '#047857' }}
                            disabled={rowBusy === `approved:${r._id}`}
                            onClick={(e) => handleQuickApproval(e, r, 'approved')}
                          >
                            <Check size={14} />
                          </button>
                          <button
                            type="button"
                            className="cs-icon-btn del"
                            title="Reject discount"
                            disabled={rowBusy === `rejected:${r._id}`}
                            onClick={(e) => handleQuickApproval(e, r, 'rejected')}
                          >
                            <X size={14} />
                          </button>
                        </>
                      )}
                      {['expiring', 'expired'].includes(vState) && r.phone && (
                        <button
                          type="button"
                          className="cs-icon-btn"
                          title="Send WhatsApp expiry reminder"
                          style={{ background: '#ECFDF5', borderColor: '#A7F3D0', color: '#047857' }}
                          onClick={(e) => {
                            e.stopPropagation();
                            const msg = `Hello ${r.customerName}, gentle reminder that your quotation ${r.number} (${inr(r.total)}) is ${vState === 'expired' ? 'now expired' : `valid until ${dmy(r.validUntil)}`}. Please let us know if you'd like to confirm or update the quantities. — ${branding?.companyName || 'Vasantham Tiles'}`;
                            const url = whatsappLink(r.phone, msg);
                            if (url) window.open(url, '_blank', 'noopener,noreferrer');
                          }}
                        >
                          <MessageCircle size={13} />
                        </button>
                      )}
                      {r.status === 'declined' && (
                        <button
                          type="button"
                          className="cs-icon-btn del"
                          title="Log as Lost Sale"
                          onClick={(e) => {
                            e.stopPropagation();
                            setLostQuoteCustomer({
                              _id: r.customerRef || undefined,
                              customerId: r.customerId || '',
                              data: {
                                customerName: r.customerName || '',
                                phone: r.phone || '',
                                quotationValue: Number(r.total || 0),
                                salesperson: r.salesperson || '',
                              },
                            });
                          }}
                        >
                          <FileX size={13} />
                        </button>
                      )}
                      <button type="button" className="cs-icon-btn" title="Duplicate quotation" onClick={(e) => handleQuickDuplicate(e, r)}>
                        <Copy size={13} />
                      </button>
                      <button type="button" className="cs-secondary" title="Print PDF" disabled={downloading === `print:${r._id}`} onClick={(e) => handlePdfAction(e, r, 'print')}>
                        <Printer size={14} />
                      </button>
                      <button type="button" className="cs-secondary" title="Download PDF" disabled={downloading === `download:${r._id}`} onClick={(e) => handlePdfAction(e, r, 'download')}>
                        <Download size={14} /> {downloading === `download:${r._id}` ? 'Preparing…' : 'PDF'}
                      </button>
                      {canDelete && (
                        <button
                          type="button"
                          className="cs-icon-btn del"
                          title={r.status === 'draft' ? 'Delete draft' : 'Delete quotation'}
                          onClick={(e) => { e.stopPropagation(); setConfirmDelete(r); }}
                        >
                          <Trash2 size={13} />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      <ConfirmDialog
        isOpen={Boolean(confirmDelete)}
        title="Delete Quotation"
        message={`Delete quotation "${confirmDelete?.number || ''}" for ${confirmDelete?.customerName || ''}? This cannot be undone.`}
        confirmLabel="Delete Quotation"
        tone="danger"
        loading={deleting}
        onCancel={() => !deleting && setConfirmDelete(null)}
        onConfirm={handleDeleteConfirm}
      />

      {importModalTab && (
        <QuotationImportModal
          initialTab={importModalTab}
          onClose={() => setImportModalTab(null)}
          onQuotationImported={(created) => {
            load();
            if (created) setBuilder({ quote: created });
          }}
          onTemplateImported={() => load()}
        />
      )}

      {lostQuoteCustomer && (
        <LostSaleModal
          customer={lostQuoteCustomer}
          onClose={() => setLostQuoteCustomer(null)}
          onSaved={() => {
            setLostQuoteCustomer(null);
            toast.success('Declined quotation logged to Lost Sales.');
            load();
          }}
        />
      )}

      {picking && <CustomerPicker onClose={() => setPicking(false)} onPick={(c) => { setPicking(false); setBuilder({ customer: c }); }} />}
      {builder && (
        <QuotationBuilderModal
          key={builder.quote?._id || (builder.seed?._id ? `dup-${builder.seed._id}` : 'new')}
          customer={customer || builder.customer}
          quote={builder.quote}
          seed={builder.seed}
          onClose={() => { setBuilder(null); load(); }}
          onSaved={onSaved}
        />
      )}
    </div>
  );
};
