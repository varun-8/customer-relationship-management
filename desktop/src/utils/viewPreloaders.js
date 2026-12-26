// Shared lazy import loaders so App.jsx and Sidebar.jsx prefetch the exact same Vite chunks on hover/focus.
export const viewLoaders = {
  dashboard: () => import('../components/dashboard/ExecutiveDashboardView'),
  quotations: () => import('../components/quotations/QuotationsPanel'),
  reports: () => import('../components/reports/ReportsView'),
  kpi: () => import('../components/kpi/DailyKpiView'),
  followups: () => import('../components/followups/FollowupSheetView'),
  lost: () => import('../components/lost-sales/LostSalesView'),
  referrers: () => import('../components/referrers/ReferrersView'),
  employees: () => import('../components/employees/EmployeeManagementView'),
  'mobile-pairing': () => import('../components/mobile-pairing/MobilePairingView'),
  settings: () => import('../components/settings/SettingsView'),
  builder: () => import('../components/settings/SettingsView'),
};

const prefetched = new Set();

const isLowResourceDevice = () => {
  if (typeof document !== 'undefined' && document.documentElement?.getAttribute('data-perf-mode') === 'lite') {
    return true;
  }
  if (typeof navigator !== 'undefined' && typeof navigator.deviceMemory === 'number' && navigator.deviceMemory <= 4) {
    return true;
  }
  return false;
};

export const preloadView = (tabId) => {
  // Skip speculative hover chunk prefetching on low-end / Lite mode PCs so RAM stays reserved for the active tab
  if (isLowResourceDevice()) return;
  const loader = viewLoaders[tabId];
  if (!loader || prefetched.has(tabId)) return;
  prefetched.add(tabId);
  loader().catch(() => {
    prefetched.delete(tabId);
  });
};
