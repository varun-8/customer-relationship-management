import React, { useEffect, useState } from 'react';
import { Save, Plus, X } from 'lucide-react';
import { api } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { RuleEditor } from './RuleEditor';
import { describeRule, emptyRule, ruleFromServer, ruleToPayload } from './referralUtils';

/** Default commission rates for each type of referrer, and the rules that apply to everyone. */
export const RatesPanel = ({ canEdit, onSaved }) => {
  const toast = useToast();
  const [settings, setSettings] = useState(null);
  const [types, setTypes] = useState([]);
  const [rates, setRates] = useState({}); // type -> editor rule
  const [fallback, setFallback] = useState(emptyRule());
  const [startDate, setStartDate] = useState('');
  const [minOrder, setMinOrder] = useState('');
  const [enabled, setEnabled] = useState(true);
  const [newType, setNewType] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const fill = (s) => {
    setSettings(s);
    setTypes(s.types || []);
    setRates(Object.fromEntries((s.types || []).map((t) => [t, s.defaults?.[t] ? ruleFromServer(s.defaults[t]) : { ...emptyRule(), rate: '' }])));
    setFallback(ruleFromServer(s.fallback));
    setStartDate(s.startDate || '');
    setMinOrder(s.minOrderValue ? String(s.minOrderValue) : '');
    setEnabled(s.enabled !== false);
  };

  useEffect(() => {
    api.getCommissionSettings().then((res) => fill(res.data)).catch((e) => setError(e.message));
  }, []);

  const save = async () => {
    setError('');
    setSaving(true);
    try {
      const defaults = {};
      for (const type of types) {
        const rule = rates[type];
        if (rule && !(rule.mode !== 'slab' && (rule.rate === '' || rule.rate === null))) defaults[type] = ruleToPayload(rule);
      }
      const res = await api.updateCommissionSettings({
        enabled,
        types,
        defaults,
        fallback: ruleToPayload(fallback),
        startDate,
        minOrderValue: Number(minOrder) || 0,
      });
      fill(res.data);
      toast.success(res.message, 'Commission rates');
      onSaved?.();
    } catch (err) {
      setError(err.message || 'Could not save.');
    } finally {
      setSaving(false);
    }
  };

  const addType = () => {
    const name = newType.trim();
    if (!name || types.includes(name)) return;
    setTypes([...types, name]);
    setRates({ ...rates, [name]: { ...emptyRule(), rate: '' } });
    setNewType('');
  };

  const removeType = (type) => {
    setTypes(types.filter((t) => t !== type));
    const { [type]: _gone, ...rest } = rates;
    setRates(rest);
  };

  if (!settings) return <div className="rf-empty">{error || 'Loading rates…'}</div>;

  return (
    <div className="rf-rates-grid">
      {error ? <div className="rf-note red">{error}</div> : null}
      {!canEdit ? <div className="rf-note blue">Only the owner or an admin can change commission rates. You can see them here.</div> : null}

      <div className="rf-toggle">
        <div>
          <strong>Track referrers and commission</strong>
          <span>Switch off to hide the "Referred By" field from the lead form. Nothing is deleted.</span>
        </div>
        <input type="checkbox" checked={enabled} disabled={!canEdit} onChange={(e) => setEnabled(e.target.checked)} style={{ width: 18, height: 18 }} />
      </div>

      <div className="rf-grid-2">
        <div className="rf-rate-card">
          <h4>Only count leads entered from</h4>
          <input className="rf-input" type="date" value={startDate} disabled={!canEdit} onChange={(e) => setStartDate(e.target.value)} />
          <div className="rf-hint">Leads entered before this date never earn commission. Leave empty to count every lead you link to a referrer.</div>
        </div>
        <div className="rf-rate-card">
          <h4>Smallest order that earns commission (₹)</h4>
          <input className="rf-input" type="number" min="0" placeholder="No minimum" value={minOrder} disabled={!canEdit} onChange={(e) => setMinOrder(e.target.value)} />
          <div className="rf-hint">Orders below this earn nothing, whoever referred them.</div>
        </div>
      </div>

      <div className="rf-rate-card">
        <h4>Rate for any type without its own rate</h4>
        <RuleEditor value={fallback} onChange={setFallback} disabled={!canEdit} />
      </div>

      {types.map((type) => (
        <div className="rf-rate-card" key={type}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
            <h4>{type}</h4>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span className="rf-sub">{settings.defaults?.[type] ? describeRule(settings.defaults[type]) : 'Uses the rate above'}</span>
              {canEdit ? <button type="button" className="rf-icon-btn is-danger" title="Remove this type" onClick={() => removeType(type)}><X size={14} /></button> : null}
            </div>
          </div>
          <RuleEditor value={rates[type] || emptyRule()} onChange={(rule) => setRates({ ...rates, [type]: rule })} disabled={!canEdit} />
        </div>
      ))}

      {canEdit ? (
        <div className="rf-toolbar" style={{ border: '1px solid var(--border-default)', borderRadius: 14 }}>
          <input className="rf-input" placeholder="Add another type, e.g. Plumber" value={newType} onChange={(e) => setNewType(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addType())} />
          <button type="button" className="btn btn-secondary rf-btn-sm" onClick={addType}><Plus size={14} /> Add type</button>
          <div className="rf-spacer" />
          <button type="button" className="btn btn-primary" onClick={save} disabled={saving}><Save size={15} /> {saving ? 'Saving…' : 'Save rates'}</button>
        </div>
      ) : null}
      {canEdit ? <div className="rf-hint">Saving updates every commission that is still waiting for approval. Approved commission, and amounts you set by hand, are never changed.</div> : null}
    </div>
  );
};
