import React from 'react';
import { Check, Upload, Save } from 'lucide-react';

export const BrandingTab = ({
  appName,
  setAppName,
  appShortName,
  setAppShortName,
  tagline,
  setTagline,
  logoImage,
  setLogoImage,
  renderLogo,
  saving,
  savedSuccess,
  error,
  onImageUpload,
  onSaveBranding,
}) => (
  <div role="tabpanel" id="panel-branding" aria-labelledby="tab-branding" className="settings-card">
    <div className="settings-card-head">
      <div>
        <h2 className="settings-card-title">Showroom Branding</h2>
        <p className="settings-card-subtitle">
          Customize app title, navbar label, tagline, and showroom logo.
        </p>
      </div>

      {savedSuccess && (
        <div className="settings-saved-pill">
          <Check size={15} />
          <span>Saved</span>
        </div>
      )}
    </div>

    {error && <div className="settings-alert-error">{error}</div>}

    <div className="settings-brand-preview">
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
        <div className={`settings-brand-logo-box ${logoImage ? 'has-image' : ''}`}>
          {logoImage ? <img src={logoImage} alt="Showroom logo preview" /> : renderLogo(22)}
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: 15, fontWeight: 800, color: 'var(--text-primary)' }}>
            {appName || 'Vasantham Tiles & Sanitary Wares'}
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 1 }}>
            {tagline || 'Tiles, Sanitary Wares, CP Fittings & Adhesives'}
          </div>
        </div>
      </div>
      <span className="settings-info-pill">Live Preview</span>
    </div>

    <div className="settings-grid-2">
      <div>
        <label className="form-label" htmlFor="branding-app-name">Showroom Brand Title *</label>
        <input
          id="branding-app-name"
          type="text"
          value={appName}
          onChange={(e) => setAppName(e.target.value)}
          placeholder="e.g. Vasantham Tiles & Sanitary Wares"
          className="form-input"
        />
      </div>

      <div>
        <label className="form-label" htmlFor="branding-short-name">Short App Name (Navbar)</label>
        <input
          id="branding-short-name"
          type="text"
          value={appShortName}
          onChange={(e) => setAppShortName(e.target.value)}
          placeholder="e.g. Vasantham CRM"
          className="form-input"
        />
      </div>

      <div className="settings-span-full">
        <label className="form-label" htmlFor="branding-tagline">Tagline / Subtitle</label>
        <input
          id="branding-tagline"
          type="text"
          value={tagline}
          onChange={(e) => setTagline(e.target.value)}
          placeholder="e.g. Tiles, Sanitary Wares, CP Fittings & Adhesives"
          className="form-input"
        />
      </div>

      <div className="settings-span-full settings-subpanel">
        <label className="form-label">Showroom Logo</label>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          {logoImage && (
            <div className="settings-upload-thumb">
              <img src={logoImage} alt="Uploaded showroom logo" />
            </div>
          )}

          <label className="settings-upload-btn">
            <Upload size={14} />
            <span>{logoImage ? 'Change Logo' : 'Upload Logo (PNG/JPG)'}</span>
            <input type="file" accept="image/*" onChange={onImageUpload} style={{ display: 'none' }} />
          </label>

          {logoImage && (
            <button type="button" onClick={() => setLogoImage('')} className="settings-danger-btn">
              Remove Logo
            </button>
          )}
        </div>
      </div>
    </div>

    <div className="settings-actions-end">
      <button type="button" onClick={onSaveBranding} disabled={saving} className="settings-primary-btn">
        <Save size={15} />
        <span>{saving ? 'Saving...' : 'Save Branding'}</span>
      </button>
    </div>
  </div>
);
