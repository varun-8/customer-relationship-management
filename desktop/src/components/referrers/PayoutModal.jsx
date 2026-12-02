import React, { useState } from 'react';
import { Banknote } from 'lucide-react';
import { api } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { RfModal } from './RfModal';
import { PAYMENT_MODES, rupees } from './referralUtils';

const today = () => {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

/** Record money paid to a referrer. Starts with the full amount owed. */
export const PayoutModal = ({ referrer, onClose, onSaved }) => {
  const toast = useToast();
  const owed = Math.max(0, Number(referrer.owed) || 0);
  const [amount, setAmount] = useState(owed > 0 ? String(owed) : '');
  const [date, setDate] = useState(today());
  const [mode, setMode] = useState('cash');
  const [reference, setReference] = useState('');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const value = Number(amount);
  const submit = async (e) => {
    e.preventDefault();
    setError('');
    if (!Number.isFinite(value) || value <= 0) return setError('Enter an amount more than zero.');
    setSaving(true);
    try {
      const res = await api.createReferrerPayout(referrer.code, { amount: value, date, mode, reference, note });
      toast.success(res.message, 'Payment recorded');
      onSaved(res);
    } catch (err) {
      setError(err.message || 'Could not record the payment.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <RfModal
      title={`Pay ${referrer.name}`}
      subtitle={`${referrer.code} · approved commission still to pay: ${rupees(owed)}`}
      icon={Banknote}
      width={480}
      busy={saving}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={onClose} disabled={saving}>Cancel</button>
          <button type="submit" form="rf-payout-form" className="btn btn-primary" disabled={saving}>{saving ? 'Saving…' : 'Record payment'}</button>
        </>
      }
    >
      <form id="rf-payout-form" onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        {error ? <div className="rf-note red">{error}</div> : null}
        {owed <= 0 ? <div className="rf-note amber">Nothing is owed right now. Approve their commission first, or this will be an advance.</div> : null}
        {owed > 0 && value > owed ? <div className="rf-note amber">This is {rupees(value - owed)} more than what is owed. It will count as an advance.</div> : null}
        <div className="rf-grid-2">
          <div className="rf-field">
            <label>Amount (₹) *</label>
            <input className="rf-input" type="number" min="0" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} autoFocus />
          </div>
          <div className="rf-field">
            <label>Date</label>
            <input className="rf-input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </div>
        </div>
        <div className="rf-grid-2">
          <div className="rf-field">
            <label>Paid by</label>
            <select className="rf-select" value={mode} onChange={(e) => setMode(e.target.value)}>
              {PAYMENT_MODES.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
            </select>
          </div>
          <div className="rf-field">
            <label>Reference (UPI id, cheque no.)</label>
            <input className="rf-input" value={reference} onChange={(e) => setReference(e.target.value)} placeholder="Optional" />
          </div>
        </div>
        <div className="rf-field">
          <label>Note</label>
          <textarea className="rf-textarea" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Optional" />
        </div>
        <div className="rf-hint">A payment cannot be deleted later, only cancelled with a reason, so the record always stays honest.</div>
      </form>
    </RfModal>
  );
};
