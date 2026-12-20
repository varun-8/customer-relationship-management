import React from 'react';
import { createPortal } from 'react-dom';
import { X, FileText } from 'lucide-react';
import { useEscapeKey } from '../../hooks/useEscapeKey';
import { QuotationsPanel } from './QuotationsPanel';
import './quotations.css';

const asData = (c) => (c?.data instanceof Map ? Object.fromEntries(c.data) : (c?.data || {}));

/** A customer's quotations, opened from the customer profile. */
export const CustomerQuotesModal = ({ customer, onClose }) => {
  useEscapeKey(true, onClose);
  const d = asData(customer);
  return createPortal(
    <div className="qb-backdrop" onClick={(e) => { e.stopPropagation(); onClose(); }} role="presentation" style={{ zIndex: 100005 }}>
      <div className="qb-modal" style={{ maxWidth: 860 }} onClick={(e) => e.stopPropagation()} onMouseDown={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <header className="qb-head">
          <div className="qb-head-main">
            <span className="qb-icon"><FileText size={20} /></span>
            <div><h3>Quotations</h3><p>{d.customerName || 'Customer'}{customer?.customerId ? ` · ${customer.customerId}` : ''}</p></div>
          </div>
          <button type="button" className="qb-x" onClick={onClose} aria-label="Close"><X size={18} /></button>
        </header>
        <div style={{ padding: '18px 24px 24px', overflowY: 'auto' }}>
          <QuotationsPanel customer={customer} />
        </div>
      </div>
    </div>,
    document.body
  );
};
