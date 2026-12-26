import React, { useState, useEffect, useRef } from 'react';
import { Plus, RefreshCw, WifiOff, QrCode, Smartphone, Target, UserPlus, FileText, Handshake, ChevronDown } from 'lucide-react';
import { api } from '../../services/api';
import { useVisiblePolling } from '../../hooks/useVisiblePolling';
import { useLiveEvents } from '../../hooks/useLiveEvents';

export const Header = ({
  title,
  subtitle,
  onAddCustomer,
  showAddCustomer = false,
  isOnline = true,
  isChecking = false,
  onRetryConnection,
  onOpenPairingModal,
  onTitleClick,
  onRefresh,
  isRefreshing = false,
  lastSyncTime,
  showTargetPill = false,
  onOpenDashboard,
  onQuickNavigate,
}) => {
  const [activeDeviceCount, setActiveDeviceCount] = useState(0);
  const [targetProgress, setTargetProgress] = useState(null);
  const [showQuickMenu, setShowQuickMenu] = useState(false);
  const quickMenuRef = useRef(null);

  useEffect(() => {
    const closeMenu = (e) => {
      if (quickMenuRef.current && !quickMenuRef.current.contains(e.target)) {
        setShowQuickMenu(false);
      }
    };
    document.addEventListener('mousedown', closeMenu);
    return () => document.removeEventListener('mousedown', closeMenu);
  }, []);

  const checkDevices = async () => {
    try {
      const res = await api.getConnectedDevices();
      if (res && res.success) {
        setActiveDeviceCount(res.activeCount || 0);
      }
    } catch (e) {
      console.warn('Header device check warning:', e?.message || e);
    }
  };

  const fetchTargetProgress = async () => {
    if (!showTargetPill) return;
    try {
      const d = new Date();
      const month = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const res = await api.getTargetProgress({ month });
      const info = res?.data;
      if (info && Number(info.salesTarget) > 0) {
        const achieved = Number(info.actualSales ?? 0);
        const pct = Math.round((achieved / Number(info.salesTarget)) * 100);
        setTargetProgress({ pct, salesValue: achieved, salesTarget: Number(info.salesTarget) });
      }
    } catch (e) {
      console.warn('Header target progress warning:', e?.message || e);
    }
  };

  useEffect(() => {
    checkDevices();
    fetchTargetProgress();
  }, [showTargetPill]);

  useLiveEvents(['devices'], checkDevices);
  useLiveEvents(['customers', 'dashboard', 'quotations'], fetchTargetProgress, { enabled: showTargetPill });
  useVisiblePolling(checkDevices, 60000);
  useVisiblePolling(fetchTargetProgress, 90000, [showTargetPill]);

  return (
    <header className="app-header">
      <div className="page-header-intro">
        <h1
          className="page-header-title"
          onClick={onTitleClick}
          style={{
            cursor: onTitleClick ? 'pointer' : 'default',
            userSelect: 'none',
            WebkitUserSelect: 'none',
          }}
          title={onTitleClick ? 'Click 5 times on Settings to activate Developer Mode' : ''}
        >
          {title || 'Customers'}
        </h1>
        <p className="page-header-subtitle">
          {subtitle || 'Manage and track all customer interactions'}
        </p>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
        {/* Compact Quick Create Menu */}
        {(onAddCustomer || onQuickNavigate) && (
          <div ref={quickMenuRef} style={{ position: 'relative' }}>
            <button
              type="button"
              onClick={() => setShowQuickMenu((v) => !v)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                backgroundColor: '#2563EB',
                border: 'none',
                color: '#FFFFFF',
                padding: '7px 12px',
                borderRadius: '8px',
                fontSize: '12px',
                fontWeight: '700',
                cursor: 'pointer',
                boxShadow: '0 2px 6px rgba(37, 99, 235, 0.25)',
              }}
              title="Quick create from any tab"
            >
              <Plus size={14} />
              <span>New</span>
              <ChevronDown size={12} />
            </button>
            {showQuickMenu && (
              <div
                style={{
                  position: 'absolute',
                  right: 0,
                  top: 'calc(100% + 6px)',
                  minWidth: '176px',
                  background: '#FFFFFF',
                  border: '1px solid #E2E8F0',
                  borderRadius: '10px',
                  boxShadow: '0 14px 32px -10px rgba(15, 23, 42, 0.22)',
                  padding: '5px',
                  zIndex: 500,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '2px',
                }}
              >
                {onAddCustomer && (
                  <button
                    type="button"
                    onClick={() => { setShowQuickMenu(false); onAddCustomer(); }}
                    style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '8px 10px', border: 'none', borderRadius: '7px', background: 'transparent', color: '#0F172A', fontSize: '12.5px', fontWeight: '600', cursor: 'pointer', textAlign: 'left' }}
                  >
                    <UserPlus size={14} color="#2563EB" /> Add Customer <span style={{ marginLeft: 'auto', fontSize: '10px', color: '#94A3B8' }}>Ctrl+N</span>
                  </button>
                )}
                {onQuickNavigate && (
                  <button
                    type="button"
                    onClick={() => { setShowQuickMenu(false); onQuickNavigate('quotations'); }}
                    style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '8px 10px', border: 'none', borderRadius: '7px', background: 'transparent', color: '#0F172A', fontSize: '12.5px', fontWeight: '600', cursor: 'pointer', textAlign: 'left' }}
                  >
                    <FileText size={14} color="#4F46E5" /> Quotations
                  </button>
                )}
                {onQuickNavigate && (
                  <button
                    type="button"
                    onClick={() => { setShowQuickMenu(false); onQuickNavigate('referrers'); }}
                    style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '8px 10px', border: 'none', borderRadius: '7px', background: 'transparent', color: '#0F172A', fontSize: '12.5px', fontWeight: '600', cursor: 'pointer', textAlign: 'left' }}
                  >
                    <Handshake size={14} color="#0D9488" /> Referrers
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {/* Owner Monthly Target Progress Pill */}
        {showTargetPill && targetProgress && onOpenDashboard && (
          <button
            type="button"
            onClick={onOpenDashboard}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              backgroundColor: targetProgress.pct >= 100 ? '#ECFDF5' : targetProgress.pct >= 60 ? '#FEFCE8' : '#F8FAFC',
              border: `1px solid ${targetProgress.pct >= 100 ? '#A7F3D0' : targetProgress.pct >= 60 ? '#FDE68A' : '#E2E8F0'}`,
              padding: '7px 12px',
              borderRadius: '8px',
              fontSize: '12px',
              fontWeight: '700',
              color: targetProgress.pct >= 100 ? '#047857' : targetProgress.pct >= 60 ? '#B45309' : '#334155',
              cursor: 'pointer',
              transition: 'all 0.2s ease',
            }}
            title={`Monthly Target Progress: ₹${targetProgress.salesValue.toLocaleString('en-IN')} / ₹${targetProgress.salesTarget.toLocaleString('en-IN')} — Click to open Dashboard`}
          >
            <Target size={14} color={targetProgress.pct >= 100 ? '#059669' : targetProgress.pct >= 60 ? '#D97706' : '#2563EB'} />
            <span>Target: {targetProgress.pct}%</span>
          </button>
        )}

        {/* Mobile App QR Pairing Shortcut with Live Connected Badge */}
        {onOpenPairingModal && (
          <button
            type="button"
            onClick={onOpenPairingModal}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              backgroundColor: activeDeviceCount > 0 ? '#F0FDF4' : '#EFF6FF',
              border: `1px solid ${activeDeviceCount > 0 ? '#86EFAC' : '#BFDBFE'}`,
              padding: '7px 14px',
              borderRadius: '8px',
              fontSize: '12px',
              fontWeight: '700',
              color: activeDeviceCount > 0 ? '#15803D' : '#1D4ED8',
              cursor: 'pointer',
              transition: 'all 0.2s ease',
              boxShadow: activeDeviceCount > 0 ? '0 1px 4px rgba(22, 163, 74, 0.15)' : 'none',
            }}
            title="Show QR Code to pair employee mobile app with this desktop server"
          >
            <QrCode size={15} color={activeDeviceCount > 0 ? '#16A34A' : '#2563EB'} />
            <span>Pair Mobile</span>
            {activeDeviceCount > 0 && (
              <span
                style={{
                  backgroundColor: '#16A34A',
                  color: '#FFFFFF',
                  fontSize: '10.5px',
                  fontWeight: '800',
                  padding: '1px 6px',
                  borderRadius: '10px',
                  marginLeft: '2px',
                }}
              >
                {activeDeviceCount} Online
              </span>
            )}
          </button>
        )}

        {/* Live Refresh Button */}
        {onRefresh && (
          <button
            type="button"
            onClick={onRefresh}
            disabled={isRefreshing}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              backgroundColor: '#FFFFFF',
              border: '1px solid #CBD5E1',
              padding: '7px 12px',
              borderRadius: '8px',
              fontSize: '12px',
              fontWeight: '700',
              color: '#334155',
              cursor: isRefreshing ? 'default' : 'pointer',
              transition: 'all 0.2s ease',
              boxShadow: '0 1px 3px rgba(0, 0, 0, 0.04)',
            }}
            title={lastSyncTime ? `Last synced at ${lastSyncTime}. Click to refresh CRM data now.` : 'Refresh CRM data from server'}
          >
            <RefreshCw
              size={13}
              color="#2563EB"
              style={{
                animation: isRefreshing ? 'spin 0.8s linear infinite' : 'none',
                transition: 'transform 0.2s ease',
              }}
            />
            <span>{isRefreshing ? 'Syncing...' : 'Refresh'}</span>
          </button>
        )}

        {/* Server Offline Alert (Only displayed when backend is disconnected) */}
        {!isOnline && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              backgroundColor: '#FEF2F2',
              border: '1px solid #FECDD3',
              padding: '5px 12px',
              borderRadius: '20px',
              fontSize: '12px',
              fontWeight: '700',
              color: '#B91C1C',
            }}
          >
            <WifiOff size={14} color="#EF4444" />
            <span>Server Offline</span>
            {onRetryConnection && (
              <button
                type="button"
                onClick={onRetryConnection}
                disabled={isChecking}
                style={{
                  background: '#FEE2E2',
                  border: '1px solid #FCA5A5',
                  color: '#991B1B',
                  borderRadius: '12px',
                  padding: '2px 8px',
                  fontSize: '11px',
                  fontWeight: '800',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '3px',
                }}
              >
                <RefreshCw size={10} className={isChecking ? 'spin-animation' : ''} />
                <span>{isChecking ? 'Checking...' : 'Reconnect'}</span>
              </button>
            )}
          </div>
        )}

        {showAddCustomer && (
          <button
            type="button"
            onClick={onAddCustomer}
            className="btn btn-primary"
            style={{
              padding: '9px 18px',
              fontSize: '13px',
              fontWeight: '800',
              borderRadius: '8px',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
            }}
          >
            <Plus size={16} />
            <span>Add New Customer</span>
          </button>
        )}
      </div>
    </header>
  );
};
