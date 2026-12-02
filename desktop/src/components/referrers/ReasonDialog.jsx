import React, { useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { RfModal } from './RfModal';

/**
 * Asks for a short reason (and optionally an amount) before a money change.
 * `onConfirm({ reason, amount })` may be async and throw; the message is shown in the dialog.
 */
export const ReasonDialog = ({ title, message, confirmLabel = 'Confirm', danger = false, withAmount = false, amountLabel = 'Amount (₹)', initialAmount = '', allowBlankAmount = false, onConfirm, onClose }) => {
  const [reason, setReason] = useState('');
  const [amount, setAmount] = useState(String(initialAmount ?? ''));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    if (reason.trim().length < 3) return setError('Write a short reason (at least 3 letters).');
    if (withAmount && !(allowBlankAmount && amount === '') && !(Number(amount) >= 0 && amount !== '')) return setError('Enter an amount of zero or more.');
    setBusy(true);
    try {
      await onConfirm({ reason: reason.trim(), amount: amount === '' ? null : Number(amount) });
    } catch (err) {
      setError(err.message || 'That did not work.');
      setBusy(false);
    }
  };

  return (
    <RfModal
      title={title}
      icon={AlertTriangle}
      width={460}
      busy={busy}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={onClose} disabled={busy}>Cancel</button>
          <button type="submit" form="rf-reason-form" className="btn btn-primary" style={danger ? { background: '#DC2626', borderColor: '#DC2626' } : undefined} disabled={busy}>
            {busy ? 'Please wait…' : confirmLabel}
          </button>
        </>
      }
    >
      <form id="rf-reason-form" onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {message ? <div style={{ fontSize: 13, color: '#334155' }}>{message}</div> : null}
        {error ? <div className="rf-note red">{error}</div> : null}
        {withAmount ? (
          <div className="rf-field">
            <label>{amountLabel}</label>
            <input className="rf-input" type="number" min="0" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} autoFocus />
            {allowBlankAmount ? <div className="rf-hint">Leave empty to go back to the normal rate.</div> : null}
          </div>
        ) : null}
        <div className="rf-field">
          <label>Reason *</label>
          <textarea className="rf-textarea" value={reason} onChange={(e) => setReason(e.target.value)} autoFocus={!withAmount} placeholder="Kept on record" />
        </div>
      </form>
    </RfModal>
  );
};
