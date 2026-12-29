import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { StatusBar, View, ActivityIndicator, Platform, AppState, BackHandler } from 'react-native';
import { Text } from './src/ui/Text';
import Ionicons from '@expo/vector-icons/Ionicons';
import { apiClient, FALLBACK_SCHEMA } from './src/api/client';
import { PROFILES } from './src/components/profile/ProfileSelectorModal';
import { MobileFollowupLogModal } from './src/components/followups/MobileFollowupLogModal';
import { ReferrerQuickAddModal } from './src/components/referrers/ReferrerQuickAddModal';
import { MobileLostSaleModal } from './src/components/lost-sales/MobileLostSaleModal';
import { WhatsAppTemplateModal } from './src/components/WhatsAppTemplateModal';
import { MobileShiftKpiModal } from './src/components/kpi/MobileShiftKpiModal';
import { MobileQrScannerModal } from './src/components/pairing/MobileQrScannerModal';
import { MobileLoginScreen } from './src/components/auth/MobileLoginScreen';
import { MobileSettingsModal } from './src/components/settings/MobileSettingsModal';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from './src/ui/Button';
import { BottomNav } from './src/components/layout/BottomNav';
import { AppHeader, HEADER_TOP_COLOR } from './src/components/layout/AppHeader';
import { useToast } from './src/ui/Toast';
import { useAutoReconnect, useNetworkWatch } from './src/api/useAutoReconnect';
import { ListItemIn } from './src/ui/motion';
import { toLocalDateStr } from './src/utils/date';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { LeadTableRow, sortLeads, nextSort, SORT_DEFAULT } from './src/components/leads/LeadTable';
import { getRecordData, isSameStaff } from './src/utils/records';
import { IconButton } from './src/ui/IconButton';
import { SECTIONS } from './src/constants/leadSections';
import { formatStatusLabel, getStatusBadgeStyle, buildNewLeadDefaults } from './src/utils/leadHelpers';
import { LeadSuccessCelebrationModal } from './src/components/celebration/LeadSuccessCelebrationModal';
import { LeadUpdateSuccessModal } from './src/components/celebration/LeadUpdateSuccessModal';
import { LogoutConfirmationModal } from './src/components/auth/LogoutConfirmationModal';
import { LeadCard } from './src/components/leads/LeadCard';
import { LeadDetailScreen } from './src/screens/LeadDetailScreen';
import { LeadFormScreen } from './src/screens/LeadFormScreen';
import { FollowupsScreen } from './src/screens/FollowupsScreen';
import { LeadsListScreen } from './src/screens/LeadsListScreen';
import { StyleSheet } from 'react-native';
import { useLeadForm } from './src/hooks/useLeadForm';
import { useConnectionActions } from './src/hooks/useConnectionActions';
import { useWhatsAppSender } from './src/hooks/useWhatsAppSender';
import { useDataLoaders } from './src/hooks/useDataLoaders';
import { useLiveEvents } from './src/hooks/useLiveEvents';

const APP_LOGO = require('./assets/logo.png');

