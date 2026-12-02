import React from 'react';
import { Plus, Trash2 } from 'lucide-react';
import './referrers.css';

/**
 * Edits one commission rate: a percentage, a fixed amount, or different rates by order value.
 * With `allowDefault` there is also "standard rate for their type" (used on a single referrer).
 */
export const RuleEditor = ({ value, onChange, allowDefault = false, disabled = false }) => {
  const set = (patch) => onChange({ ...value, ...patch });
  const setBand = (index, patch) => set({ slabs: value.slabs.map((s, i) => (i === index ? { ...s, ...patch } : s)) });

  return (
    <div className="rf-bands">
      <div className="rf-grid-2">
        <div className="rf-field">
          <label>How is it paid?</label>
          <select className="rf-select" value={value.mode} disabled={disabled} onChange={(e) => set({ mode: e.target.value })}>
            {allowDefault ? <option value="default">Standard rate for their type</option> : null}
            <option value="percent">A percentage of the order</option>
            <option value="flat">A fixed amount per order</option>
            <option value="slab">Different rates by order value</option>
          </select>
        </div>
        {value.mode === 'percent' || value.mode === 'flat' ? (
          <div className="rf-field">
            <label>{value.mode === 'percent' ? 'Percentage (%)' : 'Amount per order (₹)'}</label>
            <input className="rf-input" type="number" min="0" step="0.01" value={value.rate} disabled={disabled} onChange={(e) => set({ rate: e.target.value })} />
          </div>
        ) : null}
      </div>

      {value.mode === 'slab' ? (
        <div className="rf-bands">
          <div className="rf-hint" style={{ marginTop: 0 }}>
            The band with the highest "from" value that is not above the order decides the rate.
          </div>
          {value.slabs.map((band, i) => (
            <div className="rf-band" key={i}>
              <input className="rf-input" type="number" min="0" placeholder="Orders from (₹)" value={band.from} disabled={disabled} onChange={(e) => setBand(i, { from: e.target.value })} />
              <select className="rf-select" value={band.mode} disabled={disabled} onChange={(e) => setBand(i, { mode: e.target.value })}>
                <option value="percent">% of order</option>
                <option value="flat">₹ fixed</option>
              </select>
              <input className="rf-input" type="number" min="0" step="0.01" placeholder="Rate" value={band.rate} disabled={disabled} onChange={(e) => setBand(i, { rate: e.target.value })} />
              <button
                type="button"
                className="rf-icon-btn is-danger"
                disabled={disabled || value.slabs.length <= 1}
                title="Remove this band"
                onClick={() => set({ slabs: value.slabs.filter((_, idx) => idx !== i) })}
              >
                <Trash2 size={14} />
              </button>
            </div>
          ))}
          <div>
            <button type="button" className="btn btn-secondary rf-btn-sm" disabled={disabled} onClick={() => set({ slabs: [...value.slabs, { from: '', mode: 'percent', rate: '' }] })}>
              <Plus size={14} /> Add a band
            </button>
          </div>
        </div>
      ) : null}

      {value.mode !== 'default' ? (
        <div className="rf-field">
          <label>Most one order can earn (optional)</label>
          <input className="rf-input" type="number" min="0" placeholder="No limit" value={value.cap} disabled={disabled} onChange={(e) => set({ cap: e.target.value })} />
        </div>
      ) : null}
    </div>
  );
};
