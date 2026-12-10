import React from 'react';
import { WifiOff, Clock, ShieldAlert, AlertTriangle, ServerCrash, RefreshCw, X } from 'lucide-react';
import { describeError } from './quoteErrors';
import './quotations.css';

const ICONS = { offline: WifiOff, slow: Clock, auth: ShieldAlert, denied: ShieldAlert, server: ServerCrash };

/**
 * One error design for the whole quotation feature.
 *   <QuoteError error={err} action="save the item" onRetry={fn} onDismiss={fn} />
 * `error` can be an Error, a string, or null (renders nothing). variant="block" is the roomy version for a
 * panel that failed to load; the default is a compact banner for forms.
 */
export const QuoteError = ({ error, action, onRetry, onDismiss, variant = 'banner' }) => {
  if (!error) return null;
  const d = describeError(error, action);
  const Icon = ICONS[d.kind] || AlertTriangle;
  return (
    <div className={`qe qe-${variant} qe-${d.kind}`} role="alert">
      <span className="qe-icon"><Icon size={variant === 'block' ? 22 : 17} /></span>
      <div className="qe-text">
        <b>{d.title}</b>
        <p>{d.message}</p>
        {d.details.length > 0 && <ul>{d.details.slice(0, 5).map((t, i) => <li key={i}>{t}</li>)}</ul>}
        {onRetry && d.retryable && <button type="button" className="qe-retry" onClick={onRetry}><RefreshCw size={13} /> Try again</button>}
      </div>
      {onDismiss && <button type="button" className="qe-x" onClick={onDismiss} aria-label="Dismiss"><X size={15} /></button>}
    </div>
  );
};
