import React, { useState, useEffect } from 'react';
import {
  FileX,
  Plus,
  IndianRupee,
  TrendingDown,
  Building2,
  AlertTriangle,
  Download,
  Filter,
  RefreshCw,
  Search,
  CheckCircle,
  RotateCcw,
  Edit2,
  Trash2,
  Calendar,
  Layers,
  Award,
  Users,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  BarChart3,
  Eye,
  X,
} from 'lucide-react';
import { api } from '../../services/api';
import { useCustomer } from '../../context/CustomerContext';
import { useToast } from '../../context/ToastContext';
import { LostSaleModal } from './LostSaleModal';
import { LostSaleDetailModal } from './LostSaleDetailModal';
import { ConnectionErrorState } from '../common/ConnectionErrorState';
import { ConfirmDialog } from '../common/ConfirmDialog';

// Format date nicely (e.g. 12 Sep 2026)
const formatDateLabel = (dateStr) => {
  if (!dateStr) return '—';
  try {
    const parts = dateStr.split('-');
    if (parts.length === 3) {
      const d = new Date(parts[0], parts[1] - 1, parts[2]);
      return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
    }
  } catch (e) {
    // fallback
  }
  return dateStr;
};

export const LostSalesView = ({ onNavigateTab }) => {
  const toast = useToast();
  const { fetchCustomers } = useCustomer();
  const todayStr = new Date().toISOString().split('T')[0];

  // State
  const [lostSales, setLostSales] = useState([]);
  const [analytics, setAnalytics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [showAnalytics, setShowAnalytics] = useState(false);

  // Filters
  const [search, setSearch] = useState('');
  const [selectedMonth, setSelectedMonth] = useState(todayStr.substring(0, 7));
  const [productFilter, setProductFilter] = useState('all');
  const [staffFilter, setStaffFilter] = useState('all');
  const [staffList, setStaffList] = useState([]);

  // Modals
  const [showModal, setShowModal] = useState(false);
  const [editingRecord, setEditingRecord] = useState(null);
  const [detailRecord, setDetailRecord] = useState(null);
  const [reopeningRecord, setReopeningRecord] = useState(null);
  const [winBackNotes, setWinBackNotes] = useState('');
  const [pendingDeleteSale, setPendingDeleteSale] = useState(null);
  const [deletingSale, setDeletingSale] = useState(false);

  // Summary calculations for table metrics
  const totalLostValue = lostSales.reduce((acc, curr) => acc + (Number(curr.quoteValue) || 0), 0);
  const winBackCount = lostSales.filter((s) => s.status === 'win_back').length;
  const itemsWithGap = lostSales.filter((s) => Number(s.priceDifference) > 0);
  const totalGap = itemsWithGap.reduce((acc, curr) => acc + Number(curr.priceDifference), 0);
  const avgGap = itemsWithGap.length > 0 ? Math.round(totalGap / itemsWithGap.length) : 0;


  // Fetch live staff members
  useEffect(() => {
    const fetchStaff = async () => {
      try {
        const res = await api.getUsers();
        if (res && res.success && Array.isArray(res.data)) {
          const emps = res.data.filter((u) => u.role !== 'owner' && u.active !== false);
          setStaffList(emps.map((u) => u.name));
        }
      } catch (e) {
        console.warn('Error loading staff for LostSalesView:', e);
      }
    };
    fetchStaff();
  }, []);

  // Fetch lost sales list & analytics
  const fetchData = async () => {
    setLoading(true);
    setError(null);
    try {
      const params = {
        month: selectedMonth,
      };
      if (search.trim()) params.search = search.trim();
      if (productFilter !== 'all') params.product = productFilter;
      if (staffFilter !== 'all') params.salesperson = staffFilter;

      const [listRes, analyticsRes] = await Promise.all([
        api.getLostSalesList(params),
        api.getLostSalesAnalytics({ month: selectedMonth, salesperson: staffFilter }),
      ]);

      if (listRes.success) setLostSales(listRes.data || []);
      if (analyticsRes.success) setAnalytics(analyticsRes.data || null);
    } catch (err) {
      console.error('Error fetching lost sales:', err);
      setError(err.message || 'Failed to load lost sales intelligence');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [selectedMonth, productFilter, staffFilter]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    fetchData();
  };

  const handleDelete = (id, name) => {
    setPendingDeleteSale({ id, name: name || 'this customer' });
  };

  const confirmDeleteSale = async () => {
    if (!pendingDeleteSale) return;
    setDeletingSale(true);
    try {
      await api.deleteLostSale(pendingDeleteSale.id);
      toast.info(`Removed lost sale record for ${pendingDeleteSale.name}`, 'Deleted');
      setPendingDeleteSale(null);
      fetchData();
    } catch (e) {
      toast.error(e.message || 'Failed to delete record', 'Delete Failed');
    } finally {
      setDeletingSale(false);
    }
  };

  const handleReopenSubmit = async () => {
    if (!reopeningRecord) return;
    const targetName = reopeningRecord.customerName || 'Customer';
    try {
      await api.reopenLostSale(reopeningRecord._id, winBackNotes);
      toast.success(
        `Deal for ${targetName} has been reopened & moved to Follow-up Sheet!`,
        'Win-Back Reopened'
      );
      setReopeningRecord(null);
      setWinBackNotes('');
      await fetchData();
      if (fetchCustomers) await fetchCustomers();
      if (onNavigateTab) {
        onNavigateTab('followups');
      }
    } catch (e) {
      toast.error(e.message || 'Failed to reopen deal', 'Reopen Error');
    }
  };

  const handleExportCSV = () => {
    if (lostSales.length === 0) {
      toast.warning('No lost sales records to export', 'Export');
      return;
    }

    const headers = [
      'Date',
      'Customer ID',
      'Customer Name',
      'Phone',
      'Quote Value (INR)',
      'Product Categories',
      'Salesperson',
      'Lost Reason',
      'Winning Competitor',
      'Price Difference (INR)',
      'Price Gap %',
      'Status',
      'Notes',
    ];

    const rows = lostSales.map((s) => [
      s.dateString,
      `"${s.customerId || ''}"`,
      `"${s.customerName}"`,
      `"${s.phone || ''}"`,
      s.quoteValue || 0,
      `"${(s.products || []).join(', ')}"`,
      `"${s.salesperson}"`,
      `"${s.lostReason}"`,
      `"${s.competitor}"`,
      s.priceDifference || 0,
      `${s.priceDiffPercentage || 0}%`,
      s.status,
      `"${(s.notes || '').replace(/"/g, '""')}"`,
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `Lost_Sales_${selectedMonth}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const topReason = analytics?.reasonsBreakdown?.[0];
  const topCompetitor = analytics?.competitorLeaderboard?.[0];
  const productBreakdown = analytics?.productBreakdown || [];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', animation: 'tabFadeInUp 0.3s ease' }}>
      {/* 1. Minimalist Executive Metric Scorecards */}
      <div
        className="stat-row"
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
          gap: '12px',
        }}
      >
        {/* Card 1: Total Lost Value */}
        <div
          className="metric-card-item"
          style={{
            background: '#FFFFFF',
            borderRadius: '14px',
            border: '1px solid #E2E8F0',
            padding: '14px 18px',
            boxShadow: '0 1px 3px rgba(15, 23, 42, 0.03)',
            display: 'flex',
            alignItems: 'center',
            gap: '14px',
          }}
        >
          <div className="metric-icon-box" style={{ width: '42px', height: '42px', borderRadius: '10px', background: '#F8FAFC', color: '#0F172A', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <IndianRupee size={20} />
          </div>
          <div>
            <div className="metric-value" style={{ fontSize: '20px', fontWeight: '900', color: '#0F172A', lineHeight: 1.1 }}>
              ₹{(analytics?.totalLostValue || 0).toLocaleString('en-IN')}
            </div>
            <div className="metric-label" style={{ fontSize: '11.5px', color: '#64748B', fontWeight: '700', marginTop: '2px' }}>
              Lost Revenue ({selectedMonth})
            </div>
            <div style={{ fontSize: '11px', color: '#94A3B8', marginTop: '2px' }}>
              <strong>{analytics?.totalLostDeals || 0}</strong> deals logged
            </div>
          </div>
        </div>

        {/* Card 2: Top Winning Showroom */}
        <div
          className="metric-card-item"
          style={{
            background: '#FFFFFF',
            borderRadius: '14px',
            border: '1px solid #E2E8F0',
            padding: '14px 18px',
            boxShadow: '0 1px 3px rgba(15, 23, 42, 0.03)',
            display: 'flex',
            alignItems: 'center',
            gap: '14px',
          }}
        >
          <div className="metric-icon-box" style={{ width: '42px', height: '42px', borderRadius: '10px', background: '#F8FAFC', color: '#0F172A', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Building2 size={20} />
          </div>
          <div style={{ minWidth: 0 }}>
            <div className="metric-value" style={{ fontSize: '15.5px', fontWeight: '900', color: '#0F172A', lineHeight: 1.2, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {topCompetitor ? topCompetitor.competitor : 'None'}
            </div>
            <div className="metric-label" style={{ fontSize: '11.5px', color: '#64748B', fontWeight: '700', marginTop: '2px' }}>
              Top Competitor Loss
            </div>
            <div style={{ fontSize: '11px', color: '#94A3B8', marginTop: '2px' }}>
              {topCompetitor ? `Captured ${topCompetitor.count} deals` : 'No losses logged'}
            </div>
          </div>
        </div>

        {/* Card 3: Primary Cause */}
        <div
          className="metric-card-item"
          style={{
            background: '#FFFFFF',
            borderRadius: '14px',
            border: '1px solid #E2E8F0',
            padding: '14px 18px',
            boxShadow: '0 1px 3px rgba(15, 23, 42, 0.03)',
            display: 'flex',
            alignItems: 'center',
            gap: '14px',
          }}
        >
          <div className="metric-icon-box" style={{ width: '42px', height: '42px', borderRadius: '10px', background: '#F8FAFC', color: '#0F172A', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <AlertTriangle size={20} />
          </div>
          <div style={{ minWidth: 0 }}>
            <div className="metric-value" style={{ fontSize: '15.5px', fontWeight: '900', color: '#0F172A', lineHeight: 1.2, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {topReason ? topReason.reason : 'No Data'}
            </div>
            <div className="metric-label" style={{ fontSize: '11.5px', color: '#64748B', fontWeight: '700', marginTop: '2px' }}>
              Primary Root Cause
            </div>
            <div style={{ fontSize: '11px', color: '#94A3B8', marginTop: '2px' }}>
              {topReason ? `${topReason.percentage}% of lost deals` : 'Record reasons to track'}
            </div>
          </div>
        </div>

        {/* Card 4: Avg Price Gap */}
        <div
          className="metric-card-item"
          style={{
            background: '#FFFFFF',
            borderRadius: '14px',
            border: '1px solid #E2E8F0',
            padding: '14px 18px',
            boxShadow: '0 1px 3px rgba(15, 23, 42, 0.03)',
            display: 'flex',
            alignItems: 'center',
            gap: '14px',
          }}
        >
          <div className="metric-icon-box" style={{ width: '42px', height: '42px', borderRadius: '10px', background: '#F8FAFC', color: '#0F172A', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <TrendingDown size={20} />
          </div>
          <div>
            <div className="metric-value" style={{ fontSize: '20px', fontWeight: '900', color: '#0F172A', lineHeight: 1.1 }}>
              ₹{(analytics?.averagePriceDifference || 0).toLocaleString('en-IN')}
            </div>
            <div className="metric-label" style={{ fontSize: '11.5px', color: '#64748B', fontWeight: '700', marginTop: '2px' }}>
              Avg Pricing Gap
            </div>
            <div style={{ fontSize: '11px', color: '#94A3B8', marginTop: '2px' }}>
              Competitor discount margin
            </div>
          </div>
        </div>
      </div>

      {/* 2. Clean Filter & Action Toolbar */}
      <div
        className="control-bar-container"
        style={{
          background: '#FFFFFF',
          borderRadius: '14px',
          border: '1px solid #E2E8F0',
          boxShadow: '0 2px 8px rgba(15, 23, 42, 0.03)',
          padding: '12px 16px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '10px',
        }}
      >
        {/* Left: Search & Category Filter Pills */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', flex: '1 1 320px', minWidth: 0 }}>
          <form onSubmit={handleSearchSubmit} style={{ position: 'relative', flex: '1 1 200px', minWidth: '160px', maxWidth: '280px' }}>
            <Search size={15} style={{ position: 'absolute', left: '11px', top: '10px', color: '#64748B' }} />
            <input
              type="text"
              placeholder="Search customer, rival, reason..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              style={{
                width: '100%',
                paddingLeft: '34px',
                paddingRight: search ? '28px' : '12px',
                paddingTop: '8px',
                paddingBottom: '8px',
                backgroundColor: '#F8FAFC',
                border: '1px solid #CBD5E1',
                borderRadius: '10px',
                fontSize: '12.5px',
                fontWeight: '600',
                color: '#0F172A',
                outline: 'none',
                boxSizing: 'border-box',
              }}
            />
            {search && (
              <button
                type="button"
                onClick={() => { setSearch(''); fetchData(); }}
                style={{
                  position: 'absolute',
                  right: '8px',
                  top: '8px',
                  background: 'none',
                  border: 'none',
                  color: '#94A3B8',
                  cursor: 'pointer',
                  fontSize: '12px',
                  fontWeight: '700',
                }}
              >
                ✕
              </button>
            )}
          </form>

          {/* Clean Product Category Tabs */}
          <div
            style={{
              display: 'flex',
              gap: '2px',
              backgroundColor: '#F1F5F9',
              padding: '3px',
              borderRadius: '10px',
              border: '1px solid #E2E8F0',
              flexWrap: 'wrap',
            }}
          >
            {[
              { id: 'all', label: 'All' },
              { id: 'Tile', label: 'Tiles' },
              { id: 'Sanitary', label: 'Sanitary' },
              { id: 'CP', label: 'CP Fittings' },
              { id: 'Adhesive', label: 'Adhesives' },
            ].map((p) => {
              const isSelected = productFilter === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setProductFilter(p.id)}
                  style={{
                    padding: '5px 10px',
                    borderRadius: '7px',
                    border: 'none',
                    backgroundColor: isSelected ? '#FFFFFF' : 'transparent',
                    color: isSelected ? '#0F172A' : '#64748B',
                    fontWeight: isSelected ? '700' : '600',
                    fontSize: '12px',
                    cursor: 'pointer',
                    boxShadow: isSelected ? '0 1px 3px rgba(0,0,0,0.08)' : 'none',
                  }}
                >
                  {p.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Right: Filters & Primary Action */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <select
            value={staffFilter}
            onChange={(e) => setStaffFilter(e.target.value)}
            style={{
              padding: '7px 28px 7px 11px',
              borderRadius: '9px',
              border: '1px solid #CBD5E1',
              fontSize: '12px',
              fontWeight: '700',
              color: '#0F172A',
              backgroundColor: '#FFFFFF',
              backgroundImage: `url("data:image/svg+xml;utf8,<svg fill='%23475569' height='16' viewBox='0 0 24 24' width='16' xmlns='http://www.w3.org/2000/svg'><path d='M7 10l5 5 5-5z'/></svg>")`,
              backgroundRepeat: 'no-repeat',
              backgroundPosition: 'right 8px center',
              appearance: 'none',
              WebkitAppearance: 'none',
              outline: 'none',
              cursor: 'pointer',
            }}
          >
            <option value="all">All Executives</option>
            {staffList.map((name, nameIdx) => (
              <option key={`${name}-${nameIdx}`} value={name}>
                {name}
              </option>
            ))}
          </select>

          <input
            type="month"
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            style={{
              padding: '6px 10px',
              borderRadius: '9px',
              border: '1px solid #CBD5E1',
              backgroundColor: '#FFFFFF',
              fontSize: '12px',
              color: '#0F172A',
              fontWeight: '700',
              outline: 'none',
              cursor: 'pointer',
            }}
          />

          <button
            type="button"
            onClick={fetchData}
            title="Refresh"
            style={{
              padding: '7px 11px',
              borderRadius: '9px',
              border: '1px solid #CBD5E1',
              backgroundColor: '#FFFFFF',
              color: '#334155',
              fontSize: '12px',
              fontWeight: '700',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '5px',
            }}
          >
            <RefreshCw size={13} className={loading ? 'spin' : ''} />
            <span>Refresh</span>
          </button>

          <button
            type="button"
            onClick={handleExportCSV}
            title="Export CSV"
            style={{
              padding: '7px 12px',
              borderRadius: '9px',
              border: '1px solid #CBD5E1',
              backgroundColor: '#FFFFFF',
              color: '#0F766E',
              fontSize: '12px',
              fontWeight: '700',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '5px',
            }}
          >
            <Download size={13} />
            <span>CSV</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setEditingRecord(null);
              setShowModal(true);
            }}
            style={{
              padding: '8px 14px',
              borderRadius: '9px',
              border: 'none',
              background: '#0F172A',
              color: '#FFFFFF',
              fontSize: '12.5px',
              fontWeight: '700',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
            }}
          >
            <Plus size={15} />
            <span>Log Lost Sale</span>
          </button>
        </div>
      </div>

      {/* 3. Lost Quotations Table Card (with Integrated Breakdown Toggle) */}
      <div
        style={{
          background: '#FFFFFF',
          borderRadius: '16px',
          border: '1px solid #E2E8F0',
          boxShadow: '0 2px 10px rgba(15, 23, 42, 0.03)',
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            padding: '14px 20px',
            borderBottom: '1px solid #E2E8F0',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '10px',
            background: '#F8FAFC',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <FileX size={17} color="#DC2626" />
            <span style={{ fontWeight: '800', fontSize: '14.5px', color: '#0F172A' }}>
              Lost Quotations Ledger
            </span>
            <span
              style={{
                fontSize: '11px',
                background: '#FFFFFF',
                border: '1px solid #E2E8F0',
                color: '#475569',
                padding: '2px 8px',
                borderRadius: '10px',
                fontWeight: '700',
              }}
            >
              {lostSales.length} {lostSales.length === 1 ? 'deal' : 'deals'}
            </span>
          </div>

          {analytics && analytics.totalLostDeals > 0 && (
            <button
              type="button"
              onClick={() => setShowAnalytics(!showAnalytics)}
              style={{
                padding: '6px 12px',
                borderRadius: '8px',
                border: '1px solid #CBD5E1',
                background: showAnalytics ? '#EFF6FF' : '#FFFFFF',
                color: showAnalytics ? '#1D4ED8' : '#334155',
                fontSize: '12px',
                fontWeight: '700',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
              }}
            >
              <BarChart3 size={14} />
              <span>{showAnalytics ? 'Hide Breakdown' : 'Analysis Breakdown'}</span>
              {showAnalytics ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
            </button>
          )}
        </div>

        {/* Collapsible Root Cause & Competitor Breakdown Inside Card */}
        {showAnalytics && analytics && analytics.totalLostDeals > 0 && (
          <div
            style={{
              padding: '16px 20px',
              borderBottom: '1px solid #E2E8F0',
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 260px), 1fr))',
              gap: '14px',
              background: '#FAFAFA',
            }}
          >
            {/* Breakdown 1: Root Causes */}
            <div style={{ background: '#FFFFFF', padding: '14px', borderRadius: '12px', border: '1px solid #E2E8F0' }}>
              <div style={{ fontSize: '11px', fontWeight: '800', color: '#64748B', textTransform: 'uppercase', marginBottom: '10px' }}>
                Root Causes
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {(analytics.reasonsBreakdown || []).slice(0, 4).map((r) => (
                  <div key={r.reason}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', marginBottom: '3px' }}>
                      <span style={{ fontWeight: '700', color: '#0F172A' }}>{r.reason}</span>
                      <span style={{ color: '#64748B' }}>{r.percentage}% ({r.count})</span>
                    </div>
                    <div style={{ width: '100%', height: '5px', background: '#F1F5F9', borderRadius: '3px', overflow: 'hidden' }}>
                      <div style={{ width: `${r.percentage}%`, height: '100%', background: '#DC2626', borderRadius: '3px' }} />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Breakdown 2: Top Competitors */}
            <div style={{ background: '#FFFFFF', padding: '14px', borderRadius: '12px', border: '1px solid #E2E8F0' }}>
              <div style={{ fontSize: '11px', fontWeight: '800', color: '#64748B', textTransform: 'uppercase', marginBottom: '10px' }}>
                Competing Showrooms
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                {(analytics.competitorLeaderboard || []).slice(0, 4).map((c, i) => (
                  <div key={c.competitor} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '12px', padding: '5px 8px', background: '#F8FAFC', borderRadius: '7px' }}>
                    <span style={{ fontWeight: '700', color: '#0F172A' }}>{i + 1}. {c.competitor}</span>
                    <span style={{ fontWeight: '800', color: '#DC2626' }}>₹{c.totalValue.toLocaleString('en-IN')}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Breakdown 3: Product Leakage */}
            <div style={{ background: '#FFFFFF', padding: '14px', borderRadius: '12px', border: '1px solid #E2E8F0' }}>
              <div style={{ fontSize: '11px', fontWeight: '800', color: '#64748B', textTransform: 'uppercase', marginBottom: '10px' }}>
                Category Revenue Loss
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                {['Tile', 'Sanitary', 'CP', 'Adhesive'].map((pName) => {
                  const pData = productBreakdown.find((p) => p.product === pName) || { count: 0, value: 0 };
                  return (
                    <div key={pName} style={{ padding: '7px 10px', background: '#F8FAFC', borderRadius: '8px', border: '1px solid #F1F5F9' }}>
                      <div style={{ fontSize: '11px', color: '#64748B', fontWeight: '700' }}>{pName}</div>
                      <div style={{ fontSize: '13.5px', fontWeight: '800', color: '#0F172A', marginTop: '1px' }}>₹{pData.value.toLocaleString('en-IN')}</div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {error && lostSales.length === 0 ? (
          <div style={{ padding: '24px' }}>
            <ConnectionErrorState
              title="Unable to Load Lost Sales Intelligence"
              message={error}
              onRetry={fetchData}
              isRetrying={loading}
            />
          </div>
        ) : lostSales.length === 0 ? (
          <div style={{ padding: '52px 24px', textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '10px' }}>
            <div style={{ width: '48px', height: '48px', borderRadius: '14px', background: '#F1F5F9', color: '#475569', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <FileX size={24} />
            </div>
            <div style={{ fontWeight: '800', fontSize: '15px', color: '#0F172A' }}>No lost sales logged for {selectedMonth}</div>
            <p style={{ fontSize: '12.5px', color: '#64748B', maxWidth: '380px', margin: 0, lineHeight: 1.5 }}>
              Record dropped quotes to track rival pricing and reopen win-back opportunities.
            </p>
            <button
              type="button"
              onClick={() => setShowModal(true)}
              style={{
                marginTop: '6px',
                padding: '8px 18px',
                borderRadius: '8px',
                border: 'none',
                background: '#0F172A',
                color: '#FFFFFF',
                fontSize: '12.5px',
                fontWeight: '700',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
              }}
            >
              <Plus size={14} />
              <span>Record Lost Sale</span>
            </button>
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px', textAlign: 'left' }}>
              <thead>
                <tr style={{ background: '#F8FAFC', borderBottom: '1.5px solid #E2E8F0', color: '#475569' }}>
                  <th style={{ padding: '11px 16px', fontSize: '11px', fontWeight: '800', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Date</th>
                  <th style={{ padding: '11px 16px', fontSize: '11px', fontWeight: '800', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Customer</th>
                  <th style={{ padding: '11px 16px', fontSize: '11px', fontWeight: '800', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Lost To & Reason</th>
                  <th style={{ padding: '11px 16px', fontSize: '11px', fontWeight: '800', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Quote Value</th>
                  <th style={{ padding: '11px 16px', fontSize: '11px', fontWeight: '800', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Status</th>
                  <th style={{ padding: '11px 16px', fontSize: '11px', fontWeight: '800', textTransform: 'uppercase', letterSpacing: '0.04em', textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {lostSales.map((s, idx) => {
                  const isWinBack = s.status === 'win_back';
                  const initial = (s.customerName || 'C').charAt(0).toUpperCase();
                  const custType = s.customerType || s.customerRef?.customerType || 'Direct Client';
                  const subMeta = [
                    s.customerId ? `#${s.customerId}` : null,
                    custType,
                    s.salesperson ? `Rep: ${s.salesperson}` : null,
                  ]
                    .filter(Boolean)
                    .join(' · ');

                  return (
                    <tr
                      key={s._id}
                      onClick={() => setDetailRecord(s)}
                      title="Click to view full deal details"
                      style={{
                        borderBottom: idx < lostSales.length - 1 ? '1px solid #F1F5F9' : 'none',
                        cursor: 'pointer',
                      }}
                    >
                      {/* Date */}
                      <td style={{ padding: '12px 16px', color: '#64748B', fontSize: '12.5px', whiteSpace: 'nowrap' }}>
                        <span style={{ fontWeight: '600' }}>{formatDateLabel(s.dateString)}</span>
                      </td>

                      {/* Customer */}
                      <td style={{ padding: '12px 16px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                          <div
                            style={{
                              width: '30px',
                              height: '30px',
                              borderRadius: '8px',
                              background: '#F1F5F9',
                              color: '#334155',
                              border: '1px solid #E2E8F0',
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
                          <div>
                            <div style={{ fontWeight: '700', color: '#0F172A', fontSize: '13.5px' }}>
                              {s.customerName}
                            </div>
                            <div style={{ fontSize: '11.5px', color: '#64748B', marginTop: '1px' }}>
                              {subMeta}
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* Lost To & Reason */}
                      <td style={{ padding: '12px 16px' }}>
                        <div style={{ fontWeight: '700', color: '#0F172A', fontSize: '13px' }}>
                          {s.competitor || 'Local Dealer'}
                        </div>
                        <div style={{ fontSize: '11.5px', color: '#64748B', marginTop: '1px' }}>
                          {s.lostReason || 'Pricing'}
                        </div>
                      </td>

                      {/* Quote Value */}
                      <td style={{ padding: '12px 16px', whiteSpace: 'nowrap' }}>
                        <div style={{ fontWeight: '800', color: '#0F172A', fontSize: '13.5px', fontVariantNumeric: 'tabular-nums' }}>
                          ₹{(s.quoteValue || 0).toLocaleString('en-IN')}
                        </div>
                      </td>

                      {/* Status */}
                      <td style={{ padding: '12px 16px', whiteSpace: 'nowrap' }}>
                        {isWinBack ? (
                          <span
                            style={{
                              fontSize: '11px',
                              fontWeight: '700',
                              color: '#047857',
                              background: '#ECFDF5',
                              border: '1px solid #A7F3D0',
                              padding: '2px 8px',
                              borderRadius: '10px',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                            }}
                          >
                            Win-Back
                          </span>
                        ) : (
                          <span
                            style={{
                              fontSize: '11px',
                              fontWeight: '700',
                              color: '#475569',
                              background: '#F8FAFC',
                              border: '1px solid #E2E8F0',
                              padding: '2px 8px',
                              borderRadius: '10px',
                            }}
                          >
                            Lost
                          </span>
                        )}
                      </td>

                      {/* Actions */}
                      <td style={{ padding: '12px 16px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setDetailRecord(s);
                            }}
                            title="View Details"
                            style={{
                              width: '28px',
                              height: '28px',
                              borderRadius: '6px',
                              border: '1px solid #E2E8F0',
                              background: '#FFFFFF',
                              color: '#0F172A',
                              cursor: 'pointer',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                            }}
                          >
                            <Eye size={13} />
                          </button>
                          {!isWinBack && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setReopeningRecord(s);
                              }}
                              title="Reopen as Win-Back opportunity"
                              style={{
                                padding: '4px 9px',
                                borderRadius: '6px',
                                border: '1px solid #A7F3D0',
                                background: '#ECFDF5',
                                color: '#047857',
                                fontSize: '11px',
                                fontWeight: '700',
                                cursor: 'pointer',
                              }}
                            >
                              Win-Back
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setEditingRecord(s);
                              setShowModal(true);
                            }}
                            title="Edit Record"
                            style={{
                              width: '28px',
                              height: '28px',
                              borderRadius: '6px',
                              border: '1px solid #E2E8F0',
                              background: '#FFFFFF',
                              color: '#64748B',
                              cursor: 'pointer',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              transition: 'all 0.15s ease',
                            }}
                            onMouseEnter={(e) => {
                              e.currentTarget.style.background = '#F1F5F9';
                              e.currentTarget.style.color = '#0F172A';
                            }}
                            onMouseLeave={(e) => {
                              e.currentTarget.style.background = '#FFFFFF';
                              e.currentTarget.style.color = '#64748B';
                            }}
                          >
                            <Edit2 size={13} />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDelete(s._id, s.customerName);
                            }}
                            title="Delete Record"
                            style={{
                              width: '28px',
                              height: '28px',
                              borderRadius: '6px',
                              border: '1px solid #FEE2E2',
                              background: '#FFFFFF',
                              color: '#DC2626',
                              cursor: 'pointer',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              transition: 'all 0.15s ease',
                            }}
                            onMouseEnter={(e) => {
                              e.currentTarget.style.background = '#FEF2F2';
                              e.currentTarget.style.borderColor = '#FCA5A5';
                            }}
                            onMouseLeave={(e) => {
                              e.currentTarget.style.background = '#FFFFFF';
                              e.currentTarget.style.borderColor = '#FEE2E2';
                            }}
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            {/* Table Summary Footer Bar */}
            <div
              style={{
                padding: '12px 20px',
                background: '#F8FAFC',
                borderTop: '1.5px solid #E2E8F0',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: '12px',
                fontSize: '12px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '16px', color: '#64748B' }}>
                <span>
                  Showing <strong style={{ color: '#0F172A' }}>{lostSales.length}</strong> quotations
                </span>
                <span>•</span>
                <span>
                  Win-Backs: <strong style={{ color: '#047857' }}>{winBackCount}</strong>
                </span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span style={{ color: '#64748B', fontWeight: '600' }}>Total Lost Pipeline:</span>
                <span style={{ fontSize: '13px', fontWeight: '800', color: '#0F172A', fontVariantNumeric: 'tabular-nums' }}>
                  ₹{totalLostValue.toLocaleString('en-IN')}
                </span>
              </div>
            </div>
          </div>
        )}
      </div>


      {/* Lost Sale Detail Intelligence Modal */}
      {detailRecord && (
        <LostSaleDetailModal
          record={detailRecord}
          onClose={() => setDetailRecord(null)}
          onEdit={(rec) => {
            setDetailRecord(null);
            setEditingRecord(rec);
            setShowModal(true);
          }}
          onReopen={(rec) => {
            setDetailRecord(null);
            setReopeningRecord(rec);
          }}
        />
      )}

      {/* Record / Edit Lost Sale Modal */}
      {showModal && (
        <LostSaleModal
          initialData={editingRecord}
          onClose={() => {
            setShowModal(false);
            setEditingRecord(null);
          }}
          onSaved={() => {
            fetchData();
            if (fetchCustomers) fetchCustomers();
          }}
        />
      )}

      {/* Win-Back Reopen Confirmation Dialog */}
      {reopeningRecord && (
        <div
          className="modal-backdrop"
          onClick={() => setReopeningRecord(null)}
          style={{
            position: 'fixed',
            inset: 0,
            width: '100vw',
            height: '100vh',
            backgroundColor: 'rgba(15, 23, 42, 0.75)',
            backdropFilter: 'blur(6px)',
            WebkitBackdropFilter: 'blur(6px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 99999,
            padding: '20px',
            margin: 0,
            animation: 'fadeIn 0.2s ease-out',
          }}
        >
          <div
            className="modal-card"
            style={{
              maxWidth: '520px',
              width: '100%',
              background: '#FFFFFF',
              borderRadius: '20px',
              overflow: 'hidden',
              boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.4), 0 0 0 1px rgba(255, 255, 255, 0.1)',
              border: '1px solid #E2E8F0',
              animation: 'scaleUp 0.2s ease-out',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div
              style={{
                padding: '20px 24px',
                background: 'linear-gradient(135deg, #064E3B 0%, #065F46 50%, #047857 100%)',
                color: '#FFFFFF',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div
                  style={{
                    width: '40px',
                    height: '40px',
                    borderRadius: '12px',
                    backgroundColor: 'rgba(255, 255, 255, 0.15)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: '#A7F3D0',
                    border: '1px solid rgba(255, 255, 255, 0.2)',
                  }}
                >
                  <RotateCcw size={20} />
                </div>
                <div>
                  <h3 style={{ margin: 0, fontSize: '16px', fontWeight: '800', color: '#FFFFFF', letterSpacing: '-0.01em' }}>
                    Reopen as Win-Back Opportunity
                  </h3>
                  <p style={{ margin: '2px 0 0', fontSize: '12px', color: '#A7F3D0' }}>
                    Move customer lead directly to Follow-up Sheet
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setReopeningRecord(null)}
                style={{
                  background: 'rgba(255, 255, 255, 0.1)',
                  border: 'none',
                  borderRadius: '10px',
                  padding: '7px',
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

            {/* Body */}
            <div style={{ padding: '24px', display: 'flex', flexDirection: 'column', gap: '16px', backgroundColor: '#FFFFFF' }}>
              {/* Customer summary pill card */}
              <div
                style={{
                  backgroundColor: '#F0FDF4',
                  borderRadius: '14px',
                  border: '1.5px solid #BBF7D0',
                  padding: '14px 16px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: '10px',
                }}
              >
                <div>
                  <div style={{ fontSize: '14px', fontWeight: '800', color: '#14532D' }}>
                    {reopeningRecord.customerName}
                  </div>
                  <div style={{ fontSize: '12px', color: '#166534', marginTop: '2px' }}>
                    📞 {reopeningRecord.phone || 'No phone recorded'} • 👤 {reopeningRecord.salesperson || 'Staff'}
                  </div>
                </div>

                <div
                  style={{
                    backgroundColor: '#FFFFFF',
                    padding: '6px 12px',
                    borderRadius: '10px',
                    border: '1px solid #86EFAC',
                    textAlign: 'right',
                  }}
                >
                  <div style={{ fontSize: '10px', color: '#166534', fontWeight: '700', textTransform: 'uppercase' }}>DEAL VALUE</div>
                  <div style={{ fontSize: '14px', fontWeight: '900', color: '#047857' }}>
                    ₹{Number(reopeningRecord.quoteValue || 0).toLocaleString('en-IN')}
                  </div>
                </div>
              </div>

              <p style={{ fontSize: '12.5px', color: '#475569', lineHeight: 1.5, margin: 0 }}>
                This action sets the customer pipeline status to <strong>Negotiation & Follow-up</strong> and places them immediately into today's follow-up reminders.
              </p>

              {/* Notes input */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <label style={{ fontSize: '11px', fontWeight: '800', color: '#334155', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  Win-Back Strategy / Special Offer Remarks:
                </label>
                <textarea
                  rows={3}
                  placeholder="e.g. Matched competitor price with 5% discount, arranged free site delivery..."
                  value={winBackNotes}
                  onChange={(e) => setWinBackNotes(e.target.value)}
                  style={{
                    width: '100%',
                    borderRadius: '10px',
                    padding: '10px 12px',
                    border: '1.5px solid #CBD5E1',
                    fontSize: '13px',
                    color: '#0F172A',
                    backgroundColor: '#F8FAFC',
                    outline: 'none',
                    lineHeight: '1.4',
                    fontFamily: 'inherit',
                    boxSizing: 'border-box',
                  }}
                />
              </div>
            </div>

            {/* Footer */}
            <div
              style={{
                padding: '16px 24px',
                background: '#F8FAFC',
                borderTop: '1px solid #E2E8F0',
                display: 'flex',
                justifyContent: 'flex-end',
                alignItems: 'center',
                gap: '10px',
              }}
            >
              <button
                type="button"
                onClick={() => setReopeningRecord(null)}
                style={{
                  padding: '9px 18px',
                  borderRadius: '10px',
                  border: '1px solid #CBD5E1',
                  backgroundColor: '#FFFFFF',
                  color: '#475569',
                  fontSize: '13px',
                  fontWeight: '700',
                  cursor: 'pointer',
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleReopenSubmit}
                style={{
                  padding: '9px 20px',
                  borderRadius: '10px',
                  border: 'none',
                  background: 'linear-gradient(135deg, #059669 0%, #047857 100%)',
                  color: '#FFFFFF',
                  fontSize: '13px',
                  fontWeight: '800',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  boxShadow: '0 4px 12px rgba(5, 150, 105, 0.3)',
                }}
              >
                <RotateCcw size={15} />
                <span>Reopen & Move to Follow-ups</span>
              </button>
            </div>
          </div>
        </div>
      )}
      <ConfirmDialog
        isOpen={Boolean(pendingDeleteSale)}
        title="Delete Lost Sale Record"
        message={`Are you sure you want to delete the lost sale record for "${pendingDeleteSale?.name || ''}"? This cannot be undone.`}
        confirmLabel="Delete Record"
        tone="danger"
        loading={deletingSale}
        onCancel={() => !deletingSale && setPendingDeleteSale(null)}
        onConfirm={confirmDeleteSale}
      />
    </div>
  );
};

