import React from 'react';
import { RotateCcw, Trophy, Hourglass, Undo2 } from 'lucide-react';
import { inrCompact } from './dashCharts';

const OUTCOME = {
  won: { label: 'Won', cls: 'wbk-won' },
  open: { label: 'In play', cls: 'wbk-open' },
  relost: { label: 'Lost again', cls: 'wbk-lost' },
};

/** Win-back performance: how many reopened lost deals turned into orders. */
export const WinBackCard = ({ data, periodLabel, onOpen }) => {
  const wb = data || {};
  const reopened = Number(wb.reopened) || 0;
  const rate = Math.max(0, Math.min(100, Number(wb.winBackRate) || 0));
  const items = Array.isArray(wb.items) ? wb.items : [];
  const R = 34;
  const C = 2 * Math.PI * R;

  return (
    <section className="mx-panel wbk">
      <header className="mx-panel-head">
        <div>
          <h4 style={{ color: '#047857' }}><RotateCcw size={16} /> Win-back performance</h4>
          <p>Lost deals reopened and turned into orders · {periodLabel}</p>
        </div>
        {onOpen && <button type="button" className="wbk-link" onClick={onOpen}>Open Lost Sales</button>}
      </header>

      {reopened === 0 ? (
        <p className="mx-empty">No lost deals were reopened in this period. Use “Win-Back” on a lost quotation to schedule a follow-up and offer a counter price.</p>
      ) : (
        <div className="wbk-body">
          <div className="wbk-rate">
            <svg viewBox="0 0 84 84" width="96" height="96" aria-hidden="true">
              <circle cx="42" cy="42" r={R} fill="none" stroke="#E8EDF4" strokeWidth="9" />
              <circle cx="42" cy="42" r={R} fill="none" stroke="#059669" strokeWidth="9" strokeLinecap="round"
                strokeDasharray={`${(rate / 100) * C} ${C}`} transform="rotate(-90 42 42)" />
            </svg>
            <div className="wbk-rate-text"><b>{rate}%</b><span>win-back rate</span></div>
          </div>

          <div className="wbk-stats">
            <div><Trophy size={14} /><b>{wb.won || 0}</b><span>won back</span></div>
            <div><Hourglass size={14} /><b>{wb.open || 0}</b><span>in play</span></div>
            <div><Undo2 size={14} /><b>{wb.relost || 0}</b><span>lost again</span></div>
            <div className="wbk-money"><b>{inrCompact(wb.recoveredValue || 0)}</b><span>recovered</span></div>
          </div>

          <ul className="wbk-list">
            {items.map((it) => {
              const o = OUTCOME[it.outcome] || OUTCOME.open;
              return (
                <li key={it._id}>
                  <span className="wbk-name" title={it.customerName}>{it.customerName}</span>
                  <span className="wbk-val">{inrCompact(it.value)}</span>
                  <span className={`wbk-pill ${o.cls}`}>{o.label}</span>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </section>
  );
};
