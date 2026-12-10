import React, { useState, useEffect } from 'react';
import { Plus, RefreshCw, WifiOff, QrCode, Smartphone, Target } from 'lucide-react';
import { api } from '../../services/api';
import { useVisiblePolling } from '../../hooks/useVisiblePolling';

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
}) => {
  const [activeDeviceCount, setActiveDeviceCount] = useState(0);
  const [targetProgress, setTargetProgress] = useState(null);

  const checkDevices = async () => {
    try {
      const res = await api.getConnectedDevices();
      if (res && res.success) {
        setActiveDeviceCount(res.activeCount || 0);
      }
    } catch (e) {}
  };

  const fetchTargetProgress = async () => {
    if (!showTargetPill) return;
    try {
      const d = new Date();
      const month = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const res = await api.getExecutiveDashboard({ month });
      const kpi = res?.data?.kpi;
      if (kpi && Number(kpi.salesTarget) > 0) {
        const achieved = Number(kpi.actualSales ?? kpi.salesValue ?? 0);
        const pct = Math.round((achieved / Number(kpi.salesTarget)) * 100);
        setTargetProgress({ pct, salesValue: achieved, salesTarget: Number(kpi.salesTarget) });
      }
    } catch (e) {}
  };

  useEffect(() => {
    checkDevices();
    fetchTargetProgress();
  }, [showTargetPill]);

  useVisiblePolling(checkDevices, 15000);
  useVisiblePolling(fetchTargetProgress, 60000);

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
