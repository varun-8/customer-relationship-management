import React, { useState, useEffect, useCallback, lazy, Suspense } from 'react';
import { useContentWidthRef } from './hooks/useContentWidthClasses';
import { Plus } from 'lucide-react';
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

// Code-split heavy views so they are only parsed/loaded when first opened (lower RAM + faster startup)
const SettingsView = lazy(() => import('./components/settings/SettingsView').then((m) => ({ default: m.SettingsView })));
const SequenceConfigModal = lazy(() => import('./components/settings/SequenceConfigModal').then((m) => ({ default: m.SequenceConfigModal })));
const FormVersionHistoryModal = lazy(() => import('./components/settings/FormVersionHistoryModal').then((m) => ({ default: m.FormVersionHistoryModal })));
const MobileSimulatorModal = lazy(() => import('./components/mobile-simulator/MobileSimulatorModal').then((m) => ({ default: m.MobileSimulatorModal })));
const DailyKpiView = lazy(() => import('./components/kpi/DailyKpiView').then((m) => ({ default: m.DailyKpiView })));
const LostSalesView = lazy(() => import('./components/lost-sales/LostSalesView').then((m) => ({ default: m.LostSalesView })));
const ExecutiveDashboardView = lazy(() => import('./components/dashboard/ExecutiveDashboardView').then((m) => ({ default: m.ExecutiveDashboardView })));
const FollowupSheetView = lazy(() => import('./components/followups/FollowupSheetView').then((m) => ({ default: m.FollowupSheetView })));
const EmployeeManagementView = lazy(() => import('./components/employees/EmployeeManagementView').then((m) => ({ default: m.EmployeeManagementView })));
const MobilePairingView = lazy(() => import('./components/mobile-pairing/MobilePairingView').then((m) => ({ default: m.MobilePairingView })));
const ReportsView = lazy(() => import('./components/reports/ReportsView').then((m) => ({ default: m.ReportsView })));
const AiReportPromptModal = lazy(() => import('./components/reports/AiReportPromptModal').then((m) => ({ default: m.AiReportPromptModal })));
const AiLostSalesReportModal = lazy(() => import('./components/lost-sales/AiLostSalesReportModal').then((m) => ({ default: m.AiLostSalesReportModal })));
const CustomerFormModal = lazy(() => import('./components/customer-crm/CustomerFormModal').then((m) => ({ default: m.CustomerFormModal })));
const CustomerDetailModal = lazy(() => import('./components/customer-crm/CustomerDetailModal').then((m) => ({ default: m.CustomerDetailModal })));

