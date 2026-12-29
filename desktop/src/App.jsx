import React, { useState, useEffect, useCallback, lazy, Suspense } from 'react';
import { useContentWidthRef } from './hooks/useContentWidthClasses';
import { hasActiveEscapeHandler } from './hooks/useEscapeKey';
import { useVisiblePolling } from './hooks/useVisiblePolling';
import { Plus, X } from 'lucide-react';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { ToastProvider, useToast } from './context/ToastContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import { CustomerProvider, useCustomer } from './context/CustomerContext';
import { FormBuilderProvider } from './context/FormBuilderContext';
import { BrandingProvider } from './context/BrandingContext';
import { ToneDownProvider, useToneDown } from './context/ToneDownContext';
import { Sidebar } from './components/layout/Sidebar';
import { Header } from './components/layout/Header';
import { CustomerListTable } from './components/customer-crm/CustomerListTable';
import { AppLoadingScreen } from './components/common/AppLoadingScreen';
import { LoginPage } from './components/auth/LoginPage';
import { api } from './services/api';
import { saveStatusTemplates } from './utils/whatsappHelper';
import { viewLoaders } from './utils/viewPreloaders';
import { getEffectiveAllowedMenus, canUserAccessTab } from './constants/menuPermissions';

// Code-split heavy views so they are only parsed/loaded when first opened (lower RAM + faster startup)
const QuotationsPanel = lazy(() => viewLoaders.quotations().then((m) => ({ default: m.QuotationsPanel })));
const SettingsView = lazy(() => viewLoaders.settings().then((m) => ({ default: m.SettingsView })));
const SequenceConfigModal = lazy(() => import('./components/settings/SequenceConfigModal').then((m) => ({ default: m.SequenceConfigModal })));
const FormVersionHistoryModal = lazy(() => import('./components/settings/FormVersionHistoryModal').then((m) => ({ default: m.FormVersionHistoryModal })));
const MobileSimulatorModal = lazy(() => import('./components/mobile-simulator/MobileSimulatorModal').then((m) => ({ default: m.MobileSimulatorModal })));
const DailyKpiView = lazy(() => viewLoaders.kpi().then((m) => ({ default: m.DailyKpiView })));
const LostSalesView = lazy(() => viewLoaders.lost().then((m) => ({ default: m.LostSalesView })));
const ExecutiveDashboardView = lazy(() => viewLoaders.dashboard().then((m) => ({ default: m.ExecutiveDashboardView })));
const FollowupSheetView = lazy(() => viewLoaders.followups().then((m) => ({ default: m.FollowupSheetView })));
const EmployeeManagementView = lazy(() => viewLoaders.employees().then((m) => ({ default: m.EmployeeManagementView })));
const MobilePairingView = lazy(() => viewLoaders['mobile-pairing']().then((m) => ({ default: m.MobilePairingView })));
const ReferrersView = lazy(() => viewLoaders.referrers().then((m) => ({ default: m.ReferrersView })));
const ReportsView = lazy(() => viewLoaders.reports().then((m) => ({ default: m.ReportsView })));
const AiReportPromptModal = lazy(() => import('./components/reports/AiReportPromptModal').then((m) => ({ default: m.AiReportPromptModal })));
const AiLostSalesReportModal = lazy(() => import('./components/lost-sales/AiLostSalesReportModal').then((m) => ({ default: m.AiLostSalesReportModal })));
const CustomerFormModal = lazy(() => import('./components/customer-crm/CustomerFormModal').then((m) => ({ default: m.CustomerFormModal })));
const CustomerDetailModal = lazy(() => import('./components/customer-crm/CustomerDetailModal').then((m) => ({ default: m.CustomerDetailModal })));

