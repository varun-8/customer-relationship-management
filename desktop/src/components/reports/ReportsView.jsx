import { useScopedData } from '../../hooks/useScopedData';
import { localDay } from '../../utils/calendar';
import React, { useState, useEffect, useMemo } from 'react';
import {
  FileText,
  Download,
  Eye,
  Printer,
  FileSpreadsheet,
  Filter,
  RefreshCw,
  Search,
  Calendar,
  UserCheck,
  TrendingUp,
  Users,
  Clock,
  FileX,
  Award,
  Sparkles,
  Layers,
  Compass,
  Tag,
  SlidersHorizontal,
  X,
  Handshake,
} from 'lucide-react';
import { api } from '../../services/api';
import { useBranding } from '../../context/BrandingContext';
import { useToast } from '../../context/ToastContext';
import { useToneDown } from '../../context/ToneDownContext';
import { useLiveEvents } from '../../hooks/useLiveEvents';
import { AiLostSalesReportModal } from '../lost-sales/AiLostSalesReportModal';


// Comprehensive Helper Functions to Extract Customer Fields across all MongoDB Schema & Mongoose Map variants
const extractDataObj = (item) => {
  if (!item) return {};
  if (item.data instanceof Map) {
    return Object.fromEntries(item.data);
  }
  if (item.data && typeof item.data === 'object') {
    return item.data;
  }
  return item;
};

const extractCustomerName = (item) => {
  if (!item) return 'Unnamed Customer';
  const d = extractDataObj(item);
  const val =
    d.name ||
    d.customerName ||
    d.nameOfCustomer ||
    d.fullName ||
    d.clientName ||
    item.customerName ||
    item.name;
  return val && val !== 'null' && val !== 'undefined' ? String(val) : 'Unnamed Customer';
};

const extractSalesperson = (item) => {
  if (!item) return 'Unassigned';
  const d = extractDataObj(item);
  const val =
    d.salesperson ||
    d.assignedTo ||
    d.salesExecutive ||
    d.executive ||
    (typeof item.assignedTo === 'object' ? item.assignedTo?.name : item.assignedTo) ||
    item.salesperson ||
    item.salesExecutive ||
    (typeof item.createdBy === 'object' ? item.createdBy?.name : item.createdBy);
  return val && val !== 'null' && val !== 'undefined' ? String(val) : 'Unassigned';
};

const extractCustomerType = (item) => {
  if (!item) return '-';
  const d = extractDataObj(item);
  const val =
    d.customerType ||
    item.customerType ||
    (item.customerRef && typeof item.customerRef === 'object'
      ? item.customerRef.customerType || item.customerRef.data?.customerType
      : null);
  return val && val !== 'null' && val !== 'undefined' ? String(val) : 'Direct Client';
};

const extractLeadSource = (item) => {
  if (!item) return '-';
  const d = extractDataObj(item);
  const val = d.leadSource || item.leadSource;
  return val && val !== 'null' && val !== 'undefined' ? String(val) : '-';
};

const extractPhone = (item) => {
  if (!item) return '-';
  const d = extractDataObj(item);
  const val = d.phone || d.phoneNumber || d.mobile || item.customerPhone || item.phone;
  return val && val !== 'null' && val !== 'undefined' ? String(val) : '-';
};

const extractQuoteValue = (item) => {
  if (!item) return 0;
  const d = extractDataObj(item);
  if ((d.status || item.status) === 'Order Confirmed') return Number(d.orderValue || item.orderValue || 0);
  return Number(d.orderValue || d.quoteValue || d.quotationValue || item.orderValue || item.quoteValue || item.lostAmount || 0);
};

const extractCity = (item) => {
  if (!item) return '-';
  const d = extractDataObj(item);
  const val = d.city || d.projectCity || d.location || d.address || item.city;
  return val && val !== 'null' && val !== 'undefined' ? String(val) : '-';
};

const extractRequirement = (item) => {
  if (!item) return '-';
  const d = extractDataObj(item);
  const val =
    d.requirement ||
    d.requirementType ||
    d.requirements ||
    d.productRequirement ||
    item.requirement ||
    item.requirements ||
    item.products ||
    (item.customerRef && typeof item.customerRef === 'object'
      ? item.customerRef.requirement || item.customerRef.requirements || item.customerRef.data?.requirement
      : null);
  if (Array.isArray(val)) {
    const filtered = val.filter(Boolean);
    return filtered.length > 0 ? filtered.join(', ') : 'Tile';
  }
  return val && val !== 'null' && val !== 'undefined' ? String(val) : 'Tile';
};

const extractStatus = (item) => {
  if (!item) return 'New Lead';
  const d = extractDataObj(item);
  const val = d.status || item.status || 'New Lead';
  return String(val);
};

const REPORT_TYPES = [
  {
    id: 'executive',
    label: 'Executive Revenue Report',
    shortLabel: 'Executive Revenue',
    hint: 'Confirmed bills & order value',
    icon: TrendingUp,
    color: '#2563EB',
    desc: 'Confirmed showroom revenue, closed order volume, and average deal size',
  },
  {
    id: 'customers',
    label: 'Customer Leads & Pipeline',
    shortLabel: 'Leads & Pipeline',
    hint: 'Stages, types & sources',
    icon: Users,
    color: '#059669',
    desc: 'Customer pipeline breakdown by inquiry stage, category, and lead source',
  },
  {
    id: 'followups',
    label: 'Follow-up Activity & Schedule',
    shortLabel: 'Follow-up Logs',
    hint: 'Pending & overdue calls',
    icon: Clock,
    color: '#D97706',
    desc: 'Pending callbacks, scheduled appointments, and overdue follow-up tasks',
  },
  {
    id: 'lost',
    label: 'Lost Sales & Competitor Intel',
    shortLabel: 'Lost Sales Intel',
    hint: 'Drop reasons & rivals',
    icon: FileX,
    color: '#E11D48',
    desc: 'Dropped quotations, lost deal reasons, and competitor comparison',
  },
  {
    id: 'staff',
    label: 'Staff Performance Matrix',
    shortLabel: 'Staff Matrix',
    hint: 'Leads, wins & conv %',
    icon: Award,
    color: '#0EA5E9',
    desc: 'Sales executive conversion rates, deal volume, and team leaderboard',
  },
  {
    id: 'quotations',
    label: 'Quotations Pipeline & Conversion',
    shortLabel: 'Quotations',
    hint: 'Revisions, signed & won',
    icon: FileText,
    color: '#4F46E5',
    desc: 'All quotations with status, discount %, signature status, advance paid, and conversion rate',
  },
  {
    id: 'referrers',
    label: 'Referrers & Commission Payouts',
    shortLabel: 'Referrers',
    hint: 'Earned, paid & balance',
    icon: Handshake,
    color: '#0D9488',
    desc: 'Partner referral volume, orders confirmed, commissions earned, payouts, and balance owed',
  },
];

