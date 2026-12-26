import React from 'react';
import { Check, MessageSquare, RotateCcw, Save } from 'lucide-react';

const TAG_LIST = [
  '{customerName}',
  '{appName}',
  '{requirement}',
  '{quoteValue}',
  '{nextFollowUp}',
  '{status}',
  '{salesperson}',
  '{storePhone}',
];

export const BusinessWhatsAppTab = ({
  storePhone,
  setStorePhone,
  gstin,
  setGstin,
  storeAddress,
  setStoreAddress,
  businessSavedSuccess,
  waStatusOptions,
  activeWaStatusKey,
  setActiveWaStatusKey,
  waTemplates,
  setWaTemplates,
  sampleRenderedMsg,
  onResetWaTemplate,
  onInsertTag,
  onSaveBusinessProfile,
}) => (
  <form
    role="tabpanel"
    id="panel-business"
    aria-labelledby="tab-business"
    onSubmit={onSaveBusinessProfile}
    className="settings-card"
  >
    <div className="settings-card-head">
      <div>
        <h2 className="settings-card-title">Business Profile &amp; WhatsApp Templates</h2>
        <p className="settings-card-subtitle">
          Store contact details, GSTIN, and customized WhatsApp messages for each pipeline stage.
        </p>
      </div>

      {businessSavedSuccess && (
        <div className="settings-saved-pill">
          <Check size={15} />
          <span>Saved</span>
        </div>
      )}
    </div>

    <div className="settings-grid-2">
      <div>
        <label className="form-label" htmlFor="business-phone">Store Phone / Helpline</label>
        <input
          id="business-phone"
          type="text"
          value={storePhone}
          onChange={(e) => setStorePhone(e.target.value)}
          className="form-input"
        />
      </div>

      <div>
        <label className="form-label" htmlFor="business-gstin">Store GSTIN Number</label>
        <input
          id="business-gstin"
          type="text"
          value={gstin}
          onChange={(e) => setGstin(e.target.value)}
          className="form-input"
          style={{ fontFamily: 'var(--font-mono)' }}
        />
      </div>

      <div className="settings-span-full">
        <label className="form-label" htmlFor="business-address">Showroom Address</label>
        <input
          id="business-address"
          type="text"
          value={storeAddress}
          onChange={(e) => setStoreAddress(e.target.value)}
          className="form-input"
        />
      </div>
    </div>

    <div className="settings-subpanel">
      <div className="settings-row">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <MessageSquare size={16} color="#166534" />
          <span style={{ fontSize: 13.5, fontWeight: 800, color: 'var(--text-primary)' }}>
            WhatsApp Message Templates
          </span>
        </div>
        <button
          type="button"
          onClick={onResetWaTemplate}
          className="settings-chip-btn"
          title="Reset selected status template to default"
          aria-label="Reset selected WhatsApp template to default"
          style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
        >
          <RotateCcw size={12} />
          <span>Reset</span>
        </button>
      </div>

      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        {waStatusOptions.map((opt) => {
          const isActive = activeWaStatusKey === opt.key;
          return (
            <button
              key={opt.key}
              type="button"
              onClick={() => setActiveWaStatusKey(opt.key)}
              aria-pressed={isActive}
              style={{
                padding: '6px 12px',
                borderRadius: 9,
                border: isActive ? `1.5px solid ${opt.color}` : '1px solid #CBD5E1',
                backgroundColor: isActive ? opt.bg : '#FFFFFF',
                color: isActive ? opt.color : '#475569',
                fontWeight: isActive ? 700 : 600,
                fontSize: 12,
                cursor: 'pointer',
              }}
            >
              {opt.label}
            </button>
          );
        })}
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
        <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted)' }}>Insert Tag:</span>
        {TAG_LIST.map((tag) => (
          <button
            key={tag}
            type="button"
            onClick={() => onInsertTag(tag)}
            className="settings-chip-btn"
            style={{ borderColor: '#BFDBFE', color: 'var(--primary-600)', fontFamily: 'var(--font-mono)' }}
          >
            + {tag}
          </button>
        ))}
      </div>

      <textarea
        rows={6}
        aria-label="WhatsApp template message body"
        value={waTemplates[activeWaStatusKey] || ''}
        onChange={(e) => setWaTemplates({ ...waTemplates, [activeWaStatusKey]: e.target.value })}
        className="form-textarea"
        style={{ fontFamily: 'var(--font-sans)', lineHeight: 1.6 }}
      />

      <div className="settings-wa-preview">
        <div className="settings-wa-preview-label">
          Preview ({waStatusOptions.find((o) => o.key === activeWaStatusKey)?.label})
        </div>
        <div className="settings-wa-preview-body">{sampleRenderedMsg}</div>
      </div>
    </div>

    <div className="settings-actions-end">
      <button type="submit" className="settings-primary-btn">
        <Save size={15} />
        <span>Save Business Profile &amp; WhatsApp Templates</span>
      </button>
    </div>
  </form>
);