const MainAppContent = () => {
  const toast = useToast();
  const { user, isEmployee, isOwner, loading: authLoading } = useAuth();
  const [initialLoading, setInitialLoading] = useState(true);
  const [loadTakingLong, setLoadTakingLong] = useState(false);

  const [activeTab, setActiveTab] = useState(() => {
    try {
      return sessionStorage.getItem('vasantham_active_tab') || 'dashboard';
    } catch {
      return 'dashboard';
    }
  });
  const [settingsInitialTab, setSettingsInitialTab] = useState('branding');

  useEffect(() => {
    try {
      sessionStorage.setItem('vasantham_active_tab', activeTab);
    } catch { /* ignore */ }
  }, [activeTab]);
  const [passwordWarningDismissed, setPasswordWarningDismissed] = useState(() => {
    try { return sessionStorage.getItem('passwordWarningDismissed') === '1'; } catch { return false; }
  });
  const dismissPasswordWarning = () => {
    setPasswordWarningDismissed(true);
    try { sessionStorage.setItem('passwordWarningDismissed', '1'); } catch { /* ignore */ }
  };
  const [showMobileSimulator, setShowMobileSimulator] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState(null);
  const [viewingCustomer, setViewingCustomer] = useState(null);
  const [showAddCustomerModal, setShowAddCustomerModal] = useState(false);

  // AI Prompt Box State (Triggers once at beginning of month/year upon admin login)
  const [aiPromptInfo, setAiPromptInfo] = useState(null);
  const [showAiReportModalFromPrompt, setShowAiReportModalFromPrompt] = useState(false);
  const [aiReportModalConfig, setAiReportModalConfig] = useState(null);

  const allowedMenus = getEffectiveAllowedMenus(user);
  const canAccess = (tabId) => canUserAccessTab(user, tabId);

  // Global keyboard shortcuts: Ctrl+N (Add Customer), Ctrl+K (Search Customers), Esc (Close Modals)
  useEffect(() => {
    if (!user) return;
    const handleGlobalKeys = (e) => {
      if (e.defaultPrevented || document.querySelector('[aria-modal="true"], [role="dialog"]')) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'n') {
        if (canAccess('customers')) {
          e.preventDefault();
          setShowAddCustomerModal(true);
        }
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        // Context-aware Ctrl+K: focus the active tab's own search input if present, else jump to Customers
        const localSearch = contentRef.current?.querySelector(
          '#crm-customer-search-input, input[type="search"], input[placeholder*="Search" i]'
        );
        if (localSearch) {
          localSearch.focus();
          if (typeof localSearch.select === 'function') localSearch.select();
          return;
        }
        if (canAccess('customers')) {
          setActiveTab('customers');
          setTimeout(() => {
            const searchEl = document.getElementById('crm-customer-search-input');
            if (searchEl) {
              searchEl.focus();
              searchEl.select();
            }
          }, 80);
        }
      } else if (e.key === 'Escape') {
        if (e.defaultPrevented || hasActiveEscapeHandler()) return;
        if (showAddCustomerModal) setShowAddCustomerModal(false);
        else if (editingCustomer) setEditingCustomer(null);
        else if (viewingCustomer) setViewingCustomer(null);
        else if (showMobileSimulator) setShowMobileSimulator(false);
        else if (showAiReportModalFromPrompt) {
          setShowAiReportModalFromPrompt(false);
          setAiReportModalConfig(null);
        } else if (aiPromptInfo) {
          setAiPromptInfo(null);
        }
      }
    };
    window.addEventListener('keydown', handleGlobalKeys);
    return () => window.removeEventListener('keydown', handleGlobalKeys);
  }, [
    user,
    showAddCustomerModal,
    editingCustomer,
    viewingCustomer,
    showMobileSimulator,
    showAiReportModalFromPrompt,
    aiPromptInfo,
  ]);

  // Automatically enforce allowed tab for employees
  useEffect(() => {
    if (isEmployee && !canUserAccessTab(user, activeTab) && allowedMenus.length > 0) {
      setActiveTab(allowedMenus[0]);
    }
  }, [isEmployee, user, activeTab, allowedMenus]);

  // Server health monitoring
  const [isOnline, setIsOnline] = useState(true);
  const [isCheckingServer, setIsCheckingServer] = useState(false);
  const { deleteCustomer, refreshAll, isRefreshing, lastSyncTime, setStatus } = useCustomer();
  const contentRef = useContentWidthRef(); // adds cw-lt… classes so layouts adapt to the real content width

  // Reset scroll offset smoothly to the top whenever switching tabs
  useEffect(() => {
    if (contentRef.current) {
      contentRef.current.scrollTop = 0;
    }
  }, [activeTab]);

  const handleManualRefresh = async () => {
    try {
      await refreshAll(false);
      window.dispatchEvent(new CustomEvent('vasantham_manual_refresh'));
      toast.info('Showroom database synchronized successfully.', 'Refreshed');
    } catch (e) {
      toast.error('Could not refresh data: ' + e.message, 'Sync Error');
    }
  };

  // Fast initial app loading transition + surface Retry/Continue if startup takes > 5s
  useEffect(() => {
    if (!authLoading) {
      setInitialLoading(false);
      setLoadTakingLong(false);
      return undefined;
    }
    const timer = setTimeout(() => setLoadTakingLong(true), 5000);
    return () => clearTimeout(timer);
  }, [authLoading]);

  const verifyServerConnection = useCallback(async (isManualRetry = false) => {
    // the quiet 30-second check must not re-render the whole app twice each time: only show "checking" for a manual retry
    if (isManualRetry === true) setIsCheckingServer(true);
    try {
      const res = await api.checkHealth();
      if (res && (res.online || res.status === 'ok' || res.data?.online || res.data?.status === 'online')) {
        setIsOnline(true);
        const mode = res?.resourceProfile?.mode || res?.data?.resourceProfile?.mode;
        if (mode === 'lite' || mode === 'standard') {
          document.documentElement.setAttribute('data-perf-mode', mode);
          try { localStorage.setItem('vasantham_perf_mode', mode); } catch { /* ignore */ }
        }
        if (isManualRetry) {
          toast.success('Successfully connected to backend server!');
        }
      } else {
        setIsOnline(false);
      }
    } catch (e) {
      setIsOnline(false);
    } finally {
      if (isManualRetry === true) setIsCheckingServer(false);
    }
  }, [toast]);

  useEffect(() => {
    verifyServerConnection();
  }, [verifyServerConnection]);

  useVisiblePolling(() => verifyServerConnection(false), 60000, [verifyServerConnection]);

  // Sync server-stored WhatsApp status templates on login so every tab uses latest owner edits
  useEffect(() => {
    if (!user) return;
    api.getWhatsAppTemplates()
      .then((res) => {
        if (res?.success && res.data) saveStatusTemplates(res.data);
      })
      .catch((err) => {
        console.warn('Could not sync WhatsApp templates:', err?.message || err);
      });
  }, [user]);

  // Automatic Daily Auto-Backup on Desktop App Launch (Runs once daily after owner logs in)
  useEffect(() => {
    if (!user || !isOwner) return;

    const triggerStartupAutoBackup = async () => {
      try {
        const res = await api.runAutoBackup(false);
        if (res && res.success && !res.alreadyRanToday) {
          toast.success(`Daily Auto-Backup Completed! All records backed up to ${res.fileName}`);
        }
      } catch (err) {
        console.warn('Startup auto-backup error:', err);
      }
    };

    triggerStartupAutoBackup();
  }, [user, isOwner, toast]);

  // Prompt admin ONCE at the start of every month / year to generate the Showroom AI Report
  useEffect(() => {
    if (!user || !isOwner) return;

    const today = new Date();
    const currentMonthStr = today.toISOString().substring(0, 7); // 'YYYY-MM'
    const currentYearStr = today.getFullYear().toString(); // 'YYYY'
    const isJanuary = today.getMonth() === 0;

    const promptType = isJanuary ? 'yearly' : 'monthly';
    const storageKey = isJanuary
      ? `crm_ai_report_prompt_year_${currentYearStr}`
      : `crm_ai_report_prompt_month_${currentMonthStr}`;

    const hasSeen = localStorage.getItem(storageKey);
    if (!hasSeen) {
      // Delay slightly (1.2s) so the dashboard settles smoothly before presenting the prompt
      const timer = setTimeout(() => {
        setAiPromptInfo({
          type: promptType,
          period: isJanuary ? currentYearStr : currentMonthStr,
          monthName: today.toLocaleString('en-US', { month: 'long' }),
          year: currentYearStr,
          storageKey,
        });
      }, 1200);

      return () => clearTimeout(timer);
    }
  }, [user, isOwner]);

  const handleDismissAiPrompt = () => {
    if (aiPromptInfo?.storageKey) {
      localStorage.setItem(aiPromptInfo.storageKey, 'dismissed_' + Date.now());
    }
    setAiPromptInfo(null);
  };

  const handleAcceptAiPrompt = () => {
    if (aiPromptInfo?.storageKey) {
      localStorage.setItem(aiPromptInfo.storageKey, 'accepted_' + Date.now());
    }
    setAiReportModalConfig({
      reportType: aiPromptInfo?.type || 'monthly',
      month: aiPromptInfo?.period,
      year: aiPromptInfo?.year,
    });
    setAiPromptInfo(null);
    setShowAiReportModalFromPrompt(true);
  };

  // Developer Mode is strictly hidden by default
  const [devModeUnlocked, setDevModeUnlocked] = useState(false);
  const [headerClickCount, setHeaderClickCount] = useState(0);

  const handleHeaderTitleClick = () => {
    if (!isOwner) return;
    if (activeTab === 'settings' || activeTab === 'builder') {
      const nextCount = headerClickCount + 1;
      setHeaderClickCount(nextCount);

      if (nextCount >= 5) {
        setDevModeUnlocked(true);
        toast.success(
          '🔓 Developer Mode Activated for this session! Developer & Database Reset tools are now unlocked.',
          'Developer Mode'
        );
        setHeaderClickCount(0);
      } else if (nextCount >= 2) {
        toast.info(
          `Click ${5 - nextCount} more times to unlock Developer Mode (${nextCount}/5)`,
          'Developer Mode'
        );
      }
    }
  };

  const getHeaderInfo = () => {
    switch (activeTab) {
      case 'dashboard':
        return { title: 'Executive Dashboard', subtitle: 'Real-time sales revenue, conversion funnel, and team performance metrics' };
      case 'customers':
        return { title: 'Customer CRM & Leads', subtitle: 'Search, filter, and manage showroom customer profiles' };
      case 'quotations':
        return { title: 'Quotations', subtitle: 'Itemized quotes with area and wastage, discount approval, PDF and WhatsApp' };
      case 'reports':
        return { title: 'Reports & Export Center', subtitle: 'Generate, filter, preview, and export executive PDF reports' };
      case 'kpi':
        return { title: 'Daily Showroom KPI', subtitle: 'Track daily visitor footfall, quotations generated, and sales targets' };
      case 'followups':
        return { title: 'Follow-up Sheet', subtitle: 'Track pending customer follow-ups and schedule call logs' };
      case 'lost':
        return { title: 'Lost Sales Intel', subtitle: 'Analyze reasons for dropped quotations and competitor insights' };
      case 'referrers':
        return { title: 'Referrers & Commission', subtitle: 'Architects, engineers and masons who send customers: their leads, orders and the commission you owe' };
      case 'employees':
        return { title: 'Showroom Staff Management', subtitle: 'Manage sales executive profiles and showroom team' };
      case 'mobile-pairing':
        return { title: 'Mobile App Scanner Hub', subtitle: 'Pair mobile phones with Desktop CRM via live QR code scan' };
      case 'builder':
      case 'settings':
        return { title: 'Settings & System Configuration', subtitle: 'Showroom branding, CRM form schema, ID sequence, and data backup' };
      default:
        return { title: 'Dashboard', subtitle: 'Live showroom revenue and conversion tracking' };
    }
  };

  const headerInfo = getHeaderInfo();

  // only while the app starts: showing it during a sign-in attempt would reset the sign-in form and lose its error
  if (initialLoading) {
    return (
      <AppLoadingScreen
        statusMessage={
          isOnline
            ? 'Connecting to Vasantham CRM database...'
            : 'Starting local database & CRM services...'
        }
        isTakingLong={loadTakingLong}
        onRetry={() => verifyServerConnection(true)}
        onBypass={() => setInitialLoading(false)}
      />
    );
  }

  if (!user) {
    return <LoginPage />;
  }

  return (
    <div className="app-container">
      <Sidebar
        activeTab={activeTab}
        setActiveTab={(nextTab) => {
          if (nextTab === 'settings') setSettingsInitialTab('branding');
          setActiveTab(nextTab);
        }}
        onOpenMobileSimulator={() => setShowMobileSimulator(true)}
        onOpenBrandingModal={() => {
          setSettingsInitialTab('branding');
          setActiveTab('settings');
        }}
        onOpenPairingModal={() => setActiveTab('mobile-pairing')}
        onAddCustomer={() => setShowAddCustomerModal(true)}
      />

      <main className="app-main">
        <Header
          title={headerInfo.title}
          subtitle={headerInfo.subtitle}
          isOnline={isOnline}
          isChecking={isCheckingServer}
          onRetryConnection={() => verifyServerConnection(true)}
          onOpenPairingModal={canAccess('mobile-pairing') ? () => setActiveTab('mobile-pairing') : undefined}
          onTitleClick={handleHeaderTitleClick}
          onRefresh={handleManualRefresh}
          isRefreshing={isRefreshing}
          lastSyncTime={lastSyncTime}
          showTargetPill={isOwner}
          onOpenDashboard={() => setActiveTab('dashboard')}
          onAddCustomer={canAccess('customers') ? () => setShowAddCustomerModal(true) : undefined}
          onQuickNavigate={(tabId) => canAccess(tabId) && setActiveTab(tabId)}
        />

        {user.usesDefaultPassword && !passwordWarningDismissed && (
          <div className="password-warning" role="alert">
            <span>
              <strong>Change your password.</strong> This account uses a password that is built into the app, so others may know it.
              Set a private password here before signing in from a phone.
            </span>
            {canAccess('employees') ? (
              <button type="button" onClick={() => setActiveTab('employees')}>
                Open Employees
              </button>
            ) : (
              <span>Ask the owner to change it.</span>
            )}
            <button type="button" className="password-warning-close" onClick={dismissPasswordWarning} aria-label="Dismiss password warning" title="Dismiss">
              <X size={16} />
            </button>
          </div>
        )}

        <div className="app-content" ref={contentRef}>
          <div key={activeTab} className="tab-view-transition workspace-section">
          <ErrorBoundary fullScreen={false}>
            <Suspense
              fallback={
                <div className="tab-skeleton-pulse" style={{ padding: '16px 0', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  <div style={{ height: 84, borderRadius: 14, background: '#e2e8f0' }} />
                  <div style={{ height: 260, borderRadius: 14, background: '#f1f5f9', border: '1px solid #e2e8f0' }} />
                </div>
              }
            >
              {isEmployee && allowedMenus.length === 0 ? (
                <div
                  style={{
                    background: '#FFFFFF',
                    border: '1px solid #E2E8F0',
                    borderRadius: '16px',
                    padding: '40px 28px',
                    textAlign: 'center',
                    maxWidth: '480px',
                    margin: '48px auto',
                    boxShadow: '0 4px 20px rgba(15, 23, 42, 0.05)',
                  }}
                >
                  <h2 style={{ fontSize: '18px', fontWeight: '800', color: '#0F172A', margin: '0 0 8px' }}>
                    No Desktop Menu Access Assigned
                  </h2>
                  <p style={{ fontSize: '13.5px', color: '#64748B', margin: 0, lineHeight: '1.5' }}>
                    Your account does not currently have permission to view any desktop tabs. Please contact the Showroom Owner to enable menu access under Showroom Staff.
                  </p>
                </div>
              ) : (
                <>
                  {activeTab === 'dashboard' && canAccess('dashboard') && (
                    <ExecutiveDashboardView
                      onViewAll={(kind) => {
                        // 'overdue' -> follow-up sheet; 'wins' -> customers filtered to confirmed orders; 'deals' -> all customers
                        if (kind === 'overdue') {
                          if (canAccess('followups')) setActiveTab('followups');
                        } else if (kind === 'lost-sales') {
                          if (canAccess('lost')) setActiveTab('lost');
                        } else if (kind === 'referrers') {
                          if (canAccess('referrers')) setActiveTab('referrers');
                        } else if (canAccess('customers')) {
                          setStatus(kind === 'wins' ? 'Order Confirmed' : 'all');
                          setActiveTab('customers');
                        }
                      }}
                    />
                  )}

                  {activeTab === 'customers' && canAccess('customers') && (
                    <CustomerListTable
                      onAddCustomer={() => setShowAddCustomerModal(true)}
                      onEditCustomer={(customer) => setEditingCustomer(customer)}
                      onViewCustomer={(customer) => setViewingCustomer(customer)}
                    />
                  )}

                  {activeTab === 'quotations' && canAccess('quotations') && (
                    <QuotationsPanel
                      onOpenTemplateSettings={
                        canAccess('settings')
                          ? () => {
                              setSettingsInitialTab('quotation-template');
                              setActiveTab('settings');
                            }
                          : undefined
                      }
                    />
                  )}
                  {activeTab === 'reports' && canAccess('reports') && <ReportsView />}
                  {activeTab === 'kpi' && canAccess('kpi') && <DailyKpiView />}
                  {activeTab === 'followups' && canAccess('followups') && (
                    <FollowupSheetView onEditCustomer={(customer) => setEditingCustomer(customer)} />
                  )}
                  {activeTab === 'lost' && canAccess('lost') && (
                    <LostSalesView onNavigateTab={(tab) => canAccess(tab) && setActiveTab(tab)} />
                  )}
                  {activeTab === 'referrers' && canAccess('referrers') && <ReferrersView />}
                  {activeTab === 'employees' && canAccess('employees') && <EmployeeManagementView />}
                  {activeTab === 'mobile-pairing' && canAccess('mobile-pairing') && <MobilePairingView />}
                  {activeTab === 'builder' && canAccess('builder') && (
                    <SettingsView
                      initialTab="builder"
                      onOpenPairingModal={() => canAccess('mobile-pairing') && setActiveTab('mobile-pairing')}
                      devModeUnlocked={devModeUnlocked}
                      onUnlockDevMode={() => setDevModeUnlocked(true)}
                      onLockDevMode={() => {
                        setDevModeUnlocked(false);
                        toast.info('Developer Mode locked & hidden');
                      }}
                    />
                  )}
                  {activeTab === 'settings' && canAccess('settings') && (
                    <SettingsView
                      initialTab={settingsInitialTab}
                      onOpenPairingModal={() => canAccess('mobile-pairing') && setActiveTab('mobile-pairing')}
                      onOpenQuotations={() => canAccess('quotations') && setActiveTab('quotations')}
                      devModeUnlocked={devModeUnlocked}
                      onUnlockDevMode={() => setDevModeUnlocked(true)}
                      onLockDevMode={() => {
                        setDevModeUnlocked(false);
                        toast.info('Developer Mode locked & hidden');
                      }}
                    />
                  )}
                  {activeTab === 'sequence' && canAccess('sequence') && <SequenceConfigModal />}
                  {activeTab === 'versions' && canAccess('versions') && <FormVersionHistoryModal />}
                </>
              )}
          </Suspense>
          </ErrorBoundary>
          </div>
        </div>
      </main>

      <Suspense fallback={null}>
      {(showAddCustomerModal || editingCustomer) && (
        <CustomerFormModal
          customer={editingCustomer}
          onClose={() => {
            setShowAddCustomerModal(false);
            setEditingCustomer(null);
          }}
          onSuccess={() => {
            setShowAddCustomerModal(false);
            setEditingCustomer(null);
          }}
        />
      )}

      {viewingCustomer && (
        <CustomerDetailModal
          customer={viewingCustomer}
          onClose={() => setViewingCustomer(null)}
          onEdit={(customer) => {
            setViewingCustomer(null);
            setEditingCustomer(customer);
          }}
          onDelete={(id) => deleteCustomer(id)}
        />
      )}

      {showMobileSimulator && (
        <MobileSimulatorModal onClose={() => setShowMobileSimulator(false)} />
      )}

      {/* Admin Monthly/Yearly Start AI Intelligence Prompt */}
      {aiPromptInfo && activeTab === 'dashboard' && !showAddCustomerModal && !editingCustomer && !viewingCustomer && (
        <AiReportPromptModal
          promptInfo={aiPromptInfo}
          onGenerate={handleAcceptAiPrompt}
          onDismiss={handleDismissAiPrompt}
        />
      )}

      {/* Direct AI Report modal triggered from Start Prompt */}
      {showAiReportModalFromPrompt && (
        <AiLostSalesReportModal
          initialReportType={aiReportModalConfig?.reportType || 'monthly'}
          initialMonth={aiReportModalConfig?.month}
          initialYear={aiReportModalConfig?.year}
          onClose={() => {
            setShowAiReportModalFromPrompt(false);
            setAiReportModalConfig(null);
          }}
        />
      )}
      </Suspense>
    </div>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <ToneDownProvider>
        <ToastProvider>
          <AuthProvider>
            <BrandingProvider>
              <CustomerProvider>
                <FormBuilderProvider>
                  <MainAppContent />
                </FormBuilderProvider>
              </CustomerProvider>
            </BrandingProvider>
          </AuthProvider>
        </ToastProvider>
      </ToneDownProvider>
    </ErrorBoundary>
  );
}
