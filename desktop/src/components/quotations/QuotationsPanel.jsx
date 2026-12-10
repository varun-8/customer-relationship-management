import { QuoteError } from './QuoteError';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Plus, FileText } from 'lucide-react';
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
export const QuotationsPanel = ({ customer = null }) => {
  const { user } = useAuth();
  const isOwner = user?.role === 'owner' || user?.role === 'admin';
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [filter, setFilter] = useState('all');
  const [builder, setBuilder] = useState(null); // { quote?, seed? } | {}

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

  return (
    <div className="qp">
      <div className="qp-bar">
        <div className="qp-filters">
          {FILTERS.map((f) => (
            <button type="button" key={f.id} className={`qp-pill ${filter === f.id ? 'is-on' : ''}`} onClick={() => setFilter(f.id)}>
              {f.label}{f.id === 'approval' && pending > 0 && <b>{pending}</b>}
            </button>
          ))}
        </div>
        {customer && <button type="button" className="cs-primary" onClick={() => setBuilder({})}><Plus size={15} /> New quotation</button>}
      </div>

      <div className="qp-table-wrap">
        {error ? <QuoteError variant="block" error={error} action="load the quotations" onRetry={load} /> : loading ? <div className="qp-empty">Loading…</div> : shown.length === 0 ? (
          <div className="qp-empty"><FileText size={22} /><b>{rows.length === 0 ? 'No quotations yet' : 'Nothing matches this filter'}</b>
            {rows.length === 0 && (customer ? 'Create the first quotation for this customer.' : 'Open a customer and choose “Quotation” to create one.')}
          </div>
        ) : (
          <table className="qp-table">
            <thead><tr><th>Quotation</th>{!customer && <th>Customer</th>}<th>Prepared by</th><th>Valid until</th><th style={{ textAlign: 'right' }}>Total</th><th>Status</th></tr></thead>
            <tbody>
              {shown.map((r) => (
                <tr key={r._id} onClick={() => setBuilder({ quote: r })}>
                  <td><span className="qp-num">{r.number}</span><span className="qp-sub">{dmy(r.createdAt?.slice(0, 10))} · {r.lines?.length || 0} items</span></td>
                  {!customer && <td><b>{r.customerName}</b><span className="qp-sub">{r.phone}</span></td>}
                  <td>{r.createdBy?.name || r.salesperson || '—'}</td>
                  <td>{dmy(r.validUntil) || '—'}</td>
                  <td className="qp-amt">{inr(r.total)}{r.discountTotal > 0 && <span className="qp-sub">{r.discountPct}% off</span>}</td>
                  <td>
                    <span className={`qp-chip ${r.status}`}>{r.status}</span>{' '}
                    {r.approval?.status === 'pending' && <span className="qp-chip pending">{isOwner ? 'Approve?' : 'Awaiting approval'}</span>}
                    {r.approval?.status === 'rejected' && <span className="qp-chip rejected">Discount rejected</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {builder && (
        <QuotationBuilderModal
          customer={customer}
          quote={builder.quote}
          seed={builder.seed}
          onClose={() => { setBuilder(null); load(); }}
          onSaved={onSaved}
        />
      )}
    </div>
  );
};
