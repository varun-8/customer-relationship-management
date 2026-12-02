import React, { useState } from 'react';
import { UserPlus, UserCog } from 'lucide-react';
import { api } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { RfModal } from './RfModal';
import { RuleEditor } from './RuleEditor';
import { emptyRule, ruleFromServer, ruleToPayload } from './referralUtils';

/** Add a referrer, or edit one. Rates and "confirmed" are only shown to the owner and admins. */
export const ReferrerFormModal = ({ referrer = null, types = [], canManageMoney = false, onClose, onSaved, onDuplicate }) => {
  const toast = useToast();
  const editing = Boolean(referrer);
  const [form, setForm] = useState({
    name: referrer?.name || '',
    phone: referrer?.phone || '',
    type: referrer?.type || types[0] || 'Architect',
    firm: referrer?.firm || '',
    area: referrer?.area || '',
    upiId: referrer?.upiId || '',
    notes: referrer?.notes || '',
    active: referrer?.active !== false,
    verified: referrer?.verified !== false,
  });
  const [ownRate, setOwnRate] = useState(referrer?.rule && referrer.rule.mode !== 'default' ? ruleFromServer(referrer.rule) : { ...emptyRule(), mode: 'default' });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const set = (patch) => setForm((f) => ({ ...f, ...patch }));
  const typeOptions = [...new Set([...(types || []), form.type].filter(Boolean))];

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    if (!form.name.trim()) return setError('Enter the referrer\'s name.');
    if (String(form.phone).replace(/\D/g, '').length < 10) return setError('Enter a 10-digit mobile number.');
    setSaving(true);
    try {
      const body = { ...form };
      if (editing && canManageMoney) {
        body.rule = ownRate.mode === 'default' ? { mode: 'default' } : ruleToPayload(ownRate);
      }
      if (!editing || !canManageMoney) {
        delete body.verified;
      }
      const res = editing ? await api.updateReferrer(referrer.code, body) : await api.createReferrer(body);
      toast.success(res.message || 'Saved.', editing ? 'Referrer updated' : 'Referrer added');
      onSaved(res.data);
    } catch (err) {
      if (err.status === 409 && err.data?.existing && onDuplicate) {
        onDuplicate(err.data.existing);
        return;
      }
      setError(err.message || 'Could not save.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <RfModal
      title={editing ? `Edit ${referrer.name}` : 'Add a referrer'}
      subtitle={editing ? referrer.code : 'An architect, engineer, mason or contractor who sends you customers'}
      icon={editing ? UserCog : UserPlus}
      width={600}
      busy={saving}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={onClose} disabled={saving}>Cancel</button>
          <button type="submit" form="rf-referrer-form" className="btn btn-primary" disabled={saving}>{saving ? 'Saving…' : editing ? 'Save changes' : 'Add referrer'}</button>
        </>
      }
    >
      <form id="rf-referrer-form" onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        {error ? <div className="rf-note red">{error}</div> : null}
        <div className="rf-grid-2">
          <div className="rf-field">
            <label>Name *</label>
            <input className="rf-input" value={form.name} onChange={(e) => set({ name: e.target.value })} autoFocus placeholder="e.g. Er. Anand Kumar" />
          </div>
          <div className="rf-field">
            <label>Mobile number *</label>
            <input className="rf-input" value={form.phone} onChange={(e) => set({ phone: e.target.value })} placeholder="10-digit number" inputMode="tel" />
          </div>
        </div>
        <div className="rf-grid-2">
          <div className="rf-field">
            <label>Type</label>
            <select className="rf-select" value={form.type} onChange={(e) => set({ type: e.target.value })}>
              {typeOptions.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </div>
          <div className="rf-field">
            <label>Firm or company</label>
            <input className="rf-input" value={form.firm} onChange={(e) => set({ firm: e.target.value })} placeholder="Optional" />
          </div>
        </div>
        <div className="rf-grid-2">
          <div className="rf-field">
            <label>Area</label>
            <input className="rf-input" value={form.area} onChange={(e) => set({ area: e.target.value })} placeholder="Optional" />
          </div>
          <div className="rf-field">
            <label>UPI ID (for paying them)</label>
            <input className="rf-input" value={form.upiId} onChange={(e) => set({ upiId: e.target.value })} placeholder="Optional" />
          </div>
        </div>
        <div className="rf-field">
          <label>Notes</label>
          <textarea className="rf-textarea" value={form.notes} onChange={(e) => set({ notes: e.target.value })} placeholder="Anything worth remembering" />
        </div>

        {editing ? (
          <div className="rf-toggle">
            <div>
              <strong>Active</strong>
              <span>Switch off to stop offering this person on the lead form. Their history stays.</span>
            </div>
            <input type="checkbox" checked={form.active} onChange={(e) => set({ active: e.target.checked })} style={{ width: 18, height: 18 }} />
          </div>
        ) : null}

        {editing && canManageMoney ? (
          <>
            <div className="rf-toggle">
              <div>
                <strong>Confirmed as genuine</strong>
                <span>Commission can only be approved and paid for confirmed referrers.</span>
              </div>
              <input type="checkbox" checked={form.verified} onChange={(e) => set({ verified: e.target.checked })} style={{ width: 18, height: 18 }} />
            </div>
            <div className="rf-rate-card">
              <h4>Commission rate for this person</h4>
              <RuleEditor value={ownRate} onChange={setOwnRate} allowDefault />
              <div className="rf-hint">Leave on "Standard rate" to use the rate for their type. Changing this updates their commission that is still waiting for approval.</div>
            </div>
          </>
        ) : null}
      </form>
    </RfModal>
  );
};
