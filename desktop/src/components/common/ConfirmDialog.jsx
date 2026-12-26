import React from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, HelpCircle, X } from 'lucide-react';
import { useEscapeKey } from '../../hooks/useEscapeKey';
import { useFocusTrap } from '../../hooks/useFocusTrap';

/**
 * Reusable blurred confirmation dialog matching the desktop CRM modal design.
 */
export const ConfirmDialog = ({
  isOpen,
  title = 'Confirm Action',
  message = 'Are you sure you want to proceed?',
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  tone = 'danger', // 'danger' | 'primary'
  loading = false,
  onConfirm,
  onCancel,
}) => {
  useEscapeKey(isOpen && !loading, onCancel);
  const dialogRef = useFocusTrap(isOpen);

  if (!isOpen) return null;

  const isDanger = tone === 'danger';
  const Icon = isDanger ? AlertTriangle : HelpCircle;

  return createPortal(
    <div
      className="modal-backdrop"
      style={{ zIndex: 100050 }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="crm-confirm-dialog-title"
      onClick={() => !loading && onCancel && onCancel()}
    >
      <div
        ref={dialogRef}
        className="modal-card"
        style={{ maxWidth: '430px', width: '100%' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          style={{
            padding: '20px 22px 16px',
            display: 'flex',
            alignItems: 'flex-start',
            justifyContent: 'space-between',
            gap: '12px',
            borderBottom: '1px solid #F1F5F9',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div
              style={{
                width: '42px',
                height: '42px',
                borderRadius: '12px',
                backgroundColor: isDanger ? '#FEF2F2' : '#EFF6FF',
                border: `1px solid ${isDanger ? '#FECACA' : '#BFDBFE'}`,
                color: isDanger ? '#DC2626' : '#2563EB',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <Icon size={20} />
            </div>
            <div>
              <h3
                id="crm-confirm-dialog-title"
                style={{ margin: 0, fontSize: '16px', fontWeight: '800', color: '#0F172A', lineHeight: 1.25 }}
              >
                {title}
              </h3>
            </div>
          </div>

          <button
            type="button"
            onClick={onCancel}
            disabled={loading}
            className="btn-icon"
            aria-label="Close confirmation dialog"
          >
            <X size={16} />
          </button>
        </div>

        <div style={{ padding: '18px 22px', fontSize: '13.5px', color: '#475569', lineHeight: 1.55, whiteSpace: 'pre-line' }}>
          {message}
        </div>

        <div
          style={{
            padding: '14px 22px',
            backgroundColor: '#F8FAFC',
            borderTop: '1px solid #E2E8F0',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'flex-end',
            gap: '10px',
          }}
        >
          <button
            type="button"
            className="btn btn-secondary"
            onClick={onCancel}
            disabled={loading}
            style={{ padding: '8px 16px', fontSize: '13px' }}
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            className="btn"
            onClick={onConfirm}
            disabled={loading}
            style={{
              padding: '8px 16px',
              fontSize: '13px',
              fontWeight: '700',
              backgroundColor: isDanger ? '#DC2626' : '#2563EB',
              borderColor: isDanger ? '#DC2626' : '#2563EB',
              color: '#FFFFFF',
            }}
          >
            {loading ? 'Processing...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};
