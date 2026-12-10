import { QuoteError } from './QuoteError';
import { createPortal } from 'react-dom';
import { useCustomer } from '../../context/CustomerContext';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Plus, FileText, Download } from 'lucide-react';
import { useBranding } from '../../context/BrandingContext';
import { useToast } from '../../context/ToastContext';
import { notifyError } from './quoteErrors';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { QuotationBuilderModal } from './QuotationBuilderModal';
import { inr, dmy } from './quoteMath';
import './quotations.css';

const FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'approval', label: 'Needs approval' },
  { id: 'draft', label: 'Draft' },
  { id: 'sent', label: 'Sent' },
  { id: 'accepted', label: 'Accepted' },
  { id: 'declined', label: 'Declined' },
];

/** List of quotations. With a customer it shows that customer's quotes and can start a new one. */
const asData = (c) => (c?.data instanceof Map ? Object.fromEntries(c.data) : (c?.data || {}));

/** Pick who the quotation is for (used on the main Quotations page, where no customer is open yet). */
const CustomerPicker = ({ onPick, onClose }) => {
  const { customers } = useCustomer();
  const [q, setQ] = useState('');
  const list = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return (customers || []).filter((c) => {
      const d = asData(c);
      return !needle || `${d.customerName || ''} ${d.phone || ''} ${c.customerId || ''}`.toLowerCase().includes(needle);
    }).slice(0, 40);
  }, [customers, q]);
  return createPortal(
    <div className="cs-modal-backdrop" onClick={onClose} role="presentation">
      <div className="cs-modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <header><h3>Who is this quotation for?</h3><button type="button" className="qb-x" onClick={onClose} aria-label="Close">×</button></header>
        <div className="cs-body">
          <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, phone or customer ID" style={{ padding: '10px 12px', border: '1px solid #CBD5E1', borderRadius: 10, fontSize: 14 }} />
          {list.length === 0 ? <p className="qb-muted">{(customers || []).length === 0 ? 'No customers yet. Add a customer first from Customers & Leads.' : 'No customer matches that search.'}</p> : (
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

export const QuotationsPanel = ({ customer = null }) => {
  const { user } = useAuth();
  const isOwner = user?.role === 'owner' || user?.role === 'admin';
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [filter, setFilter] = useState('all');
  const [builder, setBuilder] = useState(null); // { quote?, seed?, customer? } | {}
  const [picking, setPicking] = useState(false);
  const [downloading, setDownloading] = useState('');
  const branding = useBranding();
  const toast = useToast();

  // Downloads the branded PDF straight from the list (the PDF code loads only when it is first needed)
  const download = async (e, r) => {
    e.stopPropagation();
    setDownloading(r._id);
    try {
      const [{ downloadQuotationPdf }, cat] = await Promise.all([import('./quotationPdf'), api.getCatalog()]);
      downloadQuotationPdf(r, branding, cat.data?.settings || {});
      toast.success(`${r.number} was downloaded as a PDF.`, 'Quotation');
    } catch (err) { notifyError(toast, err, 'download the PDF'); } finally { setDownloading(''); }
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

  const pending = rows.filter((r) => r.approval?.status === 'pending').length;
  const shown = useMemo(() => rows.filter((r) => {
    if (filter === 'all') return true;
    if (filter === 'approval') return r.approval?.status === 'pending';
    return r.status === filter;
  }), [rows, filter]);

  const onSaved = (q, extra) => {
    if (extra?.duplicate) { setBuilder({ seed: extra.duplicate }); return; }
    load();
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
              {f.label}{f.id === 'approval' && pending > 0 && <b>{pending}</b>}
            </button>
          ))}
        </div>
        <button type="button" className="cs-primary" onClick={() => (customer ? setBuilder({}) : setPicking(true))}><Plus size={15} /> New quotation</button>
      </div>

      <div className="qp-table-wrap">
        {error ? <QuoteError variant="block" error={error} action="load the quotations" onRetry={load} /> : loading ? <div className="qp-empty">Loading…</div> : shown.length === 0 ? (
          <div className="qp-empty">
            <span className="qp-empty-icon"><FileText size={26} /></span>
            <b>{rows.length === 0 ? 'No quotations yet' : 'Nothing matches this filter'}</b>
            {rows.length === 0 ? (customer ? 'Create the first quotation for this customer.' : 'Pick a customer, add products from your catalog, and send a branded quote on WhatsApp.') : 'Try another filter.'}
            {rows.length === 0 && <button type="button" className="cs-primary" style={{ marginTop: 14 }} onClick={() => (customer ? setBuilder({}) : setPicking(true))}><Plus size={15} /> New quotation</button>}
          </div>
        ) : (
          <table className="qp-table">
            <thead><tr><th>Quotation</th>{!customer && <th>Customer</th>}<th className="qp-c">Items</th><th>Valid until</th><th style={{ textAlign: 'right' }}>Total</th><th style={{ paddingLeft: 28 }}>Status</th><th /></tr></thead>
            <tbody>
              {shown.map((r) => (
                <tr key={r._id} onClick={() => setBuilder({ quote: r })}>
                  <td><span className="qp-num">{r.number}</span><span className="qp-sub">{dmy(r.createdAt?.slice(0, 10))}</span></td>
                  {!customer && <td><b>{r.customerName}</b><span className="qp-sub">{r.phone}</span></td>}
                  <td className="qp-c">{r.lines?.length || 0}</td>
                  <td>{dmy(r.validUntil) || '—'}</td>
                  <td className="qp-amt">{inr(r.total)}{r.discountTotal > 0 && <span className="qp-sub">{r.discountPct}% off</span>}</td>
                  <td style={{ paddingLeft: 28 }}>
                    <span className={`qp-chip ${r.status}`}>{r.status}</span>{' '}
                    {r.approval?.status === 'pending' && <span className="qp-chip pending">{isOwner ? 'Approve?' : 'Awaiting approval'}</span>}
                    {r.approval?.status === 'rejected' && <span className="qp-chip rejected">Discount rejected</span>}
                  </td>
                  <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                    <button type="button" className="cs-secondary" title="Download PDF" disabled={downloading === r._id} onClick={(e) => download(e, r)}>
                      <Download size={14} /> {downloading === r._id ? 'Preparing…' : 'PDF'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {picking && <CustomerPicker onClose={() => setPicking(false)} onPick={(c) => { setPicking(false); setBuilder({ customer: c }); }} />}
      {builder && (
        <QuotationBuilderModal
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
