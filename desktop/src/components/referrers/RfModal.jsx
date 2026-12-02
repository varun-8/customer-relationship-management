import React from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { useEscapeKey } from '../../hooks/useEscapeKey';
import './referrers.css';

/** The one dialog frame used by every Referrers screen. */
export const RfModal = ({ title, subtitle, icon: Icon, width = 560, onClose, children, footer, busy = false }) => {
  useEscapeKey(true, busy ? () => {} : onClose);
  return createPortal(
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={title} onClick={busy ? undefined : onClose}>
      <div className="rf-modal" style={{ maxWidth: width }} onClick={(e) => e.stopPropagation()}>
        <div className="rf-modal-head">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
            {Icon ? (
              <div style={{ width: 36, height: 36, borderRadius: 10, background: '#EFF6FF', color: '#2563EB', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                <Icon size={19} />
              </div>
            ) : null}
            <div style={{ minWidth: 0 }}>
              <h3 className="rf-modal-title">{title}</h3>
              {subtitle ? <p className="rf-modal-sub">{subtitle}</p> : null}
            </div>
          </div>
          <button type="button" className="rf-close" onClick={onClose} disabled={busy} aria-label="Close">
            <X size={18} />
          </button>
        </div>
        <div className="rf-modal-body">{children}</div>
        {footer ? <div className="rf-modal-foot">{footer}</div> : null}
      </div>
    </div>,
    document.body
  );
};
