import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Handshake, Plus, Search, Users, Hourglass, Wallet, AlertTriangle, CheckCircle2, Download, Link2, ChevronRight, RefreshCw } from 'lucide-react';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useVisiblePolling } from '../../hooks/useVisiblePolling';
import { useLiveEvents } from '../../hooks/useLiveEvents';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { ConnectionErrorState } from '../common/ConnectionErrorState';
import { ReferrerFormModal } from './ReferrerFormModal';
import { ReferrerDetailModal } from './ReferrerDetailModal';
import { RatesPanel } from './RatesPanel';
import { COMMISSION_STATUS, rupees, shortDate } from './referralUtils';
import './referrers.css';

const Stat = ({ icon: Icon, tone, label, value, note, alert }) => (
  <div className={`rf-stat ${alert ? 'is-alert' : ''}`}>
    <div className="rf-stat-icon" style={{ background: tone.bg, color: tone.fg }}><Icon size={20} /></div>
    <div style={{ minWidth: 0 }}>
      <div className="rf-stat-value">{value}</div>
      <div className="rf-stat-label">{label}</div>
      {note ? <div className="rf-stat-note">{note}</div> : null}
    </div>
  </div>
);

const TONES = {
  blue: { bg: '#EFF6FF', fg: '#2563EB' },
  amber: { bg: '#FFFBEB', fg: '#B45309' },
  green: { bg: '#ECFDF5', fg: '#047857' },
  slate: { bg: '#F1F5F9', fg: '#475569' },
};

