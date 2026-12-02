import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  TrendingUp,
  Users,
  Receipt,
  PhoneCall,
  IndianRupee,
  Flame,
  Award,
  AlertTriangle,
  RefreshCw,
  Download,
  CheckCircle,
  Settings,
  Phone,
  MessageSquare,
  Zap,
  ChevronLeft,
  ChevronRight,
  WifiOff,
} from 'lucide-react';
import { api } from '../../services/api';
import { SalesTargetModal } from './SalesTargetModal';
import { ConnectionErrorState } from '../common/ConnectionErrorState';
import { useToneDown } from '../../context/ToneDownContext';
import { getWhatsAppUrl } from '../../utils/whatsappHelper';
import { useVisiblePolling } from '../../hooks/useVisiblePolling';
import './dashboardResponsive.css';
import { ReferralDashboardCard } from '../referrers/ReferralDashboardCard';
import { DashboardDetailModal } from './DashboardDetailModal';
import { YearlyDashboardView, ViewModeToggle } from './YearlyDashboardView';

const pad2 = (n) => String(n).padStart(2, '0');

// Local-time month (toISOString is UTC and can report the wrong day/month near midnight)
const currentMonthStr = () => {
  const d = new Date();
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`;
};

const shiftMonth = (month, delta) => {
  const m = /^(\d{4})-(\d{2})$/.exec(month || '');
  const base = m ? new Date(Number(m[1]), Number(m[2]) - 1, 1) : new Date();
  base.setMonth(base.getMonth() + delta);
  return `${base.getFullYear()}-${pad2(base.getMonth() + 1)}`;
};

const safeNum = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

// 12.5L / 1.2Cr / 45K style amounts
const inrCompact = (v) => {
  const n = safeNum(v);
  const a = Math.abs(n);
  if (a >= 1e7) return `₹${(a / 1e7).toFixed(2).replace(/\.?0+$/, '')}Cr`;
  if (a >= 1e5) return `₹${(a / 1e5).toFixed(2).replace(/\.?0+$/, '')}L`;
  if (a >= 1e3) return `₹${(a / 1e3).toFixed(a >= 1e4 ? 0 : 1).replace(/\.?0+$/, '')}K`;
  return `₹${Math.round(a)}`;
};

// '2026-08-21' -> '21 Aug' (falls back to the raw text if it is not a plain date)
const shortDate = (iso) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));
  if (!m) return String(iso || '');
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
};

const timeAgo = (ts, now = Date.now()) => {
  if (!ts) return '';
  const s = Math.max(0, Math.round((now - ts) / 1000));
  if (s < 10) return 'just now';
  if (s < 60) return `${s}s ago`;
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m ago`;
  return `${Math.round(m / 60)}h ago`;
};

const friendlyError = (err) => {
  const msg = (err && err.message) || '';
  if (/failed to fetch|networkerror|network request|econnrefused|load failed/i.test(msg)) {
    return 'The CRM server is not reachable. Make sure the backend is running, then retry.';
  }
  if (/abort|timed? ?out/i.test(msg)) return 'The server took too long to respond. Please retry.';
  return msg || 'Failed to load executive dashboard';
};

// Pulsing placeholder used while the first load is in flight
const SkeletonBlock = ({ h = 120, r = 20 }) => (
  <div
    style={{
      height: h,
      borderRadius: r,
      background: 'linear-gradient(90deg, #EEF2F7 25%, #F8FAFC 50%, #EEF2F7 75%)',
      backgroundSize: '200% 100%',
      animation: 'dashShimmer 1.3s infinite linear',
    }}
  />
);

const PANEL_LIMIT = 5;

// "View all N →" link shown under a capped list when more records exist
const ViewAll = ({ total, shown, label, onClick }) => {
  if (!onClick || total <= shown) return null;
  return (
    <button
      type="button"
      onClick={onClick}
      className="dash-viewall"
      aria-label={`View all ${total} ${label}`}
    >
      View all {total} <ChevronRight size={14} />
    </button>
  );
};