const DATE_PRESETS = [
  { id: 'all', label: 'All Time' },
  { id: 'today', label: 'Today' },
  { id: 'this_week', label: 'This Week' },
  { id: 'this_month', label: 'This Month' },
  { id: 'last_30_days', label: 'Last 30 Days' },
  { id: 'custom', label: 'Custom Range' },
];

export const ReportsView = () => {
  const { branding } = useBranding();
  const { isToneDown } = useToneDown();
  const toast = useToast();

  const [activeReportId, setActiveReportId] = useState('executive');

  const [staffList, setStaffList] = useState([]);
  const [showAiModal, setShowAiModal] = useState(false);


  // Filters State
  const [datePreset, setDatePreset] = useState('this_month');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [selectedStaff, setSelectedStaff] = useState('all');
  const [selectedStatus, setSelectedStatus] = useState('all');
  const [selectedCustomerType, setSelectedCustomerType] = useState('all');
  const [selectedLeadSource, setSelectedLeadSource] = useState('all');
  const [selectedRequirement, setSelectedRequirement] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Raw API Data Storage


  // Load Staff dropdown on mount
  useEffect(() => {
    const fetchStaff = async () => {
      try {
        const res = await api.getUsers();
        if (res && res.data) {
          setStaffList(res.data);
        }
      } catch (e) {
        console.warn('Failed to load staff for report filters:', e);
      }
    };
    fetchStaff();
  }, []);

  // Compute actual date range bounds from preset
  const computedDateRange = useMemo(() => {
    const now = new Date();
    if (datePreset === 'today') {
      const todayStr = localDay(now);
      return { start: todayStr, end: todayStr };
    }
    if (datePreset === 'this_week') {
      const first = now.getDate() - now.getDay();
      const firstDay = new Date(now.setDate(first));
      return { start: localDay(firstDay), end: localDay() };
    }
    if (datePreset === 'this_month') {
      const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
      return { start: localDay(startOfMonth), end: localDay() };
    }
    if (datePreset === 'last_30_days') {
      const past30 = new Date(now.setDate(now.getDate() - 30));
      return { start: localDay(past30), end: localDay() };
    }
    if (datePreset === 'custom') {
      return { start: startDate, end: endDate };
    }
    return { start: '', end: '' };
  }, [datePreset, startDate, endDate]);

  // Fetch Report Data based on Active Tab
  const { data: reportData, error, updated, loading, refresh: fetchReportData } = useScopedData(activeReportId, async () => {
    const rows = (res, field) => {
      const data = field && !Array.isArray(res?.data) ? res?.data?.[field] : res?.data;
      if (!res?.success || !Array.isArray(data)) throw new Error(res?.message || 'Invalid report response');
      return data;
    };
    switch (activeReportId) {
      case 'executive':
      case 'customers':
        return rows(await api.getAllCustomers());
      case 'followups':
        return rows(await api.getFollowupsList({ tab: 'all' }), 'followups');
      case 'lost': {
        const records = [];
        for (let page = 1; ; page++) {
          const response = await api.getLostSales({ limit: 500, page });
          records.push(...rows(response, 'lostSales'));
          if (page >= (response.totalPages || 1)) {
            if (response.total != null && records.length !== response.total) throw new Error('Report changed during download. Retry.');
            return records.map(row => ({
              ...row,
              lostReason: row.lostReason === 'Pipeline Status updated to Lost in Customer Section' ? '' : row.lostReason,
              competitor: ['Unknown Dealer', 'Unknown / Local Dealer'].includes(row.competitor) ? '' : row.competitor,
            }));
          }
        }
      }
      case 'quotations':
        return rows(await api.getQuotations({ limit: 1000 }), 'quotations');
      case 'referrers':
        return rows(await api.getReferrers());
      case 'staff': {
        const [usersRes, custRes] = await Promise.all([api.getUsers(), api.getAllCustomers()]);
        const users = rows(usersRes);
        const customers = rows(custRes, 'customers');

        // Aggregate staff metrics
        const staffMetrics = users.map((u) => {
          const userCusts = customers.filter((c) => {
            const sp = extractSalesperson(c);
            return (
              c.assignedTo?._id === u._id ||
              c.assignedTo === u.name ||
              sp.toLowerCase() === String(u.name).toLowerCase()
            );
          });
          const wonCusts = userCusts.filter((c) => {
            const st = extractStatus(c).toLowerCase();
            return ['won', 'closed won', 'order confirmed', 'confirmed'].includes(st);
          });
          const wonRevenue = wonCusts.reduce(
            (acc, curr) => acc + extractQuoteValue(curr),
            0
          );
          const totalQuotes = userCusts.reduce(
            (acc, curr) => acc + extractQuoteValue(curr),
            0
          );

          return {
            _id: u._id,
            name: u.name,
            role: u.role === 'owner' ? 'Showroom Owner' : 'Sales Executive',
            email: u.email,
            totalLeads: userCusts.length,
            wonDeals: wonCusts.length,
            conversionRate: userCusts.length > 0 ? ((wonCusts.length / userCusts.length) * 100).toFixed(1) + '%' : '0%',
            wonRevenue: wonRevenue,
            totalQuoteValue: totalQuotes,
          };
        });
        return staffMetrics;
      }
      default: throw new Error('Unknown report');
    }
  });
  useLiveEvents(['customers', 'quotations', 'referrers', 'followups', 'lost-sales'], fetchReportData);
  useEffect(() => {
    window.addEventListener('vasantham_manual_refresh', fetchReportData);
    return () => window.removeEventListener('vasantham_manual_refresh', fetchReportData);
  }, [fetchReportData]);

  // Client-side Filtered Records
  const filteredRecords = useMemo(() => {
    if (!Array.isArray(reportData)) return [];
    let items = [...reportData];

    if (activeReportId === 'referrers') {
      const q = searchQuery.trim().toLowerCase();
      if (!q) return items;
      return items.filter((r) =>
        [r.name, r.code, r.phone, r.type, r.firm].some((v) => String(v || '').toLowerCase().includes(q))
      );
    }

    // 1. Staff Filter (for reports that return customer/followup/lost records)
    if (selectedStaff !== 'all' && activeReportId !== 'staff') {
      items = items.filter((item) => {
        const sp = extractSalesperson(item);
        return sp.toLowerCase() === selectedStaff.toLowerCase();
      });
    }

    // 2. Customer Type Filter
    if (selectedCustomerType !== 'all' && activeReportId !== 'quotations') {
      items = items.filter((item) => {
        const ct = extractCustomerType(item);
        return ct.toLowerCase() === selectedCustomerType.toLowerCase();
      });
    }

    // 3. Status Filter
    if (selectedStatus !== 'all') {
      items = items.filter((item) => {
        const st = extractStatus(item);
        const sel = selectedStatus.toLowerCase();
        // Handle priority/category mapping for followups & lost sales
        if (activeReportId === 'followups') {
          if (sel === 'pending') return ['today', 'upcoming', 'future'].includes(item.bucket);
          return item.bucket === sel || item.leadTemperature?.toLowerCase() === sel;
        }
        if (activeReportId === 'lost') {
          return String(item.reason || item.lostReason || '').toLowerCase() === sel;
        }
        if (activeReportId === 'quotations') {
          return String(item.status || '').toLowerCase() === sel;
        }
        return st.toLowerCase() === sel;
      });
    }

    // 4. Lead Source Filter
    if (selectedLeadSource !== 'all') {
      items = items.filter((item) => {
        const ls = extractLeadSource(item);
        return ls.toLowerCase() === selectedLeadSource.toLowerCase();
      });
    }

    // 5. Product Requirement Filter
    if (selectedRequirement !== 'all') {
      items = items.filter((item) => {
        const d = extractDataObj(item);
        const req = d.requirement || d.requirements || item.requirement;
        if (Array.isArray(req)) {
          return req.some((r) => String(r).toLowerCase().includes(selectedRequirement.toLowerCase()));
        }
        return String(req || '').toLowerCase().includes(selectedRequirement.toLowerCase());
      });
    }

    // 6. Text Search Filter
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      items = items.filter((item) => {
        const name = extractCustomerName(item);
        const phone = extractPhone(item);
        const salesperson = extractSalesperson(item);
        const ct = extractCustomerType(item);
        const ls = extractLeadSource(item);
        const id = item.customerId || item._id || '';
        return (
          name.toLowerCase().includes(q) ||
          phone.toLowerCase().includes(q) ||
          salesperson.toLowerCase().includes(q) ||
          ct.toLowerCase().includes(q) ||
          ls.toLowerCase().includes(q) ||
          String(id).toLowerCase().includes(q)
        );
      });
    }

    // 7. Date Filter
    if (computedDateRange.start && computedDateRange.end) {
      const startMs = new Date(computedDateRange.start).getTime();
      const endMs = new Date(computedDateRange.end).setHours(23, 59, 59, 999);

      items = items.filter((item) => {
        if (activeReportId === 'executive') {
          const data = extractDataObj(item);
          const day = data.orderDate || data.entryDate;
          if (day) return day >= computedDateRange.start && day <= computedDateRange.end;
        }
        if (activeReportId === 'followups' || activeReportId === 'lost') {
          const day = activeReportId === 'followups' ? item.nextFollowUp : item.dateString;
          if (day) return day >= computedDateRange.start && day <= computedDateRange.end;
          if (activeReportId === 'followups') return false;
        }
        const dateVal = item.createdAt || item.date || item.lastActivityDate || item.entryDate;
        if (!dateVal) return true;
        const t = new Date(dateVal).getTime();
        return t >= startMs && t <= endMs;
      });
    }

    return items;
  }, [
    reportData,
    searchQuery,
    computedDateRange,
    selectedStaff,
    selectedCustomerType,
    selectedStatus,
    selectedLeadSource,
    selectedRequirement,
    activeReportId,
  ]);

  // Report Specific Configuration (Columns & KPI Summaries)
  // Per business rule: The amount/value column is displayed ONLY for "Order Confirmed" status.
  // For other reports or statuses, the amount column is omitted for a clean, executive design.
  const reportConfig = useMemo(() => {
    const formatINR = (val) =>
      'Rs. ' +
      Number(val || 0).toLocaleString('en-IN', {
        maximumFractionDigits: 0,
      });

    if (activeReportId === 'executive') {
      // Filter ONLY order confirmed / closed won records for the revenue report
      const confirmedRecords = filteredRecords.filter((item) => {
        const st = extractStatus(item).toLowerCase();
        return ['won', 'closed won', 'order confirmed', 'confirmed'].includes(st);
      });

      const totalConfirmedRevenue = confirmedRecords.reduce(
        (acc, item) => acc + extractQuoteValue(item),
        0
      );

      const avgOrderValue =
        confirmedRecords.length > 0 ? totalConfirmedRevenue / confirmedRecords.length : 0;

      const distinctStaffCount = new Set(
        confirmedRecords.map((item) => extractSalesperson(item))
      ).size;

      const footRow = [
        'TOTAL REVENUE',
        `${confirmedRecords.length} Confirmed Orders`,
        '-',
        '-',
        '-',
        `${distinctStaffCount} Executive(s)`,
        'ORDER CONFIRMED',
        formatINR(totalConfirmedRevenue),
      ];

      return {
        summaryCards: [
          { label: 'Confirmed Orders', value: confirmedRecords.length, color: '#059669' },
          { label: 'Confirmed Revenue Total', value: formatINR(totalConfirmedRevenue), color: '#2563EB' },
          { label: 'Avg Order Deal Size', value: formatINR(avgOrderValue), color: '#7C3AED' },
          { label: 'Contributing Executives', value: distinctStaffCount, color: '#D97706' },
        ],
        columns: [
          { header: 'Order ID', dataKey: 'customerId', width: 20, align: 'center' },
          { header: 'Customer Name', dataKey: 'name', width: 32, align: 'left' },
          { header: 'Customer Type', dataKey: 'customerType', width: 24, align: 'left' },
          { header: 'Phone Number', dataKey: 'phone', width: 26, align: 'center' },
          { header: 'Requirement', dataKey: 'requirement', width: 26, align: 'left' },
          { header: 'Sales Person', dataKey: 'assignedTo', width: 26, align: 'left' },
          { header: 'Status', dataKey: 'statusBadge', width: 24, align: 'center' },
          { header: 'Confirmed Value', dataKey: 'quoteFormatted', width: 26, align: 'right' },
        ],
        rows: confirmedRecords.map((item) => ({
          customerId: item.customerId || '-',
          name: extractCustomerName(item),
          customerType: extractCustomerType(item),
          phone: extractPhone(item),
          requirement: extractRequirement(item),
          assignedTo: extractSalesperson(item),
          statusBadge: 'ORDER CONFIRMED',
          quoteFormatted: formatINR(extractQuoteValue(item)),
        })),
        footRow: footRow,
      };
    }

    if (activeReportId === 'customers') {
      const isOnlyConfirmed =
        selectedStatus.toLowerCase() === 'order confirmed' ||
        selectedStatus.toLowerCase() === 'won' ||
        selectedStatus.toLowerCase() === 'closed won';

      const wonRecords = filteredRecords.filter((r) =>
        ['won', 'closed won', 'order confirmed', 'confirmed'].includes(
          extractStatus(r).toLowerCase()
        )
      );
      const activeLeadsCount = filteredRecords.filter((r) =>
        ['new lead', 'newly contacted', 'new', 'quoted', 'quotation', 'follow-up', 'negotiation', 'negotiating'].includes(
          extractStatus(r).toLowerCase()
        )
      ).length;
      const lostCount = filteredRecords.filter((r) =>
        ['lost', 'closed lost'].includes(extractStatus(r).toLowerCase())
      ).length;

      const baseColumns = [
        { header: 'Lead ID', dataKey: 'customerId', width: 20, align: 'center' },
        { header: 'Customer Name', dataKey: 'name', width: 34, align: 'left' },
        { header: 'Customer Type', dataKey: 'customerType', width: 26, align: 'left' },
        { header: 'Phone Number', dataKey: 'phone', width: 26, align: 'center' },
        { header: 'Requirement', dataKey: 'requirement', width: 28, align: 'left' },
        { header: 'Sales Person', dataKey: 'assignedTo', width: 28, align: 'left' },
        { header: 'Pipeline Stage', dataKey: 'status', width: 26, align: 'center' },
      ];

      // Only include amount column if this customer report is exclusively for Order Confirmed status
      const columns = isOnlyConfirmed
        ? [
          ...baseColumns,
          { header: 'Confirmed Value', dataKey: 'quoteFormatted', width: 26, align: 'right' },
        ]
        : baseColumns;

      const summaryCards = isOnlyConfirmed
        ? [
          { label: 'Confirmed Orders', value: wonRecords.length, color: '#10B981' },
          {
            label: 'Confirmed Revenue',
            value: formatINR(
              wonRecords.reduce((acc, curr) => acc + extractQuoteValue(curr), 0)
            ),
            color: '#2563EB',
          },
          { label: 'Customer Type', value: selectedCustomerType === 'all' ? 'All Types' : selectedCustomerType, color: '#7C3AED' },
          { label: 'Sales Staff', value: selectedStaff === 'all' ? 'All Team' : selectedStaff, color: '#D97706' },
        ]
        : [
          { label: 'Total Customer Leads', value: filteredRecords.length, color: '#059669' },
          { label: 'New & Active Leads', value: activeLeadsCount, color: '#2563EB' },
          { label: 'Confirmed Orders', value: wonRecords.length, color: '#10B981' },
          { label: 'Lost Opportunities', value: lostCount, color: '#E11D48' },
        ];

      return {
        summaryCards: summaryCards,
        columns: columns,
        rows: filteredRecords.map((item) => {
          const st = extractStatus(item).toLowerCase();
          const isConfirmed = ['won', 'closed won', 'order confirmed', 'confirmed'].includes(st);
          return {
            customerId: item.customerId || '-',
            name: extractCustomerName(item),
            customerType: extractCustomerType(item),
            phone: extractPhone(item),
            requirement: extractRequirement(item),
            assignedTo: extractSalesperson(item),
            status: extractStatus(item).toUpperCase(),
            quoteFormatted: isConfirmed ? formatINR(extractQuoteValue(item)) : '-',
          };
        }),
      };
    }

    if (activeReportId === 'followups') {
      const overdueCount = filteredRecords.filter((f) => f.bucket === 'overdue').length;
      const pendingCount = filteredRecords.filter((f) => ['today', 'upcoming', 'future'].includes(f.bucket)).length;
      const dueToday = filteredRecords.filter(f => f.bucket === 'today').length;

      return {
        summaryCards: [
          { label: 'Total Follow-up Logs', value: filteredRecords.length, color: '#D97706' },
          { label: 'Overdue Follow-ups', value: overdueCount, color: '#E11D48' },
          { label: 'Pending Calls', value: pendingCount, color: '#2563EB' },
          { label: 'Due Today', value: dueToday, color: '#059669' },
        ],
        columns: [
          { header: 'Customer Name', dataKey: 'name', width: 36, align: 'left' },
          { header: 'Phone Number', dataKey: 'phone', width: 26, align: 'center' },
          { header: 'Priority', dataKey: 'priority', width: 22, align: 'center' },
          { header: 'Scheduled Date', dataKey: 'scheduleDate', width: 26, align: 'center' },
          { header: 'Status', dataKey: 'status', width: 24, align: 'center' },
          { header: 'Assigned Executive', dataKey: 'assignedTo', width: 44, align: 'left' },
        ],
        rows: filteredRecords.map((item) => ({
          name: extractCustomerName(item),
          phone: extractPhone(item),
          priority: (item.leadTemperature || '—').toUpperCase(),
          scheduleDate: item.nextFollowUp || '—',
          status: ({ today: 'Today', overdue: 'Overdue', upcoming: 'Next 7 days', future: 'Later', unscheduled: 'Unscheduled' })[item.bucket] || '—',
          assignedTo: extractSalesperson(item),
        })),
      };
    }

    if (activeReportId === 'lost') {
      // Group lost reasons to find primary reason
      const reasonCounts = Object.create(null);
      const compCounts = Object.create(null);
      filteredRecords.forEach((r) => {
        const re = r.reason || r.lostReason || 'Not recorded';
        const cp = r.competitor || 'Not recorded';
        if (re !== 'Not recorded') reasonCounts[re] = (reasonCounts[re] || 0) + 1;
        if (cp !== 'Not recorded') compCounts[cp] = (compCounts[cp] || 0) + 1;
      });

      const topReason = Object.keys(reasonCounts).sort((a, b) => reasonCounts[b] - reasonCounts[a])[0] || 'Not recorded';
      const topComp = Object.keys(compCounts).sort((a, b) => compCounts[b] - compCounts[a])[0] || 'Not recorded';

      return {
        summaryCards: [
          { label: 'Total Lost Opportunities', value: filteredRecords.length, color: '#E11D48' },
          { label: 'Top Competitor Loss', value: topComp, color: '#EA580C' },
          { label: 'Primary Lost Reason', value: topReason, color: '#DC2626' },
        ],
        columns: [
          { header: 'Customer Name', dataKey: 'name', width: 36, align: 'left' },
          { header: 'Customer Type', dataKey: 'customerType', width: 24, align: 'left' },
          { header: 'Phone Number', dataKey: 'phone', width: 26, align: 'center' },
          { header: 'Requirement', dataKey: 'requirement', width: 26, align: 'left' },
          { header: 'Lost Reason', dataKey: 'reason', width: 36, align: 'left' },
          { header: 'Winning Competitor', dataKey: 'competitor', width: 34, align: 'left' },
          { header: 'Sales Person', dataKey: 'salesExecutive', width: 28, align: 'left' },
        ],
        rows: filteredRecords.map((item) => ({
          name: extractCustomerName(item),
          customerType: extractCustomerType(item),
          phone: extractPhone(item),
          requirement: extractRequirement(item),
          reason: item.reason || item.lostReason || 'Not recorded',
          competitor: item.competitor || 'Not recorded',
          salesExecutive: extractSalesperson(item),
        })),
      };
    }

    if (activeReportId === 'quotations') {
      const totalVal = filteredRecords.reduce((s, q) => s + Number(q.total || 0), 0);
      const acceptedCount = filteredRecords.filter((q) => q.status === 'accepted').length;
      const signedCount = filteredRecords.filter((q) => Boolean(q.signature?.signedAt)).length;
      const convPct = filteredRecords.length > 0 ? Math.round((acceptedCount / filteredRecords.length) * 100) : 0;

      return {
        summaryCards: [
          { label: 'Total Quotations', value: filteredRecords.length, color: '#4F46E5' },
          { label: 'Total Quoted Value', value: formatINR(totalVal), color: '#2563EB' },
          { label: 'Accepted / Conversion', value: `${acceptedCount} (${convPct}%)`, color: '#059669' },
          { label: 'E-Signed Quotes', value: signedCount, color: '#0D9488' },
        ],
        columns: [
          { header: 'Quote #', dataKey: 'number', width: 24, align: 'left' },
          { header: 'Customer', dataKey: 'customerName', width: 34, align: 'left' },
          { header: 'Staff', dataKey: 'salesperson', width: 24, align: 'left' },
          { header: 'Status', dataKey: 'status', width: 18, align: 'center' },
          { header: 'Signed', dataKey: 'signed', width: 14, align: 'center' },
          { header: 'Disc %', dataKey: 'discountPct', width: 14, align: 'right' },
          { header: 'Total (INR)', dataKey: 'total', width: 24, align: 'right' },
          { header: 'Advance', dataKey: 'advancePaid', width: 20, align: 'right' },
          { header: 'Balance', dataKey: 'balanceDue', width: 20, align: 'right' },
        ],
        rows: filteredRecords.map((q) => ({
          number: q.number || '',
          customerName: q.customerName || '',
          salesperson: q.salesperson || q.createdBy?.name || '—',
          status: String(q.status || 'draft').toUpperCase(),
          signed: q.signature?.signedAt ? 'YES' : 'NO',
          discountPct: `${Number(q.discountPct || 0).toFixed(1)}%`,
          total: formatINR(q.total || 0),
          advancePaid: formatINR(q.orderConfirmation?.advancePaid || 0),
          balanceDue: q.orderConfirmation?.confirmedAt ? formatINR(q.orderConfirmation?.balanceDue || 0) : '—',
        })),
      };
    }

    if (activeReportId === 'referrers') {
      const totalEarned = filteredRecords.reduce((s, r) => s + Number(r.earned || 0), 0);
      const totalPaid = filteredRecords.reduce((s, r) => s + Number(r.paid || 0), 0);
      const totalOwed = filteredRecords.reduce((s, r) => s + Number(r.owed || 0), 0);

      return {
        summaryCards: [
          { label: 'Referrers', value: filteredRecords.length, color: '#0D9488' },
          { label: 'Commission Earned', value: formatINR(totalEarned), color: '#2563EB' },
          { label: 'Total Paid Out', value: formatINR(totalPaid), color: '#059669' },
          { label: 'Balance Owed', value: formatINR(totalOwed), color: '#D97706' },
        ],
        columns: [
          { header: 'Code', dataKey: 'code', width: 20, align: 'left' },
          { header: 'Referrer Name', dataKey: 'name', width: 34, align: 'left' },
          { header: 'Type', dataKey: 'type', width: 20, align: 'left' },
          { header: 'Leads', dataKey: 'leads', width: 12, align: 'right' },
          { header: 'Orders', dataKey: 'orders', width: 12, align: 'right' },
          { header: 'Order Value', dataKey: 'orderValue', width: 24, align: 'right' },
          { header: 'Earned', dataKey: 'earned', width: 22, align: 'right' },
          { header: 'Paid', dataKey: 'paid', width: 22, align: 'right' },
          { header: 'Owed', dataKey: 'owed', width: 22, align: 'right' },
        ],
        rows: filteredRecords.map((r) => ({
          code: r.code || '',
          name: r.name || '',
          type: r.type || '',
          leads: r.leads || 0,
          orders: r.orders || 0,
          orderValue: formatINR(r.orderValue || 0),
          earned: formatINR(r.earned || 0),
          paid: formatINR(r.paid || 0),
          owed: formatINR(r.owed || 0),
        })),
      };
    }

    // Staff Performance Matrix (No unconfirmed amount columns)
    const totalTeamDeals = filteredRecords.reduce(
      (acc, r) => acc + (Number(r.wonDeals) || 0),
      0
    );
    const totalTeamLeads = filteredRecords.reduce(
      (acc, r) => acc + (Number(r.totalLeads) || 0),
      0
    );
    const avgConversion =
      totalTeamLeads > 0 ? ((totalTeamDeals / totalTeamLeads) * 100).toFixed(1) + '%' : '0%';

    return {
      summaryCards: [
        { label: 'Total Active Staff', value: filteredRecords.length, color: '#0EA5E9' },
        { label: 'Total Team Deals Won', value: totalTeamDeals, color: '#059669' },
        { label: 'Avg Team Conversion', value: avgConversion, color: '#2563EB' },
      ],
      columns: [
        { header: 'Staff Name', dataKey: 'name', width: 44, align: 'left' },
        { header: 'Role', dataKey: 'role', width: 36, align: 'left' },
        { header: 'Assigned Leads', dataKey: 'totalLeads', width: 34, align: 'center' },
        { header: 'Deals Won', dataKey: 'wonDeals', width: 34, align: 'center' },
        { header: 'Conversion Rate', dataKey: 'conversionRate', width: 38, align: 'center' },
      ],
      rows: filteredRecords.map((item) => ({
        name: item.name,
        role: item.role,
        totalLeads: item.totalLeads,
        wonDeals: item.wonDeals,
        conversionRate: item.conversionRate,
      })),
    };
  }, [
    activeReportId,
    filteredRecords,
    selectedStatus,
    selectedCustomerType,
    selectedStaff,
  ]);

  // Handle PDF Export / Print / Download
  const handleGeneratePdf = async (actionType = 'download') => {
    const activeReport = REPORT_TYPES.find((r) => r.id === activeReportId);
    if (!activeReport || error || loading || !reportData) return;

    if (reportConfig.rows.length === 0) {
      toast.warning('No records found for the current report filters.');
      return;
    }

    const filtersText = [
      datePreset !== 'all' ? `Date: ${datePreset.replace('_', ' ')}` : 'Date: All Time',
      selectedStaff !== 'all' ? `Staff: ${selectedStaff}` : null,
      selectedCustomerType !== 'all' ? `Type: ${selectedCustomerType}` : null,
      selectedStatus !== 'all' ? `Status: ${selectedStatus}` : null,
      selectedRequirement !== 'all' ? `Req: ${selectedRequirement}` : null,
      selectedLeadSource !== 'all' ? `Source: ${selectedLeadSource}` : null,
    ]
      .filter(Boolean)
      .join(' | ');

    // Lazy-load jsPDF (~400KB) only when a PDF is actually requested
    const { generatePdfReport } = await import('../../utils/reportPdfGenerator');
    generatePdfReport({
      reportTitle: activeReport.label,
      subtitle: activeReport.desc,
      branding: branding,
      filtersText: filtersText,
      summaryCards: reportConfig.summaryCards,
      columns: reportConfig.columns,
      rows: reportConfig.rows,
      footRow: reportConfig.footRow,
      fileName: `${activeReport.shortLabel.replace(/\s+/g, '_')}_${localDay(new Date())}.pdf`,
      action: actionType,
    });

    toast.success(`PDF ${actionType === 'download' ? 'downloaded' : 'generated'} successfully!`);
  };

  // Handle CSV Export
  const handleExportCsv = async () => {
    const activeReport = REPORT_TYPES.find((r) => r.id === activeReportId);
    if (!activeReport || error || loading || !reportData || reportConfig.rows.length === 0) {
      toast.warning('No records to export.');
      return;
    }

    const { exportToCSV } = await import('../../utils/reportPdfGenerator');
    exportToCSV(
      reportConfig.columns,
      reportConfig.rows,
      `${activeReport.shortLabel.replace(/\s+/g, '_')}_${localDay(new Date())}.csv`
    );
    toast.success('CSV spreadsheet exported successfully!');
  };

  const currentReportObj = REPORT_TYPES.find((r) => r.id === activeReportId);

  const previewRows = useMemo(() => reportConfig.rows.slice(0, 50), [reportConfig.rows]);

  return (
    <div className="reports-container">
      {/* 1. Report Category Selector Bar */}
      <div className="reports-nav-header">
        <div className="reports-nav-grid">
          {REPORT_TYPES.map((report) => {
            const Icon = report.icon;
            const isActive = activeReportId === report.id;
            return (
              <button
                key={report.id}
                type="button"
                onClick={() => {
                  setActiveReportId(report.id);
                  if (report.id === 'followups') setDatePreset('all');
                  setSelectedStatus('all');
                  setSelectedCustomerType('all');
                  setSelectedRequirement('all');
                  setSelectedLeadSource('all');
                }}
                className={`report-nav-card ${isActive ? 'report-nav-card-active' : ''}`}
                style={{
                  borderColor: isActive ? report.color : undefined,
                }}
              >
                <div
                  className="report-card-icon"
                  style={{
                    backgroundColor: isActive ? report.color : `${report.color}15`,
                    color: isActive ? '#FFFFFF' : report.color,
                  }}
                >
                  <Icon size={18} />
                </div>
                <div className="report-card-text">
                  <div className="report-card-title">{report.shortLabel}</div>
                  <div className="report-card-subtitle">{report.hint}</div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* 2. Interactive Filter Bar */}
      <div className="reports-filter-bar">
        <div className="filter-bar-header">
          <div className="filter-bar-title-group">
            <div className="filter-bar-icon-badge">
              <SlidersHorizontal size={14} color="#2563EB" />
            </div>
            <div>
              <div className="filter-bar-title">Filters</div>
              <div className="filter-bar-subtitle">{currentReportObj.desc}</div>
            </div>
          </div>

          <div className="filter-bar-actions">
            <button
              type="button"
              onClick={() => setShowAiModal(true)}
              style={{
                padding: '7px 14px',
                borderRadius: '9px',
                border: '1px solid rgba(196, 181, 253, 0.5)',
                background: 'linear-gradient(135deg, #7C3AED 0%, #4F46E5 100%)',
                color: '#FFFFFF',
                fontSize: '12px',
                fontWeight: '700',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                boxShadow: '0 2px 8px rgba(124, 58, 237, 0.25)',
              }}
              title="Open AI Showroom Business Report (Monthly & Annual)"
            >
              <Sparkles size={13} color="#FFFFFF" />
              <span>AI Business Report</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setDatePreset('this_month');
                setStartDate('');
                setEndDate('');
                setSelectedStaff('all');
                setSelectedStatus('all');
                setSelectedCustomerType('all');
                setSelectedLeadSource('all');
                setSelectedRequirement('all');
                setSearchQuery('');
                fetchReportData();
              }}
              className="filter-reset-btn"
              title="Reset Filters to Default"
            >
              <RefreshCw size={13} className={loading ? 'spin-anim' : ''} />
              <span>Reset</span>
            </button>
          </div>
        </div>

        <div className="filter-controls-body">
          {/* Date Preset Filter */}
          <div className="filter-item">
            <label className="filter-label">
              <Calendar size={13} color="#2563EB" />
              <span>Date Range</span>
            </label>
            <select
              value={datePreset}
              onChange={(e) => setDatePreset(e.target.value)}
              className="filter-select"
            >
              {DATE_PRESETS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>

          {/* Custom Date Inputs: Separated into two clean, symmetrically arranged grid fields */}
          {datePreset === 'custom' && (
            <>
              <div className="filter-item">
                <label className="filter-label">
                  <Calendar size={13} color="#2563EB" />
                  <span>Start Date</span>
                </label>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="filter-input-date"
                />
              </div>
              <div className="filter-item">
                <label className="filter-label">
                  <Calendar size={13} color="#2563EB" />
                  <span>End Date</span>
                </label>
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="filter-input-date"
                />
              </div>
            </>
          )}

          {/* Staff Filter */}
          <div className="filter-item">
            <label className="filter-label">
              <UserCheck size={13} color="#059669" />
              <span>Salesperson</span>
            </label>
            <select
              value={selectedStaff}
              onChange={(e) => setSelectedStaff(e.target.value)}
              className="filter-select"
            >
              <option value="all">All Sales Executives</option>
              {staffList.map((s) => (
                <option key={s._id} value={s.name}>
                  {s.name} ({s.role === 'owner' ? 'Owner' : 'Sales'})
                </option>
              ))}
            </select>
          </div>

          {/* Customer Type Filter */}
          {(activeReportId === 'executive' || activeReportId === 'customers') && (
            <div className="filter-item">
              <label className="filter-label">
                <Users size={13} color="#7C3AED" />
                <span>Customer Type</span>
              </label>
              <select
                value={selectedCustomerType}
                onChange={(e) => setSelectedCustomerType(e.target.value)}
                className="filter-select"
              >
                <option value="all">All Customer Types</option>
                <option value="Building Owner">Building Owner</option>
                <option value="Mason">Mason</option>
                <option value="Architect">Architect</option>
                <option value="Engineer">Engineer</option>
                <option value="Contractor">Contractor</option>
                <option value="Builder">Builder</option>
              </select>
            </div>
          )}

          {/* Status Filter */}
          {(activeReportId === 'customers' || activeReportId === 'executive' || activeReportId === 'followups' || activeReportId === 'lost') && (
            <div className="filter-item">
              <label className="filter-label">
                <Filter size={13} color="#E11D48" />
                <span>{activeReportId === 'followups' ? 'Schedule / priority' : activeReportId === 'lost' ? 'Lost Reason' : 'Pipeline Status'}</span>
              </label>
              <select
                value={selectedStatus}
                onChange={(e) => setSelectedStatus(e.target.value)}
                className="filter-select"
              >
                <option value="all">All {activeReportId === 'followups' ? 'calls' : activeReportId === 'lost' ? 'Reasons' : 'Statuses'}</option>
                {(activeReportId === 'customers' || activeReportId === 'executive') && (
                  <>
                    <option value="New Lead">New Lead</option>
                    <option value="Quotation">Quotation</option>
                    <option value="Follow-up">Follow-up</option>
                    <option value="Negotiation">Negotiation</option>
                    <option value="Order Confirmed">Order Confirmed</option>
                    <option value="Lost">Lost</option>
                    <option value="Future Requirement">Future Requirement</option>
                  </>
                )}
                {activeReportId === 'followups' && (
                  <>
                    <option value="pending">Pending</option>
                    <option value="overdue">Overdue</option>
                    <option value="today">Today</option>
                    <option value="upcoming">Next 7 days</option>
                    <option value="future">Later</option>
                    <option value="unscheduled">Unscheduled (All Time)</option>
                    <option value="hot">Hot</option>
                    <option value="warm">Warm</option>
                  </>
                )}
                {activeReportId === 'lost' && (
                  <>
                    <option value="Price High">Price High</option>
                    <option value="Competitor Lower Rate">Competitor Lower Rate</option>
                    <option value="Stock Not Available">Stock Not Available</option>
                    <option value="Delivery Delay">Delivery Delay</option>
                  </>
                )}
              </select>
            </div>
          )}

          {/* Requirement Filter */}
          {(activeReportId === 'executive' || activeReportId === 'customers') && (
            <div className="filter-item">
              <label className="filter-label">
                <Layers size={13} color="#6366F1" />
                <span>Requirement</span>
              </label>
              <select
                value={selectedRequirement}
                onChange={(e) => setSelectedRequirement(e.target.value)}
                className="filter-select"
              >
                <option value="all">All Requirements</option>
                <option value="Tiles">Tiles</option>
                <option value="Sanitary">Sanitary</option>
                <option value="Adhesive / Epoxy">Adhesive / Epoxy</option>
                <option value="CP Fittings">CP Fittings</option>
              </select>
            </div>
          )}

          {/* Lead Source Filter */}
          {(activeReportId === 'executive' || activeReportId === 'customers') && (
            <div className="filter-item">
              <label className="filter-label">
                <Compass size={13} color="#D97706" />
                <span>Lead Source</span>
              </label>
              <select
                value={selectedLeadSource}
                onChange={(e) => setSelectedLeadSource(e.target.value)}
                className="filter-select"
              >
                <option value="all">All Lead Sources</option>
                <option value="Walk-in">Walk-in</option>
                <option value="Existing Customer">Existing Customer</option>
                <option value="Engineer">Engineer</option>
                <option value="Contractor">Contractor</option>
                <option value="Builder">Builder</option>
                <option value="Referral">Referral</option>
                <option value="Other">Other</option>
              </select>
            </div>
          )}

          {/* Search Query */}
          <div className="filter-item filter-search-item">
            <label className="filter-label">
              <Search size={13} color="#475569" />
              <span>Search Records</span>
            </label>
            <div className="filter-search-box">
              <Search size={14} className="search-icon" />
              <input
                type="text"
                placeholder="Search by name, phone, notes..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="filter-search-input"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  style={{
                    position: 'absolute',
                    right: '10px',
                    top: '50%',
                    transform: 'translateY(-50%)',
                    background: 'none',
                    border: 'none',
                    color: '#94A3B8',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    padding: '2px',
                  }}
                  title="Clear search"
                >
                  <X size={13} />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Summary tiles for the report on screen */}
      {(() => {
        const active = REPORT_TYPES.find((r) => r.id === activeReportId);
        const periodLabel = datePreset === 'all' ? 'All time' : datePreset.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());
        const foot = reportConfig.footRow;
        const total = !error && !loading && foot ? [...foot].reverse().find((c) => c !== '' && c != null && c !== '-') : null;
        return (
          <div className="rpt-tiles">
            <div className="rpt-tile" style={{ '--accent': active?.color || '#2563EB' }}><span>Report</span><b>{active?.shortLabel}</b></div>
            <div className="rpt-tile"><span>Period</span><b>{periodLabel}</b></div>
            {total != null && <div className="rpt-tile rpt-tile-total"><span>Total</span><b>{loading ? '…' : String(total)}</b></div>}
          </div>
        );
      })()}

      {/* 3. Compact Export Action Bar */}
      <div className="reports-action-bar">
        <div className="action-bar-left">
          <span className="record-count-pill">
            {error ? 'Unavailable' : loading ? 'Loading…' : reportConfig.rows.length + (reportConfig.rows.length === 1 ? ' Record' : ' Records')}
          </span>
          {error ? <span role="alert">Report unavailable. {error} <button className="btn btn-secondary" onClick={fetchReportData}>Retry</button></span> : loading ? (
            <span className="loading-badge">Loading records...</span>
          ) : (
            <span className="loading-badge">
              {reportConfig.rows.length > 50
                ? `Showing first 50 rows on screen · All ${reportConfig.rows.length} included in exports`
                : reportConfig.rows.length ? 'Updated ' + updated : 'No matching records'}
            </span>
          )}
        </div>

        <div className="action-bar-right">
          <button
            type="button"
            onClick={handleExportCsv}
            className="btn-report-outline btn-csv"
            disabled={!!error || loading || !reportData || reportConfig.rows.length === 0}
            title="Download Raw Data as CSV Spreadsheet"
          >
            <FileSpreadsheet size={15} />
            <span>CSV</span>
          </button>

          <button
            type="button"
            onClick={() => handleGeneratePdf('preview')}
            className="btn-report-outline"
            disabled={!!error || loading || !reportData || reportConfig.rows.length === 0}
            title="Preview PDF Document"
          >
            <Eye size={15} />
            <span>Preview</span>
          </button>

          <button
            type="button"
            onClick={() => handleGeneratePdf('print')}
            className="btn-report-outline"
            disabled={!!error || loading || !reportData || reportConfig.rows.length === 0}
            title="Print Report"
          >
            <Printer size={15} />
            <span>Print</span>
          </button>

          <button
            type="button"
            onClick={() => handleGeneratePdf('download')}
            className="btn-report-primary"
            disabled={!!error || loading || !reportData || reportConfig.rows.length === 0}
          >
            <Download size={15} />
            <span>Download PDF</span>
          </button>
        </div>
      </div>

      {/* 5. Live Report Preview Table */}
      <div className="report-table-wrapper">
        {error ? null : loading ? (
          <div className="reports-loading-state">
            <RefreshCw size={24} color="#2563EB" className="spin-anim" />
            <span style={{ fontSize: '13px', color: '#64748B', fontWeight: '600' }}>
              Loading showroom report data...
            </span>
          </div>
        ) : reportConfig.rows.length === 0 ? (
          <div className="reports-empty-state">
            <FileText size={28} color="#94A3B8" />
            <h4>No matching records found</h4>
            <p>
              Try switching the date preset (e.g. All Time) or resetting active filters to view report data.
            </p>
          </div>
        ) : (
          <div style={{ width: '100%', overflowX: 'auto', maxHeight: '460px', overflowY: 'auto' }}>
            <table className="report-data-table">
              <thead>
                <tr>
                  <th style={{ width: '44px', textAlign: 'center' }}>#</th>
                  {reportConfig.columns.map((col) => (
                    <th key={col.dataKey} style={{ textAlign: col.align || 'left', whiteSpace: 'nowrap' }}>
                      {col.header}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {previewRows.map((row, idx) => (
                  <tr key={idx}>
                    <td className="row-index" style={{ textAlign: 'center' }}>
                      {idx + 1}
                    </td>
                    {reportConfig.columns.map((col) => {
                      const val = row[col.dataKey];
                      const isStatusCol = col.dataKey === 'status' || col.dataKey === 'statusBadge' || col.dataKey === 'priority';
                      let badgeClass = '';
                      if (isStatusCol && val) {
                        const s = String(val).toLowerCase();
                        if (['order confirmed', 'confirmed', 'won'].includes(s) || s.includes('completed')) badgeClass = 'status-won';
                        else if (s.includes('lost') || s.includes('overdue') || s.includes('high')) badgeClass = 'status-lost';
                        else if (s.includes('quot') || s.includes('negot') || s.includes('medium')) badgeClass = 'status-quoted';
                        else badgeClass = 'status-new';
                      }

                      return (
                        <td
                          key={col.dataKey}
                          style={{
                            textAlign: col.align || 'left',
                            fontWeight: col.dataKey === 'quoteFormatted' ? '700' : undefined,
                            color: col.dataKey === 'quoteFormatted' && val !== '-' ? '#059669' : undefined,
                            whiteSpace: col.dataKey === 'phone' || col.dataKey === 'customerId' || col.dataKey === 'quoteFormatted' ? 'nowrap' : undefined,
                          }}
                        >
                          {isStatusCol ? (
                            <span className={`report-status-badge ${badgeClass}`}>{val}</span>
                          ) : (
                            val ?? '-'
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
              {reportConfig.footRow && (
                <tfoot>
                  <tr style={{ backgroundColor: '#F8FAFC', borderTop: '2px solid #CBD5E1', fontWeight: '800' }}>
                    <td />
                    {reportConfig.footRow.map((cell, cIdx) => (
                      <td
                        key={cIdx}
                        style={{
                          textAlign: reportConfig.columns[cIdx]?.align || 'left',
                          padding: '12px 14px',
                          color: cIdx === reportConfig.footRow.length - 1 ? '#059669' : '#0F172A',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {cell}
                      </td>
                    ))}
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        )}
      </div>

      {/* AI Lost Sales Strategic Intelligence Report Modal */}
      {showAiModal && (
        <AiLostSalesReportModal onClose={() => setShowAiModal(false)} />
      )}
    </div>
  );
};