export const ReferrersView = () => {
  const { user } = useAuth();
  const toast = useToast();
  const canManageMoney = user?.role === 'owner' || user?.role === 'admin';

  const [tab, setTab] = useState('referrers');
  const [summary, setSummary] = useState(null);
  const [referrers, setReferrers] = useState([]);
  const [types, setTypes] = useState([]);
  const [commissions, setCommissions] = useState([]);
  const [leads, setLeads] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [search, setSearch] = useState('');
  const [commissionMonth, setCommissionMonth] = useState('');
  const [unsettledConfirm, setUnsettledConfirm] = useState(null);
  const [typeFilter, setTypeFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [commissionFilter, setCommissionFilter] = useState('pending');
  const [selected, setSelected] = useState(new Set());

  const [openCode, setOpenCode] = useState(null);
  const [adding, setAdding] = useState(false);

  const loadAll = useCallback(async () => {
    try {
      const [sum, list, comm, unassigned, opts] = await Promise.all([
        api.getReferrerSummary(),
        api.getReferrers(),
        api.getCommissions(),
        api.getUnassignedReferralLeads(),
        api.getReferrerOptions(),
      ]);
      setSummary(sum.data);
      setReferrers(list.data || []);
      setCommissions(comm.data || []);
      setLeads(unassigned.data || []);
      setTypes(opts.data?.types || []);
      setError('');
    } catch (err) {
      setError(err.message || 'Could not load referrers.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useLiveEvents(['referrers', 'customers', 'quotations'], loadAll);
  useVisiblePolling(loadAll, 60000);
  useEffect(() => {
    window.addEventListener('vasantham_manual_refresh', loadAll);
    return () => window.removeEventListener('vasantham_manual_refresh', loadAll);
  }, [loadAll]);

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return referrers.filter((r) => {
      if (typeFilter && r.type !== typeFilter) return false;
      if (statusFilter === 'active' && !r.active) return false;
      if (statusFilter === 'inactive' && r.active) return false;
      if (statusFilter === 'unverified' && r.verified) return false;
      if (statusFilter === 'owed' && !(r.owed > 0)) return false;
      if (!q) return true;
      return [r.name, r.code, r.phone, r.firm, r.area].some((v) => String(v || '').toLowerCase().includes(q));
    });
  }, [referrers, search, typeFilter, statusFilter]);

  const shownCommissions = useMemo(
    () =>
      commissions.filter((c) => {
        if (commissionFilter && c.status !== commissionFilter) return false;
        if (commissionMonth && !String(c.orderDate || '').startsWith(commissionMonth)) return false;
        return true;
      }),
    [commissions, commissionFilter, commissionMonth]
  );
  const pendingCommissions = commissions.filter((c) => c.status === 'pending');
  const unverifiedCount = referrers.filter((r) => !r.verified).length;

  const exportCsv = async () => {
    const { exportToCSV } = await import('../../utils/reportPdfGenerator');
    exportToCSV(
      [
        { header: 'Code', dataKey: 'code' }, { header: 'Name', dataKey: 'name' }, { header: 'Type', dataKey: 'type' }, { header: 'Phone', dataKey: 'phone' },
        { header: 'Leads', dataKey: 'leads' }, { header: 'Orders', dataKey: 'orders' }, { header: 'Order value', dataKey: 'orderValue' },
        { header: 'Commission earned', dataKey: 'earned' }, { header: 'Paid', dataKey: 'paid' }, { header: 'Balance owed', dataKey: 'owed' },
      ],
      shown,
      `Referrers_${new Date().toISOString().split('T')[0]}.csv`
    );
    toast.success('Spreadsheet exported.');
  };

  const runApproveSelected = async () => {
    try {
      const res = await api.approveCommissions({ ids: [...selected] });
      (res.skipped?.length ? toast.warning : toast.success)(`${res.message}${res.skipped?.length ? ` ${res.skipped.length} skipped: ${res.skipped[0].reason}.` : ''}`, 'Commission');
      setSelected(new Set());
      setUnsettledConfirm(null);
      loadAll();
    } catch (err) {
      toast.error(err.message);
    }
  };

  const approveSelected = async () => {
    const picked = commissions.filter((c) => selected.has(c._id));
    const unsettled = picked.filter((c) => Number(c.orderPayment?.balanceDue || 0) > 0);
    if (unsettled.length > 0) {
      setUnsettledConfirm({
        count: unsettled.length,
        balance: unsettled.reduce((s, c) => s + Number(c.orderPayment?.balanceDue || 0), 0),
      });
      return;
    }
    await runApproveSelected();
  };

  const linkLead = async (lead, code) => {
    if (!code) return;
    try {
      await api.updateCustomer(lead.customerId, { referrer: code });
      toast.success(`${lead.name || lead.customerId} linked.`, 'Referrer added');
      loadAll();
    } catch (err) {
      toast.error(err.message);
    }
  };

  if (loading) return <div className="rf-empty">Loading referrers…</div>;
  if (error && !summary) return <ConnectionErrorState message={error} onRetry={loadAll} />;

  return (
    <div className="rf-page">
      <div className="rf-summary">
        <Stat icon={Users} tone={TONES.blue} label="Referrers" value={summary?.referrers ?? 0} note={unverifiedCount ? `${unverifiedCount} not confirmed yet` : 'All confirmed'} />
        <Stat icon={Hourglass} tone={TONES.amber} label="Waiting for approval" value={rupees(summary?.pending?.amount)} note={`${summary?.pending?.count || 0} order${summary?.pending?.count === 1 ? '' : 's'}`} alert={(summary?.pending?.count || 0) > 0} />
        <Stat icon={Wallet} tone={TONES.green} label="Owed to referrers" value={rupees(summary?.owed)} note={summary?.overpaid ? `${rupees(summary.overpaid)} paid in advance` : 'Approved, not yet paid'} />
        <Stat icon={AlertTriangle} tone={TONES.slate} label="Old leads to link" value={leads.length} note={leads.length ? 'Referral leads with no referrer' : 'All linked'} />
      </div>

      <div className="rf-tabs">
        {[
          ['referrers', 'Referrers', referrers.length, false],
          ['commission', 'Commission', pendingCommissions.length, pendingCommissions.length > 0],
          ['leads', 'Link old leads', leads.length, leads.length > 0],
          ['rates', 'Rates & rules', null, false],
        ].map(([id, label, count, alert]) => (
          <button key={id} type="button" className={`rf-tab ${tab === id ? 'is-active' : ''}`} onClick={() => setTab(id)}>
            {label} {count !== null ? <span className={`rf-tab-count ${alert ? 'is-alert' : ''}`}>{count}</span> : null}
          </button>
        ))}
      </div>

      {tab === 'referrers' ? (
        <div className="rf-panel">
          <div className="rf-toolbar">
            <div className="rf-search">
              <Search size={15} />
              <input className="rf-input" placeholder="Search name, code, phone, firm…" value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
            <select className="rf-select" value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
              <option value="">All types</option>
              {types.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
            <select className="rf-select" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="">Everyone</option>
              <option value="owed">Owed money</option>
              <option value="unverified">Not confirmed</option>
              <option value="active">Active</option>
              <option value="inactive">Switched off</option>
            </select>
            <div className="rf-spacer" />
            <button type="button" className="btn btn-secondary rf-btn-sm" onClick={exportCsv}><Download size={14} /> Export</button>
            <button type="button" className="btn btn-primary rf-btn-sm" onClick={() => setAdding(true)}><Plus size={14} /> Add referrer</button>
          </div>
          {shown.length === 0 ? (
            <div className="rf-empty">
              <strong>{referrers.length === 0 ? 'No referrers yet' : 'No one matches'}</strong>
              {referrers.length === 0 ? 'Add the architects, engineers and masons who send you customers, then pick them under "Referred By" on a lead.' : 'Try a different search or filter.'}
            </div>
          ) : (
            <div className="rf-table-wrap">
              <table className="rf-table">
                <thead>
                  <tr>
                    <th>Referrer</th><th>Type</th><th className="rf-num">Leads</th><th className="rf-num">Orders</th><th className="rf-num">Order value</th>
                    <th className="rf-num">Earned</th><th className="rf-num">Paid</th><th className="rf-num">Owed</th><th />
                  </tr>
                </thead>
                <tbody>
                  {shown.map((r) => (
                    <tr key={r.code} className="is-clickable" onClick={() => setOpenCode(r.code)} style={!r.active ? { opacity: 0.6 } : undefined}>
                      <td>
                        <div className="rf-name">{r.name} {!r.verified ? <span className="rf-pill amber" style={{ marginLeft: 6 }}>Not confirmed</span> : null}</div>
                        <div className="rf-sub"><span className="rf-code">{r.code}</span> {r.phone}{r.firm ? ` · ${r.firm}` : ''}</div>
                      </td>
                      <td>{r.type}</td>
                      <td className="rf-num">{r.leads}</td>
                      <td className="rf-num">{r.orders}</td>
                      <td className="rf-num">{rupees(r.orderValue)}</td>
                      <td className="rf-num">{rupees(r.earned)}{r.pending > 0 ? <div className="rf-sub">{rupees(r.pending)} waiting</div> : null}</td>
                      <td className="rf-num">{rupees(r.paid)}{r.lastPaidOn ? <div className="rf-sub">{shortDate(r.lastPaidOn)}</div> : null}</td>
                      <td className="rf-num"><span className={`rf-owed ${r.owed > 0 ? 'is-due' : r.owed < 0 ? 'is-over' : ''}`}>{rupees(r.owed)}</span></td>
                      <td><ChevronRight size={16} color="#94A3B8" /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : null}

      {tab === 'commission' ? (
        <div className="rf-panel">
          <div className="rf-toolbar">
            <select className="rf-select" value={commissionFilter} onChange={(e) => { setCommissionFilter(e.target.value); setSelected(new Set()); }}>
              <option value="pending">Waiting for approval</option>
              <option value="approved">Approved</option>
              <option value="cancelled">Cancelled</option>
              <option value="">All</option>
            </select>
            <input
              type="month"
              className="rf-select"
              value={commissionMonth}
              onChange={(e) => { setCommissionMonth(e.target.value); setSelected(new Set()); }}
              title="Filter by order month"
            />
            {commissionMonth && (
              <button type="button" className="btn btn-secondary rf-btn-sm" onClick={() => setCommissionMonth('')}>
                Clear month
              </button>
            )}
            <button type="button" className="btn btn-secondary rf-btn-sm" onClick={loadAll} title="Refresh commissions">
              <RefreshCw size={13} /> Refresh
            </button>
            <div className="rf-spacer" />
            {canManageMoney && selected.size > 0 ? (
              <button type="button" className="btn btn-primary rf-btn-sm" onClick={approveSelected}><CheckCircle2 size={14} /> Approve {selected.size} selected</button>
            ) : null}
          </div>
          {shownCommissions.length === 0 ? (
            <div className="rf-empty"><strong>Nothing here</strong>Commission appears when a lead from a referrer becomes a confirmed order.</div>
          ) : (
            <div className="rf-table-wrap">
              <table className="rf-table">
                <thead>
                  <tr>
                    {canManageMoney ? (
                      <th style={{ width: 34 }}>
                        <input
                          type="checkbox"
                          aria-label="Select all"
                          checked={commissionFilter === 'pending' && selected.size > 0 && selected.size === shownCommissions.length}
                          onChange={(e) => setSelected(e.target.checked ? new Set(shownCommissions.filter((c) => c.status === 'pending').map((c) => c._id)) : new Set())}
                          disabled={commissionFilter !== 'pending'}
                        />
                      </th>
                    ) : null}
                    <th>Order</th><th>Referrer</th><th>Date</th><th className="rf-num">Order value</th><th className="rf-num">Commission</th><th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {shownCommissions.map((c) => {
                    const look = COMMISSION_STATUS[c.status] || COMMISSION_STATUS.pending;
                    return (
                      <tr key={c._id} style={c.status === 'cancelled' ? { opacity: 0.6 } : undefined}>
                        {canManageMoney ? (
                          <td>
                            {c.status === 'pending' ? (
                              <input
                                type="checkbox"
                                aria-label={`Select ${c.customerName}`}
                                checked={selected.has(c._id)}
                                onChange={(e) => setSelected((prev) => { const next = new Set(prev); if (e.target.checked) next.add(c._id); else next.delete(c._id); return next; })}
                              />
                            ) : null}
                          </td>
                        ) : null}
                        <td><div className="rf-name">{c.customerName || '—'}</div><div className="rf-sub"><span className="rf-code">{c.customerId}</span></div></td>
                        <td>
                          <button type="button" style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', textAlign: 'left' }} onClick={() => setOpenCode(c.referrerCode)}>
                            <div className="rf-name" style={{ color: '#2563EB' }}>{c.referrerName}</div>
                            <div className="rf-sub">{c.referrerCode}</div>
                          </button>
                        </td>
                        <td>{shortDate(c.orderDate)}</td>
                        <td className="rf-num">{rupees(c.orderValue)}</td>
                        <td className="rf-num"><b>{rupees(c.amount)}</b></td>
                        <td>
                          <span className={`rf-pill ${look.tone}`}>{look.label}</span>
                          {c.needsReview ? <span className="rf-pill amber" style={{ marginLeft: 6 }}>Check</span> : null}
                          {Number(c.orderPayment?.balanceDue || 0) > 0 ? (
                            <span className="rf-pill amber" style={{ marginLeft: 6 }} title={`Order balance due: ${rupees(c.orderPayment.balanceDue)}`}>
                              Balance due
                            </span>
                          ) : null}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : null}

      {tab === 'leads' ? (
        <div className="rf-panel">
          <div className="rf-toolbar"><span className="rf-sub" style={{ margin: 0 }}>These leads came from an architect, engineer, mason, contractor, builder or referral but have no referrer chosen. Pick one to link it. If it is already an order, the commission is worked out at once.</span></div>
          {leads.length === 0 ? (
            <div className="rf-empty"><strong>All linked</strong>No referral leads are waiting for a referrer.</div>
          ) : (
            <div className="rf-table-wrap">
              <table className="rf-table">
                <thead><tr><th>Customer</th><th>Lead source</th><th>Status</th><th className="rf-num">Value</th><th style={{ width: 260 }}>Referrer</th></tr></thead>
                <tbody>
                  {leads.map((l) => (
                    <tr key={l.customerId}>
                      <td><div className="rf-name">{l.name || '—'}</div><div className="rf-sub"><span className="rf-code">{l.customerId}</span> {l.entryDate}</div></td>
                      <td>{l.leadSource}</td>
                      <td><span className={`rf-pill ${l.status === 'Order Confirmed' ? 'green' : /lost/i.test(l.status) ? 'red' : 'blue'}`}>{l.status || '—'}</span></td>
                      <td className="rf-num">{rupees(l.orderValue || l.quotationValue)}</td>
                      <td>
                        <select className="rf-select" style={{ width: '100%' }} value="" onChange={(e) => linkLead(l, e.target.value)}>
                          <option value="">Choose a referrer…</option>
                          {referrers.filter((r) => r.active).map((r) => <option key={r.code} value={r.code}>{r.name} ({r.type})</option>)}
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : null}

      {tab === 'rates' ? (
        <div className="rf-panel"><RatesPanel canEdit={canManageMoney} onSaved={loadAll} /></div>
      ) : null}

      {adding ? (
        <ReferrerFormModal types={types} canManageMoney={canManageMoney} onClose={() => setAdding(false)} onSaved={() => { setAdding(false); loadAll(); }} />
      ) : null}
      {openCode ? (
        <ReferrerDetailModal code={openCode} types={types} canManageMoney={canManageMoney} onClose={() => setOpenCode(null)} onChanged={loadAll} />
      ) : null}

      <ConfirmDialog
        isOpen={Boolean(unsettledConfirm)}
        title="Unsettled Order Balance"
        message={unsettledConfirm ? `${unsettledConfirm.count} selected order${unsettledConfirm.count === 1 ? '' : 's'} still have a pending balance of ${rupees(unsettledConfirm.balance)}. Approve commission anyway?` : ''}
        confirmLabel="Approve Anyway"
        tone="warning"
        onCancel={() => setUnsettledConfirm(null)}
        onConfirm={runApproveSelected}
      />
    </div>
  );
};