const MainAppContent = () => {
  const toast = useToast();
  const { user, isEmployee, isOwner, loading: authLoading } = useAuth();
  const [initialLoading, setInitialLoading] = useState(true);
  const [loadTakingLong, setLoadTakingLong] = useState(false);

  const [activeTab, setActiveTab] = useState('dashboard');
  const [showMobileSimulator, setShowMobileSimulator] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState(null);
  const [viewingCustomer, setViewingCustomer] = useState(null);
  const [showAddCustomerModal, setShowAddCustomerModal] = useState(false);

  // AI Prompt Box State (Triggers once at beginning of month/year upon admin login)
  const [aiPromptInfo, setAiPromptInfo] = useState(null);
  const [showAiReportModalFromPrompt, setShowAiReportModalFromPrompt] = useState(false);
  const [aiReportModalConfig, setAiReportModalConfig] = useState(null);

  // Automatically enforce allowed tab for employees
  useEffect(() => {
    if (isEmployee) {
      const allowed = ['customers', 'followups', 'mobile-pairing', 'lost'];
      if (!allowed.includes(activeTab)) {
        setActiveTab('customers');
      }
    }
  }, [isEmployee, activeTab]);

  // Server health monitoring
  const [isOnline, setIsOnline] = useState(true);
  const [isCheckingServer, setIsCheckingServer] = useState(false);
  const { deleteCustomer, refreshAll, isRefreshing, lastSyncTime, setStatus } = useCustomer();
  const contentRef = useContentWidthRef(); // adds cw-lt… classes so layouts adapt to the real content width
  const [refreshKey, setRefreshKey] = useState(0);

  const handleManualRefresh = async () => {
    try {
      await refreshAll(false);
      setRefreshKey((prev) => prev + 1);
      toast.info('Showroom database synchronized successfully.', 'Refreshed');
    } catch (e) {
      toast.error('Could not refresh data: ' + e.message, 'Sync Error');
    }
  };

  // Manage smooth initial app loading transition
  useEffect(() => {
    const minTimer = setTimeout(() => {
      if (!authLoading) {
        setInitialLoading(false);
      }
    }, 800);

    const longTimer = setTimeout(() => {
      setLoadTakingLong(true);
    }, 6000);

    return () => {
      clearTimeout(minTimer);
      clearTimeout(longTimer);
    };
  }, [authLoading]);

  useEffect(() => {
    if (!authLoading) {
      const timer = setTimeout(() => {
        setInitialLoading(false);
      }, 400);
      return () => clearTimeout(timer);
    }
  }, [authLoading]);

  const verifyServerConnection = useCallback(async (isManualRetry = false) => {
    setIsCheckingServer(true);
    try {
      const res = await api.checkHealth();
      if (res && (res.online || res.status === 'ok' || res.data?.online || res.data?.status === 'online')) {
        setIsOnline(true);
        if (isManualRetry) {
          toast.success('Successfully connected to backend server!');
        }
      } else {
        setIsOnline(false);
      }
    } catch (e) {
      setIsOnline(false);
    } finally {
      setIsCheckingServer(false);
    }
  }, [toast]);

  useEffect(() => {
    verifyServerConnection();
    const interval = setInterval(() => {
      verifyServerConnection();
    }, 30000);
    return () => clearInterval(interval);
  }, [verifyServerConnection]);

  // Automatic Daily Auto-Backup on Desktop App Launch (Runs once daily)
  useEffect(() => {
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
  }, [toast]);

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
      case 'reports':
        return { title: 'Reports & Export Center', subtitle: 'Generate, filter, preview, and export executive PDF reports' };
      case 'kpi':
        return { title: 'Daily Showroom KPI', subtitle: 'Track daily visitor footfall, quotations generated, and sales targets' };
      case 'followups':
        return { title: 'Follow-up Sheet', subtitle: 'Track pending customer follow-ups and schedule call logs' };
      case 'lost':
        return { title: 'Lost Sales Intel', subtitle: 'Analyze reasons for dropped quotations and competitor insights' };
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

  if (initialLoading || authLoading) {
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
        setActiveTab={setActiveTab}
        onOpenMobileSimulator={() => setShowMobileSimulator(true)}
        onOpenBrandingModal={() => setActiveTab('settings')}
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
          onOpenPairingModal={() => setActiveTab('mobile-pairing')}
          onTitleClick={handleHeaderTitleClick}
          onRefresh={handleManualRefresh}
          isRefreshing={isRefreshing}
          lastSyncTime={lastSyncTime}
        />

        <div className="app-content" ref={contentRef}>
          <div key={`${activeTab}-${refreshKey}`} className="tab-view-transition workspace-section">
          <Suspense fallback={null}>
            {activeTab === 'dashboard' && (
              <ExecutiveDashboardView
                onViewAll={(kind) => {
                  // 'overdue' -> follow-up sheet; 'wins' -> customers filtered to confirmed orders; 'deals' -> all customers
                  if (kind === 'overdue') {
                    setActiveTab('followups');
                  } else {
                    setStatus(kind === 'wins' ? 'Order Confirmed' : 'all');
                    setActiveTab('customers');
                  }
                }}
              />
            )}

            {activeTab === 'customers' && (
              <CustomerListTable
                onAddCustomer={() => setShowAddCustomerModal(true)}
                onEditCustomer={(customer) => setEditingCustomer(customer)}
                onViewCustomer={(customer) => setViewingCustomer(customer)}
              />
            )}

            {activeTab === 'reports' && <ReportsView />}
            {activeTab === 'kpi' && <DailyKpiView />}
            {activeTab === 'followups' && (
              <FollowupSheetView onEditCustomer={(customer) => setEditingCustomer(customer)} />
            )}
            {activeTab === 'lost' && <LostSalesView onNavigateTab={(tab) => setActiveTab(tab)} />}
            {activeTab === 'employees' && <EmployeeManagementView />}
            {activeTab === 'mobile-pairing' && <MobilePairingView />}
            {activeTab === 'builder' && (
              <SettingsView
                initialTab="builder"
                onOpenPairingModal={() => setActiveTab('mobile-pairing')}
                devModeUnlocked={devModeUnlocked}
                onUnlockDevMode={() => setDevModeUnlocked(true)}
                onLockDevMode={() => {
                  setDevModeUnlocked(false);
                  toast.info('Developer Mode locked & hidden');
                }}
              />
            )}
            {activeTab === 'settings' && (
              <SettingsView
                initialTab="branding"
                onOpenPairingModal={() => setActiveTab('mobile-pairing')}
                devModeUnlocked={devModeUnlocked}
                onUnlockDevMode={() => setDevModeUnlocked(true)}
                onLockDevMode={() => {
                  setDevModeUnlocked(false);
                  toast.info('Developer Mode locked & hidden');
                }}
              />
            )}
            {activeTab === 'sequence' && <SequenceConfigModal />}
            {activeTab === 'versions' && <FormVersionHistoryModal />}
          </Suspense>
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
      {aiPromptInfo && (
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
