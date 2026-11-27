import React, { useState, useEffect, useMemo } from 'react';
import {
  Calendar,
  Users,
  Target,
  PhoneCall,
  Receipt,
  IndianRupee,
  Layers,
  Sparkles,
  TrendingUp,
  Download,
  RefreshCw,
  Award,
  ChevronLeft,
  ChevronRight,
  CalendarDays,
  FileCheck,
  Check,
  CheckCircle2,
  BarChart3,
  Zap,
  User,
  FileText,
  Phone,
  Clock,
  Home,
} from 'lucide-react';
import { api } from '../../services/api';
import { ConnectionErrorState } from '../common/ConnectionErrorState';
import { useToneDown } from '../../context/ToneDownContext';
import { useVisiblePolling } from '../../hooks/useVisiblePolling';

export const DailyKpiView = () => {
  const { isToneDown } = useToneDown();
  const todayStr = new Date().toISOString().split('T')[0];

  // Selected Day for deep-dive performance analysis
  const [selectedDay, setSelectedDay] = useState(todayStr);
  const [dayData, setDayData] = useState(null);
  const [dayLoading, setDayLoading] = useState(false);

  // Overall data
  const [summaryData, setSummaryData] = useState(null);
  const [dailyTrends, setDailyTrends] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [staffList, setStaffList] = useState([]);

  // Filters
  const [staffFilter, setStaffFilter] = useState('all');
  const [selectedMonth, setSelectedMonth] = useState(todayStr.substring(0, 7));
  const [txFilter, setTxFilter] = useState('all'); // 'all' | 'confirmed' | 'quote'

  // Fetch all live showroom staff members
  useEffect(() => {
    const fetchStaff = async () => {
      try {
        const [usersRes, customersRes] = await Promise.all([
          api.getUsers(),
          api.getCustomers(),
        ]);

        const userNames = (usersRes && usersRes.success && Array.isArray(usersRes.data))
          ? usersRes.data.filter((u) => u.active !== false).map((u) => u.name)
          : [];

        const customerSalespeople = (customersRes && customersRes.success && Array.isArray(customersRes.data))
          ? customersRes.data.map((c) => {
              const d = c.data instanceof Map ? Object.fromEntries(c.data) : (c.data || {});
              return d.salesperson;
            }).filter(Boolean)
          : [];

        const combined = Array.from(new Set([...userNames, ...customerSalespeople])).filter(Boolean);
        setStaffList(combined);
      } catch (e) {
        console.warn('Staff fetch error in DailyKpiView:', e);
      }
    };
    fetchStaff();
  }, []);

  // Fetch Day-by-Day performance breakdown automatically from CRM
  const fetchDayPerformance = async (dateToFetch = selectedDay) => {
    setDayLoading(true);
    try {
      const res = await api.getDayPerformance({ date: dateToFetch, staffName: staffFilter });
      if (res.success && res.data) {
        setDayData(res.data);
      }
    } catch (err) {
      console.warn('Error fetching day performance:', err);
    } finally {
      setDayLoading(false);
    }
  };

  // Fetch overall KPI summary & monthly trends automatically from CRM
  const fetchKpiData = async () => {
    setLoading(true);
    setError(null);
    try {
      const params = { month: selectedMonth };
      if (staffFilter !== 'all') params.staffName = staffFilter;

      const [summaryRes, trendsRes] = await Promise.all([
        api.getKPISummary(params),
        api.getDailyTrends(params),
      ]);

      if (summaryRes.success) setSummaryData(summaryRes.data || null);
      if (trendsRes.success && trendsRes.data) setDailyTrends(trendsRes.data.trends || []);
    } catch (err) {
      console.error('Error fetching KPI data:', err);
      setError(err.message || 'Failed to load KPI metrics');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchKpiData();
  }, [staffFilter, selectedMonth]);

  useEffect(() => {
    fetchDayPerformance(selectedDay);
  }, [selectedDay, staffFilter]);

  // Live Auto-Sync with Mobile CRM entries (polls silently every 6 seconds when tab is visible)
  useVisiblePolling(
    () => Promise.allSettled([fetchKpiData(), fetchDayPerformance(selectedDay)]),
    12000,
    [selectedDay, staffFilter, selectedMonth]
  );


  const handleExportCSV = () => {
    if (dailyTrends.length === 0) {
      alert('No KPI records to export');
      return;
    }

    const headers = [
      'Date',
      'Day',
      'Sales Value (INR)',
      'Bills Closed',
      'Walk-in Visits',
      'Quotes Given',
      'Follow-ups Count',
      'Conversion Rate %',
    ];

    const rows = dailyTrends.map((t) => [
      t.date,
      t.dayOfWeek,
      t.salesValue || 0,
      t.ordersCount || 0,
      t.visits || 0,
      t.quotes || 0,
      t.followUps || 0,
      `${t.conversionRate || 0}%`,
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `Daily_KPI_Performance_${selectedMonth}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const summary = summaryData?.summary || {};

  // Day specific variables
  const dayKpi = dayData?.kpi || {};
  const dayCustomers = dayData?.customers || [];

  const totalDayBilled = useMemo(() => {
    return dayCustomers
      .filter((c) => c.status === 'Order Confirmed')
      .reduce((sum, c) => sum + (Number(c.orderValue) || Number(c.quotationValue) || 0), 0);
  }, [dayCustomers]);

  const totalDayQuotes = useMemo(() => {
    return dayCustomers
      .filter((c) => c.status !== 'Order Confirmed')
      .reduce((sum, c) => sum + (Number(c.quotationValue) || Number(c.orderValue) || 0), 0);
  }, [dayCustomers]);

  const closedCount = useMemo(() => {
    return dayCustomers.filter((c) => c.status === 'Order Confirmed').length;
  }, [dayCustomers]);

  const quoteCount = useMemo(() => {
    return dayCustomers.filter((c) => c.status === 'Quotation' || c.status === 'Negotiation').length;
  }, [dayCustomers]);

  const filteredDayCustomers = useMemo(() => {
    if (txFilter === 'confirmed') return dayCustomers.filter((c) => c.status === 'Order Confirmed');
    if (txFilter === 'quote') return dayCustomers.filter((c) => c.status === 'Quotation' || c.status === 'Negotiation');
    return dayCustomers;
  }, [dayCustomers, txFilter]);

  const isToday = selectedDay === todayStr;
  const formattedDayTitle = new Date(selectedDay).toLocaleDateString('en-IN', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  // Calculate Sales Staff Performance based on today's / selected day's live customer metrics
  const todayStaffPerformance = useMemo(() => {
    const staffMap = {};

    staffList.forEach((name) => {
      staffMap[name] = {
        staffName: name,
        visits: 0,
        quotes: 0,
        ordersCount: 0,
        salesValue: 0,
      };
    });

    dayCustomers.forEach((c) => {
      const staff = c.salesperson || 'Showroom Staff';
      if (!staffMap[staff]) {
        staffMap[staff] = {
          staffName: staff,
          visits: 0,
          quotes: 0,
          ordersCount: 0,
          salesValue: 0,
        };
      }
      staffMap[staff].visits += 1;
      if (c.status === 'Quotation' || c.status === 'Negotiation' || Number(c.quotationValue) > 0) {
        staffMap[staff].quotes += 1;
      }
      if (c.status === 'Order Confirmed') {
        staffMap[staff].ordersCount += 1;
        staffMap[staff].salesValue += (Number(c.orderValue) || Number(c.quotationValue) || 0);
      }
    });

    return Object.values(staffMap)
      .map((s) => ({
        ...s,
        conversionRate: s.visits > 0 ? Number(((s.ordersCount / s.visits) * 100).toFixed(1)) : 0,
      }))
      .sort((a, b) => b.salesValue - a.salesValue || b.ordersCount - a.ordersCount || b.visits - a.visits);
  }, [dayCustomers, staffList]);

  // Calculate Monthly Performance Summary Stats
  const monthlyMetrics = useMemo(() => {
    if (!dailyTrends || dailyTrends.length === 0) {
      return { totalRevenue: 0, activeDaysCount: 0, bestDay: null, totalOrders: 0 };
    }
    const totalRevenue = dailyTrends.reduce((acc, t) => acc + (Number(t.salesValue) || 0), 0);
    const totalOrders = dailyTrends.reduce((acc, t) => acc + (Number(t.ordersCount) || 0), 0);
    const activeDays = dailyTrends.filter((t) => Number(t.salesValue) > 0 || Number(t.ordersCount) > 0);
    const bestDay = [...dailyTrends].sort((a, b) => (Number(b.salesValue) || 0) - (Number(a.salesValue) || 0))[0];

    return {
      totalRevenue,
      activeDaysCount: activeDays.length,
      bestDay: bestDay && Number(bestDay.salesValue) > 0 ? bestDay : null,
      totalOrders,
    };
  }, [dailyTrends]);

  // Synchronize month when day changes
  const handleDateChange = (newDate) => {
    setSelectedDay(newDate);
    const m = newDate.substring(0, 7);
    if (m !== selectedMonth) {
      setSelectedMonth(m);
    }
  };

  // Synchronize day when month changes
  const handleMonthChange = (newMonth) => {
    setSelectedMonth(newMonth);
    if (!selectedDay.startsWith(newMonth)) {
      if (todayStr.startsWith(newMonth)) {
        setSelectedDay(todayStr);
      } else {
        setSelectedDay(`${newMonth}-01`);
      }
    }
  };

  // Month Stepper Navigation
  const navigateMonth = (direction) => {
    const [y, m] = selectedMonth.split('-').map(Number);
    const date = new Date(y, m - 1 + direction, 1);
    const newY = date.getFullYear();
    const newM = String(date.getMonth() + 1).padStart(2, '0');
    const newMonthStr = `${newY}-${newM}`;
    handleMonthChange(newMonthStr);
  };

  // Formatted Month Title (e.g. September 2026)
  const formattedMonthTitle = useMemo(() => {
    try {
      const [y, m] = selectedMonth.split('-').map(Number);
      const date = new Date(y, m - 1, 1);
      return date.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
    } catch {
      return selectedMonth;
    }
  }, [selectedMonth]);

  // First day of month offset for accurate 7-column calendar alignment (0 = Sun, 1 = Mon ... 6 = Sat)
  const monthFirstDayOfWeek = useMemo(() => {
    try {
      const [y, m] = selectedMonth.split('-').map(Number);
      return new Date(y, m - 1, 1).getDay();
    } catch {
      return 0;
    }
  }, [selectedMonth]);

  // Horizontal Calendar Scroll Controls
  const calendarScrollRef = React.useRef(null);

  const scrollCalendar = (direction) => {
    if (calendarScrollRef.current) {
      const scrollAmt = direction === 'left' ? -360 : 360;
      calendarScrollRef.current.scrollBy({ left: scrollAmt, behavior: 'smooth' });
    }
  };

  // Auto-scroll horizontal timeline to selected day or current day
  useEffect(() => {
    if (calendarScrollRef.current) {
      const selectedTile = calendarScrollRef.current.querySelector('[data-selected="true"]');
      if (selectedTile) {
        selectedTile.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
      }
    }
  }, [selectedDay, selectedMonth]);

  // Navigate Days
  const handlePrevDay = () => {
    const prev = new Date(new Date(selectedDay).getTime() - 86400000).toISOString().split('T')[0];
    handleDateChange(prev);
  };

  const handleNextDay = () => {
    const next = new Date(new Date(selectedDay).getTime() + 86400000).toISOString().split('T')[0];
    handleDateChange(next);
  };

  const handleSetYesterday = () => {
    const yest = new Date(Date.now() - 86400000).toISOString().split('T')[0];
    handleDateChange(yest);
  };

  return (
    <div className="daily-kpi-root" style={{ display: 'flex', flexDirection: 'column', gap: isToneDown ? '12px' : '16px' }}>
      {/* 1. Clean Single-Bar Command & Date Controls */}
      <div
        className="kpi-toolbar-card"
        style={{
          backgroundColor: '#FFFFFF',
          borderRadius: isToneDown ? '8px' : '16px',
          border: '1px solid #E2E8F0',
          padding: isToneDown ? '10px 14px' : '12px 16px',
          boxShadow: isToneDown ? 'none' : '0 2px 10px rgba(15, 23, 42, 0.03)',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '12px',
        }}
      >
        {/* Left: Date Stepper & Quick Presets */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              backgroundColor: '#F8FAFC',
              border: '1px solid #CBD5E1',
              borderRadius: isToneDown ? '6px' : '10px',
              padding: '3px 6px',
            }}
          >
            <button
              type="button"
              onClick={handlePrevDay}
              style={{
                background: 'none',
                border: 'none',
                color: '#475569',
                cursor: 'pointer',
                padding: '4px',
                display: 'flex',
                borderRadius: '6px',
              }}
              title="Previous Day"
            >
              <ChevronLeft size={16} />
            </button>

            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '0 6px' }}>
              <CalendarDays size={15} color={isToneDown ? '#0F172A' : '#2563EB'} />
              <input
                type="date"
                value={selectedDay}
                onChange={(e) => handleDateChange(e.target.value)}
                style={{
                  border: 'none',
                  backgroundColor: 'transparent',
                  fontSize: '13px',
                  fontWeight: '700',
                  color: '#0F172A',
                  outline: 'none',
                  cursor: 'pointer',
                  fontFamily: 'inherit',
                }}
              />
            </div>

            <button
              type="button"
              onClick={handleNextDay}
              style={{
                background: 'none',
                border: 'none',
                color: '#475569',
                cursor: 'pointer',
                padding: '4px',
                display: 'flex',
                borderRadius: '6px',
              }}
              title="Next Day"
            >
              <ChevronRight size={16} />
            </button>
          </div>

          <button
            type="button"
            onClick={() => handleDateChange(todayStr)}
            style={{
              backgroundColor: isToday ? (isToneDown ? '#0F172A' : '#2563EB') : '#FFFFFF',
              color: isToday ? '#FFFFFF' : '#475569',
              border: isToday ? '1px solid transparent' : '1px solid #CBD5E1',
              borderRadius: isToneDown ? '6px' : '9px',
              padding: '6px 12px',
              fontSize: '12px',
              fontWeight: '700',
              cursor: 'pointer',
            }}
          >
            Today
          </button>

          <button
            type="button"
            onClick={handleSetYesterday}
            style={{
              backgroundColor: '#FFFFFF',
              color: '#475569',
              border: '1px solid #CBD5E1',
              borderRadius: isToneDown ? '6px' : '9px',
              padding: '6px 12px',
              fontSize: '12px',
              fontWeight: '700',
              cursor: 'pointer',
            }}
          >
            Yesterday
          </button>

          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '5px',
              fontSize: '11.5px',
              fontWeight: '700',
              color: '#15803D',
              backgroundColor: '#F0FDF4',
              border: '1px solid #BBF7D0',
              padding: '4px 9px',
              borderRadius: '20px',
            }}
            title="Auto-syncs every 12 seconds"
          >
            <span style={{ width: '6px', height: '6px', borderRadius: '50%', backgroundColor: '#16A34A' }} />
            Live
          </span>
        </div>

        {/* Right: Staff Filter, Export CSV & Refresh */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <select
            className="form-select"
            value={staffFilter}
            onChange={(e) => setStaffFilter(e.target.value)}
            style={{
              minWidth: '175px',
              height: '34px',
              fontSize: '12.5px',
              fontWeight: '700',
              padding: '4px 10px',
            }}
            title="Filter performance by Sales Executive"
          >
            <option value="all">All Sales Executives</option>
            {staffList.map((name, nameIdx) => (
              <option key={`${name}-${nameIdx}`} value={name}>
                {name}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={handleExportCSV}
            style={{
              backgroundColor: '#FFFFFF',
              border: '1px solid #CBD5E1',
              borderRadius: isToneDown ? '6px' : '9px',
              padding: '7px 12px',
              fontSize: '12px',
              fontWeight: '700',
              color: '#334155',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
            }}
            title="Download Monthly Performance CSV"
          >
            <Download size={13} color="#475569" />
            <span>Export CSV</span>
          </button>

          <button
            type="button"
            onClick={() => { fetchKpiData(); fetchDayPerformance(selectedDay); }}
            style={{
              backgroundColor: '#FFFFFF',
              border: '1px solid #CBD5E1',
              borderRadius: isToneDown ? '6px' : '9px',
              padding: '7px 12px',
              cursor: 'pointer',
              color: '#0F172A',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              fontSize: '12px',
              fontWeight: '700',
            }}
            title="Force Refresh Data"
          >
            <RefreshCw size={13} className={loading || dayLoading ? 'spin' : ''} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {error && !summaryData ? (
        <ConnectionErrorState
          title="Unable to Load KPI Performance Data"
          message={error}
          onRetry={() => { fetchKpiData(); fetchDayPerformance(selectedDay); }}
          isRetrying={loading}
        />
      ) : (
        <>
          {/* 2. Consolidated 4 Primary KPI Cards (Clean & Uncluttered) */}
          {(() => {
            const avgDealSize = dayKpi.ordersCount > 0 ? Math.round(dayKpi.salesValue / dayKpi.ordersCount) : 0;
            const walkinToQuotePct = dayKpi.walkins?.visits > 0
              ? Math.round(((dayKpi.walkins?.quotes || 0) / dayKpi.walkins.visits) * 100)
              : 0;
            const quoteToClosePct = (dayKpi.walkins?.quotes || 0) > 0
              ? Math.round(((dayKpi.ordersCount || 0) / dayKpi.walkins.quotes) * 100)
              : 0;

            return (
              <div className="stat-row" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: isToneDown ? '10px' : '14px' }}>
                {/* Footfall */}
                <div style={{ backgroundColor: '#FFFFFF', borderRadius: isToneDown ? '8px' : '16px', border: '1px solid #E2E8F0', padding: '16px 18px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
                    <span style={{ fontSize: '11px', fontWeight: '800', color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                      Showroom Footfall
                    </span>
                    <div style={{ width: '32px', height: '32px', borderRadius: '9px', backgroundColor: '#EFF6FF', color: '#2563EB', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <Users size={16} />
                    </div>
                  </div>
                  <div style={{ fontSize: '24px', fontWeight: '900', color: '#0F172A', lineHeight: 1.15 }}>
                    {dayKpi.walkins?.visits ?? 0}
                  </div>
                  <div style={{ fontSize: '12px', color: '#64748B', marginTop: '6px', fontWeight: '600' }}>
                    Walk-in → Quote: <strong style={{ color: '#0F172A' }}>{walkinToQuotePct}%</strong>
                  </div>
                </div>

                {/* Quotations */}
                <div style={{ backgroundColor: '#FFFFFF', borderRadius: isToneDown ? '8px' : '16px', border: '1px solid #E2E8F0', padding: '16px 18px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
                    <span style={{ fontSize: '11px', fontWeight: '800', color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                      Quotations Shared
                    </span>
                    <div style={{ width: '32px', height: '32px', borderRadius: '9px', backgroundColor: '#F5F3FF', color: '#7C3AED', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <Receipt size={16} />
                    </div>
                  </div>
                  <div style={{ fontSize: '24px', fontWeight: '900', color: '#0F172A', lineHeight: 1.15 }}>
                    {dayKpi.walkins?.quotes ?? 0}
                  </div>
                  <div style={{ fontSize: '12px', color: '#64748B', marginTop: '6px', fontWeight: '600' }}>
                    Quote → Won: <strong style={{ color: '#0F172A' }}>{quoteToClosePct}%</strong>
                  </div>
                </div>

                {/* Closed Revenue */}
                <div style={{ backgroundColor: '#FFFFFF', borderRadius: isToneDown ? '8px' : '16px', border: '1px solid #BBF7D0', padding: '16px 18px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
                    <span style={{ fontSize: '11px', fontWeight: '800', color: '#047857', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                      Closed Revenue
                    </span>
                    <div style={{ width: '32px', height: '32px', borderRadius: '9px', backgroundColor: '#ECFDF5', color: '#059669', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <IndianRupee size={16} />
                    </div>
                  </div>
                  <div style={{ fontSize: '24px', fontWeight: '900', color: '#059669', lineHeight: 1.15 }}>
                    ₹{(dayKpi.salesValue || 0).toLocaleString('en-IN')}
                  </div>
                  <div style={{ fontSize: '12px', color: '#475569', marginTop: '6px', fontWeight: '600' }}>
                    {dayKpi.ordersCount || 0} won · Avg ₹{avgDealSize.toLocaleString('en-IN')}
                  </div>
                </div>

                {/* Follow-ups */}
                <div style={{ backgroundColor: '#FFFFFF', borderRadius: isToneDown ? '8px' : '16px', border: '1px solid #E2E8F0', padding: '16px 18px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
                    <span style={{ fontSize: '11px', fontWeight: '800', color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                      Follow-ups & Floor
                    </span>
                    <div style={{ width: '32px', height: '32px', borderRadius: '9px', backgroundColor: '#FFFBEB', color: '#D97706', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <PhoneCall size={16} />
                    </div>
                  </div>
                  <div style={{ fontSize: '24px', fontWeight: '900', color: '#0F172A', lineHeight: 1.15 }}>
                    {dayKpi.followUpsCount || 0}
                  </div>
                  <div style={{ fontSize: '12px', color: '#64748B', marginTop: '6px', fontWeight: '600' }}>
                    {todayStaffPerformance.length} staff active · {dayKpi.conversionRate || 0}% overall conv.
                  </div>
                </div>
              </div>
            );
          })()}

          {/* 3. Streamlined Monthly Trend Strip */}
          <div
            style={{
              backgroundColor: '#FFFFFF',
              borderRadius: isToneDown ? '8px' : '16px',
              border: '1px solid #E2E8F0',
              padding: isToneDown ? '14px' : '16px 20px',
              display: 'flex',
              flexDirection: 'column',
              gap: '12px',
            }}
          >
            {/* Header Row */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: '10px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                <h2 style={{ fontSize: '15px', fontWeight: '800', color: '#0F172A', margin: 0 }}>
                  Monthly Trend
                </h2>

                <div
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    backgroundColor: '#F8FAFC',
                    border: '1px solid #CBD5E1',
                    borderRadius: '9px',
                    padding: '2px 6px',
                  }}
                >
                  <button
                    type="button"
                    onClick={() => navigateMonth(-1)}
                    style={{ background: 'none', border: 'none', color: '#475569', cursor: 'pointer', padding: '4px', display: 'flex' }}
                    title="Previous Month"
                  >
                    <ChevronLeft size={15} />
                  </button>
                  <span style={{ padding: '0 8px', fontSize: '12.5px', fontWeight: '800', color: '#0F172A', whiteSpace: 'nowrap' }}>
                    {formattedMonthTitle}
                  </span>
                  <button
                    type="button"
                    onClick={() => navigateMonth(1)}
                    style={{ background: 'none', border: 'none', color: '#475569', cursor: 'pointer', padding: '4px', display: 'flex' }}
                    title="Next Month"
                  >
                    <ChevronRight size={15} />
                  </button>
                </div>

                {selectedMonth !== todayStr.substring(0, 7) && (
                  <button
                    type="button"
                    onClick={() => handleMonthChange(todayStr.substring(0, 7))}
                    style={{
                      backgroundColor: '#EFF6FF',
                      border: '1px solid #BFDBFE',
                      borderRadius: '8px',
                      padding: '4px 10px',
                      fontSize: '11.5px',
                      fontWeight: '700',
                      color: '#2563EB',
                      cursor: 'pointer',
                    }}
                  >
                    This Month
                  </button>
                )}
              </div>

              {/* Concise Monthly Summary Pills + Scroll Buttons */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <span style={{ fontSize: '12px', fontWeight: '700', color: '#475569', backgroundColor: '#F8FAFC', border: '1px solid #E2E8F0', padding: '4px 10px', borderRadius: '8px' }}>
                  Total: <strong style={{ color: '#059669' }}>₹{monthlyMetrics.totalRevenue.toLocaleString('en-IN')}</strong>
                </span>
                <span style={{ fontSize: '12px', fontWeight: '700', color: '#475569', backgroundColor: '#F8FAFC', border: '1px solid #E2E8F0', padding: '4px 10px', borderRadius: '8px' }}>
                  Won: <strong style={{ color: '#0F172A' }}>{monthlyMetrics.totalOrders}</strong>
                </span>
                {monthlyMetrics.bestDay && (
                  <span style={{ fontSize: '12px', fontWeight: '700', color: '#475569', backgroundColor: '#F8FAFC', border: '1px solid #E2E8F0', padding: '4px 10px', borderRadius: '8px' }}>
                    Peak: <strong style={{ color: '#0F172A' }}>Day {monthlyMetrics.bestDay.dayNumber} (₹{Math.round(monthlyMetrics.bestDay.salesValue / 1000)}k)</strong>
                  </span>
                )}
                <div style={{ display: 'inline-flex', gap: '4px' }}>
                  <button
                    type="button"
                    onClick={() => scrollCalendar('left')}
                    style={{ width: '28px', height: '28px', borderRadius: '7px', backgroundColor: '#FFFFFF', border: '1px solid #CBD5E1', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: '#334155' }}
                    title="Scroll Days Left"
                  >
                    <ChevronLeft size={15} />
                  </button>
                  <button
                    type="button"
                    onClick={() => scrollCalendar('right')}
                    style={{ width: '28px', height: '28px', borderRadius: '7px', backgroundColor: '#FFFFFF', border: '1px solid #CBD5E1', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: '#334155' }}
                    title="Scroll Days Right"
                  >
                    <ChevronRight size={15} />
                  </button>
                </div>
              </div>
            </div>

            {/* Clean Horizontal Days Ribbon */}
            <div
              ref={calendarScrollRef}
              style={{
                display: 'flex',
                gap: '8px',
                overflowX: 'auto',
                padding: '4px 2px 8px',
                scrollBehavior: 'smooth',
                scrollbarWidth: 'thin',
                scrollbarColor: '#cbd5e1 transparent',
              }}
            >
              {dailyTrends.map((t) => {
                const isSelected = t.date === selectedDay;
                const isCurrentDay = t.date === todayStr;
                const hasSales = Number(t.salesValue) > 0;

                return (
                  <button
                    key={t.date}
                    type="button"
                    data-selected={isSelected ? 'true' : 'false'}
                    onClick={() => handleDateChange(t.date)}
                    style={{
                      flex: '0 0 68px',
                      minWidth: '68px',
                      height: '82px',
                      borderRadius: '11px',
                      border: isSelected ? '2px solid #2563EB' : hasSales ? '1px solid #BBF7D0' : '1px solid #E2E8F0',
                      backgroundColor: isSelected ? '#0F172A' : isCurrentDay ? '#EFF6FF' : '#FFFFFF',
                      color: isSelected ? '#FFFFFF' : '#0F172A',
                      cursor: 'pointer',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '8px 4px',
                    }}
                    title={`${t.date}: ₹${(t.salesValue || 0).toLocaleString('en-IN')} (${t.ordersCount || 0} won, ${t.visits || 0} visits)`}
                  >
                    <span style={{ fontSize: '9.5px', fontWeight: '700', color: isSelected ? '#94A3B8' : '#64748B', textTransform: 'uppercase' }}>
                      {t.dayOfWeek}
                    </span>
                    <span style={{ fontSize: '16px', fontWeight: '900', color: isSelected ? '#FFFFFF' : '#0F172A', lineHeight: 1 }}>
                      {t.dayNumber}
                    </span>
                    {hasSales ? (
                      <span
                        style={{
                          fontSize: '9.5px',
                          fontWeight: '800',
                          color: isSelected ? '#34D399' : '#059669',
                        }}
                      >
                        ₹{Math.round(t.salesValue / 1000)}k
                      </span>
                    ) : (
                      <span style={{ fontSize: '10px', color: isSelected ? '#64748B' : '#CBD5E1' }}>—</span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 4. Structured 2-Column Deep-Dive: Leaderboard & Transactions */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 380px), 1fr))',
              gap: isToneDown ? '12px' : '16px',
              alignItems: 'start',
            }}
          >
            {/* Left: Sales Executive Performance */}
            <div
              style={{
                backgroundColor: '#FFFFFF',
                borderRadius: isToneDown ? '8px' : '16px',
                border: '1px solid #E2E8F0',
                padding: '18px 20px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px', gap: '8px', flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Award size={18} color="#D97706" />
                  <h3 style={{ fontSize: '14.5px', fontWeight: '800', color: '#0F172A', margin: 0 }}>
                    Sales Executive Performance
                  </h3>
                </div>
                <span style={{ fontSize: '11.5px', fontWeight: '700', color: '#64748B' }}>
                  {formattedDayTitle}
                </span>
              </div>

              {todayStaffPerformance.length === 0 ? (
                <div style={{ padding: '32px 16px', textAlign: 'center', color: '#64748B', fontSize: '13px' }}>
                  No staff activity recorded for this date.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {todayStaffPerformance.map((s, idx) => (
                    <div
                      key={s.staffName}
                      style={{
                        backgroundColor: idx === 0 && s.salesValue > 0 ? '#F8FAFC' : '#FFFFFF',
                        borderRadius: '10px',
                        padding: '10px 14px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '10px',
                        border: '1px solid #E2E8F0',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                        <span
                          style={{
                            width: '26px',
                            height: '26px',
                            borderRadius: '7px',
                            backgroundColor: idx === 0 && s.salesValue > 0 ? '#FEF3C7' : '#F1F5F9',
                            color: idx === 0 && s.salesValue > 0 ? '#B45309' : '#475569',
                            fontWeight: '800',
                            fontSize: '12px',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            flexShrink: 0,
                          }}
                        >
                          {idx + 1}
                        </span>
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontSize: '13.5px', fontWeight: '700', color: '#0F172A', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {s.staffName}
                          </div>
                          <div style={{ fontSize: '11.5px', color: '#64748B' }}>
                            {s.visits} visits · {s.quotes} quotes · {s.ordersCount} won
                          </div>
                        </div>
                      </div>

                      <div style={{ textAlign: 'right', flexShrink: 0 }}>
                        <div style={{ fontSize: '14px', fontWeight: '900', color: s.salesValue > 0 ? '#059669' : '#0F172A' }}>
                          ₹{(s.salesValue || 0).toLocaleString('en-IN')}
                        </div>
                        <div style={{ fontSize: '11px', fontWeight: '600', color: '#64748B' }}>
                          {s.conversionRate}% conv.
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Right: Clean Showroom Transactions */}
            <div
              style={{
                backgroundColor: '#FFFFFF',
                borderRadius: isToneDown ? '8px' : '16px',
                border: '1px solid #E2E8F0',
                overflow: 'hidden',
                display: 'flex',
                flexDirection: 'column',
              }}
            >
              {/* Header Bar */}
              <div
                style={{
                  padding: '14px 18px',
                  backgroundColor: '#F8FAFC',
                  borderBottom: '1px solid #E2E8F0',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: '10px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Receipt size={17} color="#059669" />
                  <h3 style={{ fontSize: '14.5px', fontWeight: '800', color: '#0F172A', margin: 0 }}>
                    Showroom Transactions
                  </h3>
                  <span style={{ fontSize: '11px', fontWeight: '800', backgroundColor: '#EFF6FF', color: '#2563EB', padding: '2px 7px', borderRadius: '6px' }}>
                    {filteredDayCustomers.length}
                  </span>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  {totalDayBilled > 0 && (
                    <span style={{ fontSize: '11.5px', fontWeight: '800', backgroundColor: '#ECFDF5', color: '#047857', border: '1px solid #A7F3D0', padding: '3px 9px', borderRadius: '7px' }}>
                      Billed: ₹{totalDayBilled.toLocaleString('en-IN')}
                    </span>
                  )}

                  <div style={{ display: 'inline-flex', backgroundColor: '#FFFFFF', border: '1px solid #CBD5E1', borderRadius: '8px', padding: '2px' }}>
                    {[
                      { id: 'all', label: `All (${dayCustomers.length})` },
                      { id: 'confirmed', label: `Won (${closedCount})` },
                      { id: 'quote', label: `Quotes (${quoteCount})` },
                    ].map((tab) => {
                      const active = txFilter === tab.id;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setTxFilter(tab.id)}
                          style={{
                            background: active ? '#EFF6FF' : 'transparent',
                            color: active ? '#1D4ED8' : '#64748B',
                            fontWeight: active ? '800' : '600',
                            border: 'none',
                            borderRadius: '6px',
                            padding: '4px 8px',
                            fontSize: '11.5px',
                            cursor: 'pointer',
                          }}
                        >
                          {tab.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Clean Scannable Transactions List */}
              {dayCustomers.length === 0 ? (
                <div style={{ padding: '42px 20px', textAlign: 'center', color: '#64748B' }}>
                  <div style={{ fontSize: '14px', fontWeight: '700', color: '#0F172A' }}>
                    No transactions recorded for this date
                  </div>
                  <p style={{ fontSize: '12px', color: '#64748B', maxWidth: '340px', margin: '4px auto 0' }}>
                    Client visits, quotations, and billed orders logged for {formattedDayTitle} will appear here.
                  </p>
                </div>
              ) : filteredDayCustomers.length === 0 ? (
                <div style={{ padding: '32px 20px', textAlign: 'center', color: '#64748B' }}>
                  <div style={{ fontSize: '13px', fontWeight: '700', color: '#0F172A' }}>
                    No matching "{txFilter === 'confirmed' ? 'Won' : 'Quotes'}" records.
                  </div>
                  <button
                    type="button"
                    onClick={() => setTxFilter('all')}
                    style={{ marginTop: '6px', background: 'none', border: 'none', color: '#2563EB', fontSize: '12px', fontWeight: '700', cursor: 'pointer', textDecoration: 'underline' }}
                  >
                    Show All {dayCustomers.length}
                  </button>
                </div>
              ) : (
                <div style={{ maxHeight: '420px', overflowY: 'auto', padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {filteredDayCustomers.map((c) => {
                    const isClosed = c.status === 'Order Confirmed';
                    const isQuote = c.status === 'Quotation' || c.status === 'Negotiation';
                    const val = Number(c.orderValue || c.quotationValue || 0);
                    const initial = (c.customerName || c.name || 'C').charAt(0).toUpperCase();
                    const metaParts = [
                      c.salesperson || 'Showroom Staff',
                      c.requirement || c.houseStage,
                      c.approxQuantity ? `${c.approxQuantity} sq.ft` : null,
                      c.customerType,
                      c.phone,
                    ].filter(Boolean);

                    return (
                      <div
                        key={c._id || c.customerId}
                        style={{
                          backgroundColor: '#FFFFFF',
                          borderRadius: '10px',
                          border: '1px solid #E2E8F0',
                          borderLeft: `3.5px solid ${isClosed ? '#059669' : isQuote ? '#2563EB' : '#CBD5E1'}`,
                          padding: '10px 14px',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '4px',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
                            <div
                              style={{
                                width: '28px',
                                height: '28px',
                                borderRadius: '50%',
                                backgroundColor: isClosed ? '#ECFDF5' : '#F1F5F9',
                                color: isClosed ? '#059669' : '#334155',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                fontSize: '12px',
                                fontWeight: '800',
                                flexShrink: 0,
                              }}
                            >
                              {initial}
                            </div>
                            <span style={{ fontSize: '13.5px', fontWeight: '800', color: '#0F172A' }}>
                              {c.customerName || c.name || 'Unnamed Client'}
                            </span>
                            {c.customerId && (
                              <span style={{ fontFamily: 'monospace', fontSize: '11px', color: '#64748B', backgroundColor: '#F1F5F9', padding: '1px 6px', borderRadius: '4px' }}>
                                #{c.customerId}
                              </span>
                            )}
                            <span
                              style={{
                                fontSize: '10.5px',
                                fontWeight: '700',
                                padding: '1.5px 7px',
                                borderRadius: '6px',
                                backgroundColor: isClosed ? '#ECFDF5' : isQuote ? '#EFF6FF' : '#F8FAFC',
                                color: isClosed ? '#047857' : isQuote ? '#1D4ED8' : '#475569',
                              }}
                            >
                              {c.status || 'Active'}
                            </span>
                          </div>

                          <span style={{ fontSize: '14.5px', fontWeight: '900', color: isClosed ? '#059669' : '#0F172A', flexShrink: 0 }}>
                            ₹{val.toLocaleString('en-IN')}
                          </span>
                        </div>

                        <div style={{ fontSize: '11.5px', color: '#64748B', paddingLeft: '36px', lineHeight: 1.4 }}>
                          {metaParts.join(' · ')}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
};
