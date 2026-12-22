import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Upload,
  FileSpreadsheet,
  Database,
  CheckCircle,
  AlertCircle,
  X,
  ArrowRight,
  RefreshCw,
  FileText,
  UserCheck,
} from 'lucide-react';
import { api } from '../../services/api';
import { useCustomer } from '../../context/CustomerContext';
import { useBranding } from '../../context/BrandingContext';
import { useEscapeKey } from '../../hooks/useEscapeKey';

export const DataImportModal = ({ mode = 'csv', onClose }) => {
  useEscapeKey(true, onClose);
  const { fetchCustomers, activeForm } = useCustomer();
  const { updateBranding } = useBranding();

  const [file, setFile] = useState(null);
  const [fileName, setFileName] = useState('');
  const [previewRows, setPreviewRows] = useState([]);
  const [allParsedRows, setAllParsedRows] = useState([]);
  const [jsonBackupData, setJsonBackupData] = useState(null);
  const [jsonSummary, setJsonSummary] = useState(null);
  const [restoreWarnings, setRestoreWarnings] = useState([]);
  const [importing, setImporting] = useState(false);
  const [progress, setProgress] = useState(0);
  const [resultMessage, setResultMessage] = useState(null);
  const [error, setError] = useState('');

  // Handle CSV Parsing
  const handleCSVFile = (e) => {
    const selected = e.target.files?.[0];
    if (!selected) return;

    if (!selected.name.endsWith('.csv')) {
      setError('Please upload a valid .csv spreadsheet file.');
      return;
    }

    setFile(selected);
    setFileName(selected.name);
    setError('');
    setResultMessage(null);

    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const text = evt.target.result;
        const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
        if (lines.length < 2) {
          setError('CSV file is empty or does not contain header rows.');
          return;
        }

        // RFC-4180 compliant CSV line parser (handles quoted commas, escaped quotes, empty cells, and UTF-8 BOM)
        const parseLine = (line) => {
          const values = [];
          let current = '';
          let inQuotes = false;
          for (let j = 0; j < line.length; j++) {
            const ch = line[j];
            if (ch === '"') {
              if (inQuotes && line[j + 1] === '"') {
                current += '"';
                j++;
              } else {
                inQuotes = !inQuotes;
              }
            } else if (ch === ',' && !inQuotes) {
              values.push(current.trim());
              current = '';
            } else {
              current += ch;
            }
          }
          values.push(current.trim());
          return values;
        };

        const cleanedHeaderLine = lines[0].replace(/^\uFEFF/, '');
        const headers = parseLine(cleanedHeaderLine).map((h) => h.toLowerCase());
        const rows = [];

        for (let i = 1; i < lines.length; i++) {
          const rawVals = parseLine(lines[i]);
          if (rawVals.length === 0 || rawVals.every((v) => !v)) continue;

          const rowData = {};
          headers.forEach((h, idx) => {
            const val = rawVals[idx] || '';
            if (h.includes('name') || h.includes('customer')) {
              rowData.customerName = val;
            } else if (h.includes('phone') || h.includes('mobile') || h.includes('contact')) {
              rowData.phone = val;
            } else if (h.includes('type')) {
              rowData.customerType = val || 'Direct Client';
            } else if (h.includes('location') || h.includes('city') || h.includes('address')) {
              rowData.location = val;
            } else if (h.includes('quote') || h.includes('budget') || h.includes('value') || h.includes('amount')) {
              rowData.quotationValue = Number(val.replace(/[^0-9.]/g, '')) || 0;
            } else if (h.includes('sales') || h.includes('staff') || h.includes('executive')) {
              rowData.salesperson = val;
            } else if (h.includes('notes') || h.includes('discussion')) {
              rowData.notes = val;
            } else if (h.includes('category') || h.includes('product')) {
              rowData.productCategory = val;
            }
          });

          // Fallback if name was not explicitly parsed
          if (!rowData.customerName && rawVals[0]) {
            rowData.customerName = rawVals[0];
          }
          if (!rowData.phone && rawVals[1]) {
            rowData.phone = rawVals[1];
          }

          if (rowData.customerName || rowData.phone) {
            rows.push(rowData);
          }
        }

        if (rows.length === 0) {
          setError('No valid customer rows could be extracted from this CSV file.');
          return;
        }

        setAllParsedRows(rows);
        setPreviewRows(rows.slice(0, 5));
      } catch (err) {
        setError('Error parsing CSV file: ' + err.message);
      }
    };
    reader.readAsText(selected);
  };

  // Handle JSON Backup Parsing
  const handleJSONFile = (e) => {
    const selected = e.target.files?.[0];
    if (!selected) return;

    if (!selected.name.endsWith('.json')) {
      setError('Please upload a valid .json system backup file.');
      return;
    }

    setFile(selected);
    setFileName(selected.name);
    setError('');
    setResultMessage(null);

    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const parsed = JSON.parse(evt.target.result);
        const isArr = Array.isArray(parsed);
        const dataSection = isArr
          ? { customers: parsed }
          : (parsed?.data && typeof parsed.data === 'object' ? parsed.data : parsed);

        const listCount = (...keys) => {
          for (const k of keys) {
            if (Array.isArray(dataSection?.[k])) return dataSection[k].length;
          }
          return 0;
        };

        const customersList = Array.isArray(dataSection?.customers)
          ? dataSection.customers
          : (Array.isArray(dataSection?.records) ? dataSection.records : (Array.isArray(dataSection?.leads) ? dataSection.leads : []));

        const summary = {
          format: isArr
            ? 'Old Basic Customers List'
            : (parsed?.schemaVersion >= 2 ? 'Full v2 Backup' : (parsed?.data ? 'Legacy v1 Backup' : 'Legacy Flat Backup')),
          customers: customersList.length,
          lostSales: listCount('lostSales', 'lost_sales'),
          dailyKpis: listCount('dailyKpis', 'dailyKPIs', 'kpis'),
          quotations: listCount('quotations'),
          catalogCategories: listCount('catalogCategories', 'categories'),
          catalogItems: listCount('catalogItems', 'items'),
          referrers: listCount('referrers'),
          commissions: listCount('commissions'),
          payouts: listCount('payouts'),
          salesTargets: listCount('salesTargets', 'targets'),
          yearlyTargets: listCount('yearlyTargets', 'yearly_targets'),
          aiReports: listCount('aiReports', 'ai_reports', 'reports'),
          customerForms: listCount('customerForms', 'forms') + (dataSection?.formSchema ? 1 : 0) + (dataSection?.customerForm ? 1 : 0),
          users: listCount('users'),
          hasBranding: Boolean(dataSection?.branding || (!isArr && parsed?.branding)),
          hasWhatsAppTemplates: Boolean(dataSection?.whatsappTemplates || (!isArr && parsed?.whatsappTemplates)),
          hasChecksum: Boolean(!isArr && parsed?.checksum),
        };

        const totalRecognized =
          summary.customers + summary.lostSales + summary.dailyKpis + summary.quotations +
          summary.catalogCategories + summary.catalogItems + summary.referrers + summary.commissions +
          summary.payouts + summary.salesTargets + summary.yearlyTargets + summary.aiReports +
          summary.customerForms + summary.users + (summary.hasBranding ? 1 : 0) + (summary.hasWhatsAppTemplates ? 1 : 0);

        if (!parsed || typeof parsed !== 'object' || totalRecognized === 0) {
          setJsonBackupData(null);
          setJsonSummary(null);
          setAllParsedRows([]);
          setPreviewRows([]);
          setError('Invalid CRM JSON backup format or no recognizable CRM data inside.');
          return;
        }

        setJsonBackupData(parsed);
        setJsonSummary(summary);
        setRestoreWarnings([]);
        if (customersList.length > 0) {
          setAllParsedRows(customersList);
          setPreviewRows(customersList.slice(0, 5));
        } else {
          setAllParsedRows([]);
          setPreviewRows([]);
        }
      } catch (err) {
        setJsonBackupData(null);
        setJsonSummary(null);
        setError('Error parsing JSON backup file: ' + err.message);
      }
    };
    reader.readAsText(selected);
  };

  // Execute Import
  const handleRunImport = async () => {
    if (allParsedRows.length === 0 && !jsonBackupData) {
      setError('No data found to import.');
      return;
    }

    setImporting(true);
    setError('');
    setProgress(0);

    try {
      if (mode === 'json' && jsonBackupData) {
        setProgress(25);
        const restoreRes = await api.restoreBackup(jsonBackupData);
        setProgress(75);
        if (restoreRes && restoreRes.success) {
          if (fetchCustomers) await fetchCustomers();
          if (restoreRes.counts?.branding && updateBranding) {
            try {
              const bRes = await api.getBranding();
              if (bRes?.success && bRes.data) updateBranding(bRes.data);
            } catch (e) {}
          }
          window.dispatchEvent(new CustomEvent('vasantham_manual_refresh'));
          setRestoreWarnings(Array.isArray(restoreRes.warnings) ? restoreRes.warnings : []);
          setProgress(100);
          setResultMessage({
            success: true,
            text: restoreRes.message || 'Successfully restored database from backup!',
          });
          return;
        } else {
          throw new Error(restoreRes?.message || 'Restore failed');
        }
      }

      // CSV Bulk Import Customers
      if (allParsedRows && allParsedRows.length > 0) {
        setProgress(40);
        const bulkRes = await api.bulkImportCustomers(allParsedRows);
        if (bulkRes && bulkRes.success) {
          const successCount = bulkRes.importedCount || allParsedRows.length;
          if (fetchCustomers) await fetchCustomers();
          setProgress(100);
          setResultMessage({
            success: true,
            text: `Successfully imported ${successCount} customer records into CRM database! Instant mobile & desktop sync active.`,
          });
        } else {
          throw new Error(bulkRes?.message || 'Bulk import failed');
        }
      }
    } catch (err) {
      setError('Import process encountered an issue: ' + err.message);
    } finally {
      setImporting(false);
    }
  };

  return createPortal(
    <div className="modal-backdrop" onClick={onClose} style={{ zIndex: 100018 }}>
      <div
        className="modal-card"
        style={{
          maxWidth: '740px',
          width: '90%',
          background: '#FFFFFF',
          borderRadius: '16px',
          boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04)',
          overflow: 'hidden',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          style={{
            padding: '18px 24px',
            borderBottom: '1px solid #E2E8F0',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            background: 'linear-gradient(135deg, #0F172A 0%, #1E293B 100%)',
            color: '#FFFFFF',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div
              style={{
                width: '40px',
                height: '40px',
                borderRadius: '10px',
                background: mode === 'csv' ? '#ECFDF5' : '#EFF6FF',
                color: mode === 'csv' ? '#059669' : '#2563EB',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {mode === 'csv' ? <FileSpreadsheet size={22} /> : <Database size={22} />}
            </div>
            <div>
              <h2 style={{ fontSize: '17px', fontWeight: '800', margin: 0, color: '#FFFFFF' }}>
                {mode === 'csv' ? 'Import Customer Records (CSV)' : 'Restore Full CRM Backup (JSON)'}
              </h2>
              <p style={{ fontSize: '12px', color: '#94A3B8', margin: '2px 0 0' }}>
                {mode === 'csv'
                  ? 'Upload a spreadsheet to bulk-create leads in your CRM database.'
                  : 'Restore complete showroom database, configuration, and customer records.'}
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            style={{
              background: 'rgba(255, 255, 255, 0.1)',
              border: 'none',
              borderRadius: '8px',
              width: '32px',
              height: '32px',
              color: '#FFFFFF',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <X size={18} />
          </button>
        </div>

        {/* Modal Body */}
        <div style={{ padding: '24px', display: 'flex', flexDirection: 'column', gap: '18px' }}>
          {error && (
            <div style={{ padding: '12px 16px', borderRadius: '10px', background: '#FEF2F2', border: '1px solid #FECACA', color: '#DC2626', fontSize: '13px', fontWeight: '600' }}>
              {error}
            </div>
          )}

          {resultMessage && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <div style={{ padding: '14px 18px', borderRadius: '10px', background: '#ECFDF5', border: '1px solid #A7F3D0', color: '#047857', fontSize: '13.5px', fontWeight: '800', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <CheckCircle size={18} color="#10B981" />
                <span>{resultMessage.text}</span>
              </div>
              {restoreWarnings.length > 0 && (
                <div style={{ padding: '10px 14px', borderRadius: '10px', background: '#FFFBEB', border: '1px solid #FDE68A', color: '#92400E', fontSize: '12px', lineHeight: 1.5 }}>
                  <b>Notes:</b>
                  <ul style={{ margin: '4px 0 0', paddingLeft: '18px' }}>
                    {restoreWarnings.map((w, i) => <li key={i}>{w}</li>)}
                  </ul>
                </div>
              )}
            </div>
          )}

          {/* Upload Area */}
          {!resultMessage && (
            <div
              style={{
                border: '2px dashed #CBD5E1',
                borderRadius: '12px',
                padding: '24px',
                textAlign: 'center',
                background: '#F8FAFC',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: '10px',
              }}
            >
              <div style={{ width: '48px', height: '48px', borderRadius: '12px', background: '#FFFFFF', border: '1px solid #E2E8F0', color: '#2563EB', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Upload size={22} />
              </div>
              <div>
                <div style={{ fontSize: '14.5px', fontWeight: '800', color: '#0F172A' }}>
                  {fileName ? fileName : `Select ${mode.toUpperCase()} File`}
                </div>
                <div style={{ fontSize: '12px', color: '#64748B', marginTop: '2px' }}>
                  {mode === 'csv' ? 'Compatible with Excel, Google Sheets, or CRM exports' : 'System JSON snapshot format'}
                </div>
              </div>

              <label
                className="btn btn-primary"
                style={{
                  padding: '8px 18px',
                  fontSize: '12.5px',
                  fontWeight: '800',
                  borderRadius: '8px',
                  cursor: 'pointer',
                  marginTop: '6px',
                }}
              >
                <span>{fileName ? 'Choose Different File' : 'Browse File...'}</span>
                <input
                  type="file"
                  accept={mode === 'csv' ? '.csv' : '.json'}
                  onChange={mode === 'csv' ? handleCSVFile : handleJSONFile}
                  style={{ display: 'none' }}
                />
              </label>
            </div>
          )}

          {/* JSON Backup Contents Summary */}
          {mode === 'json' && jsonSummary && !resultMessage && (
            <div style={{ padding: '14px 16px', borderRadius: '12px', background: '#F8FAFC', border: '1px solid #E2E8F0', display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '6px' }}>
                <span style={{ fontSize: '12.5px', fontWeight: '800', color: '#0F172A' }}>
                  Detected Format: {jsonSummary.format}
                </span>
                <span style={{ fontSize: '11px', fontWeight: '700', padding: '2px 8px', borderRadius: '999px', background: jsonSummary.hasChecksum ? '#ECFDF5' : '#FEF3C7', color: jsonSummary.hasChecksum ? '#047857' : '#92400E' }}>
                  {jsonSummary.hasChecksum ? 'Integrity Checksum Present' : 'Legacy / No Checksum (Safe Merge)'}
                </span>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', fontSize: '11.5px', color: '#334155', fontWeight: '600' }}>
                {[
                  ['Customers', jsonSummary.customers],
                  ['Quotations', jsonSummary.quotations],
                  ['Lost Sales', jsonSummary.lostSales],
                  ['Daily KPIs', jsonSummary.dailyKpis],
                  ['Referrers', jsonSummary.referrers],
                  ['Commissions', jsonSummary.commissions],
                  ['Payouts', jsonSummary.payouts],
                  ['Catalog Categories', jsonSummary.catalogCategories],
                  ['Catalog Items', jsonSummary.catalogItems],
                  ['Monthly Targets', jsonSummary.salesTargets],
                  ['Yearly Targets', jsonSummary.yearlyTargets],
                  ['AI Reports', jsonSummary.aiReports],
                  ['Forms', jsonSummary.customerForms],
                  ['Staff Accounts', jsonSummary.users],
                  ...(jsonSummary.hasBranding ? [['Branding', 'Yes']] : []),
                  ...(jsonSummary.hasWhatsAppTemplates ? [['WhatsApp Templates', 'Yes']] : []),
                ].filter(([, v]) => v === 'Yes' || Number(v) > 0).map(([label, v]) => (
                  <span key={label} style={{ padding: '3px 9px', borderRadius: '999px', background: '#FFFFFF', border: '1px solid #CBD5E1' }}>
                    {label}: <b>{v}</b>
                  </span>
                ))}
              </div>
              <p style={{ margin: 0, fontSize: '11.5px', color: '#64748B' }}>
                Existing newer records, passwords, API keys, and audit history are preserved and never erased when restoring an older backup.
              </p>
            </div>
          )}

          {/* Preview Table */}
          {allParsedRows.length > 0 && !resultMessage && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <div style={{ fontWeight: '800', fontSize: '13px', color: '#0F172A' }}>
                  Data Preview ({allParsedRows.length} total records detected)
                </div>
                <span style={{ fontSize: '11.5px', color: '#64748B' }}>Showing first {previewRows.length} rows</span>
              </div>

              <div style={{ border: '1px solid #E2E8F0', borderRadius: '10px', overflow: 'hidden' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
                  <thead>
                    <tr style={{ background: '#F8FAFC', borderBottom: '1px solid #E2E8F0', textAlign: 'left', color: '#475569', fontWeight: '800' }}>
                      <th style={{ padding: '8px 12px' }}>Customer Name</th>
                      <th style={{ padding: '8px 12px' }}>Phone</th>
                      <th style={{ padding: '8px 12px' }}>Type</th>
                      <th style={{ padding: '8px 12px' }}>Location</th>
                      <th style={{ padding: '8px 12px', textAlign: 'right' }}>Quote (₹)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {previewRows.map((r, i) => {
                      const d = r.data instanceof Map ? Object.fromEntries(r.data) : (r.data || r);
                      return (
                        <tr key={i} style={{ borderBottom: i < previewRows.length - 1 ? '1px solid #F1F5F9' : 'none' }}>
                          <td style={{ padding: '8px 12px', fontWeight: '700', color: '#0F172A' }}>
                            {d.customerName || d.name || '—'}
                          </td>
                          <td style={{ padding: '8px 12px', color: '#64748B' }}>{d.phone || d.mobile || '—'}</td>
                          <td style={{ padding: '8px 12px', color: '#64748B' }}>{d.customerType || 'Direct Client'}</td>
                          <td style={{ padding: '8px 12px', color: '#64748B' }}>{d.location || '—'}</td>
                          <td style={{ padding: '8px 12px', textAlign: 'right', fontWeight: '700', color: '#059669' }}>
                            ₹{Number(d.quotationValue || d.orderValue || 0).toLocaleString('en-IN')}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Progress Bar */}
          {importing && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', fontWeight: '800', color: '#2563EB' }}>
                <span>Importing records into CRM database...</span>
                <span>{progress}%</span>
              </div>
              <div style={{ width: '100%', height: '8px', background: '#E2E8F0', borderRadius: '4px', overflow: 'hidden' }}>
                <div
                  style={{
                    width: `${progress}%`,
                    height: '100%',
                    background: 'linear-gradient(90deg, #2563EB, #10B981)',
                    transition: 'width 0.15s ease',
                  }}
                />
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div
          style={{
            padding: '16px 24px',
            borderTop: '1px solid #E2E8F0',
            background: '#F8FAFC',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'flex-end',
            gap: '10px',
          }}
        >
          <button
            type="button"
            onClick={onClose}
            className="btn btn-secondary"
            style={{ borderRadius: '8px', fontSize: '12.5px' }}
          >
            {resultMessage ? 'Close' : 'Cancel'}
          </button>

          {!resultMessage && (
            <button
              type="button"
              disabled={importing || (mode === 'json' ? !jsonBackupData : allParsedRows.length === 0)}
              onClick={handleRunImport}
              className="btn btn-primary"
              style={{
                borderRadius: '8px',
                fontSize: '12.5px',
                fontWeight: '800',
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                padding: '8px 20px',
                boxShadow: '0 4px 12px rgba(37, 99, 235, 0.25)',
              }}
            >
              <CheckCircle size={15} />
              <span>
                {importing
                  ? `Importing (${progress}%)...`
                  : mode === 'json'
                    ? (allParsedRows.length > 0 ? `Restore Backup (${allParsedRows.length} Customers)` : 'Restore Backup Now')
                    : `Import ${allParsedRows.length} Records Now`}
              </span>
            </button>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};