export default function App() {
  const toast = useToast();
  const insets = useSafeAreaInsets();
  // Mobile Startup Connection & Role Authentication State
  const [isPairedState, setIsPairedState] = useState(null); // null (checking) | true | false
  const [authRoleState, setAuthRoleState] = useState(null); // null (role select) | 'sales_executive'

  const [activeScreen, setActiveScreen] = useState('list'); // 'list' | 'followups' | 'add' | 'detail'
  const [editingCustomerId, setEditingCustomerId] = useState(null);
  const [formSection, setFormSection] = useState('contact');
  const [formSchema, setFormSchema] = useState(FALLBACK_SCHEMA);
  const [branding, setBranding] = useState({
    appName: 'Vasantham CRM',
    appShortName: 'Vasantham',
    tagline: 'Tiles & Sanitary Wares CRM',
    logoType: 'image',
    logoIcon: 'Box',
    logoImage: '',
    primaryColor: '#2563EB',
  });
  const [customers, setCustomers] = useState([]);
  const [selectedCustomer, setSelectedCustomer] = useState(null);
  const [formData, setFormData] = useState({});
  const [showReferrerAdd, setShowReferrerAdd] = useState(false);
  const [errors, setErrors] = useState({});
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [leadView, setLeadView] = useState('table'); // 'table' | 'cards' (remembered on this phone)
  const [leadSort, setLeadSort] = useState(SORT_DEFAULT);

  useEffect(() => {
    AsyncStorage.getItem('vasantham_leads_view')
      .then((v) => v === 'cards' && setLeadView('cards'))
      .catch(() => {});
  }, []);

  const changeLeadView = (view) => {
    setLeadView(view);
    AsyncStorage.setItem('vasantham_leads_view', view).catch(() => {});
  };
  const handleSortLeads = useCallback((key) => setLeadSort((current) => nextSort(current, key)), []);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [isOnline, setIsOnline] = useState(true);
  // true while the signed-in account still uses a password that is built into the app
  const [passwordWarning, setPasswordWarning] = useState(false);
  const [existingCustomerAlert, setExistingCustomerAlert] = useState(null);
  const [checkingMobilePhone, setCheckingMobilePhone] = useState(false);

  // Active Staff / Owner Profile State
  const [profiles, setProfiles] = useState(PROFILES);
  const [currentProfile, setCurrentProfile] = useState(PROFILES[0]);
  const isOwner = currentProfile?.role === 'owner';
  const [showLogoutModal, setShowLogoutModal] = useState(false);
  const [ownerStaffFilter, setOwnerStaffFilter] = useState('all');

  // Follow-up Management State
  const [followups, setFollowups] = useState([]);
  const [followupCounts, setFollowupCounts] = useState({ today: 0, upcoming: 0, overdue: 0, hot: 0, total: 0 });
  const [followupTab, setFollowupTab] = useState('today');
  const [followupTempFilter, setFollowupTempFilter] = useState('all');
  const [loadingFollowups, setLoadingFollowups] = useState(false);
  const [loggingFollowupItem, setLoggingFollowupItem] = useState(null);
  const [markingLostItem, setMarkingLostItem] = useState(null);

  // Celebration Animation Modal State
  const [showOrderCelebration, setShowOrderCelebration] = useState(false);
  const [celebrationData, setCelebrationData] = useState(null);
  const [updatedLeadModal, setUpdatedLeadModal] = useState({ visible: false, leadName: '', customerId: '', customer: null });
  const [whatsAppModalCustomer, setWhatsAppModalCustomer] = useState(null);

  // Server IP & Diagnostic Settings Modal
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [showQrScanner, setShowQrScanner] = useState(false);
  const [autoDetecting, setAutoDetecting] = useState(false);
  const [serverHost, setServerHost] = useState('');
  const [connectionStatus, setConnectionStatus] = useState(null);
  const [testingConn, setTestingConn] = useState(false);

  // Daily KPI State
  const [showKpiModal, setShowKpiModal] = useState(false);
  const [kpiStaff, setKpiStaff] = useState('');
  const [kpiVisits, setKpiVisits] = useState('0');
  const [kpiQuotes, setKpiQuotes] = useState('0');
  const [kpiOrders, setKpiOrders] = useState('0');
  const [kpiFollowups, setKpiFollowups] = useState('0');
  const [kpiTotalBills, setKpiTotalBills] = useState('0');
  const [kpiSalesValue, setKpiSalesValue] = useState('0');
  const [kpiOldCustomers, setKpiOldCustomers] = useState(false);
  const [kpiEngineerCalls, setKpiEngineerCalls] = useState(false);
  const [kpiCrossSell, setKpiCrossSell] = useState(false);
  const [kpiNotes, setKpiNotes] = useState('');
  const [submittingKpi, setSubmittingKpi] = useState(false);

  const [startupMessage, setStartupMessage] = useState('');
  const searchTimeoutRef = useRef(null);
  const previousStepRef = useRef(0);
  const stepDirectionRef = useRef('right');
  const searchRef = useRef('');
  const staffOptionsRef = useRef([]);
  const sigRef = useRef({ customers: '', followups: '', schema: '', branding: '' });
  const syncingRef = useRef(false);
  // One slow or dropped request is common on Wi-Fi: only show "offline" after two failed refreshes in a row.
  const failuresRef = useRef(0);
  const reportOnline = useCallback((online) => {
    if (online) { failuresRef.current = 0; setIsOnline(true); return; }
    failuresRef.current += 1;
    if (failuresRef.current >= 2) setIsOnline(false);
  }, []);

  const handleSearchChange = (text) => {
    setSearch(text);
    searchRef.current = text;
    if (searchTimeoutRef.current) {
      clearTimeout(searchTimeoutRef.current);
    }
    searchTimeoutRef.current = setTimeout(() => {
      loadCustomers(text);
    }, 250);
  };

  // Sign the saved user back in once the desktop is reachable
  const restoreSession = useCallback(async () => {
    const savedRole = await apiClient.getSavedAuthRole();
    const savedUser = await apiClient.getSavedUser();
    if (savedRole !== 'owner' && savedRole !== 'employee' && savedRole !== 'sales_executive') return;
    if (!(await apiClient.getToken())) return; // no sign-in key: ask for the password
    setPasswordWarning(Boolean(savedUser?.usesDefaultPassword));
    if (savedUser) {
      const isOwner = savedUser.role === 'owner' || savedUser.role === 'admin' || savedRole === 'owner';
      setCurrentProfile({
        id: isOwner ? 'owner' : `staff_${savedUser._id}`,
        name: savedUser.name,
        email: savedUser.email,
        role: isOwner ? 'owner' : 'employee',
        phone: savedUser.phone || '',
        icon: isOwner ? '👑' : '💼',
        roleTitle: isOwner ? 'Showroom Owner' : 'Sales Executive',
        subtitle: isOwner ? 'Full Showroom Command' : 'Showroom Sales & Leads',
        color: isOwner ? '#B45309' : '#2563EB',
        bg: isOwner ? '#FFFBEB' : '#EFF6FF',
        border: isOwner ? '#FDE68A' : '#BFDBFE',
      });
    }
    setAuthRoleState(savedRole === 'owner' ? 'owner' : 'employee');
  }, []);

  // Initial connection check on app startup
  useEffect(() => {
    let isMounted = true;
    const checkInitialPairing = async () => {
      try {
        const checkRes = await apiClient.checkIsPairedAndOnline((message) => isMounted && setStartupMessage(message));
        if (checkRes && checkRes.isPaired) {
          if (checkRes.host) setServerHost(checkRes.host);
          if (isMounted) {
            setIsPairedState(true);
            setIsOnline(true);
            setShowQrScanner(false);
          }
          await restoreSession();
        } else {
          // If connection is not made on startup, open scanner automatically
          if (isMounted) {
            setIsPairedState(false);
            setIsOnline(false);
            setShowQrScanner(true);
          }
        }
      } catch (e) {
        if (isMounted) {
          setIsPairedState(false);
          setIsOnline(false);
          setShowQrScanner(true);
        }
      }
    };
    checkInitialPairing();

    return () => {
      isMounted = false;
    };
  }, []);

  const handleConnectedServer = useCallback(async (connectedHost) => {
    const resolvedHost = Array.isArray(connectedHost) ? connectedHost[0] : connectedHost;
    if (resolvedHost && typeof resolvedHost === 'string') {
      setServerHost(resolvedHost);
      await apiClient.setApiBase(resolvedHost);
      await apiClient.setPairedStatus(true);
    }
    setIsPairedState(true);
    setIsOnline(true);
    setShowQrScanner(false);
    // Restore an existing valid session if present; otherwise the login screen shows
    await restoreSession();
  }, [restoreSession]);

  const handleLoginSuccess = useCallback(async ({ role, profile, user, token }) => {
    try {
      setPasswordWarning(Boolean(user?.usesDefaultPassword));
      const activeRole = role || (profile?.role === 'owner' ? 'owner' : 'employee');
      setAuthRoleState(activeRole);
      if (profile) {
        setCurrentProfile(profile);
      }
      // via the ref: initData is declared further down, so it must not appear in this dependency list
      await initDataRef.current(true);
    } catch (e) {
      toast.error(e?.message || 'Signed in, but could not load showroom data. Pull down to retry.');
    }
  }, [toast]);

  const handleDisconnectServer = useCallback(async () => {
    try {
      await apiClient.clearPairing();
    } catch (e) {
      console.warn('Error clearing pairing state:', e?.message || e);
    } finally {
      setIsPairedState(false);
      setAuthRoleState(null);
    }
  }, []);

  // everything belonging to the signed-in person leaves the screen when they are signed out
  const clearSession = () => {
    setAuthRoleState(null);
    setActiveScreen('list');
    setEditingCustomerId(null);
    setSelectedCustomer(null);
    setFormData({});
    setErrors({});
    setCustomers([]);
    setFollowups([]);
    sigRef.current = { ...sigRef.current, customers: '', customerList: null, followups: '' };
    setShowLogoutModal(false);
    setShowSettingsModal(false);
    setShowKpiModal(false);
    setLoggingFollowupItem(null);
    setMarkingLostItem(null);
    setWhatsAppModalCustomer(null);
    setPasswordWarning(false);
  };

  const handleLogoutRole = async () => {
    setShowLogoutModal(false);
    try {
      await apiClient.logout();
    } catch (e) {
      console.warn('Logout cleanup warning:', e?.message || e);
    } finally {
      clearSession();
    }
  };

  // The desktop stopped accepting this sign-in (password changed there, account switched off, or expired)
  const clearSessionRef = useRef(clearSession);
  clearSessionRef.current = clearSession;
  useEffect(
    () =>
      apiClient.onAuthRequired(async (message) => {
        try {
          await apiClient.logout();
        } catch (e) {
          console.warn('Auth expiry cleanup warning:', e?.message || e);
        } finally {
          clearSessionRef.current();
          toast.warning(message);
        }
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  // Periodic Device Heartbeat Registration on Desktop Server
  useEffect(() => {
    if (!authRoleState) return;
    apiClient.sendDeviceHeartbeat(currentProfile, 'Mobile CRM Online');

    const interval = setInterval(() => {
      if (isOnline && authRoleState) {
        apiClient.sendDeviceHeartbeat(currentProfile, 'Active Session');
      }
    }, 20000);

    return () => clearInterval(interval);
  }, [currentProfile, isOnline, authRoleState]);

  const { queue, initData, loadBranding, loadCustomers, loadFollowups, loadFormSchema, loadStaffProfiles } = useDataLoaders({ currentProfile, followupTab, searchRef, setBranding, setCurrentProfile, setCustomers, setFollowupCounts, setFollowups, setFormSchema, setIsOnline: reportOnline, setLoading, setLoadingFollowups, setProfiles, sigRef, staffOptionsRef });

  // Lightweight sync: only the data that changes during a shift (leads + follow-ups).
  // Search-aware, silent (no spinners) and never overlaps a previous sync.
  const syncLiveData = useCallback(async () => {
    if (syncingRef.current) return;
    syncingRef.current = true;
    try {
      const staff = currentProfile?.role === 'owner' ? 'all' : (currentProfile?.name || 'all');
      await Promise.allSettled([
        loadCustomers(searchRef.current),
        loadFollowups(followupTab, 'all', staff, true),
      ]);
    } finally {
      syncingRef.current = false;
    }
  }, [loadCustomers, loadFollowups, followupTab, currentProfile]);

  // Keep latest callbacks in refs so the polling effect is never torn down (and never re-shows the full loader)
  const syncLiveRef = useRef(syncLiveData);
  const initDataRef = useRef(initData);
  syncLiveRef.current = syncLiveData;
  initDataRef.current = initData;

  const handleAutoConnected = async (host) => {
    setServerHost(host);
    setIsOnline(true);
    if (isPairedState === false) {
      setShowQrScanner(false);
      await restoreSession();
      setIsPairedState(true);
    } else if (authRoleState) {
      initDataRef.current(false);
    }
    toast.success('Connected to the desktop CRM');
  };
  // Shift reports saved while the desktop was unreachable are sent as soon as it is back
  const flushingKpiRef = useRef(false);
  useEffect(() => {
    if (!isOnline || !authRoleState || flushingKpiRef.current) return undefined;
    let cancelled = false;
    (async () => {
      flushingKpiRef.current = true;
      try {
        const raw = await AsyncStorage.getItem('@offline_kpi_reports');
        const queue = raw ? JSON.parse(raw) : [];
        if (!Array.isArray(queue) || queue.length === 0) return;
        const keep = [];
        let sent = 0;
        for (const item of queue) {
          if (cancelled) { keep.push(item); continue; }
          const { timestamp, ...payload } = item;
          const res = await apiClient.submitDailyKPI(payload);
          if (res?.success) sent += 1;
          else if (/can't reach/i.test(String(res?.message || ''))) keep.push(item); // still offline: try again later
          // any other answer means the desktop refused it for good, so it is dropped instead of retried forever
        }
        if (keep.length) await AsyncStorage.setItem('@offline_kpi_reports', JSON.stringify(keep));
        else await AsyncStorage.removeItem('@offline_kpi_reports');
        if (sent > 0 && !cancelled) toast.success(sent === 1 ? 'Saved shift report sent to the desktop' : `${sent} saved shift reports sent to the desktop`);
      } catch (e) {
        console.warn('Could not send saved shift reports:', e.message);
      } finally {
        flushingKpiRef.current = false;
      }
    })();
    return () => { cancelled = true; };
  }, [isOnline, authRoleState]);

  const autoConnect = useAutoReconnect(isPairedState === false || (isPairedState === true && !isOnline), handleAutoConnected);

  // Foreground-only live SSE listener: refreshes shifted data instantly while on showroom Wi-Fi
  const handleLiveTopics = useCallback((topics) => {
    if (!authRoleState || !Array.isArray(topics)) return;
    const has = (t) => topics.includes(t) || topics.includes('general');
    if (has('customers') || has('followups') || has('quotations') || has('lost-sales')) {
      syncLiveRef.current();
    }
    if (has('branding')) loadBranding();
    if (has('form') || has('forms')) loadFormSchema();
    if (has('users') || has('staff')) loadStaffProfiles();
  }, [authRoleState, loadBranding, loadFormSchema, loadStaffProfiles]);

  useLiveEvents(handleLiveTopics, { enabled: Boolean(authRoleState && isPairedState && isOnline) });

  // Network switched while connected: check the desktop at once, and start searching if it has moved
  useNetworkWatch(isPairedState === true && isOnline, async () => {
    if (!(await apiClient.isServerReachable())) setIsOnline(false);
    else if (authRoleState) syncLiveRef.current();
  });

  useEffect(() => {
    if (!authRoleState) return;

    // 1. Full load once after authentication
    initDataRef.current(true);

    let fastTimer = null;
    let slowTimer = null;
    const startTimers = () => {
      if (!fastTimer) fastTimer = setInterval(() => syncLiveRef.current(), 20000);
      // Branding, form schema and staff list rarely change: refresh them once a minute
      if (!slowTimer) {
        slowTimer = setInterval(() => {
          Promise.allSettled([loadBranding(), loadFormSchema(), loadStaffProfiles()]);
        }, 60000);
      }
    };
    const stopTimers = () => {
      clearInterval(fastTimer);
      clearInterval(slowTimer);
      fastTimer = null;
      slowTimer = null;
    };

    if (AppState.currentState === 'active') startTimers();

    // 2. Pause polling while backgrounded (saves battery/data) and resync on return
    const appStateSub = AppState.addEventListener('change', (nextAppState) => {
      if (nextAppState === 'active') {
        initDataRef.current(false);
        startTimers();
      } else {
        stopTimers();
      }
    });

    return () => {
      appStateSub.remove();
      stopTimers();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authRoleState]);

  // Opening the form pulls the latest published schema, so Form Builder changes show up straight away
  useEffect(() => {
    if (activeScreen === 'add' && authRoleState) loadFormSchema();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeScreen]);

  // Pre-fill a NEW lead with the form's defaults; anything already typed is kept
  useEffect(() => {
    if (activeScreen !== 'add' || editingCustomerId) return;
    setFormData((prev) => ({ ...buildNewLeadDefaults(formSchema, currentProfile), ...prev }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeScreen, editingCustomerId, formSchema]);

  // When active screen switches to followups or list, immediately refresh live counts & records
  useEffect(() => {
    if (!authRoleState) return;
    if (activeScreen === 'followups') {
      loadFollowups();
    } else if (activeScreen === 'list') {
      loadCustomers(search);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeScreen, authRoleState]);

  // When profile changes, re-fetch followups for that staff member
  const currentStaffKey = `${currentProfile?.role}_${currentProfile?.id || currentProfile?.name || 'all'}`;
  useEffect(() => {
    if (!authRoleState) return;
    loadFollowups();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentStaffKey, authRoleState]);

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      await Promise.allSettled([
        loadBranding(),
        loadFormSchema(),
        loadStaffProfiles(),
        loadCustomers(search),
        loadFollowups(),
      ]);
    } catch (err) {
      console.warn('Pull-to-refresh note:', err.message);
    } finally {
      setRefreshing(false);
    }
  };

  const handleSelectCustomer = (item) => {
    setSelectedCustomer(item);
    setActiveScreen('detail');
  };

  const renderLeadItem = useCallback(
    ({ item, index }) => (
      <ListItemIn index={index}>
        <LeadCard item={item} onSelect={handleSelectCustomer} onWhatsApp={setWhatsAppModalCustomer} />
      </ListItemIn>
    ),
    []
  );

  const renderLeadTableItem = useCallback(
    ({ item, index }) => (
      <ListItemIn index={index}>
        <LeadTableRow item={item} index={index} onSelect={handleSelectCustomer} getStatusStyle={getStatusBadgeStyle} formatStatus={formatStatusLabel} />
      </ListItemIn>
    ),
    []
  );

  // ALWAYS clears the edit link: a "new" lead must never save over the customer edited before it
  const openNewLead = () => {
    setEditingCustomerId(null);
    setFormData({});
    setErrors({});
    setExistingCustomerAlert(null);
    setFormSection('contact');
    setActiveScreen('add');
  };

  const closeLeadForm = () => {
    const wasEditing = Boolean(editingCustomerId);
    setEditingCustomerId(null);
    setFormData({});
    setErrors({});
    setExistingCustomerAlert(null);
    setActiveScreen(wasEditing && selectedCustomer ? 'detail' : 'list');
  };

  // Android hardware/gesture Back: step back inside the app instead of closing it (pop-ups handle their own)
  useEffect(() => {
    if (Platform.OS !== 'android') return undefined;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!authRoleState) return false;
      if (activeScreen === 'add') {
        closeLeadForm();
        return true;
      }
      if (activeScreen === 'detail' || activeScreen === 'followups') {
        setActiveScreen('list');
        return true;
      }
      return false; // on the Leads screen Back leaves the app, as Android users expect
    });
    return () => subscription.remove();
  }, [activeScreen, authRoleState, editingCustomerId, selectedCustomer]);

  const handleEditCustomer = (customer) => {
    if (!customer) return;
    const customerData = customer.data instanceof Map ? Object.fromEntries(customer.data) : (customer.data || customer);
    setFormData({ ...customerData });
    setEditingCustomerId(customer._id || customer.customerId);
    setErrors({});
    setExistingCustomerAlert(null);
    setFormSection('contact');
    setActiveScreen('add');
  };

  const { openWhatsApp } = useWhatsAppSender({ branding, currentProfile, setWhatsAppModalCustomer });

  const { handleAutoDetect, handleQrConnected, handleTestConnection } = useConnectionActions({ currentProfile, initData, loadBranding, loadCustomers, loadFormSchema, loadStaffProfiles, serverHost, setAutoDetecting, setConnectionStatus, setIsOnline, setIsPairedState, setServerHost, setShowQrScanner, setShowSettingsModal, setTestingConn });

  const { handleCreateCustomer, handleFieldChange, validateCurrentSection } = useLeadForm({ currentProfile, editingCustomerId, errors, formData, formSchema, loadCustomers, loadFollowups, profiles, setActiveScreen, setCelebrationData, setCheckingMobilePhone, setEditingCustomerId, setErrors, setExistingCustomerAlert, setFormData, setFormSection, setIsOnline, setMarkingLostItem, setShowOrderCelebration, setSubmitting, setUpdatedLeadModal, toast });

  const loadTodayMobileKpi = async (targetStaff = null) => {
    try {
      const today = toLocalDateStr();
      const defaultStaff = profiles.find((p) => p.role === 'employee')?.name || '';
      const staffParam = targetStaff || (currentProfile.role === 'employee' ? currentProfile.name : (kpiStaff || defaultStaff));
      const res = await apiClient.getKPIAutoFill({ date: today, staffName: staffParam });
      if (res && res.success && res.data) {
        const auto = res.data.autoValues || {};
        setKpiVisits(String(auto.walkins?.visits || 0));
        setKpiQuotes(String(auto.walkins?.quotes || 0));
        setKpiOrders(String(auto.walkins?.orders || 0));
        setKpiFollowups(String(auto.followUpsCount || 0));
        setKpiTotalBills(String(auto.ordersCount || 0));
        setKpiSalesValue(String(auto.salesValue || 0));
        setKpiOldCustomers(Boolean(auto.oldCustomers));
        setKpiEngineerCalls(Boolean(auto.engineerCalls));
        setKpiCrossSell(Boolean(auto.crossSell));
      }
    } catch (e) {
      console.warn('KPI auto-fetch error:', e?.message || e);
      toast.warning('Could not auto-fill today’s KPI from the desktop CRM.');
    }
  };

  const activeFields = (formSchema?.fields || []).filter((f) => f.active);

  // Filter customers by employee (for Owner) or type (for Employee) - matches Desktop directory
  const filteredCustomers = useMemo(
    () =>
      customers.filter((c) => {
        const d = getRecordData(c);
        // Owner: optionally narrowed to one salesperson
        if (currentProfile.role === 'owner') {
          return ownerStaffFilter === 'all' || isSameStaff(d.salesperson, ownerStaffFilter);
        }
        // Employee: own leads, optionally by customer type
        if (currentProfile.role === 'employee') {
          if (!isSameStaff(d.salesperson, currentProfile.name)) return false;
          return typeFilter === 'all' || d.customerType === typeFilter;
        }
        return true;
      }),
    [customers, currentProfile, ownerStaffFilter, typeFilter]
  );
  const tableLeads = useMemo(() => sortLeads(filteredCustomers, leadSort), [filteredCustomers, leadSort]);

  // Calculate Metrics from active non-lost pipeline (scoped by role)
  const totalPipeline = customers.reduce((acc, c) => {
    const d = c.data instanceof Map ? Object.fromEntries(c.data) : (c.data || c);
    const s = (d.status || c.status || '').toLowerCase();
    if (s.includes('lost')) return acc;
    if (currentProfile?.role === 'employee') {
      if (!isSameStaff(d.salesperson, currentProfile.name)) return acc;
    }
    return acc + (Number(d.quotationValue) || Number(d.tileBudget) || 0);
  }, 0);

  // customer type is information, not a warning: always neutral
  const getBadgeStyle = () => ({ bg: '#F1F5F9', text: '#334155', border: '#E2E8F0' });

  const currentSectionIndex = SECTIONS.findIndex((s) => s.id === formSection);
  if (previousStepRef.current !== currentSectionIndex) {
    stepDirectionRef.current = currentSectionIndex > previousStepRef.current ? 'right' : 'left';
    previousStepRef.current = currentSectionIndex;
  }

  // 1. Loading check on app startup
  if (isPairedState === null) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#F8FAFC' }}>
        <ActivityIndicator size="large" color="#2563EB" />
        <Text style={{ marginTop: 14, fontSize: 14, fontWeight: '700', color: '#475569' }}>
          Connecting to Vasantham CRM Desktop...
        </Text>
        {startupMessage ? (
          <Text style={{ marginTop: 6, fontSize: 12, fontWeight: '500', color: '#64748B' }}>{startupMessage}</Text>
        ) : null}
      </View>
    );
  }

  // 2. If NOT paired/connected to Desktop -> Show Minimalist QR Scanner Directly
  if (isPairedState === false) {
    return (
      <View style={{ flex: 1, backgroundColor: '#F8FAFC' }}>
        <MobileQrScannerModal
          visible={true}
          isMainScreen={true}
          autoStatus={autoConnect}
          onConnected={handleConnectedServer}
        />
      </View>
    );
  }

  // 3. If Paired but NO Role Selected -> Show Credential Login Gate
  if (authRoleState === null) {
    return (
      <View style={{ flex: 1, backgroundColor: '#F8FAFC' }}>
        <MobileLoginScreen
          onLoginSuccess={handleLoginSuccess}
          onDisconnectServer={handleDisconnectServer}
          onOpenQrScanner={() => setShowQrScanner(true)}
          serverHost={serverHost}
        />
        <MobileQrScannerModal
          visible={showQrScanner}
          onClose={() => setShowQrScanner(false)}
          onConnected={handleConnectedServer}
        />
      </View>
    );
  }

  // 4. Sales Executive Role -> Render Full CRM Application
  return (
    <View style={styles.safeArea}>
        <StatusBar
          barStyle="light-content"
          backgroundColor={HEADER_TOP_COLOR}
          translucent={false}
        />
      <View style={{ height: Math.max(insets.top, Platform.OS === 'android' ? (StatusBar.currentHeight || 0) : 0) || 28, backgroundColor: HEADER_TOP_COLOR }} />

      {/* Top Universal Showroom Navigation Header (adaptive) */}
      <AppHeader
        title={
          activeScreen === 'add'
            ? (editingCustomerId ? 'Edit Lead' : 'New Customer')
            : activeScreen === 'detail'
              ? 'Customer Profile'
              : (branding.appShortName || branding.appName || 'Vasantham')
        }
        logoSource={
          branding.logoImage && branding.logoImage.trim() !== '' ? { uri: branding.logoImage } : APP_LOGO
        }
        showBack={activeScreen === 'add' || activeScreen === 'detail'}
        backLabel={activeScreen === 'add' && !editingCustomerId ? 'Leads' : 'Back'}
        onBack={activeScreen === 'add' ? closeLeadForm : () => setActiveScreen('list')}
        isOnline={isOnline}
        refreshing={refreshing}
        onRefresh={onRefresh}
        onOpenSettings={() => setShowSettingsModal(true)}
        userName={currentProfile?.name || ''}
        isOwner={isOwner}
      />

      {passwordWarning && isOnline && activeScreen === 'list' ? (
        <View style={styles.passwordBanner}>
          <Ionicons name="key-outline" size={16} color="#92400E" />
          <Text style={styles.passwordBannerText} numberOfLines={2}>
            Built-in password in use. Change it on the desktop under Employees; it applies here too.
          </Text>
          <IconButton icon="close" look="plain" size={30} color="#92400E" label="Dismiss password reminder" onPress={() => setPasswordWarning(false)} />
        </View>
      ) : null}

      {/* Offline banner: the app keeps looking for the desktop by itself */}
      {!isOnline && (
        <View style={styles.offlineBanner}>
          <View style={styles.offlineTop}>
            <View style={styles.offlineIcon}><Ionicons name="cloud-offline-outline" size={16} color="#B45309" /></View>
            <View style={{ flex: 1 }}>
              <Text style={styles.offlineTitle}>Can't reach your showroom computer</Text>
              <Text style={styles.offlineSub} numberOfLines={1}>
                {autoConnect?.message || 'Reconnecting automatically. Your data stays on screen.'}
              </Text>
            </View>
          </View>
          <View style={styles.offlineActions}>
            <Button
              title="Retry now"
              icon="refresh-outline"
              size="sm"
              onPress={async () => {
                failuresRef.current = 0;
                try {
                  if (await apiClient.isServerReachable()) {
                    setIsOnline(true);
                    syncLiveRef.current();
                  } else {
                    toast.info?.('Still not reachable. Make sure the desktop CRM is running on the same Wi-Fi.');
                  }
                } catch (e) {
                  toast.warning?.(e?.message || 'Could not reach the desktop CRM.');
                }
              }}
            />
            <Button title="Scan QR" icon="qr-code-outline" size="sm" variant="outline" tone="neutral" onPress={() => setShowQrScanner(true)} />
            <Button title="Fix IP" size="sm" variant="outline" tone="neutral" onPress={() => setShowSettingsModal(true)} />
          </View>
        </View>
      )}

      {activeScreen === 'list' && (
        <LeadsListScreen changeLeadView={changeLeadView} currentProfile={currentProfile} customers={customers} filteredCustomers={filteredCustomers} followupCounts={followupCounts} handleSearchChange={handleSearchChange} handleSortLeads={handleSortLeads} isOnline={isOnline} leadSort={leadSort} leadView={leadView} loadCustomers={loadCustomers} loadFollowups={loadFollowups} loading={loading} onRefresh={onRefresh} ownerStaffFilter={ownerStaffFilter} profiles={profiles} refreshing={refreshing} renderLeadItem={renderLeadItem} renderLeadTableItem={renderLeadTableItem} search={search} searchRef={searchRef} setActiveScreen={setActiveScreen} setOwnerStaffFilter={setOwnerStaffFilter} setSearch={setSearch} setShowQrScanner={setShowQrScanner} setShowSettingsModal={setShowSettingsModal} setTypeFilter={setTypeFilter} tableLeads={tableLeads} typeFilter={typeFilter} />
      )}

      {/* Screen: Follow-up & Lead Nurturing Hub */}
      {activeScreen === 'followups' && (
        <FollowupsScreen queue={queue} currentProfile={currentProfile} customers={customers} followupCounts={followupCounts} followupTab={followupTab} followups={followups} isOnline={isOnline} loadFollowups={loadFollowups} loadingFollowups={loadingFollowups} onRefresh={onRefresh} openWhatsApp={openWhatsApp} refreshing={refreshing} setFollowupTab={setFollowupTab} setLoggingFollowupItem={setLoggingFollowupItem} setMarkingLostItem={setMarkingLostItem} />
      )}

      {/* Screen: Customer Add Form */}
      {activeScreen === 'add' && (
        <LeadFormScreen activeFields={activeFields} currentSectionIndex={currentSectionIndex} editingCustomerId={editingCustomerId} errors={errors} existingCustomerAlert={existingCustomerAlert} formData={formData} formSection={formSection} handleCreateCustomer={handleCreateCustomer} handleFieldChange={handleFieldChange} insets={insets} setFormData={setFormData} setFormSection={setFormSection} setShowReferrerAdd={setShowReferrerAdd} stepDirectionRef={stepDirectionRef} submitting={submitting} toast={toast} validateCurrentSection={validateCurrentSection} />
      )}

      {/* Screen: Customer Details (Ultra-Modern Executive Detail Screen) */}
      {activeScreen === 'detail' && selectedCustomer && (
        <LeadDetailScreen activeFields={activeFields} getBadgeStyle={getBadgeStyle} handleEditCustomer={handleEditCustomer} openWhatsApp={openWhatsApp} selectedCustomer={selectedCustomer} setLoggingFollowupItem={setLoggingFollowupItem} />
      )}

      {/* Modern Showroom System & Server Settings Modal */}
      <MobileSettingsModal
        visible={showSettingsModal}
        onClose={() => setShowSettingsModal(false)}
        serverHost={serverHost}
        setServerHost={setServerHost}
        isOnline={isOnline}
        currentProfile={currentProfile}
        onOpenQrScanner={() => setShowQrScanner(true)}
        onAutoDetect={handleAutoDetect}
        autoDetecting={autoDetecting}
        onTestConnection={handleTestConnection}
        testingConn={testingConn}
        connectionStatus={connectionStatus}
        onSwitchProfile={() => setShowLogoutModal(true)}
        onDisconnectServer={handleDisconnectServer}
        onReloadData={() => initData(true)}
        onLogout={handleLogoutRole}
        branding={branding}
      />

      {/* QR Code Scanner Viewfinder Modal */}
      <MobileQrScannerModal
        visible={showQrScanner}
        onClose={() => setShowQrScanner(false)}
        onConnected={handleQrConnected}
      />

      <ReferrerQuickAddModal
        visible={showReferrerAdd}
        onClose={() => setShowReferrerAdd(false)}
        onChosen={async (code, message) => {
          setShowReferrerAdd(false);
          await loadFormSchema(); // the new person is in the list before they are chosen
          handleFieldChange('referrer', code);
          if (message) toast.success(message);
        }}
      />

      {/* Professional Lead Registered & Order Confirmed Modal */}
      <LeadSuccessCelebrationModal
        visible={showOrderCelebration}
        customer={celebrationData?.customer}
        orderValue={celebrationData?.orderValue}
        isOrder={celebrationData?.isOrder}
        onClose={() => setShowOrderCelebration(false)}
        branding={branding}
      />

      {/* Professional Lead Updated Confirmation Modal */}
      <LeadUpdateSuccessModal
        visible={updatedLeadModal.visible}
        leadName={updatedLeadModal.leadName}
        customerId={updatedLeadModal.customerId}
        onDone={() => {
          if (updatedLeadModal.customer) {
            setSelectedCustomer(updatedLeadModal.customer);
            setActiveScreen('detail');
          }
          setUpdatedLeadModal({ visible: false, leadName: '', customerId: '', customer: null });
        }}
      />

      {/* Daily Shift Performance Snapshot for Mobile (Auto-Fetched) */}
      <MobileShiftKpiModal
        visible={showKpiModal}
        onClose={() => setShowKpiModal(false)}
        currentProfile={currentProfile}
        profiles={profiles}
        branding={branding}
      />

      {/* Executive Logout Confirmation Modal */}
      <LogoutConfirmationModal
        visible={showLogoutModal}
        currentProfile={currentProfile}
        onClose={() => setShowLogoutModal(false)}
        onConfirmLogout={handleLogoutRole}
      />

      {/* Follow-up Activity Logger Modal */}
      <MobileFollowupLogModal
        visible={Boolean(loggingFollowupItem)}
        followUp={loggingFollowupItem}
        onClose={() => setLoggingFollowupItem(null)}
        onSaved={() => {
          loadFollowups();
          loadCustomers();
        }}
        onOpenLostSale={(item) => setMarkingLostItem(item)}
      />

      {/* Lost Sale & Competitor Analysis Modal */}
      <MobileLostSaleModal
        visible={Boolean(markingLostItem)}
        customer={markingLostItem}
        onClose={() => setMarkingLostItem(null)}
        onSaved={() => {
          loadFollowups();
          loadCustomers();
        }}
      />

      {/* WhatsApp Smart Message Templates Picker */}
      <WhatsAppTemplateModal
        visible={Boolean(whatsAppModalCustomer)}
        customer={whatsAppModalCustomer}
        branding={branding}
        onClose={() => setWhatsAppModalCustomer(null)}
      />

      {activeScreen !== 'detail' && activeScreen !== 'add' && (
        <BottomNav
          active={showSettingsModal ? 'settings' : showKpiModal ? 'kpi' : activeScreen}
          onLeads={() => setActiveScreen('list')}
          onFollowups={() => {
            setActiveScreen('followups');
            loadFollowups();
          }}
          onAdd={openNewLead}
          onKpi={() => {
            loadTodayMobileKpi();
            setShowKpiModal(true);
          }}
          onSettings={() => setShowSettingsModal(true)}
          followupBadge={followupCounts.overdue > 0 ? followupCounts.overdue : followupCounts.today}
          followupUrgent={followupCounts.overdue > 0}
          bottomInset={insets.bottom}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  passwordBanner: { flexDirection: 'row', alignItems: 'center', gap: 9, paddingLeft: 14, paddingRight: 6, paddingVertical: 4, backgroundColor: '#FFFBEB', borderBottomWidth: 1, borderBottomColor: '#FDE68A' },
  passwordBannerText: { flex: 1, fontSize: 12, fontWeight: '600', color: '#92400E', lineHeight: 16 },
  safeArea: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    paddingTop: 0,
  },
  offlineBanner: {
    backgroundColor: '#FFFBEB',
    borderBottomWidth: 1,
    borderBottomColor: '#FDE68A',
    paddingVertical: 10,
    paddingHorizontal: 14,
    gap: 10,
  },
  offlineTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  offlineIcon: { width: 30, height: 30, borderRadius: 10, backgroundColor: '#FEF3C7', alignItems: 'center', justifyContent: 'center' },
  offlineTitle: { fontSize: 13, color: '#78350F', fontWeight: '800' },
  offlineSub: { fontSize: 11.5, color: '#92400E', fontWeight: '500', marginTop: 1 },
  offlineActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
});
