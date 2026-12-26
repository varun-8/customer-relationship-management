import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, Upload, Copy, Check, Code2, Sparkles, FileJson, AlertCircle } from 'lucide-react';
import { api } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { useEscapeKey } from '../../hooks/useEscapeKey';
import { useFocusTrap } from '../../hooks/useFocusTrap';
import { useSafeTimeout } from '../../hooks/useSafeTimeout';
import { copyText } from '../../utils/clipboard';

const buildCustomizationPrompt = (schemaData) => {
  const b = schemaData?.branding || {};
  const s = schemaData?.settings || {};
  const sample = schemaData?.sampleImportPayload || {};
  const endpoints = schemaData?.endpoints || {};

  return `You are helping customize the professional BLACK & WHITE Quotation system for "${b.appName || 'Vasantham Tiles & Sanitary Wares'}".

Company Details:
- Name: ${b.appName || 'Vasantham Tiles & Sanitary Wares'}
- Tagline: ${b.tagline || '(none)'}
- Address: ${b.address || '(none)'}
- Phone: ${b.phone || '(none)'}
- GSTIN: ${b.gstin || '(none)'}
- Logo configured: ${b.hasLogo ? 'Yes (shown automatically in header)' : 'No (fallback logo.png used)'}

Design Rules:
- Strictly monochrome black & white (#111111 ink, #374151 body, #6B7280 labels, #D1D5DB borders, #F3F4F6 tints, #FFFFFF background).
- Clean, spacious A4/Letter layout with company logo, room-wise line grouping, amount in words, terms & conditions, and printed signature lines (no e-sign widgets).

Available REST Endpoints:
${Object.entries(endpoints).map(([k, v]) => `- ${k}: ${v}`).join('\n')}

Current Template Settings JSON (send inside PUT /api/quotations/settings as { "template": { ... } }):
${JSON.stringify(s.template || {}, null, 2)}

Sample Quotation Import JSON (send to POST /api/quotations/import):
${JSON.stringify(sample, null, 2)}

Please generate:
1. A customized JSON object for either "template" (for PUT /api/quotations/settings) OR a complete quotation JSON (for POST /api/quotations/import).
2. Return ONLY valid JSON so I can paste it directly into the CRM Import modal.`;
};

