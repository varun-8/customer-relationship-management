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
  BarChart3,
} from 'lucide-react';
import { api } from '../../services/api';
import { SalesTargetModal } from './SalesTargetModal';
import { ConnectionErrorState } from '../common/ConnectionErrorState';
import { useToneDown } from '../../context/ToneDownContext';
import { getWhatsAppUrl } from '../../utils/whatsappHelper';
import { useVisiblePolling } from '../../hooks/useVisiblePolling';
import './dashboardResponsive.css';
import './dashboardModern.css';
import { Columns, Delta } from './dashCharts';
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
    <div className={`executive-dashboard-root${isToneDown ? ' is-tone-down' : ''}`} style={{ display: 'flex', flexDirection: 'column', gap: isToneDown ? '12px' : '20px' }}>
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

          {/* KPI cards: each opens its detailed dashboard */}
          {(() => {
            const prevM = metrics?.previous || {};
            const target = safeNum(kpi.salesTarget);
            const actual = safeNum(kpi.actualSales);
            const remaining = Math.max(target - actual, 0);
            const w = safeNum(kpi.totalWalkins);
            const q = safeNum(kpi.quotations);
            const o = safeNum(kpi.orders);
            const top = Math.max(1, w, q, o);
            const pctOfB = (a, b) => (b > 0 ? Math.min(100, Math.round((a / b) * 100)) : 0);
            const hot = Math.min(safeNum(kpi.hotPipelineValue), pipelineValue);
            const hotPct = pipelineValue > 0 ? Math.round((hot / pipelineValue) * 100) : 0;
            const stages = (metrics?.insights?.pipeline?.byStage || []).slice(0, 4);
            const overdue = safeNum(kpi.overdueFollowups);
            const pending = safeNum(kpi.pendingFollowups);
            const fuTotal = Math.max(1, overdue + pending);
            return (
              <div className="mx-kpis">
                {/* Revenue goal */}
                <div className="mx-card mx-card-hero" {...detailProps('revenue', 'Revenue goal')}>
                  <OpenHint />
                  <div className="mx-card-head">
                    <span className="mx-chip" style={{ backgroundColor: 'rgba(96,165,250,0.18)', color: '#93C5FD' }}><IndianRupee size={16} /></span>
                    <span className="mx-label">Revenue goal</span>
                  </div>
                  <div className="mx-value" title={`₹${actual.toLocaleString('en-IN')}`}>{inrCompact(actual)}<small> / {inrCompact(target)}</small></div>
                  <div className="mx-sub">
                    <span className="mx-badge" style={{ backgroundColor: `${achievementColor}2E`, color: achievementColor === '#64748B' ? '#CBD5E1' : achievementColor }}>
                      <Zap size={12} /> {achievement}% achieved
                    </span>
                    {safeNum(prevM.actualSales) > 0 && <span className="mx-vs"><Delta now={actual} before={prevM.actualSales} /> vs last month</span>}
                  </div>
                  <div className="mx-meter">
                    <div style={{ width: `${Math.min(achievement, 100)}%`, backgroundColor: achievementColor === '#64748B' ? '#94A3B8' : achievementColor }} />
                    {forecast?.isCurrentMonth && elapsedPct !== null && <i title={`Expected by today: ${Math.round(elapsedPct)}%`} style={{ left: `${Math.min(elapsedPct, 100)}%` }} />}
                  </div>
                  <dl className="mx-mini">
                    <div><dt>Remaining</dt><dd>{inrCompact(remaining)}</dd></div>
                    {forecast?.isCurrentMonth ? (
                      <>
                        <div><dt>Projected</dt><dd>{forecast.daysElapsed >= 3 && actual > 0 ? inrCompact(forecast.projectedSales) : '—'}</dd></div>
                        <div><dt>Need / day</dt><dd>{remaining > 0 && forecast.daysLeft > 0 ? inrCompact(forecast.requiredDailyRate) : '—'}</dd></div>
                      </>
                    ) : (
                      <>
                        <div><dt>Orders</dt><dd>{o}</dd></div>
                        <div><dt>Avg bill</dt><dd>{safeNum(kpi.averageBillValue) > 0 ? inrCompact(kpi.averageBillValue) : '—'}</dd></div>
                      </>
                    )}
                  </dl>
                </div>

                {/* Funnel */}
                <div className="mx-card" {...detailProps('funnel', 'Conversion funnel')}>
                  <OpenHint />
                  <div className="mx-card-head">
                    <span className="mx-chip" style={{ backgroundColor: '#EFF6FF', color: '#2563EB' }}><Users size={16} /></span>
                    <span className="mx-label">Conversion funnel</span>
                  </div>
                  <div className="mx-value">{kpi.conversionRate || 0}%<small> walk-in to order</small></div>
                  <div className="mx-sub">
                    {safeNum(prevM.conversionRate) > 0 || safeNum(kpi.conversionRate) > 0 ? <span className="mx-vs"><Delta now={kpi.conversionRate} before={prevM.conversionRate} /> vs last month</span> : <span className="mx-vs">No data yet</span>}
                  </div>
                  <div className="mx-funnel">
                    {[
                      { label: 'Walk-ins', v: w, c: '#2563EB', note: '' },
                      { label: 'Quotations', v: q, c: '#7C3AED', note: w > 0 ? `${pctOfB(q, w)}%` : '' },
                      { label: 'Orders won', v: o, c: '#059669', note: q > 0 ? `${pctOfB(o, q)}%` : '' },
                    ].map((st) => (
                      <div key={st.label}>
                        <div className="mx-fr-top"><span>{st.label}</span><b>{st.v}{st.note ? <em>{st.note}</em> : null}</b></div>
                        <div className="mx-track"><div style={{ width: `${st.v > 0 ? Math.max(4, (st.v / top) * 100) : 0}%`, backgroundColor: st.c }} /></div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Follow-ups */}
                <div className="mx-card" {...detailProps('followups', 'Follow-up velocity')}>
                  <OpenHint />
                  <div className="mx-card-head">
                    <span className="mx-chip" style={{ backgroundColor: '#FAF5FF', color: '#7C3AED' }}><PhoneCall size={16} /></span>
                    <span className="mx-label">Follow-up velocity</span>
                  </div>
                  <div className="mx-value" style={{ color: overdue > 0 ? '#DC2626' : '#059669' }}>
                    {overdue}<small> overdue</small>
                  </div>
                  <div className="mx-sub">
                    <span className="mx-vs">
                      {overdue > 0
                        ? `${overdue} lead${overdue === 1 ? '' : 's'} need a call now${overdueFollowups.length > 0 && safeNum(overdueFollowups[0].daysOverdue) > 0 ? ` · oldest ${overdueFollowups[0].daysOverdue}d late` : ''}`
                        : '✓ Every follow-up is on schedule'}
                    </span>
                  </div>
                  <div className="mx-split" aria-hidden="true">
                    <div style={{ width: `${(overdue / fuTotal) * 100}%`, backgroundColor: '#EF4444' }} />
                    <div style={{ width: `${(pending / fuTotal) * 100}%`, backgroundColor: '#A78BFA' }} />
                  </div>
                  <dl className="mx-mini mx-mini-2">
                    <div><dt><i style={{ backgroundColor: '#EF4444' }} />Overdue</dt><dd>{overdue}</dd></div>
                    <div><dt><i style={{ backgroundColor: '#A78BFA' }} />Pending</dt><dd>{pending}</dd></div>
                  </dl>
                </div>

                {/* Pipeline */}
                <div className="mx-card" {...detailProps('pipeline', 'Open pipeline')}>
                  <OpenHint />
                  <div className="mx-card-head">
                    <span className="mx-chip" style={{ backgroundColor: '#FFF7ED', color: '#EA580C' }}><Flame size={16} /></span>
                    <span className="mx-label">Open pipeline</span>
                  </div>
                  <div className="mx-value" title={`₹${pipelineValue.toLocaleString('en-IN')}`}>{inrCompact(pipelineValue)}<small> quoted, still open</small></div>
                  <div className="mx-sub"><span className="mx-vs"><b style={{ color: '#EA580C' }}>{inrCompact(hot)}</b> hot ({hotPct}%){safeNum(kpi.averageBillValue) > 0 ? ` · avg bill ${inrCompact(kpi.averageBillValue)}` : ''}</span></div>
                  <div className="mx-split" aria-hidden="true">
                    <div style={{ width: `${hotPct}%`, backgroundColor: '#EA580C' }} />
                    <div style={{ width: `${100 - hotPct}%`, backgroundColor: '#FED7AA' }} />
                  </div>
                  {stages.length > 0 ? (
                    <ul className="mx-stages">
                      {stages.map((s) => (
                        <li key={s.status}><span>{s.status}</span><b>{s.count}</b><em>{inrCompact(s.value)}</em></li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mx-empty-line">No open deals right now.</p>
                  )}
                </div>
              </div>
            );
          })()}

          {/* Daily revenue + team leaderboard */}
          {(() => {
            const trend = metrics?.dailyTrend || [];
            const nowD = new Date();
            const todayKey = `${nowD.getFullYear()}-${pad2(nowD.getMonth() + 1)}-${pad2(nowD.getDate())}`;
            const hasSales = trend.some((d) => safeNum(d.sales) > 0);
            const ranked = [...salespersonPerformance].filter((s) => safeNum(s.sales) > 0).sort((a, b) => b.sales - a.sales).slice(0, 5);
            const maxSales = Math.max(1, ...ranked.map((s) => safeNum(s.sales)));
            return (
              <div className="mx-row2">
                <section className="mx-panel">
                  <header className="mx-panel-head">
                    <div><h4><BarChart3 size={16} /> Daily revenue</h4><p>Sales billed each day of {selectedMonth}</p></div>
                    {metrics?.insights?.revenue?.bestDay && (
                      <span className="mx-tag mx-tag-green">Best day {shortDate(metrics.insights.revenue.bestDay.date)} · {inrCompact(metrics.insights.revenue.bestDay.sales)}</span>
                    )}
                  </header>
                  {hasSales ? (
                    <Columns
                      data={trend.map((d) => ({ label: String(Number(d.date.slice(8, 10))), value: safeNum(d.sales), color: d.date === todayKey ? '#F59E0B' : '#2563EB' }))}
                      height={190}
                      labelEvery={Math.ceil(trend.length / 12)}
                    />
                  ) : (
                    <p className="mx-empty">No sales billed yet this month. Daily bars appear as orders are recorded.</p>
                  )}
                </section>

                <section className="mx-panel">
                  <header className="mx-panel-head">
                    <div><h4><Award size={16} /> Top performers</h4><p>Revenue billed this month</p></div>
                  </header>
                  {ranked.length > 0 ? (
                    <ol className="mx-board">
                      {ranked.map((s, i) => (
                        <li key={s.staff}>
                          <span className={`mx-rank mx-rank-${i + 1}`}>{i + 1}</span>
                          <div>
                            <div className="mx-board-top"><strong>{s.staff}</strong><b>{inrCompact(s.sales)}</b></div>
                            <div className="mx-track"><div style={{ width: `${(safeNum(s.sales) / maxSales) * 100}%`, backgroundColor: i === 0 ? '#059669' : '#93C5FD' }} /></div>
                          </div>
                        </li>
                      ))}
                    </ol>
                  ) : (
                    <p className="mx-empty">No sales recorded against staff yet.</p>
                  )}
                </section>
              </div>
            );
          })()}

          {/* Referrers: what is waiting for approval and what is owed (hidden when not used or not allowed) */}
          <ReferralDashboardCard onOpen={onViewAll ? () => onViewAll('referrers') : undefined} />

          {/* Action lists */}
          <div className="mx-lists">
            <section className="mx-panel">
              <header className="mx-panel-head">
                <div><h4 style={{ color: '#B91C1C' }}><AlertTriangle size={16} /> Overdue follow-ups</h4><p>Call these customers first</p></div>
                <span className="mx-tag mx-tag-red">{totals.overdue > PANEL_LIMIT ? `${PANEL_LIMIT} of ${totals.overdue}` : `${Math.min(overdueFollowups.length, PANEL_LIMIT)} urgent`}</span>
              </header>
              {overdueFollowups.length === 0 ? (
                <p className="mx-empty mx-empty-good">✓ No overdue follow-ups. Every active deal is on schedule.</p>
              ) : (
                <ul className="mx-items">
                  {overdueFollowups.slice(0, PANEL_LIMIT).map((lead) => {
                    const waUrl = getWhatsAppUrl(lead.phone, lead);
                    const name = String(lead.customerName || '').trim() || 'Unnamed customer';
                    const rep = String(lead.salesperson || '').replace(/\s*\(.*?\)\s*/g, ' ').trim();
                    const value = safeNum(lead.quotationValue);
                    return (
                      <li key={lead.customerId}>
                        <span className="mx-avatar" style={{ backgroundColor: '#FEE2E2', color: '#B91C1C' }}>{name.charAt(0).toUpperCase()}</span>
                        <div className="mx-item-body">
                          <div className="mx-item-top"><strong title={name}>{name}</strong><b>{value > 0 ? inrCompact(value) : '—'}</b></div>
                          <div className="mx-item-meta"><span className="mx-late">{lead.daysOverdue}d overdue</span>{[rep, lead.nextFollowUp ? `due ${shortDate(lead.nextFollowUp)}` : ''].filter(Boolean).join(' · ')}</div>
                        </div>
                        {lead.phone && (
                          <div className="mx-actions">
                            <a href={`tel:${lead.phone}`} title={`Call ${lead.phone}`} aria-label={`Call ${name}`}><Phone size={14} /></a>
                            <a href={waUrl} target="_blank" rel="noopener noreferrer" title="WhatsApp" aria-label={`WhatsApp ${name}`}><MessageSquare size={14} /></a>
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
              <ViewAll total={totals.overdue} shown={PANEL_LIMIT} label="overdue follow-ups" onClick={onViewAll ? () => onViewAll('overdue') : undefined} />
            </section>

            <section className="mx-panel">
              <header className="mx-panel-head">
                <div><h4 style={{ color: '#047857' }}><CheckCircle size={16} /> Recent deal wins</h4><p>Latest confirmed orders</p></div>
                <span className="mx-tag mx-tag-green">{totals.wins > PANEL_LIMIT ? `Latest ${PANEL_LIMIT} of ${totals.wins}` : `${totals.wins} confirmed`}</span>
              </header>
              {recentDeals.length === 0 ? (
                <p className="mx-empty">No deals closed yet this month.</p>
              ) : (
                <ul className="mx-items">
                  {recentDeals.slice(0, PANEL_LIMIT).map((deal) => (
                    <li key={deal.customerId + deal.date}>
                      <span className="mx-avatar" style={{ backgroundColor: '#DCFCE7', color: '#047857' }}><CheckCircle size={15} /></span>
                      <div className="mx-item-body">
                        <div className="mx-item-top"><strong title={deal.customerName}>{deal.customerName}</strong><b>₹{Number(deal.orderValue || 0).toLocaleString('en-IN')}</b></div>
                        <div className="mx-item-meta">Billed by {String(deal.salesperson || '').replace(/\s*\(.*?\)\s*/g, ' ').trim()} · {shortDate(deal.date)}</div>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
              <ViewAll total={totals.wins} shown={PANEL_LIMIT} label="confirmed orders" onClick={onViewAll ? () => onViewAll('wins') : undefined} />
            </section>

            <section className="mx-panel">
              <header className="mx-panel-head">
                <div><h4 style={{ color: '#C2410C' }}><Flame size={16} /> Biggest open deals</h4><p>Highest quoted value still open</p></div>
                <span className="mx-tag mx-tag-orange">{totals.deals > PANEL_LIMIT ? `Top ${PANEL_LIMIT} of ${totals.deals}` : `Top ${Math.min(topOpportunities.length, PANEL_LIMIT)}`}</span>
              </header>
              {topOpportunities.length === 0 ? (
                <p className="mx-empty">No open deals with a quotation value yet.</p>
              ) : (
                <ul className="mx-items">
                  {topOpportunities.slice(0, PANEL_LIMIT).map((deal, i) => (
                    <li key={`${deal.customerId || deal.customerName}-${i}`}>
                      <span className="mx-avatar" style={{ backgroundColor: '#FFEDD5', color: '#C2410C' }}>{i + 1}</span>
                      <div className="mx-item-body">
                        <div className="mx-item-top"><strong title={deal.customerName}>{deal.customerName}</strong><b>{inrCompact(deal.quotationValue)}</b></div>
                        <div className="mx-item-meta">{String(deal.salesperson || '').replace(/\s*\(.*?\)\s*/g, ' ').trim()} · {deal.status}{deal.nextFollowUp ? ` · next ${shortDate(deal.nextFollowUp)}` : ''}</div>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
              <ViewAll total={totals.deals} shown={PANEL_LIMIT} label="open deals" onClick={onViewAll ? () => onViewAll('deals') : undefined} />
            </section>
          </div>

          {/* Sales executive matrix */}
          <section className="mx-panel mx-panel-flush">
            <header className="mx-panel-head mx-panel-head-pad">
              <div><h4><Users size={16} /> Sales executive performance</h4><p>Target achievement and conversion · {selectedMonth}</p></div>
            </header>
            {allStaffIdle ? (
              <div className="mx-idle">
                <strong>No sales recorded yet this month.</strong>
                {sameTarget ? <span> Each executive has a target of ₹{sameTarget.toLocaleString('en-IN')}.</span> : null}
                <div className="mx-pills">{staffRows.map((s) => <span key={s.staff}>{s.staff}</span>)}</div>
              </div>
            ) : (
              <div className="mx-table-wrap">
                <table className="mx-table">
                  <thead>
                    <tr>
                      <th>Executive</th>
                      <th className="dash-col-target r">Target</th>
                      <th className="r">Sales billed</th>
                      <th className="dash-col-ach">Achievement</th>
                      <th className="dash-col-activity">Activity</th>
                      <th className="r">Conv.</th>
                    </tr>
                  </thead>
                  <tbody>
                    {salespersonPerformance.map((s, idx) => {
                      const achieve = s.achieved || 0;
                      const badgeColor = isToneDown ? '#0F172A' : paceColor(achieve);
                      return (
                        <tr key={s.staff}>
                          <td>
                            <div className="mx-person">
                              <span className="mx-avatar" style={{ backgroundColor: '#EEF2FF', color: '#4338CA' }}>{String(s.staff || '?').charAt(0).toUpperCase()}</span>
                              <div><strong>{s.staff}</strong>{safeNum(s.sales) > 0 && <em>Rank #{idx + 1}</em>}</div>
                            </div>
                          </td>
                          <td className="dash-col-target r">{s.targetDisabled ? <span className="mx-muted">No target</span> : `₹${s.target.toLocaleString('en-IN')}`}</td>
                          <td className="r"><strong>₹{s.sales.toLocaleString('en-IN')}</strong></td>
                          <td className="dash-col-ach">
                            {s.targetDisabled ? <span className="mx-muted">—</span> : (
                              <div className="mx-ach">
                                <div className="mx-track"><div style={{ width: `${Math.min(achieve, 100)}%`, backgroundColor: badgeColor }} /></div>
                                <b style={{ color: badgeColor }}>{achieve}%</b>
                              </div>
                            )}
                          </td>
                          <td className="dash-col-activity"><span className="mx-muted">{s.quotes} quotes · {s.orders} orders</span></td>
                          <td className="r"><span className="mx-tag mx-tag-blue">{s.conversion}%</span></td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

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
