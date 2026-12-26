import React from 'react';
import { RotateCcw, FolderOpen, FileSpreadsheet, Download, Upload } from 'lucide-react';
import { PerformanceModeCard } from '../PerformanceModeCard';

export const BackupSystemTab = ({
  backupConfig,
  backupPathInput,
  setBackupPathInput,
  mirrorPathInput,
  setMirrorPathInput,
  savingBackupPath,
  runningAutoBackup,
  openingFolder,
  backupSuccessMsg,
  onUpdateBackupPath,
  onOpenBackupFolder,
  onRunManualAutoBackup,
  onExportCustomersCSV,
  onExportJSONBackup,
  onOpenImport,
}) => (
  <div role="tabpanel" id="panel-backup" aria-labelledby="tab-backup" className="settings-stack">
    <div className="settings-card">
      <div className="settings-card-head">
        <div>
          <h2 className="settings-card-title">
            <RotateCcw size={18} color="#2563EB" />
            <span>Daily Auto-Backup &amp; Retention Policy (Max 30 Backups)</span>
          </h2>
          <p className="settings-card-subtitle">
            Automatic daily backup triggers once when desktop app opens. Retains up to 30 backups; older files are automatically purged.
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <span className="settings-info-pill">Retention: Max 30 Backups</span>
          {backupConfig?.lastAutoBackupDate === new Date().toISOString().split('T')[0] && (
            <span className="settings-saved-pill">✓ Backed Up Today</span>
          )}
        </div>
      </div>

      {backupSuccessMsg && <div className="settings-alert-success">{backupSuccessMsg}</div>}

      <div className="settings-subpanel">
        <div className="settings-row">
          <label
            htmlFor="backup-storage-path"
            style={{ fontSize: 12, fontWeight: 800, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: 6 }}
          >
            <FolderOpen size={16} color="#2563EB" />
            <span>BACKUP STORAGE FOLDER LOCATION (CONFIGURABLE)</span>
          </label>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <button type="button" onClick={() => setBackupPathInput('C:\\Vasantham_CRM_Backups')} className="settings-chip-btn">
              Preset: C:\Vasantham_CRM_Backups
            </button>
            <button type="button" onClick={() => setBackupPathInput('C:\\Users\\Public\\Vasantham_CRM_Backups')} className="settings-chip-btn">
              Preset: Public Share
            </button>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <input
            id="backup-storage-path"
            type="text"
            value={backupPathInput}
            onChange={(e) => setBackupPathInput(e.target.value)}
            placeholder="e.g. C:\Vasantham_CRM_Backups"
            className="settings-input-mono"
          />
          <button type="button" onClick={onUpdateBackupPath} disabled={savingBackupPath} className="settings-dark-btn">
            {savingBackupPath ? 'Saving...' : 'Set Storage Path'}
          </button>
          <button type="button" onClick={onOpenBackupFolder} disabled={openingFolder} className="settings-soft-btn">
            <FolderOpen size={14} />
            <span>{openingFolder ? 'Opening...' : 'Open in Explorer'}</span>
          </button>
        </div>

        <p style={{ fontSize: 11.5, color: 'var(--text-muted)', margin: 0 }}>
          All customers, quotations, lost sales, KPIs, referrers, targets, forms, branding, WhatsApp templates, and AI reports are saved atomically as compact v2 JSON.
        </p>

        <div style={{ marginTop: 6, paddingTop: 12, borderTop: '1px solid var(--border-default)', display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div className="settings-row">
            <label htmlFor="backup-mirror-path" style={{ fontSize: 12, fontWeight: 800, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              Secondary Off-PC Mirror Folder (OneDrive / Google Drive / USB / LAN)
            </label>
            {backupConfig?.mirrorActive ? (
              <span className="settings-ok-pill">
                Mirror Active{backupConfig.lastMirrorDate ? ` · Last: ${backupConfig.lastMirrorDate}` : ''}
              </span>
            ) : (
              <span className="settings-warn-pill">Local drive only — set a mirror folder for safety</span>
            )}
          </div>
          <input
            id="backup-mirror-path"
            type="text"
            value={mirrorPathInput}
            onChange={(e) => setMirrorPathInput(e.target.value)}
            placeholder="Optional: e.g. C:\Users\You\OneDrive\Vasantham_Backups or E:\CRM_Backup"
            className="settings-input-mono"
          />
          {backupConfig?.lastMirrorError && (
            <p style={{ fontSize: 11.5, color: '#DC2626', margin: 0 }}>
              Last mirror error: {backupConfig.lastMirrorError}
            </p>
          )}
        </div>
      </div>

      <div className="settings-row">
        <div style={{ fontSize: 13, color: 'var(--text-secondary)', fontWeight: 700 }}>
          Total Retained Auto-Backups:{' '}
          <span style={{ color: 'var(--primary-600)', fontWeight: 900 }}>{backupConfig?.totalBackupsCount || 0} / 30</span>
        </div>

        <button type="button" onClick={onRunManualAutoBackup} disabled={runningAutoBackup} className="settings-primary-btn">
          <RotateCcw size={15} className={runningAutoBackup ? 'spin-anim' : ''} />
          <span>{runningAutoBackup ? 'Running Backup...' : 'Run Auto-Backup Now'}</span>
        </button>
      </div>

      {backupConfig?.backups && backupConfig.backups.length > 0 && (
        <div className="settings-backup-table-wrap">
          <table className="settings-backup-table">
            <thead>
              <tr>
                <th>Backup File Name</th>
                <th>File Size</th>
                <th>Created Date</th>
                <th style={{ textAlign: 'right' }}>Retention Status</th>
              </tr>
            </thead>
            <tbody>
              {backupConfig.backups.slice(0, 10).map((b, idx) => (
                <tr key={b.name}>
                  <td style={{ fontFamily: 'var(--font-mono)', fontWeight: 700, color: 'var(--text-primary)' }}>
                    📄 {b.name}
                  </td>
                  <td style={{ color: '#475569', fontWeight: 600 }}>{b.sizeFormatted}</td>
                  <td style={{ color: 'var(--text-muted)' }}>{new Date(b.createdAt).toLocaleString('en-IN')}</td>
                  <td style={{ textAlign: 'right' }}>
                    <span className="settings-ok-pill">Retained ({idx + 1}/30)</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>

    <PerformanceModeCard />

    <div className="settings-card">
      <div className="settings-card-head">
        <div>
          <h2 className="settings-card-title">Data Export &amp; Database Backup</h2>
          <p className="settings-card-subtitle">
            Export your showroom records to CSV or create full JSON database snapshots for offline backup and migration.
          </p>
        </div>
      </div>

      <div className="settings-grid-2">
        <button type="button" onClick={onExportCustomersCSV} className="settings-export-tile">
          <div className="settings-export-icon is-green">
            <FileSpreadsheet size={20} />
          </div>
          <div>
            <div style={{ fontSize: 14, fontWeight: 800, color: 'var(--text-primary)' }}>Export Customers CSV</div>
            <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
              Download Excel spreadsheet file of customer lead database
            </div>
          </div>
        </button>

        <button type="button" onClick={onExportJSONBackup} className="settings-export-tile">
          <div className="settings-export-icon is-blue">
            <Download size={20} />
          </div>
          <div>
            <div style={{ fontSize: 14, fontWeight: 800, color: 'var(--text-primary)' }}>Export JSON Database Snapshot</div>
            <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
              Full v2 database backup file including schemas, quotes &amp; settings
            </div>
          </div>
        </button>
      </div>

      <div style={{ display: 'flex', gap: 10, marginTop: 4, flexWrap: 'wrap' }}>
        <button type="button" onClick={() => onOpenImport('csv')} className="settings-primary-btn">
          <Upload size={15} />
          <span>Import Customers from CSV File</span>
        </button>

        <button type="button" onClick={() => onOpenImport('json')} className="settings-chip-btn" style={{ padding: '10px 18px', fontSize: 12.5, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <Upload size={15} />
          <span>Restore JSON Backup</span>
        </button>
      </div>
    </div>
  </div>
);