export const QuotationImportModal = ({
  initialTab = 'quotation', // 'quotation' | 'template' | 'endpoints'
  onClose,
  onQuotationImported,
  onTemplateImported,
}) => {
  const toast = useToast();
  const [tab, setTab] = useState(initialTab);
  const [schemaData, setSchemaData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadErr, setLoadErr] = useState('');
  const [jsonText, setJsonText] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [copiedKey, setCopiedKey] = useState('');

  useEscapeKey(true, () => {
    if (!submitting) onClose();
  });
  const dialogRef = useFocusTrap(true);
  const { setSafeTimeout } = useSafeTimeout();

  const loadSchema = async () => {
    setLoading(true);
    setLoadErr('');
    try {
      const res = await api.getQuotationTemplateSchema();
      if (res?.success && res.data) {
        setSchemaData(res.data);
        if (!jsonText) {
          setJsonText(
            JSON.stringify(
              initialTab === 'template' ? (res.data.settings?.template || {}) : (res.data.sampleImportPayload || {}),
              null,
              2
            )
          );
        }
      } else {
        setLoadErr(res?.message || 'Could not load quotation schema.');
      }
    } catch (e) {
      setLoadErr(e?.message || 'Could not reach the backend server.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSchema();
  }, []);

  const copyValue = async (key, text, label) => {
    const ok = await copyText(text);
    if (ok) {
      setCopiedKey(key);
      toast.success(`${label} copied.`);
      setSafeTimeout(() => setCopiedKey((cur) => (cur === key ? '' : cur)), 2000);
    } else {
      toast.error('Could not copy to clipboard.');
    }
  };

  const handleImport = async () => {
    setError('');
    let parsed;
    try {
      parsed = JSON.parse(jsonText);
    } catch (e) {
      setError(`Invalid JSON syntax: ${e.message}`);
      return;
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      setError('JSON must be an object ({ ... }).');
      return;
    }

    setSubmitting(true);
    try {
      if (tab === 'template') {
        const tplObj = parsed.template && typeof parsed.template === 'object' ? parsed.template : parsed;
        const res = await api.updateQuotationSettings({ template: tplObj });
        if (!res?.success) throw new Error(res?.message || 'Failed to save template.');
        toast.success('Custom quotation template imported & applied.');
        onTemplateImported && onTemplateImported(res.data);
        onClose();
      } else {
        const res = await api.importQuotation(parsed);
        if (!res?.success) throw new Error(res?.message || 'Failed to import quotation.');
        toast.success(res.message || `Imported ${res.data?.number || 'quotation'}.`);
        onQuotationImported && onQuotationImported(res.data);
        onClose();
      }
    } catch (e) {
      setError(e?.message || 'Import failed. Please check the fields and try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleFileUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setJsonText(String(reader.result || ''));
      setError('');
    };
    reader.onerror = () => setError('Could not read the selected file.');
    reader.readAsText(file);
  };

  const endpoints = schemaData?.endpoints || {
    getSchema: 'GET /api/quotations/template-schema',
    getSettings: 'GET /api/quotations/settings',
    updateTemplate: 'PUT /api/quotations/settings',
    listQuotations: 'GET /api/quotations',
    createQuotation: 'POST /api/quotations',
    importQuotation: 'POST /api/quotations/import',
    printLink: 'GET /api/quotations/:id/print-link',
    printPage: 'GET /api/quotations/public/:id/print?t=<token>',
  };

  const promptText = schemaData ? buildCustomizationPrompt(schemaData) : '';

  return createPortal(
    <div
      className="cs-modal-backdrop"
      style={{ zIndex: 100025 }}
      onClick={(e) => { if (e.target === e.currentTarget && !submitting) onClose(); }}
      role="presentation"
    >
      <div ref={dialogRef} className="cs-modal" style={{ maxWidth: 740, width: '100%' }} onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Custom Quotation Import, Prompt & Endpoints">
        <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <FileJson size={19} color="#111827" />
            <div>
              <h3 style={{ margin: 0 }}>Custom Quotation Import, Prompt &amp; Endpoints</h3>
            </div>
          </div>
          <button type="button" className="qb-x" onClick={onClose} disabled={submitting} aria-label="Close">
            <X size={18} />
          </button>
        </header>

        <div className="cs-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', borderBottom: '1px solid #E2E8F0', paddingBottom: 10 }}>
            {[
              { id: 'quotation', label: 'Import Quotation JSON' },
              { id: 'template', label: 'Import Template JSON' },
              { id: 'endpoints', label: 'Endpoints & AI Prompt' },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                className={tab === item.id ? 'cs-primary' : 'cs-secondary'}
                style={{ fontSize: 12.5, padding: '6px 12px' }}
                onClick={() => {
                  setTab(item.id);
                  setError('');
                  if (schemaData && item.id !== 'endpoints') {
                    setJsonText(
                      JSON.stringify(
                        item.id === 'template' ? (schemaData.settings?.template || {}) : (schemaData.sampleImportPayload || {}),
                        null,
                        2
                      )
                    );
                  }
                }}
              >
                {item.label}
              </button>
            ))}
          </div>

          {loadErr ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: 12, borderRadius: 8, background: '#FEF2F2', border: '1px solid #FECACA', color: '#B91C1C', fontSize: 12.5 }}>
              <AlertCircle size={16} />
              <span>{loadErr}</span>
              <button type="button" className="cs-secondary" style={{ marginLeft: 'auto', padding: '4px 10px', fontSize: 12 }} onClick={loadSchema}>Retry</button>
            </div>
          ) : loading ? (
            <div style={{ padding: 24, textAlign: 'center', color: '#64748B', fontSize: 13 }}>Loading schema &amp; endpoints…</div>
          ) : tab === 'endpoints' ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="cs-primary"
                  onClick={() => copyValue('prompt', promptText, 'Customization prompt')}
                >
                  {copiedKey === 'prompt' ? <Check size={14} /> : <Sparkles size={14} />}
                  {copiedKey === 'prompt' ? 'Prompt Copied!' : 'Copy Customization Prompt'}
                </button>
                <button
                  type="button"
                  className="cs-secondary"
                  onClick={() => copyValue('tplJson', JSON.stringify(schemaData?.settings?.template || {}, null, 2), 'Template JSON')}
                >
                  {copiedKey === 'tplJson' ? <Check size={14} /> : <Copy size={14} />}
                  Copy Current Template JSON
                </button>
              </div>

              <div style={{ border: '1px solid #E2E8F0', borderRadius: 10, overflow: 'hidden' }}>
                <div style={{ padding: '8px 12px', background: '#F8FAFC', borderBottom: '1px solid #E2E8F0', fontSize: 11.5, fontWeight: 700, color: '#475569', textTransform: 'uppercase', letterSpacing: '0.05em', display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Code2 size={14} /> API Endpoints for Custom Quotations &amp; Templates
                </div>
                <div style={{ display: 'flex', flexDirection: 'column' }}>
                  {Object.entries(endpoints).map(([key, val]) => (
                    <div key={key} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, padding: '8px 12px', borderBottom: '1px solid #F1F5F9', fontSize: 12.5 }}>
                      <code style={{ fontFamily: 'monospace', color: '#0F172A', wordBreak: 'break-all' }}>{val}</code>
                      <button
                        type="button"
                        className="cs-secondary"
                        style={{ padding: '3px 8px', fontSize: 11.5, flexShrink: 0 }}
                        onClick={() => copyValue(key, val, 'Endpoint')}
                      >
                        {copiedKey === key ? <Check size={12} /> : <Copy size={12} />} Copy
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <div style={{ fontSize: 11.5, fontWeight: 700, color: '#475569', marginBottom: 6 }}>Prompt Preview (paste into ChatGPT / Gemini / Claude)</div>
                <textarea
                  readOnly
                  value={promptText}
                  rows={8}
                  style={{ width: '100%', boxSizing: 'border-box', fontFamily: 'monospace', fontSize: 11.5, padding: 10, borderRadius: 8, border: '1px solid #CBD5E1', background: '#F8FAFC', color: '#334155', resize: 'vertical' }}
                />
              </div>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                <span style={{ fontSize: 12.5, color: '#475569' }}>
                  {tab === 'template'
                    ? 'Paste a customized template JSON object to update the B&W quotation design.'
                    : 'Paste a quotation JSON object (from your AI prompt or external tool) to create a draft.'}
                </span>
                <div style={{ display: 'flex', gap: 6 }}>
                  <label className="cs-secondary" style={{ cursor: 'pointer', fontSize: 12, padding: '5px 10px' }}>
                    <Upload size={13} /> Load .json
                    <input type="file" accept=".json,application/json" onChange={handleFileUpload} style={{ display: 'none' }} />
                  </label>
                  <button
                    type="button"
                    className="cs-secondary"
                    style={{ fontSize: 12, padding: '5px 10px' }}
                    onClick={() => copyValue('prompt2', promptText, 'Customization prompt')}
                  >
                    {copiedKey === 'prompt2' ? <Check size={13} /> : <Sparkles size={13} />} Copy Prompt
                  </button>
                </div>
              </div>

              <textarea
                value={jsonText}
                onChange={(e) => { setJsonText(e.target.value); setError(''); }}
                rows={13}
                spellCheck={false}
                placeholder='{ "customerName": "...", "lines": [...] }'
                style={{ width: '100%', boxSizing: 'border-box', fontFamily: 'monospace', fontSize: 12, padding: 12, borderRadius: 8, border: '1px solid #CBD5E1', background: '#FFFFFF', color: '#0F172A', resize: 'vertical' }}
              />

              {error && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 12px', borderRadius: 8, background: '#FEF2F2', border: '1px solid #FECACA', color: '#B91C1C', fontSize: 12.5 }}>
                  <AlertCircle size={15} />
                  <span>{error}</span>
                </div>
              )}
            </div>
          )}
        </div>

        <footer>
          <button type="button" className="cs-secondary" onClick={onClose} disabled={submitting}>Close</button>
          {tab !== 'endpoints' && !loadErr && !loading && (
            <button type="button" className="cs-primary" onClick={handleImport} disabled={submitting || !jsonText.trim()}>
              <Upload size={14} /> {submitting ? 'Importing…' : tab === 'template' ? 'Apply Template' : 'Import Quotation'}
            </button>
          )}
        </footer>
      </div>
    </div>,
    document.body
  );
};
