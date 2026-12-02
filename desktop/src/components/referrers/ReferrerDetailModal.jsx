import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Handshake, Banknote, CheckCircle2, Pencil, FileDown, MessageCircle, Undo2, SlidersHorizontal, Ban, AlertTriangle } from 'lucide-react';
import { api } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { useBranding } from '../../context/BrandingContext';
import { RfModal } from './RfModal';
import { ReasonDialog } from './ReasonDialog';
import { PayoutModal } from './PayoutModal';
import { ReferrerFormModal } from './ReferrerFormModal';
import { COMMISSION_STATUS, PAYMENT_MODES, describeRule, rupees, shortDate, whatsappLink } from './referralUtils';

const pdfMoney = (n) => `Rs. ${Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
const modeLabel = (mode) => PAYMENT_MODES.find((m) => m.value === mode)?.label || mode;

export const ReferrerDetailModal = ({ code, canManageMoney, types, onClose, onChanged }) => {
  const toast = useToast();
  const { branding } = useBranding() || {};
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [tab, setTab] = useState('commission');
  const [dialog, setDialog] = useState(null); // { kind, ... }

  const load = useCallback(async () => {
    try {
      setData((await api.getReferrer(code)).data);
      setError('');
    } catch (err) {
      setError(err.message || 'Could not load this referrer.');
    }
  }, [code]);

  useEffect(() => {
    load();
  }, [load]);

  const changed = async () => {
    await load();
    onChanged?.();
  };

  const r = data?.referrer;
  const activeCommissions = useMemo(() => (data?.commissions || []).filter((c) => c.status !== 'cancelled'), [data]);
  const pendingCount = (data?.commissions || []).filter((c) => c.status === 'pending').length;

  const approveAll = async () => {
    try {
      const res = await api.approveCommissions({ referrerCode: code });
      (res.skipped?.length ? toast.warning : toast.success)(`${res.message}${res.skipped?.length ? ` ${res.skipped.length} skipped: ${res.skipped[0].reason}.` : ''}`, 'Commission');
      await changed();
    } catch (err) {
      toast.error(err.message);
    }
  };

  const approveOne = async (c) => {
    try {
      const res = await api.approveCommissions({ ids: [c._id] });
      (res.approved ? toast.success : toast.warning)(res.approved ? res.message : res.skipped?.[0]?.reason || 'Not approved', 'Commission');
      await changed();
    } catch (err) {
      toast.error(err.message);
    }
  };

  const printStatement = async (action) => {
    const appName = branding?.appName || 'Showroom';
    const ledger = [
      ...activeCommissions.map((c) => ({ date: c.orderDate || String(c.createdAt).slice(0, 10), sort: 1, kind: 'commission', c })),
      ...data.payouts.filter((p) => !p.voided).map((p) => ({ date: p.date, sort: 2, kind: 'payout', p })),
    ].sort((a, b) => (a.date === b.date ? a.sort - b.sort : a.date < b.date ? -1 : 1));

    let balance = 0;
    const rows = ledger.map((entry) => {
      if (entry.kind === 'commission') {
        const approved = entry.c.status === 'approved';
        if (approved) balance += entry.c.amount;
        return {
          date: shortDate(entry.date),
          details: `${entry.c.customerName || entry.c.customerId}${approved ? '' : ' (awaiting approval)'}`,
          order: pdfMoney(entry.c.orderValue),
          commission: pdfMoney(entry.c.amount),
          paid: '',
          balance: pdfMoney(balance),
        };
      }
      balance -= entry.p.amount;
      return { date: shortDate(entry.date), details: `Paid by ${modeLabel(entry.p.mode)}${entry.p.reference ? ` (${entry.p.reference})` : ''}`, order: '', commission: '', paid: pdfMoney(entry.p.amount), balance: pdfMoney(balance) };
    });
    if (rows.length === 0) return toast.warning('There is nothing to put in a statement yet.');

    const { generatePdfReport } = await import('../../utils/reportPdfGenerator');
    generatePdfReport({
      reportTitle: `Commission Statement: ${r.name}`,
      subtitle: `${r.code} | ${r.type}${r.firm ? ` | ${r.firm}` : ''} | ${r.phone}`,
      branding,
      filtersText: `As on ${shortDate(new Date())}`,
      summaryCards: [
        { label: 'Orders brought', value: r.orders, color: '#2563EB' },
        { label: 'Commission earned', value: pdfMoney(r.earned), color: '#7C3AED' },
        { label: 'Paid so far', value: pdfMoney(r.paid), color: '#059669' },
        { label: 'Balance to pay', value: pdfMoney(r.owed), color: r.owed > 0 ? '#D97706' : '#475569' },
      ],
      columns: [
        { header: 'Date', dataKey: 'date', width: 22, align: 'center' },
        { header: 'Details', dataKey: 'details', width: 50, align: 'left' },
        { header: 'Order value', dataKey: 'order', width: 26, align: 'right' },
        { header: 'Commission', dataKey: 'commission', width: 26, align: 'right' },
        { header: 'Paid', dataKey: 'paid', width: 24, align: 'right' },
        { header: 'Balance', dataKey: 'balance', width: 26, align: 'right' },
      ],
      rows,
      footRow: ['', 'Total', pdfMoney(activeCommissions.reduce((s, c) => s + c.orderValue, 0)), pdfMoney(r.earned), pdfMoney(r.paid), pdfMoney(r.owed)],
      fileName: `Commission_${r.code}_${new Date().toISOString().split('T')[0]}.pdf`,
      action,
    });
    toast.success(`Statement ${action === 'download' ? 'downloaded' : 'ready'}.`);
  };

  const sendWhatsApp = () => {
    const appName = branding?.appName || 'our showroom';
    const text =
      `Hello ${r.name},\n\nYour commission summary from ${appName}:\n` +
      `Orders brought: ${r.orders}\nCommission earned: ${rupees(r.earned)}\nPaid so far: ${rupees(r.paid)}\nBalance to pay: ${rupees(Math.max(0, r.owed))}\n\nThank you for your support.`;
    window.open(whatsappLink(r.phone, text), '_blank');
  };

  if (error) {
    return (
      <RfModal title="Referrer" icon={Handshake} width={520} onClose={onClose}>
        <div className="rf-note red">{error}</div>
      </RfModal>
    );
  }
  if (!data) {
    return (
      <RfModal title="Loading…" icon={Handshake} width={900} onClose={onClose}>
        <div className="rf-empty">Loading referrer details…</div>
      </RfModal>
    );
  }

  return (
    <>
      <RfModal
        title={r.name}
        subtitle={`${r.code} · ${r.type}${r.firm ? ` · ${r.firm}` : ''} · ${r.phone}${r.area ? ` · ${r.area}` : ''}`}
        icon={Handshake}
        width={980}
        onClose={onClose}
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setDialog({ kind: 'edit' })}><Pencil size={15} /> Edit</button>
            <button type="button" className="btn btn-secondary" onClick={sendWhatsApp}><MessageCircle size={15} /> WhatsApp summary</button>
            <button type="button" className="btn btn-secondary" onClick={() => printStatement('download')}><FileDown size={15} /> Statement (PDF)</button>
            {canManageMoney && pendingCount > 0 ? (
              <button type="button" className="btn btn-secondary" onClick={approveAll}><CheckCircle2 size={15} /> Approve all ({pendingCount})</button>
            ) : null}
            {canManageMoney ? (
              <button type="button" className="btn btn-primary" onClick={() => setDialog({ kind: 'pay' })}><Banknote size={15} /> Record payment</button>
            ) : null}
          </>
        }
      >
        {!r.verified ? (
          <div className="rf-note amber">
            <AlertTriangle size={14} style={{ verticalAlign: '-2px', marginRight: 6 }} />
            This referrer was added by staff and has not been confirmed. No commission can be approved or paid until the owner confirms them (Edit → Confirmed as genuine).
          </div>
        ) : null}
        {!r.active ? <div className="rf-note blue">This referrer is switched off and is no longer offered on the lead form.</div> : null}
        {r.needsReview > 0 ? <div className="rf-note amber">{r.needsReview} approved commission{r.needsReview === 1 ? ' has' : 's have'} changed since approval. Please check the amounts.</div> : null}
        {r.owed < 0 ? <div className="rf-note red">Paid {rupees(-r.owed)} more than the approved commission (an order was cancelled or reduced after payment).</div> : null}

        <div className="rf-detail-stats">
          <div className="rf-mini"><b>{r.leads}</b><span>Leads brought</span></div>
          <div className="rf-mini"><b>{r.orders}</b><span>Orders</span></div>
          <div className="rf-mini"><b>{rupees(r.orderValue)}</b><span>Order value</span></div>
          <div className="rf-mini"><b>{rupees(r.earned)}</b><span>Commission earned</span></div>
          <div className="rf-mini"><b>{rupees(r.paid)}</b><span>Paid</span></div>
          <div className={`rf-mini ${r.owed > 0 ? 'is-owed' : ''}`}><b>{rupees(r.owed)}</b><span>Balance owed</span></div>
        </div>
        {canManageMoney ? <div className="rf-sub">Rate: {r.rule?.mode && r.rule.mode !== 'default' ? describeRule(r.rule) : `standard rate for ${r.type}s (see Rates & rules)`}</div> : null}

        <div className="rf-tabs">
          {[['commission', 'Commission', (data.commissions || []).length], ['leads', 'Leads', data.leads.length], ['payments', 'Payments', data.payouts.length]].map(([id, label, count]) => (
            <button key={id} type="button" className={`rf-tab ${tab === id ? 'is-active' : ''}`} onClick={() => setTab(id)}>
              {label} <span className="rf-tab-count">{count}</span>
            </button>
          ))}
        </div>

        {tab === 'leads' ? (
          data.leads.length === 0 ? (
            <div className="rf-empty"><strong>No leads yet</strong>Choose this person under "Referred By" when saving a lead.</div>
          ) : (
            <div className="rf-table-wrap">
              <table className="rf-table">
                <thead><tr><th>Customer</th><th>Date</th><th>Status</th><th>Salesperson</th><th className="rf-num">Quotation</th><th className="rf-num">Order</th></tr></thead>
                <tbody>
                  {data.leads.map((l) => (
                    <tr key={l.customerId}>
                      <td><div className="rf-name">{l.name || '—'}</div><div className="rf-sub"><span className="rf-code">{l.customerId}</span> {l.phone}</div></td>
                      <td>{l.entryDate || '—'}</td>
                      <td><span className={`rf-pill ${l.status === 'Order Confirmed' ? 'green' : /lost/i.test(l.status) ? 'red' : 'blue'}`}>{l.status || '—'}</span></td>
                      <td>{l.salesperson || '—'}</td>
                      <td className="rf-num">{l.quotationValue ? rupees(l.quotationValue) : '—'}</td>
                      <td className="rf-num">{l.orderValue ? rupees(l.orderValue) : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : null}

        {tab === 'commission' ? (
          data.commissions.length === 0 ? (
            <div className="rf-empty"><strong>No commission yet</strong>It appears here when a lead from this referrer becomes a confirmed order.</div>
          ) : (
            <div className="rf-table-wrap">
              <table className="rf-table">
                <thead><tr><th>Order</th><th>Date</th><th className="rf-num">Order value</th><th className="rf-num">Commission</th><th>Status</th>{canManageMoney ? <th /> : null}</tr></thead>
                <tbody>
                  {data.commissions.map((c) => {
                    const look = COMMISSION_STATUS[c.status] || COMMISSION_STATUS.pending;
                    return (
                      <tr key={c._id} style={c.status === 'cancelled' ? { opacity: 0.6 } : undefined}>
                        <td>
                          <div className="rf-name">{c.customerName || '—'}</div>
                          <div className="rf-sub"><span className="rf-code">{c.customerId}</span>{c.rule?.source === 'manual' ? ' · special amount' : ''}{c.cancelReason ? ` · ${c.cancelReason}` : ''}</div>
                        </td>
                        <td>{shortDate(c.orderDate)}</td>
                        <td className="rf-num">{rupees(c.orderValue)}</td>
                        <td className="rf-num"><b>{rupees(c.amount)}</b></td>
                        <td>
                          <span className={`rf-pill ${look.tone}`}>{look.label}</span>
                          {c.needsReview ? <span className="rf-pill amber" style={{ marginLeft: 6 }}>Check</span> : null}
                        </td>
                        {canManageMoney ? (
                          <td>
                            <div className="rf-actions">
                              {c.status === 'pending' ? <button type="button" className="rf-icon-btn" title="Approve for payment" onClick={() => approveOne(c)}><CheckCircle2 size={15} /></button> : null}
                              {c.status === 'approved' ? <button type="button" className="rf-icon-btn" title="Withdraw approval" onClick={() => setDialog({ kind: 'unapprove', c })}><Undo2 size={15} /></button> : null}
                              {c.status !== 'cancelled' ? <button type="button" className="rf-icon-btn" title="Set a special amount" onClick={() => setDialog({ kind: 'amount', c })}><SlidersHorizontal size={15} /></button> : null}
                            </div>
                          </td>
                        ) : null}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )
        ) : null}

        {tab === 'payments' ? (
          data.payouts.length === 0 ? (
            <div className="rf-empty"><strong>Nothing paid yet</strong>Payments you record appear here.</div>
          ) : (
            <div className="rf-table-wrap">
              <table className="rf-table">
                <thead><tr><th>Date</th><th>Paid by</th><th>Reference</th><th className="rf-num">Amount</th><th>By</th>{canManageMoney ? <th /> : null}</tr></thead>
                <tbody>
                  {data.payouts.map((p) => (
                    <tr key={p._id} style={p.voided ? { opacity: 0.55 } : undefined}>
                      <td>{shortDate(p.date)}</td>
                      <td>{modeLabel(p.mode)}{p.note ? <div className="rf-sub">{p.note}</div> : null}</td>
                      <td>{p.reference || '—'}{p.voided ? <div className="rf-sub" style={{ color: '#B91C1C' }}>Cancelled: {p.voidReason}</div> : null}</td>
                      <td className="rf-num" style={p.voided ? { textDecoration: 'line-through' } : undefined}><b>{rupees(p.amount)}</b></td>
                      <td>{p.createdBy?.name || '—'}</td>
                      {canManageMoney ? (
                        <td>
                          <div className="rf-actions">
                            {!p.voided ? <button type="button" className="rf-icon-btn is-danger" title="Cancel this payment" onClick={() => setDialog({ kind: 'void', p })}><Ban size={15} /></button> : null}
                          </div>
                        </td>
                      ) : null}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : null}
      </RfModal>

      {dialog?.kind === 'edit' ? (
        <ReferrerFormModal referrer={r} types={types} canManageMoney={canManageMoney} onClose={() => setDialog(null)} onSaved={async () => { setDialog(null); await changed(); }} />
      ) : null}
      {dialog?.kind === 'pay' ? (
        <PayoutModal referrer={r} onClose={() => setDialog(null)} onSaved={async () => { setDialog(null); setTab('payments'); await changed(); }} />
      ) : null}
      {dialog?.kind === 'void' ? (
        <ReasonDialog
          title="Cancel this payment?"
          message={`The ${rupees(dialog.p.amount)} payment will stay on record but stop counting as paid.`}
          confirmLabel="Cancel payment"
          danger
          onClose={() => setDialog(null)}
          onConfirm={async ({ reason }) => {
            await api.voidReferrerPayout(dialog.p._id, reason);
            toast.success('Payment cancelled.');
            setDialog(null);
            await changed();
          }}
        />
      ) : null}
      {dialog?.kind === 'unapprove' ? (
        <ReasonDialog
          title="Withdraw approval?"
          message="The commission goes back to waiting for approval and no longer counts as owed."
          confirmLabel="Withdraw"
          onClose={() => setDialog(null)}
          onConfirm={async ({ reason }) => {
            await api.unapproveCommission(dialog.c._id, reason);
            setDialog(null);
            await changed();
          }}
        />
      ) : null}
      {dialog?.kind === 'amount' ? (
        <ReasonDialog
          title="Set a special amount"
          message={`The normal commission for ${dialog.c.customerName || dialog.c.customerId} is calculated from the rate. Enter a different amount for this order only.`}
          withAmount
          allowBlankAmount
          initialAmount={dialog.c.rule?.source === 'manual' ? dialog.c.amount : ''}
          confirmLabel="Save amount"
          onClose={() => setDialog(null)}
          onConfirm={async ({ reason, amount }) => {
            await api.setCommissionAmount(dialog.c._id, { amount, note: reason });
            toast.success('Commission updated.');
            setDialog(null);
            await changed();
          }}
        />
      ) : null}
    </>
  );
};
