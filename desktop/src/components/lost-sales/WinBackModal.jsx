import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, RotateCcw, Target, CalendarClock, Handshake, Scale, ShieldCheck, PencilLine } from 'lucide-react';
import { useEscapeKey } from '../../hooks/useEscapeKey';
import './lostSales.css';

const inr = (n) => `₹${Math.round(Number(n) || 0).toLocaleString('en-IN')}`;
const pad = (n) => String(n).padStart(2, '0');
const dayStr = (offset = 0) => {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

// Counter-offer options from the logged rival price gap
const buildOptions = (quote, gapRaw) => {
  const q = Math.max(Number(quote) || 0, 0);
  const gap = Math.min(Math.max(Number(gapRaw) || 0, 0), q);
  const pct = (a) => (q > 0 ? Math.round((a / q) * 1000) / 10 : 0);
  const options = [];
  if (gap > 0) {
    options.push({ key: 'match', icon: Scale, title: 'Match rival price', hint: 'Win on price', value: q - gap, off: gap, pct: pct(gap) });
    const half = Math.round(gap / 2 / 100) * 100;
    if (half > 0 && half < gap) {
      options.push({ key: 'halfway', icon: Handshake, title: 'Meet halfway', hint: 'Protect margin', value: q - half, off: half, pct: pct(half) });
    }
  }
  options.push({ key: 'hold', icon: ShieldCheck, title: 'Hold price, add value', hint: 'Free delivery, service', value: q, off: 0, pct: 0 });
  return options;
};

export const WinBackModal = ({ record, onClose, onConfirm }) => {
  useEscapeKey(Boolean(record), onClose);
  const quote = Number(record?.quoteValue) || 0;
  const gap = Number(record?.priceDifference) || 0;
  const options = useMemo(() => buildOptions(quote, gap), [quote, gap]);

  const [strategy, setStrategy] = useState(options[0]?.key || 'hold');
  const [customValue, setCustomValue] = useState('');
  const [followUpDate, setFollowUpDate] = useState(dayStr(0));
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  if (!record) return null;

  const picked = options.find((o) => o.key === strategy);
  const customNum = Number(customValue);
  const customValid = customValue !== '' && Number.isFinite(customNum) && customNum >= 0 && customNum <= quote;
  const counterValue = strategy === 'custom' ? (customValid ? customNum : null) : picked?.value;
  const discount = counterValue === null || counterValue === undefined ? 0 : Math.max(quote - counterValue, 0);

  const submit = async () => {
    if (counterValue === null || counterValue === undefined) return;
    setSaving(true);
    try {
      await onConfirm({ winBackNotes: notes, strategy, counterValue, followUpDate });
    } finally {
      setSaving(false);
    }
  };

  const quick = [
    { label: 'Today', value: dayStr(0) },
    { label: 'Tomorrow', value: dayStr(1) },
    { label: 'In 3 days', value: dayStr(3) },
    { label: 'Next week', value: dayStr(7) },
  ];

  return createPortal(
    <div className="lsd-backdrop wb-backdrop" onClick={onClose} role="presentation">
      <div className="lsd-modal wb-modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <header className="lsd-head wb-head">
          <div className="lsd-head-main">
            <span className="wb-icon"><RotateCcw size={20} /></span>
            <div>
              <h3 className="wb-title">Reopen as Win-Back</h3>
              <div className="lsd-sub"><span>Schedule a follow-up and make a counter offer</span></div>
            </div>
          </div>
          <button type="button" className="lsd-x" onClick={onClose} aria-label="Close"><X size={18} /></button>
        </header>

        <div className="lsd-body">
          <section className="wb-deal">
            <div>
              <b>{record.customerName}</b>
              <span>{[record.phone, record.salesperson && `Rep: ${record.salesperson}`].filter(Boolean).join(' · ') || 'No contact recorded'}</span>
            </div>
            <div className="wb-deal-nums">
              <div><em>Original quote</em><b>{inr(quote)}</b></div>
              <div><em>Lost to</em><b className="wb-text">{record.competitor || 'Local Dealer'}</b></div>
              <div className={gap > 0 ? 'is-alert' : ''}><em>Rival undercut</em><b>{gap > 0 ? `−${inr(gap)}` : 'Not logged'}</b></div>
            </div>
          </section>

          <section className="lsd-card">
            <div className="lsd-label lsd-label-soft"><Target size={13} /> Counter offer</div>
            <div className="wb-options">
              {options.map((o) => {
                const Icon = o.icon;
                return (
                  <button type="button" key={o.key} className={`wb-option ${strategy === o.key ? 'is-on' : ''}`} onClick={() => setStrategy(o.key)}>
                    <span className="wb-option-top"><Icon size={15} /> {o.title}</span>
                    <b>{inr(o.value)}</b>
                    <span className="wb-option-sub">{o.off > 0 ? `${inr(o.off)} off · ${o.pct}%` : o.hint}</span>
                  </button>
                );
              })}
              <button type="button" className={`wb-option ${strategy === 'custom' ? 'is-on' : ''}`} onClick={() => setStrategy('custom')}>
                <span className="wb-option-top"><PencilLine size={15} /> Custom price</span>
                <b>{customValid ? inr(customNum) : '—'}</b>
                <span className="wb-option-sub">Set your own</span>
              </button>
            </div>

            {strategy === 'custom' && (
              <div className="wb-custom">
                <label htmlFor="wb-custom-input">Counter offer (₹, up to {inr(quote)})</label>
                <input
                  id="wb-custom-input"
                  type="number"
                  min="0"
                  max={quote}
                  value={customValue}
                  onChange={(e) => setCustomValue(e.target.value)}
                  placeholder="e.g. 80000"
                  autoFocus
                />
                {customValue !== '' && !customValid && <span className="wb-err">Enter an amount between 0 and the original quote.</span>}
              </div>
            )}

            {gap === 0 && (
              <p className="wb-note">No rival price gap was logged on this deal, so only holding the price or a custom price is offered.</p>
            )}
          </section>

          <section className="lsd-card">
            <div className="lsd-label lsd-label-soft"><CalendarClock size={13} /> Follow-up task</div>
            <div className="wb-when">
              {quick.map((q) => (
                <button type="button" key={q.label} className={`wb-chip ${followUpDate === q.value ? 'is-on' : ''}`} onClick={() => setFollowUpDate(q.value)}>
                  {q.label}
                </button>
              ))}
              <input type="date" value={followUpDate} min={dayStr(0)} onChange={(e) => setFollowUpDate(e.target.value || dayStr(0))} aria-label="Follow-up date" />
            </div>
            <p className="wb-note">The customer moves to <b>Negotiation &amp; Follow-up</b> as a <b>Hot</b> lead and appears on the Follow-up Sheet on this date.</p>
          </section>

          <section className="lsd-card">
            <label className="lsd-label lsd-label-soft" htmlFor="wb-notes">Win-back strategy / special offer remarks</label>
            <textarea
              id="wb-notes"
              className="wb-textarea"
              rows={3}
              placeholder="e.g. Free site delivery and 5% off if confirmed this week..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </section>
        </div>

        <footer className="lsd-foot">
          <div className="wb-summary">
            {counterValue !== null && counterValue !== undefined && (
              <>New quote <b>{inr(counterValue)}</b>{discount > 0 && <span> · {inr(discount)} off</span>}</>
            )}
          </div>
          <div className="lsd-foot-right">
            <button type="button" className="lsd-btn" onClick={onClose}>Cancel</button>
            <button type="button" className="lsd-btn lsd-btn-win-solid" onClick={submit} disabled={saving || counterValue === null || counterValue === undefined}>
              <RotateCcw size={14} /> {saving ? 'Reopening…' : 'Reopen & schedule follow-up'}
            </button>
          </div>
        </footer>
      </div>
    </div>,
    document.body
  );
};