export const ExecutiveDashboardView = ({ onViewAll } = {}) => {
  const { isToneDown } = useToneDown();
  const thisMonth = currentMonthStr();

  const [metrics, setMetrics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const [selectedMonth, setSelectedMonth] = useState(thisMonth);
  const [lastUpdated, setLastUpdated] = useState(null);
  const [, setTick] = useState(0);

  const [showTargetModal, setShowTargetModal] = useState(false);
  const [viewMode, setViewMode] = useState('month'); // 'month' | 'year'
  const [detailKind, setDetailKind] = useState(null); // 'revenue' | 'funnel' | 'followups' | 'pipeline'

  const reqId = useRef(0);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const fetchDashboardData = useCallback(
    async (silent = false) => {
      const id = ++reqId.current;
      if (silent) setRefreshing(true);
      else setLoading(true);
      try {
        const res = await api.getDashboardMetrics({ month: selectedMonth });
        if (!mounted.current || id !== reqId.current) return; // ignore a stale response (month changed meanwhile)
        if (!res || res.success === false || !res.data) {
          throw new Error((res && res.message) || 'The server returned an empty dashboard response.');
        }
        setMetrics(res.data);
        setError(null);
        setLastUpdated(Date.now());
      } catch (err) {
        if (!mounted.current || id !== reqId.current) return;
        console.error('Error fetching dashboard metrics:', err);
        setError(friendlyError(err));
      } finally {
        if (mounted.current && id === reqId.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [selectedMonth]
  );

  // Month change: never show the previous month's numbers under the new month's label
  useEffect(() => {
    setMetrics((prev) => (prev && prev.month === selectedMonth ? prev : null));
    fetchDashboardData();
  }, [selectedMonth, fetchDashboardData]);

  // Quiet refresh once a minute while the window is visible and focused
  useVisiblePolling(() => fetchDashboardData(true), 60000, [fetchDashboardData]);

  // Keep the "Updated … ago" label current
  useEffect(() => {
    const t = setInterval(() => setTick((n) => n + 1), 30000);
    return () => clearInterval(t);
  }, []);

  const kpi = metrics?.kpi || {};
  const salespersonPerformance = metrics?.salespersonPerformance || [];
  const overdueFollowups = metrics?.overdueFollowupsList || [];
  const recentDeals = metrics?.recentDealWins || [];
  const topOpportunities = metrics?.topOpportunities || [];
  const totals = {
    overdue: safeNum(metrics?.counts?.overdue ?? kpi.overdueFollowups),
    wins: safeNum(metrics?.counts?.wins ?? recentDeals.length),
    deals: safeNum(metrics?.counts?.openDeals ?? topOpportunities.length),
  };
  const forecast = metrics?.forecast || null;

  // Pace-aware colours: red only when genuinely behind where the month should be
  const achievement = safeNum(kpi.achievementPercent);
  const elapsedPct = forecast && forecast.daysInMonth > 0 ? (safeNum(forecast.daysElapsed) / forecast.daysInMonth) * 100 : null;
  const earlyMonth = Boolean(forecast?.isCurrentMonth && safeNum(forecast.daysElapsed) < 5);
  const paceColor = (pct) => {
    if (pct >= 100) return '#059669';
    if (elapsedPct === null || elapsedPct <= 0) {
      return pct >= 70 ? '#2563EB' : pct >= 40 ? '#D97706' : '#DC2626';
    }
    if (earlyMonth) return '#64748B'; // too early to judge
    const ratio = pct / elapsedPct;
    return ratio >= 1 ? '#059669' : ratio >= 0.7 ? '#2563EB' : ratio >= 0.4 ? '#D97706' : '#DC2626';
  };
  const achievementColor = paceColor(achievement);

  const isFutureMonth = selectedMonth > thisMonth;
  const staffRows = salespersonPerformance;
  const allStaffIdle =
    staffRows.length > 0 && staffRows.every((s) => safeNum(s.sales) === 0 && safeNum(s.quotes) === 0 && safeNum(s.orders) === 0);
  const sameTarget = staffRows.length > 0 && staffRows.every((s) => !s.targetDisabled && s.target === staffRows[0].target) ? staffRows[0].target : null;
  const pipelineValue = safeNum(kpi.totalPipelineValue);
  const noRevenueYet = safeNum(kpi.actualSales) === 0 && safeNum(kpi.orders) === 0;

  const detailProps = (kind, label) => ({
    'data-detail': kind,
    role: 'button',
    tabIndex: 0,
    'aria-label': `${label} — open detailed dashboard`,
    onClick: () => setDetailKind(kind),
    onKeyDown: (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        setDetailKind(kind);
      }
    },
  });

  const OpenHint = () => (
    <span className="dd-open-hint kp-hide-sm">
      View details <ChevronRight size={13} />
    </span>
  );

  const handleExportSummaryCSV = () => {
    if (!metrics) return;

    const headers = ['KPI Metric', 'Value'];
    const rows = [
      ['Month', selectedMonth],
      ['Sales Target (INR)', kpi.salesTarget || 0],
      ['Actual Sales (INR)', kpi.actualSales || 0],
      ['Total Walk-ins', kpi.totalWalkins || 0],
      ['Quotations Count', kpi.quotations || 0],
      ['Orders Confirmed', kpi.orders || 0],
      ['Conversion Rate %', `${kpi.conversionRate || 0}%`],
      ['Pending Follow-ups', kpi.pendingFollowups || 0],
      ['Overdue Follow-ups', kpi.overdueFollowups || 0],
      ['Total Pipeline Value (INR)', kpi.totalPipelineValue || 0],
      ['Hot Pipeline Value (INR)', kpi.hotPipelineValue || 0],
      ['Average Bill Value (INR)', kpi.averageBillValue || 0],
    ];

    // Quote every cell and add a BOM so Excel opens it correctly (the old data: URL broke on "#" and commas)
    const esc = (c) => {
      const v = c === null || c === undefined ? '' : String(c);
      return /[",\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
    };
    const csvText = '\uFEFF' + [headers, ...rows].map((r) => r.map(esc).join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob([csvText], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `Executive_Dashboard_Summary_${selectedMonth}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  if (viewMode === 'year') {
    return <YearlyDashboardView mode={viewMode} onModeChange={setViewMode} />;
  }

  return (
    <div className="executive-dashboard-root" style={{ display: 'flex', flexDirection: 'column', gap: isToneDown ? '12px' : '20px' }}>
      {/* 1. Toolbar (page title lives in the app header above, so it is not repeated here) */}
      <div
        className="dash-toolbar-card"
        style={{
          backgroundColor: '#FFFFFF',
          borderRadius: isToneDown ? '8px' : '20px',
          border: '1px solid #CBD5E1',
          padding: isToneDown ? '10px 14px' : '12px 20px',
          boxShadow: isToneDown ? 'none' : '0 2px 8px rgba(0, 0, 0, 0.02)',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '12px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
          <ViewModeToggle mode={viewMode} onChange={setViewMode} />
          <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
            <button
              type="button"
              onClick={() => setSelectedMonth((m) => shiftMonth(m, -1))}
              style={{ backgroundColor: '#F8FAFC', border: '1px solid #CBD5E1', borderRadius: '6px', padding: '5px 6px', cursor: 'pointer', color: '#0F172A', display: 'flex' }}
              title="Previous month"
              aria-label="Previous month"
            >
              <ChevronLeft size={14} />
            </button>
            <input
              type="month"
              value={selectedMonth}
              max={thisMonth}
              onChange={(e) => e.target.value && setSelectedMonth(e.target.value)}
              style={{ padding: '5px 10px', borderRadius: '6px', border: '1px solid #CBD5E1', fontSize: '12px', color: '#0F172A', backgroundColor: '#FFFFFF', outline: 'none' }}
            />
            <button
              type="button"
              onClick={() => setSelectedMonth((m) => shiftMonth(m, 1))}
              disabled={selectedMonth >= thisMonth}
              style={{ backgroundColor: '#F8FAFC', border: '1px solid #CBD5E1', borderRadius: '6px', padding: '5px 6px', cursor: selectedMonth >= thisMonth ? 'not-allowed' : 'pointer', color: '#0F172A', display: 'flex', opacity: selectedMonth >= thisMonth ? 0.4 : 1 }}
              title="Next month"
              aria-label="Next month"
            >
              <ChevronRight size={14} />
            </button>
            {selectedMonth !== thisMonth && (
              <button
                type="button"
                onClick={() => setSelectedMonth(thisMonth)}
                style={{ backgroundColor: '#EFF6FF', border: '1px solid #BFDBFE', borderRadius: '6px', padding: '5px 10px', fontSize: '12px', fontWeight: '700', cursor: 'pointer', color: '#2563EB', marginLeft: '4px' }}
              >
                This month
              </button>
            )}
          </div>

          <span className="dash-updated" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '12px', color: error ? '#B45309' : '#64748B', fontWeight: '600' }}>
            <span style={{ width: '7px', height: '7px', borderRadius: '50%', backgroundColor: error ? '#F59E0B' : '#10B981', display: 'inline-block' }} />
            {error ? (metrics ? 'Showing last loaded data' : 'Not connected') : refreshing ? 'Updating…' : lastUpdated ? `Updated ${timeAgo(lastUpdated)}` : 'Live'}
          </span>
        </div>

        {/* Right Tools */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={() => setShowTargetModal(true)}
            title="Set monthly targets"
            aria-label="Set targets"
            style={{ backgroundColor: '#F8FAFC', border: '1px solid #CBD5E1', borderRadius: '6px', padding: '5px 12px', fontSize: '12px', fontWeight: '700', cursor: 'pointer', color: '#0F172A', display: 'flex', alignItems: 'center', gap: '5px' }}
          >
            <Settings size={13} />
            <span className="dash-btn-label">Set Targets</span>
          </button>

          <button
            type="button"
            onClick={handleExportSummaryCSV}
            disabled={!metrics}
            title="Export this month as CSV"
            aria-label="Export CSV"
            style={{ backgroundColor: '#F8FAFC', border: '1px solid #CBD5E1', borderRadius: '6px', padding: '5px 12px', fontSize: '12px', fontWeight: '700', cursor: metrics ? 'pointer' : 'not-allowed', color: '#0F172A', display: 'flex', alignItems: 'center', gap: '5px', opacity: metrics ? 1 : 0.5 }}
          >
            <Download size={13} />
            <span className="dash-btn-label">Export CSV</span>
          </button>
        </div>
      </div>

      {!metrics && loading ? (
        <div aria-busy="true" aria-label="Loading dashboard" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <style>{'@keyframes dashShimmer { 0% { background-position: 200% 0; } 100% { background-position: -200% 0; } }'}</style>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '16px' }}>
            {[0, 1, 2, 3].map((i) => (
              <SkeletonBlock key={i} h={170} />
            ))}
          </div>
          <SkeletonBlock h={220} />
          <SkeletonBlock h={300} />
        </div>
      ) : !metrics && error ? (
        <ConnectionErrorState
          title="Unable to Load Dashboard Metrics"
          message={error}
          onRetry={() => fetchDashboardData()}
          isRetrying={loading}
        />
      ) : (
        <>
          {/* Stale-data banner: a refresh failed but the last good numbers are still shown */}
          {error && (
            <div role="alert" className="dash-note" style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '10px 14px', borderRadius: '12px', backgroundColor: '#FFFBEB', border: '1px solid #FDE68A', color: '#92400E', fontSize: '12.5px' }}>
              <WifiOff size={15} />
              <span style={{ flex: 1 }}>
                <strong>Couldn&apos;t refresh.</strong> {error} Showing the last data we loaded.
              </span>
              <button
                type="button"
                onClick={() => fetchDashboardData(true)}
                disabled={refreshing}
                style={{ backgroundColor: '#FFFFFF', border: '1px solid #FDE68A', borderRadius: '6px', padding: '4px 10px', fontSize: '12px', fontWeight: '700', cursor: 'pointer', color: '#92400E', display: 'flex', alignItems: 'center', gap: '5px' }}
              >
                <RefreshCw size={12} className={refreshing ? 'spin' : ''} /> Retry
              </button>
            </div>
          )}

          {isFutureMonth && (
            <div role="status" className="dash-note" style={{ padding: '10px 14px', borderRadius: '12px', backgroundColor: '#F8FAFC', border: '1px solid #CBD5E1', color: '#334155', fontSize: '12.5px', fontWeight: '600' }}>
              This month hasn&apos;t started yet, so there is nothing to show.
            </div>
          )}

          {/* Explain a zero-revenue month instead of leaving a wall of zeros */}
          {!isFutureMonth && noRevenueYet && pipelineValue > 0 && (
            <div className="dash-note" style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '10px 16px', borderRadius: '14px', backgroundColor: '#EFF6FF', border: '1px solid #BFDBFE', color: '#1E3A8A', fontSize: '12.5px', fontWeight: '600' }}>
              <TrendingUp size={15} />
              <span>
                No orders closed in {selectedMonth} yet, but <strong>{inrCompact(pipelineValue)}</strong> is open in the pipeline
                {safeNum(kpi.hotPipelineValue) > 0 ? <> (<strong>{inrCompact(kpi.hotPipelineValue)}</strong> hot)</> : null}
                {safeNum(kpi.overdueFollowups) > 0 ? <> and <strong>{kpi.overdueFollowups}</strong> follow-ups are overdue.</> : '.'}
              </span>
            </div>
          )}

          {/* 2. Four KPI cards — always ONE horizontal row; density adapts to the available width (see dashboardResponsive.css) */}
          <div className="dash-kpi-grid">
            {/* HERO CARD: Monthly Revenue Goal */}
            <div className="dash-kpi-hero" {...detailProps('revenue', 'Revenue goal')} style={{ backgroundColor: '#0F172A', color: '#FFFFFF', boxShadow: '0 4px 15px rgba(0, 0, 0, 0.05)' }}>
              <OpenHint />
              <div>
                <div className="kp-head" style={{ flexWrap: 'wrap' }}>
                  <span className="kp-label" style={{ color: '#94A3B8', letterSpacing: '0.05em' }} title={`Showroom revenue goal (${selectedMonth})`}>
                    <span className="kp-long">SHOWROOM REVENUE GOAL ({selectedMonth})</span>
                    <span className="kp-short">REVENUE GOAL</span>
                  </span>
                  <div className="kp-badge" style={{ backgroundColor: `${achievementColor}25`, color: achievementColor, border: `1px solid ${achievementColor}40` }}>
                    <Zap />
                    <span>
                      {achievement}%<span className="kp-hide-sm"> Achieved</span>
                    </span>
                  </div>
                </div>

                <div className="kp-hero-val" title={`₹${safeNum(kpi.actualSales).toLocaleString('en-IN')} of ₹${safeNum(kpi.salesTarget).toLocaleString('en-IN')}`}>
                  <span className="kp-long">₹{safeNum(kpi.actualSales).toLocaleString('en-IN')}</span>
                  <span className="kp-short">{inrCompact(kpi.actualSales)}</span>{' '}
                  <span className="kp-hero-target">
                    / <span className="kp-long">₹{safeNum(kpi.salesTarget).toLocaleString('en-IN')} target</span>
                    <span className="kp-short">{inrCompact(kpi.salesTarget)}</span>
                  </span>
                </div>

                {/* Progress Meter (visible track + marker for "where the month should be today") */}
                <div style={{ position: 'relative', height: '8px', backgroundColor: 'rgba(255, 255, 255, 0.2)', borderRadius: '4px', marginTop: '10px', overflow: 'hidden' }}>
                  <div style={{ height: '100%', width: `${Math.min(achievement, 100)}%`, backgroundColor: achievementColor === '#64748B' ? '#94A3B8' : achievementColor, borderRadius: '4px', transition: 'width 0.3s ease' }} />
                  {forecast?.isCurrentMonth && elapsedPct !== null && (
                    <div title={`Expected by today: ${Math.round(elapsedPct)}%`} style={{ position: 'absolute', top: 0, bottom: 0, left: `${Math.min(elapsedPct, 100)}%`, width: '2px', backgroundColor: '#FFFFFF', opacity: 0.85 }} />
                  )}
                </div>

                {/* Pacing */}
                {forecast?.isCurrentMonth && (
                  <div className="kp-sub kp-hide-sm" style={{ marginTop: '8px', color: '#CBD5E1' }}>
                    {safeNum(kpi.actualSales) >= safeNum(kpi.salesTarget) && safeNum(kpi.salesTarget) > 0 ? (
                      <span style={{ color: '#4ADE80', fontWeight: '700' }}>✓ Target achieved</span>
                    ) : (
                      <>
                        {forecast.daysElapsed >= 3 && safeNum(kpi.actualSales) > 0 && (
                          <span className="kp-hide-md">Projected <strong style={{ color: '#FFFFFF' }}>{inrCompact(forecast.projectedSales)}</strong> by month end · </span>
                        )}
                        {forecast.daysLeft > 0 ? (
                          <span>need <strong style={{ color: '#FFFFFF' }}>{inrCompact(forecast.requiredDailyRate)}/day</strong><span className="kp-hide-md"> for {forecast.daysLeft} more day{forecast.daysLeft === 1 ? '' : 's'}</span></span>
                        ) : (
                          <span>last day of the month</span>
                        )}
                      </>
                    )}
                  </div>
                )}
              </div>

              <div className="kp-sub kp-hide-md" style={{ display: 'flex', justifyContent: 'space-between', gap: '8px', marginTop: '10px', color: '#CBD5E1' }}>
                <span>Rem: <strong style={{ color: '#FFFFFF' }}>₹{Math.max(safeNum(kpi.salesTarget) - safeNum(kpi.actualSales), 0).toLocaleString('en-IN')}</strong></span>
                <span>Orders: <strong style={{ color: '#4ADE80' }}>{kpi.orders || 0} closed</strong></span>
              </div>
            </div>

            {/* CARD 2: Conversion Funnel — one labelled row per stage; each bar is sized against the biggest stage */}
            <div className="dash-kpi-card" {...detailProps('funnel', 'Conversion funnel')} style={{ backgroundColor: '#FFFFFF', border: '1px solid #CBD5E1', boxShadow: '0 2px 8px rgba(0,0,0,0.02)' }}>
              <OpenHint />
              <div className="kp-head">
                <span className="kp-label" style={{ color: '#64748B' }} title="Conversion funnel">
                  <span className="kp-long">CONVERSION FUNNEL</span>
                  <span className="kp-short">FUNNEL</span>
                </span>
                <div className="kp-icon" style={{ backgroundColor: '#EFF6FF', color: '#2563EB' }}>
                  <Users />
                </div>
              </div>

              {(() => {
                const w = safeNum(kpi.totalWalkins);
                const q = safeNum(kpi.quotations);
                const o = safeNum(kpi.orders);
                const top = Math.max(1, w, q, o);
                const pct = (a, b) => (b > 0 ? Math.min(100, Math.round((a / b) * 100)) : 0);
                const stages = [
                  { label: 'Walk-ins', v: w, c: '#2563EB', note: 'all leads this month' },
                  { label: 'Quotations', v: q, c: '#7C3AED', note: w > 0 ? `${pct(q, w)}% of walk-ins` : '' },
                  { label: 'Orders won', v: o, c: '#059669', note: q > 0 ? `${pct(o, q)}% of quotations` : '' },
                ];
                if (w + q + o === 0) {
                  return (
                    <div className="kp-funnel-empty">
                      <span className="kp-funnel-empty-title">No funnel activity yet</span>
                      <span className="kp-hide-sm">Walk-ins, quotations and orders appear here as they are recorded.</span>
                    </div>
                  );
                }
                return (
                  <div className="kp-funnel">
                    {stages.map((st) => (
                      <div key={st.label} className="kp-fr">
                        <div className="kp-fr-top">
                          <span className="kp-fr-dot" style={{ backgroundColor: st.c }} />
                          <span className="kp-fr-label">{st.label}</span>
                          <span className="kp-fr-val">{st.v}</span>
                        </div>
                        <div className="kp-fr-track kp-hide-md" aria-hidden="true">
                          <div className="kp-fr-fill" style={{ width: `${st.v > 0 ? Math.max(4, (st.v / top) * 100) : 0}%`, backgroundColor: st.c }} />
                        </div>
                        {st.note ? <div className="kp-fr-note kp-hide-md">{st.note}</div> : null}
                      </div>
                    ))}
                  </div>
                );
              })()}

              <div className="kp-foot">
                <span className="kp-foot-label">Overall conversion</span>
                <span className="kp-pill" style={safeNum(kpi.conversionRate) > 0 ? { backgroundColor: '#ECFDF5', color: '#047857' } : { backgroundColor: '#F1F5F9', color: '#475569' }}>
                  {kpi.conversionRate || 0}%
                </span>
              </div>
            </div>

            {/* CARD 3: Follow-up Velocity */}
            <div className="dash-kpi-card" {...detailProps('followups', 'Follow-up velocity')} style={{ backgroundColor: '#FFFFFF', border: '1px solid #CBD5E1', boxShadow: '0 2px 8px rgba(0,0,0,0.02)' }}>
              <OpenHint />
              <div className="kp-head">
                <span className="kp-label" style={{ color: '#64748B' }} title="Follow-up velocity">
                  <span className="kp-long">FOLLOW-UP VELOCITY</span>
                  <span className="kp-short">FOLLOW-UPS</span>
                </span>
                <div className="kp-icon" style={{ backgroundColor: '#FAF5FF', color: '#7C3AED' }}>
                  <PhoneCall />
                </div>
              </div>

              <div className="kp-tiles">
                <div className="kp-tile">
                  <div className="kp-micro">PENDING</div>
                  <div className="kp-num" style={{ color: '#0F172A' }}>{kpi.pendingFollowups || 0}</div>
                </div>
                <div className="kp-tile" style={safeNum(kpi.overdueFollowups) > 0 ? { backgroundColor: '#FEF2F2', borderColor: '#FECACA' } : { backgroundColor: '#F0FDF4', borderColor: '#BBF7D0' }}>
                  <div className="kp-micro" style={{ color: safeNum(kpi.overdueFollowups) > 0 ? '#DC2626' : '#059669', fontWeight: 800 }}>OVERDUE</div>
                  <div className="kp-num" style={{ color: safeNum(kpi.overdueFollowups) > 0 ? '#DC2626' : '#059669' }}>{kpi.overdueFollowups || 0}</div>
                </div>
              </div>

              <div className="kp-sub kp-push" style={{ color: kpi.overdueFollowups > 0 ? '#DC2626' : '#059669', fontWeight: '700' }}>
                {kpi.overdueFollowups > 0 ? (
                  <>
                    <span className="kp-hide-md">• {kpi.overdueFollowups} leads need immediate follow-up</span>
                    <span className="kp-short">• {kpi.overdueFollowups} need follow-up</span>
                  </>
                ) : (
                  '✓ Up to date'
                )}
                {kpi.overdueFollowups > 0 && overdueFollowups.length > 0 && safeNum(overdueFollowups[0].daysOverdue) > 0 ? (
                  <span className="kp-hide-sm" style={{ color: '#64748B', fontWeight: '600' }}> · oldest {overdueFollowups[0].daysOverdue}d late</span>
                ) : null}
              </div>
            </div>

            {/* CARD 4: Open Pipeline (value still to be won) */}
            <div className="dash-kpi-card" {...detailProps('pipeline', 'Open pipeline')} style={{ backgroundColor: '#FFFFFF', border: '1px solid #CBD5E1', boxShadow: '0 2px 8px rgba(0,0,0,0.02)' }}>
              <OpenHint />
              <div className="kp-head">
                <span className="kp-label" style={{ color: '#64748B' }} title="Open pipeline">OPEN PIPELINE</span>
                <div className="kp-icon" style={{ backgroundColor: '#FFF7ED', color: '#EA580C' }}>
                  <Flame />
                </div>
              </div>

              <div style={{ marginTop: '10px' }}>
                <div className="kp-big" title={`₹${pipelineValue.toLocaleString('en-IN')}`}>
                  {inrCompact(pipelineValue)}
                </div>
                <div className="kp-micro kp-hide-sm" style={{ marginTop: '2px' }}>QUOTED VALUE STILL OPEN</div>
              </div>

              {(() => {
                const hot = Math.min(safeNum(kpi.hotPipelineValue), pipelineValue);
                const hotPct = pipelineValue > 0 ? Math.round((hot / pipelineValue) * 100) : 0;
                const other = Math.max(pipelineValue - hot, 0);
                return (
                  <div className="kp-push">
                    <div className="kp-split kp-hide-md" aria-hidden="true">
                      <div style={{ width: `${hotPct}%`, backgroundColor: '#EA580C' }} />
                      <div style={{ width: `${100 - hotPct}%`, backgroundColor: '#FED7AA' }} />
                    </div>
                    <div className="kp-sub" style={{ color: '#64748B', marginTop: '6px', fontWeight: '600' }}>
                      <i className="kp-dot" style={{ backgroundColor: '#EA580C' }} />
                      <strong style={{ color: '#EA580C' }}>{inrCompact(hot)}</strong> hot
                      {other > 0 ? (
                        <span className="kp-hide-sm">
                          {' '}· <i className="kp-dot" style={{ backgroundColor: '#FED7AA' }} />
                          {inrCompact(other)} other
                        </span>
                      ) : (
                        <span className="kp-hide-sm"> ({hotPct}% of pipeline)</span>
                      )}
                      <span className="kp-hide-md">{safeNum(kpi.averageBillValue) > 0 ? ` · avg bill ${inrCompact(kpi.averageBillValue)}` : ''}</span>
                    </div>
                  </div>
                );
              })()}
            </div>
          </div>

          {/* Referrers: what is waiting for approval and what is owed (hidden when not used or not allowed) */}
          <ReferralDashboardCard onOpen={onViewAll ? () => onViewAll('referrers') : undefined} />

          {/* 4. Actionable Side-by-Side Panels */}
          <div className="dash-panels">
            {/* Left: Urgent Overdue Follow-ups */}
            <div className="dash-side-panel" style={{ backgroundColor: '#FFFFFF', borderRadius: isToneDown ? '8px' : '20px', border: '1px solid #CBD5E1', padding: isToneDown ? '12px 14px' : '20px', boxShadow: isToneDown ? 'none' : '0 2px 8px rgba(0,0,0,0.02)' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: isToneDown ? '10px' : '14px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <AlertTriangle size={isToneDown ? 14 : 16} color={isToneDown ? '#0F172A' : '#DC2626'} />
                  <span style={{ fontSize: isToneDown ? '13px' : '14px', fontWeight: '800', color: '#0F172A' }}>Urgent Overdue Follow-ups</span>
                </div>
                <span style={{ fontSize: '11px', color: isToneDown ? '#0F172A' : '#DC2626', fontWeight: '800', backgroundColor: isToneDown ? '#F1F5F9' : '#FEE2E2', border: isToneDown ? '1px solid #CBD5E1' : 'none', padding: '1px 6px', borderRadius: '4px' }}>
                  {totals.overdue > PANEL_LIMIT ? `${PANEL_LIMIT} of ${totals.overdue}` : `${Math.min(overdueFollowups.length, PANEL_LIMIT)} urgent`}
                </span>
              </div>

              {overdueFollowups.length === 0 ? (
                <div style={{ padding: '16px', textAlign: 'center', color: '#0F172A', fontSize: '12px', fontWeight: '600' }}>
                  ✓ No overdue follow-ups! All active deals contacted on schedule.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  {overdueFollowups.slice(0, PANEL_LIMIT).map((lead) => {
                    const waUrl = getWhatsAppUrl(lead.phone, lead);
                    const name = String(lead.customerName || '').trim() || 'Unnamed customer';
                    const rep = String(lead.salesperson || '').trim();
                    const shortRep = rep.replace(/\s*\(.*?\)\s*/g, ' ').trim(); // "Karthik Raja (Showroom Executive)" -> "Karthik Raja"
                    const value = safeNum(lead.quotationValue);
                    const meta = [shortRep, lead.nextFollowUp ? `due ${shortDate(lead.nextFollowUp)}` : ''].filter(Boolean).join(' • ');
                    return (
                      <div key={lead.customerId} className="dash-od-row">
                        <span className="dash-avatar" style={{ backgroundColor: '#FEE2E2', color: '#B91C1C' }} aria-hidden="true">
                          {name.charAt(0).toUpperCase()}
                        </span>
                        <div className="dash-od-body">
                          <div className="dash-od-line">
                            <span className="dash-od-name dash-ellipsis" title={name}>{name}</span>
                            <span className="dash-od-value" title={value > 0 ? `₹${value.toLocaleString('en-IN')}` : 'No quotation value yet'}>
                              {value > 0 ? inrCompact(value) : '—'}
                            </span>
                          </div>
                          <div className="dash-od-line">
                            <div className="dash-od-info">
                              <span className="dash-od-late">{lead.daysOverdue}d overdue</span>
                              <span className="dash-od-meta dash-ellipsis" title={[rep, lead.nextFollowUp ? `due ${shortDate(lead.nextFollowUp)}` : ''].filter(Boolean).join(' • ')}>
                                {meta}
                              </span>
                            </div>
                            {lead.phone && (
                              <div className="dash-od-actions">
                                <a href={`tel:${lead.phone}`} className="dash-od-btn dash-od-call" title={`Call ${lead.phone}`} aria-label={`Call ${name}`}>
                                  <Phone size={13} />
                                </a>
                                <a href={waUrl} target="_blank" rel="noopener noreferrer" className="dash-od-btn dash-od-wa" title="WhatsApp Sales Outreach" aria-label={`WhatsApp ${name}`}>
                                  <MessageSquare size={13} />
                                </a>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
              <ViewAll total={totals.overdue} shown={PANEL_LIMIT} label="overdue follow-ups" onClick={onViewAll ? () => onViewAll('overdue') : undefined} />
            </div>

            {/* Right: Recent Deal Wins */}
            <div className="dash-side-panel" style={{ backgroundColor: '#FFFFFF', borderRadius: isToneDown ? '8px' : '20px', border: '1px solid #CBD5E1', padding: isToneDown ? '12px 14px' : '20px', boxShadow: isToneDown ? 'none' : '0 2px 8px rgba(0,0,0,0.02)' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: isToneDown ? '10px' : '14px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <CheckCircle size={isToneDown ? 14 : 16} color={isToneDown ? '#0F172A' : '#059669'} />
                  <span style={{ fontSize: isToneDown ? '13px' : '14px', fontWeight: '800', color: '#0F172A' }}>Recent Deal Wins</span>
                </div>
                <span style={{ fontSize: '11px', color: isToneDown ? '#0F172A' : '#059669', fontWeight: '800', backgroundColor: isToneDown ? '#F1F5F9' : '#DCFCE7', border: isToneDown ? '1px solid #CBD5E1' : 'none', padding: '1px 6px', borderRadius: '4px' }}>
                  {totals.wins > PANEL_LIMIT ? `Latest ${PANEL_LIMIT} of ${totals.wins}` : 'Confirmed Orders'}
                </span>
              </div>

              {recentDeals.length === 0 ? (
                <div style={{ padding: '16px', textAlign: 'center', color: '#64748B', fontSize: '12px' }}>
                  No deals closed yet this month.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  {recentDeals.slice(0, PANEL_LIMIT).map((deal) => (
                    <div
                      key={deal.customerId + deal.date}
                      style={{
                        backgroundColor: isToneDown ? '#FFFFFF' : '#F0FDF4',
                        borderRadius: isToneDown ? '6px' : '12px',
                        border: isToneDown ? '1px solid #E2E8F0' : '1px solid #DCFCE7',
                        padding: isToneDown ? '8px 10px' : '10px 14px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                      }}
                    >
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div className="dash-ellipsis" style={{ fontWeight: '800', color: '#0F172A', fontSize: '12px' }}>
                          ✓ {deal.customerName}
                        </div>
                        <div style={{ fontSize: '11px', color: '#64748B', marginTop: '2px' }}>
                          Billed by {deal.salesperson} • {shortDate(deal.date)}
                        </div>
                      </div>
                      <div style={{ fontWeight: '800', fontSize: isToneDown ? '12.5px' : '14px', color: '#0F172A' }}>
                        ₹{Number(deal.orderValue || 0).toLocaleString('en-IN')}
                      </div>
                    </div>
                  ))}
                </div>
              )}
              <ViewAll total={totals.wins} shown={PANEL_LIMIT} label="confirmed orders" onClick={onViewAll ? () => onViewAll('wins') : undefined} />
            </div>
            {/* Third: Biggest Open Deals */}
            <div className="dash-side-panel" style={{ backgroundColor: '#FFFFFF', borderRadius: isToneDown ? '8px' : '20px', border: '1px solid #CBD5E1', padding: isToneDown ? '12px 14px' : '20px', boxShadow: isToneDown ? 'none' : '0 2px 8px rgba(0,0,0,0.02)' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: isToneDown ? '10px' : '14px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <Flame size={isToneDown ? 14 : 16} color={isToneDown ? '#0F172A' : '#EA580C'} />
                  <span style={{ fontSize: isToneDown ? '13px' : '14px', fontWeight: '800', color: '#0F172A' }}>Biggest Open Deals</span>
                </div>
                <span style={{ fontSize: '11px', color: isToneDown ? '#0F172A' : '#EA580C', fontWeight: '800', backgroundColor: isToneDown ? '#F1F5F9' : '#FFEDD5', border: isToneDown ? '1px solid #CBD5E1' : 'none', padding: '1px 6px', borderRadius: '4px' }}>
                  {totals.deals > PANEL_LIMIT ? `Top ${PANEL_LIMIT} of ${totals.deals}` : `Top ${Math.min(topOpportunities.length, PANEL_LIMIT)}`}
                </span>
              </div>

              {topOpportunities.length === 0 ? (
                <div style={{ padding: '16px', textAlign: 'center', color: '#64748B', fontSize: '12px' }}>
                  No open deals with a quotation value yet.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  {topOpportunities.slice(0, PANEL_LIMIT).map((deal, i) => (
                    <div
                      key={`${deal.customerId || deal.customerName}-${i}`}
                      style={{ backgroundColor: isToneDown ? '#FFFFFF' : '#FFFAF5', borderRadius: isToneDown ? '6px' : '12px', border: isToneDown ? '1px solid #E2E8F0' : '1px solid #FED7AA', padding: isToneDown ? '8px 10px' : '10px 14px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}
                    >
                      <span className="dash-avatar" style={{ backgroundColor: '#FFEDD5', color: '#C2410C' }} aria-hidden="true">{i + 1}</span>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontWeight: '800', color: '#0F172A', fontSize: '12px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{deal.customerName}</div>
                        <div style={{ fontSize: '11px', color: '#64748B', marginTop: '2px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {deal.salesperson} • {deal.status}{deal.nextFollowUp ? ` • next ${shortDate(deal.nextFollowUp)}` : ''}
                        </div>
                      </div>
                      <div style={{ fontWeight: '800', fontSize: isToneDown ? '12.5px' : '14px', color: '#0F172A', whiteSpace: 'nowrap' }}>
                        {inrCompact(deal.quotationValue)}
                      </div>
                    </div>
                  ))}
                </div>
              )}
              <ViewAll total={totals.deals} shown={PANEL_LIMIT} label="open deals" onClick={onViewAll ? () => onViewAll('deals') : undefined} />
            </div>
          </div>

          {/* 3. Salesperson Performance Matrix */}
          <div
            className="dash-table-card"
            style={{
              backgroundColor: '#FFFFFF',
              borderRadius: isToneDown ? '8px' : '20px',
              border: '1px solid #CBD5E1',
              boxShadow: isToneDown ? 'none' : '0 4px 15px rgba(0, 0, 0, 0.03)',
              overflow: 'hidden',
            }}
          >
            <div style={{ padding: isToneDown ? '10px 14px' : '16px 20px', backgroundColor: '#F8FAFC', borderBottom: '1px solid #CBD5E1', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <Award size={isToneDown ? 15 : 18} color={isToneDown ? '#0F172A' : '#2563EB'} />
                <span style={{ fontSize: isToneDown ? '13px' : '14px', fontWeight: '800', color: '#0F172A' }}>
                  Sales Executive Performance Matrix ({selectedMonth})
                </span>
              </div>
              {!isToneDown && (
                <span style={{ fontSize: '12px', color: '#64748B' }}>
                  Individual target achievement & conversion rates
                </span>
              )}
            </div>

            {allStaffIdle ? (
              <div style={{ padding: isToneDown ? '14px' : '22px 20px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <div style={{ fontSize: '13px', fontWeight: '700', color: '#0F172A' }}>
                  No sales recorded yet this month.
                  {sameTarget ? <span style={{ color: '#64748B', fontWeight: '600' }}> Each executive has a target of ₹{sameTarget.toLocaleString('en-IN')}.</span> : null}
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                  {staffRows.map((s) => (
                    <span key={s.staff} style={{ fontSize: '12px', fontWeight: '700', color: '#334155', backgroundColor: '#F1F5F9', border: '1px solid #CBD5E1', borderRadius: '999px', padding: '3px 10px' }}>
                      {s.staff}
                    </span>
                  ))}
                </div>
              </div>
            ) : (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
                <thead>
                  <tr style={{ backgroundColor: '#F1F5F9', borderBottom: '1px solid #CBD5E1' }}>
                    <th style={{ padding: isToneDown ? '8px 12px' : '14px 18px', fontSize: '11px', fontWeight: '800', color: '#0F172A', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Staff</th>
                    <th style={{ padding: isToneDown ? '8px 12px' : '14px 18px', fontSize: '11px', fontWeight: '800', color: '#0F172A', textTransform: 'uppercase', letterSpacing: '0.04em' }} className="dash-col-target">Target (₹)</th>
                    <th style={{ padding: isToneDown ? '8px 12px' : '14px 18px', fontSize: '11px', fontWeight: '800', color: '#0F172A', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Sales Billed</th>
                    <th style={{ padding: isToneDown ? '8px 12px' : '14px 18px', fontSize: '11px', fontWeight: '800', color: '#0F172A', textTransform: 'uppercase', letterSpacing: '0.04em' }} className="dash-col-ach">Achievement</th>
                    <th style={{ padding: isToneDown ? '8px 12px' : '14px 18px', fontSize: '11px', fontWeight: '800', color: '#0F172A', textTransform: 'uppercase', letterSpacing: '0.04em' }} className="dash-col-activity">Activity</th>
                    <th style={{ padding: isToneDown ? '8px 12px' : '14px 18px', fontSize: '11px', fontWeight: '800', color: '#0F172A', textTransform: 'uppercase', letterSpacing: '0.04em', textAlign: 'right' }}>Conv. %</th>
                  </tr>
                </thead>
                <tbody>
                  {salespersonPerformance.map((s, idx) => {
                    const achieve = s.achieved || 0;
                    const badgeColor = isToneDown ? '#0F172A' : paceColor(achieve);

                    return (
                      <tr key={s.staff} style={{ borderBottom: '1px solid #E2E8F0' }}>
                        <td style={{ padding: isToneDown ? '8px 12px' : '14px 18px', verticalAlign: 'middle' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                            <span style={{ fontSize: '11px', fontWeight: '800', backgroundColor: '#F1F5F9', color: safeNum(s.sales) > 0 ? '#0F172A' : '#94A3B8', padding: '1px 5px', borderRadius: '4px', border: '1px solid #CBD5E1', minWidth: '24px', textAlign: 'center' }}>
                              {safeNum(s.sales) > 0 ? `#${idx + 1}` : '—'}
                            </span>
                            <span style={{ fontSize: '13px', fontWeight: '800', color: '#0F172A' }}>{s.staff}</span>
                          </div>
                        </td>

                        <td className="dash-col-target" style={{ padding: isToneDown ? '8px 12px' : '14px 18px', verticalAlign: 'middle', fontSize: '12.5px', color: '#0F172A', fontWeight: '600' }}>
                          {s.targetDisabled ? (
                            <span style={{ fontSize: '11px', color: '#64748B', fontWeight: '600' }}>
                              No Target
                            </span>
                          ) : (
                            `₹${s.target.toLocaleString('en-IN')}`
                          )}
                        </td>

                        <td style={{ padding: isToneDown ? '8px 12px' : '14px 18px', verticalAlign: 'middle', fontSize: '13px', fontWeight: '800', color: '#0F172A' }}>
                          ₹{s.sales.toLocaleString('en-IN')}
                        </td>

                        <td className="dash-col-ach" style={{ padding: isToneDown ? '8px 12px' : '14px 18px', verticalAlign: 'middle', minWidth: isToneDown ? '120px' : '160px' }}>
                          {s.targetDisabled ? (
                            <span style={{ fontSize: '11px', color: '#64748B', fontWeight: '600' }}>
                              —
                            </span>
                          ) : (
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                              {!isToneDown && (
                                <div style={{ flex: 1, height: '6px', backgroundColor: '#E2E8F0', borderRadius: '3px', overflow: 'hidden' }}>
                                  <div style={{ height: '100%', width: `${Math.min(achieve, 100)}%`, backgroundColor: badgeColor, borderRadius: '3px' }} />
                                </div>
                              )}
                              <span style={{ fontSize: '11px', fontWeight: '800', backgroundColor: isToneDown ? '#F1F5F9' : `${badgeColor}15`, color: isToneDown ? '#0F172A' : badgeColor, border: isToneDown ? '1px solid #CBD5E1' : `1px solid ${badgeColor}30`, padding: '1px 6px', borderRadius: '4px' }}>
                                {achieve}%
                              </span>
                            </div>
                          )}
                        </td>

                        <td className="dash-col-activity" style={{ padding: isToneDown ? '8px 12px' : '14px 18px', verticalAlign: 'middle', fontSize: '12px', color: '#0F172A', fontWeight: '600' }}>
                          {s.quotes} Quotes • {s.orders} Orders
                        </td>

                        <td style={{ padding: isToneDown ? '8px 12px' : '14px 18px', verticalAlign: 'middle', textAlign: 'right' }}>
                          <span style={{ fontSize: '11.5px', fontWeight: '800', backgroundColor: isToneDown ? '#F1F5F9' : '#EFF6FF', color: isToneDown ? '#0F172A' : '#2563EB', border: isToneDown ? '1px solid #CBD5E1' : '1px solid #BFDBFE', padding: '2px 6px', borderRadius: '6px' }}>
                            {s.conversion}%
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            )}
          </div>

        </>
      )}

      {detailKind && metrics && (
        <DashboardDetailModal
          kind={detailKind}
          onKindChange={setDetailKind}
          metrics={metrics}
          onClose={() => setDetailKind(null)}
          onViewAll={onViewAll}
        />
      )}

      {/* Target Config Modal */}
      {showTargetModal && (
        <SalesTargetModal
          month={selectedMonth}
          currentMetrics={metrics}
          onClose={() => setShowTargetModal(false)}
          onSaved={fetchDashboardData}
        />
      )}
    </div>
  );
};
