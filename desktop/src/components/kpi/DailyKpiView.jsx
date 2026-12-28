import { localDay } from '../../utils/calendar';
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
import { useToast } from '../../context/ToastContext';
import { useVisiblePolling } from '../../hooks/useVisiblePolling';
import { useLiveEvents } from '../../hooks/useLiveEvents';
import { exportToCSV } from '../../utils/reportPdfGenerator';
import { isLostStatus } from '../../utils/status';
import './kpi.css';

export const DailyKpiView = () => {
  const { isToneDown } = useToneDown();
  const toast = useToast();
  const todayStr = localDay(new Date());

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
        const usersRes = await api.getUsers();
        const userNames = (usersRes && usersRes.success && Array.isArray(usersRes.data))
          ? usersRes.data.filter((u) => u.active !== false).map((u) => u.name).filter(Boolean)
          : [];
        setStaffList(Array.from(new Set(userNames)));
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

  // Live Auto-Sync: instant SSE updates + 60s safety-net poll when tab is visible
  useLiveEvents(['kpi', 'customers'], () => {
    Promise.allSettled([fetchKpiData(), fetchDayPerformance(selectedDay)]);
  });
  useEffect(() => {
    const onRefresh = () => Promise.allSettled([fetchKpiData(), fetchDayPerformance(selectedDay)]);
    window.addEventListener('vasantham_manual_refresh', onRefresh);
    return () => window.removeEventListener('vasantham_manual_refresh', onRefresh);
  }, [selectedDay, staffFilter, selectedMonth]);
  useVisiblePolling(
    () => Promise.allSettled([fetchKpiData(), fetchDayPerformance(selectedDay)]),
    60000,
    [selectedDay, staffFilter, selectedMonth]
  );


  const handleExportCSV = () => {
    if (dailyTrends.length === 0) {
      toast.warning('No KPI records to export');
      return;
    }

    exportToCSV(
      [
        { header: 'Date', dataKey: 'date' },
        { header: 'Day', dataKey: 'dayOfWeek' },
        { header: 'Sales Value (INR)', dataKey: 'salesValue' },
        { header: 'Bills Closed', dataKey: 'ordersCount' },
        { header: 'Walk-in Visits', dataKey: 'visits' },
        { header: 'Quotes Given', dataKey: 'quotes' },
        { header: 'Follow-ups Count', dataKey: 'followUps' },
        { header: 'Conversion Rate %', dataKey: 'conversionRatePct' },
      ],
      dailyTrends.map((t) => ({
        date: t.date,
        dayOfWeek: t.dayOfWeek,
        salesValue: t.salesValue || 0,
        ordersCount: t.ordersCount || 0,
        visits: t.visits || 0,
        quotes: t.quotes || 0,
        followUps: t.followUps || 0,
        conversionRatePct: `${t.conversionRate || 0}%`,
      })),
      `Daily_KPI_Performance_${selectedMonth}.csv`
    );
    toast.success('KPI spreadsheet exported');
  };

  const summary = summaryData?.summary || {};

  // Day specific variables
  const dayKpi = dayData?.kpi || {};
  const dayCustomers = dayData?.customers || [];

  const totalDayBilled = useMemo(() => {
    return dayCustomers
      .filter((c) => c.status === 'Order Confirmed' && c.orderToday)
      .reduce((sum, c) => sum + (Number(c.orderValue) || 0), 0);
  }, [dayCustomers]);

  const totalDayQuotes = useMemo(() => {
    return dayCustomers
      .filter((c) => c.status !== 'Order Confirmed' && !isLostStatus(c.status))
      .reduce((sum, c) => sum + (Number(c.quotationValue) || Number(c.orderValue) || 0), 0);
  }, [dayCustomers]);

  const closedCount = useMemo(() => {
    return dayCustomers.filter((c) => c.status === 'Order Confirmed' && c.orderToday).length;
  }, [dayCustomers]);

  const quoteCount = useMemo(() => {
    return dayCustomers.filter((c) => c.status === 'Quotation' || c.status === 'Negotiation').length;
  }, [dayCustomers]);

  const filteredDayCustomers = useMemo(() => {
    if (txFilter === 'confirmed') return dayCustomers.filter((c) => c.status === 'Order Confirmed' && c.orderToday);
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
      if (c.createdToday) {
        staffMap[staff].visits += 1;
        if (c.status === 'Order Confirmed') staffMap[staff].converted = (staffMap[staff].converted || 0) + 1;
      }
      if (c.status === 'Quotation' || c.status === 'Negotiation' || Number(c.quotationValue) > 0) {
        staffMap[staff].quotes += 1;
      }
      if (c.status === 'Order Confirmed' && c.orderToday) {
        staffMap[staff].ordersCount += 1;
        staffMap[staff].salesValue += (Number(c.orderValue) || 0);
      }
    });

    return Object.values(staffMap)
      .map((s) => ({
        ...s,
        conversionRate: s.visits > 0 ? Number((((s.converted || 0) / s.visits) * 100).toFixed(1)) : 0,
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
    const yest = localDay(new Date(Date.now() - 86400000));
    handleDateChange(yest);
  };

  const money = (n) => `₹${(Number(n) || 0).toLocaleString('en-IN')}`;
  const visits = dayKpi.walkins?.visits ?? 0;
  const quotes = dayKpi.walkins?.quotes ?? 0;
  const converted = dayKpi.walkins?.orders || 0;
  const won = dayKpi.ordersCount || 0;
  const avgDealSize = won > 0 ? Math.round((dayKpi.salesValue || 0) / won) : 0;
  const walkinToQuotePct = visits > 0 ? Math.round((quotes / visits) * 100) : 0;
  const quoteToClosePct = quotes > 0 ? Math.round((converted / quotes) * 100) : 0;
  const funnelMax = Math.max(visits, quotes, converted, 1);
  // Only days that have something to show: activity, plus today and the selected day. No empty or future days.
  const ribbonDays = dailyTrends.filter((t) =>
    t.date <= todayStr && (
      t.date === selectedDay || t.date === todayStr ||
      (Number(t.salesValue) || 0) > 0 || (Number(t.ordersCount) || 0) > 0 ||
      (Number(t.visits) || 0) > 0 || (Number(t.quotes) || 0) > 0 || (Number(t.followUps) || 0) > 0
    ));
  const bestMonthSales = Math.max(...dailyTrends.map((t) => Number(t.salesValue) || 0), 1);
  const topStaffSales = Math.max(...todayStaffPerformance.map((s) => s.salesValue), 1);

  return (
    <div className="kpi daily-kpi-root">
      {/* Header: which day, and how to move around */}
      <div className="kpi-card kpi-head">
        <div className="kpi-date-block">
          <span className="kpi-date-icon"><CalendarDays size={22} /></span>
          <div>
            <h2>{isToday ? 'Today' : formattedDayTitle.split(',')[0]} · {new Date(selectedDay).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}</h2>
            <p><span className="kpi-live" title="Updates live on changes (checks every 60 seconds)">Live</span>Daily showroom performance{staffFilter !== 'all' ? ` · ${staffFilter}` : ' · all sales executives'}</p>
          </div>
        </div>
        <div className="kpi-controls">
          <div className="kpi-stepper">
            <button type="button" onClick={handlePrevDay} title="Previous day"><ChevronLeft size={16} /></button>
            <input type="date" value={selectedDay} onChange={(e) => handleDateChange(e.target.value)} />
            <button type="button" onClick={handleNextDay} title="Next day"><ChevronRight size={16} /></button>
          </div>
          <button type="button" className={`kpi-btn ${isToday ? 'is-on' : ''}`} onClick={() => handleDateChange(todayStr)}>Today</button>
          <button type="button" className="kpi-btn" onClick={handleSetYesterday}>Yesterday</button>
          <select className="kpi-select" value={staffFilter} onChange={(e) => setStaffFilter(e.target.value)} title="Filter by sales executive">
            <option value="all">All sales executives</option>
            {staffList.map((name, i) => <option key={`${name}-${i}`} value={name}>{name}</option>)}
          </select>
          <button type="button" className="kpi-btn" onClick={handleExportCSV} title="Download this month as CSV"><Download size={14} /> Export</button>
          <button type="button" className="kpi-btn" onClick={() => { fetchKpiData(); fetchDayPerformance(selectedDay); }} title="Refresh now"><RefreshCw size={14} className={loading || dayLoading ? 'spin' : ''} /> Refresh</button>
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
          {/* The day at a glance */}
          <div className="kpi-section-title"><h3>The day at a glance</h3><span>{formattedDayTitle}</span></div>
          <div className="kpi-day">
            <div className="kpi-stats">
              <div className="kpi-card kpi-stat" style={{ '--tone': '#2563EB' }}>
                <div className="kpi-stat-top"><span className="kpi-stat-label">Showroom footfall</span><span className="kpi-stat-icon"><Users size={17} /></span></div>
                <div className="kpi-stat-value">{visits}</div>
                <div className="kpi-stat-note">Visitors who became quotes: <b>{walkinToQuotePct}%</b></div>
              </div>
              <div className="kpi-card kpi-stat" style={{ '--tone': '#7C3AED' }}>
                <div className="kpi-stat-top"><span className="kpi-stat-label">Quotations shared</span><span className="kpi-stat-icon"><Receipt size={17} /></span></div>
                <div className="kpi-stat-value">{quotes}</div>
                <div className="kpi-stat-note">Quotes that were won: <b>{quoteToClosePct}%</b></div>
              </div>
              <div className="kpi-card kpi-stat" style={{ '--tone': '#059669' }}>
                <div className="kpi-stat-top"><span className="kpi-stat-label">Closed revenue</span><span className="kpi-stat-icon"><IndianRupee size={17} /></span></div>
                <div className="kpi-stat-value" style={{ color: '#047857' }}>{money(dayKpi.salesValue)}</div>
                <div className="kpi-stat-note"><b>{won}</b> won · average <b>{money(avgDealSize)}</b></div>
              </div>
              <div className="kpi-card kpi-stat" style={{ '--tone': '#D97706' }}>
                <div className="kpi-stat-top"><span className="kpi-stat-label">Follow-ups done</span><span className="kpi-stat-icon"><PhoneCall size={17} /></span></div>
                <div className="kpi-stat-value">{dayKpi.followUpsCount || 0}</div>
                <div className="kpi-stat-note"><b>{todayStaffPerformance.length}</b> staff · <b>{dayKpi.conversionRate || 0}%</b> overall conversion</div>
              </div>
            </div>

            <div className="kpi-card kpi-funnel">
              <h4>Sales funnel</h4>
              <div className="kpi-funnel-row" style={{ '--tone': '#2563EB' }}>
                <div className="meta"><span>Walk-in visits</span><b>{visits}</b></div>
                <div className="kpi-bar"><i style={{ width: `${(visits / funnelMax) * 100}%` }} /></div>
              </div>
              <div className="kpi-funnel-step">↓ <b>{walkinToQuotePct}%</b> were given a quote</div>
              <div className="kpi-funnel-row" style={{ '--tone': '#7C3AED' }}>
                <div className="meta"><span>Quotations given</span><b>{quotes}</b></div>
                <div className="kpi-bar"><i style={{ width: `${(quotes / funnelMax) * 100}%` }} /></div>
              </div>
              <div className="kpi-funnel-step">↓ <b>{quoteToClosePct}%</b> were closed</div>
              <div className="kpi-funnel-row" style={{ '--tone': '#059669' }}>
                <div className="meta"><span>Visits converted</span><b>{converted}</b></div>
                <div className="kpi-bar"><i style={{ width: `${(converted / funnelMax) * 100}%` }} /></div>
              </div>
            </div>
          </div>

          {/* The month */}
          <div className="kpi-section-title"><h3>This month</h3><span>{ribbonDays.length} {ribbonDays.length === 1 ? 'day' : 'days'} with activity · pick one to see its details</span></div>
          <div className="kpi-card kpi-month">
            <div className="kpi-month-top">
              <div className="kpi-controls">
                <div className="kpi-stepper">
                  <button type="button" onClick={() => navigateMonth(-1)} title="Previous month"><ChevronLeft size={16} /></button>
                  <span style={{ padding: '0 10px', fontSize: 13, fontWeight: 800 }}>{formattedMonthTitle}</span>
                  <button type="button" onClick={() => navigateMonth(1)} title="Next month"><ChevronRight size={16} /></button>
                </div>
                {selectedMonth !== todayStr.substring(0, 7) && <button type="button" className="kpi-btn" onClick={() => handleMonthChange(todayStr.substring(0, 7))}>This month</button>}
              </div>
            </div>
            <div className="kpi-month-tiles">
              <div className="kpi-tile"><span>Month revenue</span><b style={{ color: '#047857' }}>{money(monthlyMetrics.totalRevenue)}</b></div>
              <div className="kpi-tile"><span>Orders won</span><b>{monthlyMetrics.totalOrders}</b></div>
              <div className="kpi-tile"><span>Days with sales</span><b>{monthlyMetrics.activeDaysCount}</b></div>
              <div className="kpi-tile"><span>Best day</span><b>{monthlyMetrics.bestDay ? `Day ${monthlyMetrics.bestDay.dayNumber} · ${money(monthlyMetrics.bestDay.salesValue)}` : '—'}</b></div>
            </div>
            <div className="kpi-ribbon-wrap">
              <button type="button" className="kpi-round" onClick={() => scrollCalendar('left')} title="Earlier days"><ChevronLeft size={16} /></button>
              <div className="kpi-ribbon" ref={calendarScrollRef}>
                {ribbonDays.length === 0 ? (
                  <div className="kpi-ribbon-empty">No activity recorded this month yet.</div>
                ) : ribbonDays.map((t) => {
                  const sales = Number(t.salesValue) || 0;
                  return (
                    <button
                      key={t.date}
                      type="button"
                      data-selected={t.date === selectedDay ? 'true' : 'false'}
                      className={`kpi-day-tile ${t.date === selectedDay ? 'is-selected' : ''} ${t.date === todayStr ? 'is-today' : ''}`}
                      onClick={() => handleDateChange(t.date)}
                      title={`${t.date}: ${money(sales)} (${t.ordersCount || 0} won, ${t.quotes || 0} quotes, ${t.visits || 0} visits)`}
                    >
                      <span className="head"><span className="dow">{t.dayOfWeek}</span><span className="num">{t.dayNumber}</span></span>
                      <span className="stats">
                        <span><b>{t.visits || 0}</b> visits</span>
                        <span><b>{t.quotes || 0}</b> quotes</span>
                        <span><b>{t.ordersCount || 0}</b> won</span>
                      </span>
                      <span className="mini"><i style={{ width: `${(sales / bestMonthSales) * 100}%` }} /></span>
                      <span className={`amt ${sales > 0 ? '' : 'none'}`}>{sales > 0 ? money(sales) : 'No sales'}</span>
                    </button>
                  );
                })}
              </div>
              <button type="button" className="kpi-round" onClick={() => scrollCalendar('right')} title="Later days"><ChevronRight size={16} /></button>
            </div>
          </div>

          {/* Who and what */}
          <div className="kpi-section-title"><h3>Team and transactions</h3><span>{formattedDayTitle}</span></div>
          <div className="kpi-detail">
            <div className="kpi-card">
              <div className="kpi-panel-head"><h3><Award size={18} color="#D97706" /> Sales executive performance</h3></div>
              {todayStaffPerformance.length === 0 ? (
                <div className="kpi-empty"><b>No staff activity</b>Nothing was recorded for this date.</div>
              ) : (
                <ul className="kpi-staff">
                  {todayStaffPerformance.map((s, idx) => (
                    <li key={s.staffName}>
                      <span className={`kpi-rank ${idx === 0 && s.salesValue > 0 ? 'gold' : ''}`}>{idx + 1}</span>
                      <div className="who">
                        <b>{s.staffName}</b>
                        <small>{s.visits} visits · {s.quotes} quotes · {s.ordersCount} won</small>
                        <div className="kpi-bar" style={{ '--tone': '#10B981' }}><i style={{ width: `${(s.salesValue / topStaffSales) * 100}%` }} /></div>
                      </div>
                      <div className="amt"><b style={{ color: s.salesValue > 0 ? '#047857' : undefined }}>{money(s.salesValue)}</b><small>{s.conversionRate}% conversion</small></div>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="kpi-card" style={{ overflow: 'hidden' }}>
              <div className="kpi-panel-head">
                <h3><Receipt size={18} color="#059669" /> Showroom transactions <span className="kpi-count">{filteredDayCustomers.length}</span></h3>
                <div className="kpi-controls">
                  {totalDayBilled > 0 && <span className="kpi-billed">Billed {money(totalDayBilled)}</span>}
                  <div className="kpi-seg">
                    {[{ id: 'all', label: `All ${dayCustomers.length}` }, { id: 'confirmed', label: `Won ${closedCount}` }, { id: 'quote', label: `Quotes ${quoteCount}` }].map((tab) => (
                      <button key={tab.id} type="button" className={txFilter === tab.id ? 'is-on' : ''} onClick={() => setTxFilter(tab.id)}>{tab.label}</button>
                    ))}
                  </div>
                </div>
              </div>
              {dayCustomers.length === 0 ? (
                <div className="kpi-empty"><b>No transactions on this date</b>Visits, quotations and billed orders for {formattedDayTitle} will appear here.</div>
              ) : filteredDayCustomers.length === 0 ? (
                <div className="kpi-empty"><b>Nothing matches this filter</b><button type="button" onClick={() => setTxFilter('all')}>Show all {dayCustomers.length}</button></div>
              ) : (
                <div className="kpi-tx">
                  {filteredDayCustomers.map((c) => {
                    const isClosed = c.status === 'Order Confirmed' && c.orderToday;
                    const isQuote = c.status === 'Quotation' || c.status === 'Negotiation';
                    const tone = isClosed ? 'won' : isQuote ? 'quote' : '';
                    const val = isClosed ? Number(c.orderValue || 0) : Number(c.quotedValue || 0);
                    const meta = [c.salesperson || 'Showroom Staff', c.requirement || c.houseStage, c.approxQuantity ? `${c.approxQuantity} sq.ft` : null, c.customerType, c.phone].filter(Boolean).join(' · ');
                    return (
                      <div key={c._id || c.customerId} className={`kpi-tx-row ${tone}`}>
                        <span className="kpi-avatar">{(c.customerName || c.name || 'C').charAt(0).toUpperCase()}</span>
                        <div>
                          <div className="kpi-tx-name">
                            <b>{c.customerName || c.name || 'Unnamed client'}</b>
                            {c.customerId && <span className="kpi-id">{c.customerId}</span>}
                            <span className={`kpi-pill ${tone}`}>{c.status || 'Active'}</span>
                          </div>
                          <div className="kpi-tx-meta">{meta}</div>
                        </div>
                        <span className="kpi-tx-amt">{isClosed ? money(val) : val ? 'Quote ' + money(val) : '—'}</span>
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
