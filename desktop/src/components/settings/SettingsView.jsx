import React, { useState, useEffect } from 'react';
import {
  Palette,
  Layers,
  Hash,
  Upload,
  Image as ImageIcon,
  Check,
  Building2,
  Database,
  Download,
  FileSpreadsheet,
  Phone,
  MapPin,
  Server,
  RefreshCw,
  AlertTriangle,
  Key,
  Lock,
  Eye,
  EyeOff,
  Sparkles,
  Save,
  MessageSquare,
  RotateCcw,
  Terminal,
  FolderOpen,
  FileText,
  LayoutTemplate,
} from 'lucide-react';
import { CatalogSettingsView } from '../quotations/CatalogSettingsView';
import { QuotationTemplateSettings } from '../quotations/QuotationTemplateSettings';
import { api } from '../../services/api';
import { useBranding } from '../../context/BrandingContext';
import { useAuth } from '../../context/AuthContext';
import { useCustomer } from '../../context/CustomerContext';
import { useToast } from '../../context/ToastContext';
import { FormBuilderView } from '../form-builder/FormBuilderView';
import { SequenceConfigModal } from './SequenceConfigModal';
import { DataImportModal } from './DataImportModal';
import { PerformanceModeCard } from './PerformanceModeCard';
import {
  getStatusTemplates,
  saveStatusTemplates,
  renderWhatsAppMessageText,
  DEFAULT_STATUS_TEMPLATES,
} from '../../utils/whatsappHelper';

export const SettingsView = ({
  initialTab = 'branding',
  onOpenPairingModal,
  devModeUnlocked = false,
  onUnlockDevMode,
  onLockDevMode,
}) => {
  const toast = useToast();
  const { user } = useAuth();
  const isOwner = user?.role === 'owner' || user?.role === 'admin';
  const safeInitialTab = initialTab === 'quotation-template' && !isOwner ? 'branding' : initialTab;
  const [activeSettingsTab, setActiveSettingsTab] = useState(safeInitialTab);
  useEffect(() => {
    if (initialTab) setActiveSettingsTab(initialTab === 'quotation-template' && !isOwner ? 'branding' : initialTab);
  }, [initialTab, isOwner]);
  const [importModalMode, setImportModalMode] = useState(null); // 'csv' | 'json' | null

  const {
    branding,
    updateBranding,
    appName: currentAppName,
    appShortName: currentAppShortName,
    tagline: currentTagline,
    logoImage: currentLogoImage,
    primaryColor: currentPrimaryColor,
    renderLogo,
  } = useBranding();

  const { customers, sequenceConfig, activeForm } = useCustomer();

  // Branding Form State
  const [appName, setAppName] = useState(currentAppName || 'Vasantham Tiles & Sanitary Wares');
  const [appShortName, setAppShortName] = useState(currentAppShortName || 'Vasantham CRM');
  const [tagline, setTagline] = useState(currentTagline || 'Tiles, Sanitary Wares, CP Fittings & Adhesives');
  const [logoImage, setLogoImage] = useState(currentLogoImage || '');
  const [primaryColor, setPrimaryColor] = useState(currentPrimaryColor || '#2563EB');
  const [saving, setSaving] = useState(false);
  const [savedSuccess, setSavedSuccess] = useState(false);
  const [error, setError] = useState('');

  // Business Profile & WhatsApp State
  const [storeAddress, setStoreAddress] = useState(branding?.address || '124, Bypass Road, Near Bus Stand, Madurai, Tamil Nadu - 625001');
  const [gstin, setGstin] = useState(branding?.gstin || '33AAAAA0000A1Z5');
  const [storePhone, setStorePhone] = useState(branding?.phone || '+91 98401 23456');
  const [businessSavedSuccess, setBusinessSavedSuccess] = useState(false);

  // Sync state if branding loads asynchronously
  useEffect(() => {
    if (branding?.address) setStoreAddress(branding.address);
    if (branding?.phone) setStorePhone(branding.phone);
    if (branding?.gstin) setGstin(branding.gstin);
  }, [branding]);

  // Status-Specific WhatsApp Message Templates (loaded from server, cached locally)
  const [waTemplates, setWaTemplates] = useState(() => getStatusTemplates());
  const [activeWaStatusKey, setActiveWaStatusKey] = useState('followup');

  useEffect(() => {
    api.getWhatsAppTemplates()
      .then((res) => {
        if (res?.success && res.data) {
          setWaTemplates(saveStatusTemplates(res.data));
        }
      })
      .catch(() => {});
  }, []);

  // Developer Key Database Wipe State
  const [devKeyInput, setDevKeyInput] = useState('');
  const [showDevKey, setShowDevKey] = useState(false);
  const [wipingData, setWipingData] = useState(false);
  const [wipeError, setWipeError] = useState('');
  const [wipeSuccess, setWipeSuccess] = useState('');
  const [showWipeConfirm, setShowWipeConfirm] = useState(false);

  // AI Strategic Intelligence Configuration (Developer Mode)
  // AI Strategic Intelligence Configuration (Developer Mode)
  const [aiConfig, setAiConfig] = useState({ 
    provider: 'openai',
    hasApiKey: false, 
    maskedKey: '', 
    model: 'gemini-1.5-flash',
    hasOpenAiKey: false,
    maskedOpenAiKey: '',
    openaiModel: 'gpt-4o-mini',
  });
  const [activeAiTab, setActiveAiTab] = useState('openai'); // 'openai' | 'gemini'
  
  // Gemini inputs
  const [aiApiKeyInput, setAiApiKeyInput] = useState('');
  const [aiModelInput, setAiModelInput] = useState('gemini-1.5-flash');
  const [isCustomModel, setIsCustomModel] = useState(false);
  const [customModelInput, setCustomModelInput] = useState('');
  const [showAiKey, setShowAiKey] = useState(false);

  // OpenAI inputs
  const [openAiApiKeyInput, setOpenAiApiKeyInput] = useState('');
  const [openAiModelInput, setOpenAiModelInput] = useState('gpt-4o-mini');
  const [isOpenAiCustomModel, setIsOpenAiCustomModel] = useState(false);
  const [openAiCustomModelInput, setOpenAiCustomModelInput] = useState('');
  const [showOpenAiKey, setShowOpenAiKey] = useState(false);

  const [testingAi, setTestingAi] = useState(false);
  const [savingAi, setSavingAi] = useState(false);
  const [aiTestResult, setAiTestResult] = useState(null);
  const [aiSaveSuccess, setAiSaveSuccess] = useState(false);

  const PRESET_GEMINI_MODELS = ['gemini-3.5-flash', 'gemini-2.0-flash', 'gemini-1.5-flash', 'gemini-1.5-pro'];
  const PRESET_OPENAI_MODELS = ['gpt-4o-mini', 'gpt-4o', 'o3-mini', 'o1-mini'];

  useEffect(() => {
    if (devModeUnlocked && activeSettingsTab === 'dev') {
      const loadAiConfig = async () => {
        try {
          const res = await api.getAiConfig();
          if (res && res.success) {
            setAiConfig(res);
            if (res.provider) {
              setActiveAiTab(res.provider);
            }
            // Gemini
            if (res.model) {
              if (PRESET_GEMINI_MODELS.includes(res.model)) {
                setAiModelInput(res.model);
                setIsCustomModel(false);
              } else {
                setIsCustomModel(true);
                setCustomModelInput(res.model);
                setAiModelInput(res.model);
              }
            }
            // OpenAI
            if (res.openaiModel) {
              if (PRESET_OPENAI_MODELS.includes(res.openaiModel)) {
                setOpenAiModelInput(res.openaiModel);
                setIsOpenAiCustomModel(false);
              } else {
                setIsOpenAiCustomModel(true);
                setOpenAiCustomModelInput(res.openaiModel);
                setOpenAiModelInput(res.openaiModel);
              }
            }
          }
        } catch (e) {
          console.warn('Could not load AI config:', e);
        }
      };
      loadAiConfig();
    }
  }, [devModeUnlocked, activeSettingsTab]);

  const handleTestAiConnection = async () => {
    const isGemini = activeAiTab === 'gemini';
    const activeGeminiModel = (isCustomModel ? customModelInput.trim() : aiModelInput) || 'gemini-1.5-flash';
    const activeOpenAiModel = (isOpenAiCustomModel ? openAiCustomModelInput.trim() : openAiModelInput) || 'gpt-4o-mini';

    if (isGemini && isCustomModel && !customModelInput.trim()) {
      toast.warning('Please specify your custom Gemini model identifier before testing.');
      return;
    }
    if (!isGemini && isOpenAiCustomModel && !openAiCustomModelInput.trim()) {
      toast.warning('Please specify your custom OpenAI model identifier before testing.');
      return;
    }

    setTestingAi(true);
    setAiTestResult(null);
    try {
      const res = await api.testAiConfig({
        provider: activeAiTab,
        apiKey: aiApiKeyInput.trim() || undefined,
        model: activeGeminiModel,
        openaiApiKey: openAiApiKeyInput.trim() || undefined,
        openaiModel: activeOpenAiModel,
      });
      setAiTestResult({ success: true, message: res.message || 'Connection Verified!' });
    } catch (err) {
      setAiTestResult({ success: false, message: err.message || 'API Key Test Failed' });
    } finally {
      setTestingAi(false);
    }
  };

  const handleSaveAiConfig = async () => {
    const activeGeminiModel = (isCustomModel ? customModelInput.trim() : aiModelInput) || 'gemini-1.5-flash';
    const activeOpenAiModel = (isOpenAiCustomModel ? openAiCustomModelInput.trim() : openAiModelInput) || 'gpt-4o-mini';

    if (activeAiTab === 'gemini' && isCustomModel && !customModelInput.trim()) {
      toast.warning('Please specify your custom Gemini model identifier before saving.');
      return;
    }
    if (activeAiTab === 'openai' && isOpenAiCustomModel && !openAiCustomModelInput.trim()) {
      toast.warning('Please specify your custom OpenAI model identifier before saving.');
      return;
    }

    setSavingAi(true);
    setAiSaveSuccess(false);
    try {
      const res = await api.updateAiConfig({
        provider: activeAiTab,
        apiKey: aiApiKeyInput.trim() || undefined,
        model: activeGeminiModel,
        openaiApiKey: openAiApiKeyInput.trim() || undefined,
        openaiModel: activeOpenAiModel,
      });
      if (res && res.success) {
        setAiSaveSuccess(true);
        setAiApiKeyInput('');
        setOpenAiApiKeyInput('');
        const refreshed = await api.getAiConfig();
        if (refreshed && refreshed.success) {
          setAiConfig(refreshed);
          if (refreshed.provider) {
            setActiveAiTab(refreshed.provider);
          }
          if (PRESET_GEMINI_MODELS.includes(refreshed.model)) {
            setAiModelInput(refreshed.model);
            setIsCustomModel(false);
          } else if (refreshed.model) {
            setIsCustomModel(true);
            setCustomModelInput(refreshed.model);
            setAiModelInput(refreshed.model);
          }
          if (PRESET_OPENAI_MODELS.includes(refreshed.openaiModel)) {
            setOpenAiModelInput(refreshed.openaiModel);
            setIsOpenAiCustomModel(false);
          } else if (refreshed.openaiModel) {
            setIsOpenAiCustomModel(true);
            setOpenAiCustomModelInput(refreshed.openaiModel);
            setOpenAiModelInput(refreshed.openaiModel);
          }
        }
        setTimeout(() => setAiSaveSuccess(false), 3000);
      }
    } catch (err) {
      toast.error(err.message || 'Failed to save AI configuration');
    } finally {
      setSavingAi(false);
    }
  };


  // Daily Auto-Backup & 30-Day Retention Policy State
  const [backupConfig, setBackupConfig] = useState(null);
  const [backupPathInput, setBackupPathInput] = useState('');
  const [mirrorPathInput, setMirrorPathInput] = useState('');
  const [savingBackupPath, setSavingBackupPath] = useState(false);
  const [runningAutoBackup, setRunningAutoBackup] = useState(false);
  const [backupSuccessMsg, setBackupSuccessMsg] = useState('');

  const fetchBackupConfig = async () => {
    try {
      const res = await api.getBackupConfig();
      if (res && res.success && res.data) {
        setBackupConfig(res.data);
        setBackupPathInput(res.data.backupDir || '');
        setMirrorPathInput(res.data.mirrorDir || '');
      }
    } catch (e) {
      console.warn('Backup config fetch error:', e);
    }
  };

  useEffect(() => {
    if (activeSettingsTab === 'backup') {
      fetchBackupConfig();
    }
  }, [activeSettingsTab]);

  const handleUpdateBackupPath = async () => {
    if (!backupPathInput.trim()) return;
    setSavingBackupPath(true);
    setBackupSuccessMsg('');
    try {
      const res = await api.updateBackupConfig({
        backupDir: backupPathInput.trim(),
        mirrorDir: mirrorPathInput.trim(),
      });
      if (res && res.success) {
        setBackupSuccessMsg('Backup storage folder location updated successfully!');
        fetchBackupConfig();
      }
    } catch (e) {
      toast.error(e.message || 'Failed to update backup directory path');
    } finally {
      setSavingBackupPath(false);
    }
  };

  const [openingFolder, setOpeningFolder] = useState(false);
  const handleOpenBackupFolder = async () => {
    setOpeningFolder(true);
    try {
      await api.openBackupFolder();
    } catch (e) {
      toast.error(e.message || 'Could not open folder in Explorer');
    } finally {
      setOpeningFolder(false);
    }
  };

  const handleRunManualAutoBackup = async () => {
    setRunningAutoBackup(true);
    setBackupSuccessMsg('');
    try {
      const res = await api.runAutoBackup(true);
      if (res && res.success) {
        setBackupSuccessMsg(`🎉 ${res.message || 'Full backup completed!'}`);
        fetchBackupConfig();
      }
    } catch (e) {
      toast.error(e.message || 'Failed to run backup');
    } finally {
      setRunningAutoBackup(false);
    }
  };

  const handleWipeDatabase = async () => {
    if (!devKeyInput.trim()) {
      setWipeError('Please enter the Developer Key configured in backend .env');
      return;
    }

    setWipingData(true);
    setWipeError('');
    setWipeSuccess('');

    try {
      const res = await api.wipeAllData(devKeyInput.trim());
      if (res && res.success) {
        setWipeSuccess(res.message || 'Database wiped successfully!');
        setDevKeyInput('');
        setShowWipeConfirm(false);
        setTimeout(() => {
          window.location.reload();
        }, 1500);
      } else {
        setWipeError(res?.message || 'Failed to wipe database.');
      }
    } catch (e) {
      setWipeError(e.message || 'Verification failed. Incorrect DEV_KEY.');
    } finally {
      setWipingData(false);
    }
  };

  const handleImageUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 3 * 1024 * 1024) {
      setError('Logo image file must be under 3MB.');
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      setLogoImage(event.target?.result || '');
      setError('');
    };
    reader.readAsDataURL(file);
  };

  const handleSaveBranding = async () => {
    if (!appName.trim()) {
      setError('Software Brand Name cannot be empty.');
      return;
    }

    setSaving(true);
    setError('');

    const res = await updateBranding({
      appName: appName.trim(),
      appShortName: (appShortName || appName).trim(),
      tagline: tagline.trim(),
      address: storeAddress.trim(),
      phone: storePhone.trim(),
      gstin: gstin.trim(),
      logoType: logoImage ? 'image' : 'icon',
      logoIcon: 'Box',
      logoImage,
      primaryColor,
    });

    setSaving(false);
    if (res && res.success) {
      setSavedSuccess(true);
      setTimeout(() => setSavedSuccess(false), 3000);
    } else {
      setError(res?.message || 'Failed to update branding settings.');
    }
  };

  const handleSaveBusinessProfile = async (e) => {
    e.preventDefault();
    const savedLocal = saveStatusTemplates(waTemplates);
    try {
      if (isOwner) {
        const waRes = await api.updateWhatsAppTemplates(savedLocal);
        if (waRes?.success && waRes.data) {
          setWaTemplates(saveStatusTemplates(waRes.data));
        }
      }
    } catch (err) {
      toast.warning(err?.message || 'Templates saved locally, but could not sync to server.');
    }
    await updateBranding({
      ...branding,
      address: storeAddress.trim(),
      phone: storePhone.trim(),
      gstin: gstin.trim(),
    });
    setBusinessSavedSuccess(true);
    setTimeout(() => setBusinessSavedSuccess(false), 3000);
  };

  const handleInsertTag = (tag) => {
    const currentText = waTemplates[activeWaStatusKey] || '';
    setWaTemplates({
      ...waTemplates,
      [activeWaStatusKey]: currentText + ` ${tag} `,
    });
  };

  const handleResetWaTemplate = () => {
    setWaTemplates({
      ...waTemplates,
      [activeWaStatusKey]: DEFAULT_STATUS_TEMPLATES[activeWaStatusKey],
    });
  };

  // Export ALL Customer Data to CSV (fetches full list rather than just the current 10-row table page)
  const handleExportCustomersCSV = async () => {
    try {
      const allCustomers = (await api.getAllCustomers()).data;
      if (allCustomers.length === 0) {
        toast.warning('No customer records available to export.');
        return;
      }

      const escapeCsv = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`;
      const headers = ['Customer ID', 'Created Date', 'Customer Name', 'Phone', 'Customer Type', 'Status', 'Location', 'Quotation Value'];
      const rows = allCustomers.map((c) => {
        const d = c.data instanceof Map ? Object.fromEntries(c.data) : (c.data || {});
        return [
          escapeCsv(c.customerId || ''),
          escapeCsv(c.createdAt ? new Date(c.createdAt).toLocaleDateString() : ''),
          escapeCsv(d.customerName || d.name || ''),
          escapeCsv(d.phone || d.mobile || ''),
          escapeCsv(d.customerType || ''),
          escapeCsv(c.status || ''),
          escapeCsv(d.location || ''),
          Number(d.quotationValue || d.orderValue || 0),
        ];
      });

      const csvString = '\uFEFF' + [headers.map(escapeCsv).join(','), ...rows.map((r) => r.join(','))].join('\n');
      const blob = new Blob([csvString], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.setAttribute('href', url);
      link.setAttribute('download', `Vasantham_CRM_Customers_Export_${new Date().toISOString().split('T')[0]}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      toast.error(err.message || 'Failed to export customer CSV');
    }
  };

  // Export Full JSON Backup: built by the server, so it holds everything (no passwords) and can be restored
  const handleExportJSONBackup = async () => {
    try {
      const res = await api.exportBackup();
      if (!res?.success || !res.data) throw new Error(res?.message || 'Could not build the backup');
      const backupData = res.data?.data?.whatsappTemplates
        ? res.data
        : { ...res.data, whatsappTemplates: waTemplates };
      const jsonStr = JSON.stringify(backupData);
      const blob = new Blob([jsonStr], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `Vasantham_CRM_Full_Backup_${new Date().toISOString().split('T')[0]}.json`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      toast.error(err.message || 'Failed to export JSON backup');
    }
  };

  const tabs = [
    { id: 'branding', label: 'Showroom Branding', icon: Palette },
    { id: 'builder', label: 'Form Builder', icon: Layers },
    { id: 'catalog', label: 'Catalog & Quotes', icon: FileText },
    ...(isOwner ? [{ id: 'quotation-template', label: 'Quotation Template', icon: LayoutTemplate }] : []),
    { id: 'sequence', label: 'ID Sequence', icon: Hash },
    { id: 'business', label: 'Business & WhatsApp', icon: Building2 },
    { id: 'backup', label: 'Data Backup & System', icon: Database },
    ...(devModeUnlocked ? [{ id: 'dev', label: 'Developer Mode', icon: Terminal }] : []),
  ];

  const waStatusOptions = [
    { key: 'new_lead', label: 'New Lead', color: '#0284C7', bg: '#E0F2FE' },
    { key: 'today_followup', label: 'Due Today Follow-up', color: '#2563EB', bg: '#EFF6FF' },
    { key: 'overdue_followup', label: 'Overdue Follow-up', color: '#DC2626', bg: '#FEF2F2' },
    { key: 'followup', label: 'Scheduled Follow-up', color: '#1D4ED8', bg: '#DBEAFE' },
    { key: 'quotation', label: 'Quotation Shared', color: '#0369A1', bg: '#E0F2FE' },
    { key: 'negotiation', label: 'Price Negotiation', color: '#B45309', bg: '#FEF3C7' },
    { key: 'future_requirement', label: 'Future Requirement', color: '#0F766E', bg: '#F0FDFA' },
    { key: 'order_confirmed', label: 'Order Confirmed', color: '#15803D', bg: '#DCFCE7' },
    { key: 'lost', label: 'Deal Lost / Win-Back', color: '#991B1B', bg: '#FEE2E2' },
  ];

  // Live preview message computation
  const sampleRenderedMsg = renderWhatsAppMessageText(
    {
      customerName: 'Sivaraman Builders',
      requirement: 'Italian Marble Vitrified Tiles, Kohler Sanitaryware',
      quotationValue: 245000,
      nextFollowUp: new Date().toISOString().slice(0, 10),
      status: waStatusOptions.find((o) => o.key === activeWaStatusKey)?.label || 'Follow-up',
      salesperson: 'Karthik Raja',
      customerId: 'VST-1042',
    },
    appName || 'Vasantham Tiles & Sanitary Wares',
    storePhone || '9840123456',
    activeWaStatusKey,
    waTemplates
  );

  return (
    <div className="settings-root">
      {/* 1. Clean Navigation Tab Dock */}
      <div
        role="tablist"
        aria-label="Settings Navigation"
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '8px',
          backgroundColor: '#FFFFFF',
          padding: '6px',
          borderRadius: '14px',
          border: '1px solid #E2E8F0',
          boxShadow: '0 2px 6px rgba(15, 23, 42, 0.02)',
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexWrap: 'wrap' }}>
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeSettingsTab === tab.id;
            return (
              <button
                key={tab.id}
                role="tab"
                aria-selected={isActive}
                aria-controls={`panel-${tab.id}`}
                id={`tab-${tab.id}`}
                type="button"
                onClick={() => setActiveSettingsTab(tab.id)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '7px',
                  padding: '8px 15px',
                  borderRadius: '10px',
                  border: 'none',
                  backgroundColor: isActive ? '#2563EB' : 'transparent',
                  color: isActive ? '#FFFFFF' : '#475569',
                  fontWeight: isActive ? '700' : '600',
                  fontSize: '12.5px',
                  cursor: 'pointer',
                  outline: 'none',
                }}
              >
                <Icon size={15} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {devModeUnlocked && (
          <span
            style={{
              fontSize: '11px',
              fontWeight: '700',
              backgroundColor: '#FEF3C7',
              color: '#B45309',
              padding: '4px 10px',
              borderRadius: '8px',
              marginRight: '4px',
            }}
          >
            Developer Mode Active
          </span>
        )}
      </div>

      {/* TAB 1: SHOWROOM BRANDING */}
      {activeSettingsTab === 'branding' && (
        <div
          role="tabpanel"
          id="panel-branding"
          aria-labelledby="tab-branding"
          style={{
            backgroundColor: '#FFFFFF',
            borderRadius: '16px',
            border: '1px solid #E2E8F0',
            padding: '22px',
            display: 'flex',
            flexDirection: 'column',
            gap: '18px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid #F1F5F9', paddingBottom: '14px', flexWrap: 'wrap', gap: '10px' }}>
            <div>
              <h2 style={{ fontSize: '16px', fontWeight: '800', color: '#0F172A', margin: 0 }}>
                Showroom Branding
              </h2>
              <p style={{ fontSize: '12.5px', color: '#64748B', margin: '3px 0 0' }}>
                Customize app title, navbar label, tagline, and showroom logo.
              </p>
            </div>

            {savedSuccess && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: '#15803D', backgroundColor: '#DCFCE7', border: '1px solid #86EFAC', padding: '5px 12px', borderRadius: '8px', fontWeight: '700', fontSize: '12px' }}>
                <Check size={15} />
                <span>Saved</span>
              </div>
            )}
          </div>

          {error && (
            <div style={{ padding: '10px 14px', borderRadius: '10px', backgroundColor: '#FEF2F2', border: '1px solid #FECACA', color: '#DC2626', fontSize: '12.5px', fontWeight: '600' }}>
              {error}
            </div>
          )}

          {/* Compact Light Branding Preview */}
          <div
            style={{
              padding: '14px 18px',
              borderRadius: '12px',
              backgroundColor: '#F8FAFC',
              border: '1px solid #E2E8F0',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: '12px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0 }}>
              <div
                style={{
                  width: '42px',
                  height: '42px',
                  borderRadius: '11px',
                  background: logoImage ? '#FFFFFF' : 'linear-gradient(135deg, #2563EB 0%, #1D4ED8 100%)',
                  border: logoImage ? '1px solid #E2E8F0' : 'none',
                  color: '#FFFFFF',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  overflow: 'hidden',
                  padding: logoImage ? '4px' : 0,
                  flexShrink: 0,
                }}
              >
                {logoImage ? (
                  <img src={logoImage} alt="Logo" style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
                ) : (
                  renderLogo(22)
                )}
              </div>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: '15px', fontWeight: '800', color: '#0F172A' }}>
                  {appName || 'Vasantham Tiles & Sanitary Wares'}
                </div>
                <div style={{ fontSize: '12px', color: '#64748B', marginTop: '1px' }}>
                  {tagline || 'Tiles, Sanitary Wares, CP Fittings & Adhesives'}
                </div>
              </div>
            </div>
            <span style={{ fontSize: '11px', fontWeight: '700', backgroundColor: '#EFF6FF', color: '#1D4ED8', padding: '4px 10px', borderRadius: '8px' }}>
              Live Preview
            </span>
          </div>

          {/* Form Fields */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px' }}>
            <div>
              <label className="form-label">
                Showroom Brand Title *
              </label>
              <input
                type="text"
                value={appName}
                onChange={(e) => setAppName(e.target.value)}
                placeholder="e.g. Vasantham Tiles & Sanitary Wares"
                className="form-input"
              />
            </div>

            <div>
              <label className="form-label">
                Short App Name (Navbar)
              </label>
              <input
                type="text"
                value={appShortName}
                onChange={(e) => setAppShortName(e.target.value)}
                placeholder="e.g. Vasantham CRM"
                className="form-input"
              />
            </div>

            <div style={{ gridColumn: '1 / -1' }}>
              <label className="form-label">
                Tagline / Subtitle
              </label>
              <input
                type="text"
                value={tagline}
                onChange={(e) => setTagline(e.target.value)}
                placeholder="e.g. Tiles, Sanitary Wares, CP Fittings & Adhesives"
                className="form-input"
              />
            </div>

            {/* Logo Image Upload */}
            <div style={{ gridColumn: '1 / -1', backgroundColor: '#F8FAFC', borderRadius: '12px', border: '1px solid #E2E8F0', padding: '14px' }}>
              <label className="form-label">
                Showroom Logo
              </label>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
                {logoImage && (
                  <div style={{ width: '52px', height: '52px', borderRadius: '10px', border: '1px solid #CBD5E1', padding: '4px', backgroundColor: '#FFFFFF', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <img src={logoImage} alt="Uploaded logo" style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }} />
                  </div>
                )}

                <label
                  style={{
                    padding: '8px 14px',
                    borderRadius: '9px',
                    backgroundColor: '#FFFFFF',
                    border: '1px dashed #2563EB',
                    color: '#2563EB',
                    fontSize: '12px',
                    fontWeight: '700',
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                  }}
                >
                  <Upload size={14} />
                  <span>{logoImage ? 'Change Logo' : 'Upload Logo (PNG/JPG)'}</span>
                  <input type="file" accept="image/*" onChange={handleImageUpload} style={{ display: 'none' }} />
                </label>

                {logoImage && (
                  <button
                    type="button"
                    onClick={() => setLogoImage('')}
                    style={{ backgroundColor: '#FEF2F2', border: '1px solid #FECDD3', color: '#991B1B', padding: '7px 12px', borderRadius: '9px', fontSize: '12px', fontWeight: '700', cursor: 'pointer' }}
                  >
                    Remove Logo
                  </button>
                )}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button
              type="button"
              onClick={handleSaveBranding}
              disabled={saving}
              style={{
                background: '#2563EB',
                color: '#FFFFFF',
                border: 'none',
                borderRadius: '10px',
                padding: '9px 20px',
                fontSize: '13px',
                fontWeight: '700',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '7px',
              }}
            >
              <Save size={15} />
              <span>{saving ? 'Saving...' : 'Save Branding'}</span>
            </button>
          </div>
        </div>
      )}

      {/* TAB 2: CRM FORM BUILDER */}
      {activeSettingsTab === 'builder' && (
        <div role="tabpanel" id="panel-builder" aria-labelledby="tab-builder">
          <FormBuilderView />
        </div>
      )}

      {activeSettingsTab === 'catalog' && (
        <div role="tabpanel" id="panel-catalog" aria-labelledby="tab-catalog">
          <CatalogSettingsView onOpenTemplate={() => setActiveSettingsTab('quotation-template')} />
        </div>
      )}

      {activeSettingsTab === 'quotation-template' && isOwner && (
        <div role="tabpanel" id="panel-quotation-template" aria-labelledby="tab-quotation-template">
          <QuotationTemplateSettings />
        </div>
      )}

      {/* TAB 3: CUSTOMER ID SEQUENCE */}
      {activeSettingsTab === 'sequence' && (
        <div role="tabpanel" id="panel-sequence" aria-labelledby="tab-sequence">
          <SequenceConfigModal isEmbedded={true} />
        </div>
      )}

      {/* TAB 4: BUSINESS PROFILE & STATUS-SPECIFIC WHATSAPP TEMPLATES */}
      {activeSettingsTab === 'business' && (
        <form role="tabpanel" id="panel-business" aria-labelledby="tab-business" onSubmit={handleSaveBusinessProfile} style={{ backgroundColor: '#FFFFFF', borderRadius: '16px', border: '1px solid #E2E8F0', padding: '22px', display: 'flex', flexDirection: 'column', gap: '18px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid #F1F5F9', paddingBottom: '14px', flexWrap: 'wrap', gap: '10px' }}>
            <div>
              <h2 style={{ fontSize: '16px', fontWeight: '800', color: '#0F172A', margin: 0 }}>
                Business Profile & WhatsApp Templates
              </h2>
              <p style={{ fontSize: '12.5px', color: '#64748B', margin: '3px 0 0' }}>
                Store contact details, GSTIN, and customized WhatsApp messages for each pipeline stage.
              </p>
            </div>

            {businessSavedSuccess && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: '#15803D', backgroundColor: '#DCFCE7', border: '1px solid #86EFAC', padding: '5px 12px', borderRadius: '8px', fontWeight: '700', fontSize: '12px' }}>
                <Check size={15} />
                <span>Saved</span>
              </div>
            )}
          </div>

          {/* Business Info Grid */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px' }}>
            <div>
              <label className="form-label">
                Store Phone / Helpline
              </label>
              <input
                type="text"
                value={storePhone}
                onChange={(e) => setStorePhone(e.target.value)}
                className="form-input"
              />
            </div>

            <div>
              <label className="form-label">
                Store GSTIN Number
              </label>
              <input
                type="text"
                value={gstin}
                onChange={(e) => setGstin(e.target.value)}
                className="form-input" style={{ fontFamily: 'monospace' }}
              />
            </div>

            <div style={{ gridColumn: '1 / -1' }}>
              <label className="form-label">
                Showroom Address
              </label>
              <input
                type="text"
                value={storeAddress}
                onChange={(e) => setStoreAddress(e.target.value)}
                className="form-input"
              />
            </div>
          </div>

          {/* Status-Driven WhatsApp Template Editor */}
          <div style={{ backgroundColor: '#F8FAFC', borderRadius: '14px', border: '1px solid #E2E8F0', padding: '16px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <MessageSquare size={16} color="#166534" />
                <span style={{ fontSize: '13.5px', fontWeight: '800', color: '#0F172A' }}>
                  WhatsApp Message Templates
                </span>
              </div>
              <button
                type="button"
                onClick={handleResetWaTemplate}
                style={{ backgroundColor: '#FFFFFF', border: '1px solid #CBD5E1', borderRadius: '8px', padding: '4px 10px', fontSize: '11.5px', fontWeight: '700', cursor: 'pointer', color: '#475569', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                title="Reset selected status template to default"
              >
                <RotateCcw size={12} />
                <span>Reset</span>
              </button>
            </div>

            {/* Status Pills Selector */}
            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
              {waStatusOptions.map((opt) => {
                const isActive = activeWaStatusKey === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setActiveWaStatusKey(opt.key)}
                    style={{
                      padding: '6px 12px',
                      borderRadius: '9px',
                      border: isActive ? `1.5px solid ${opt.color}` : '1px solid #CBD5E1',
                      backgroundColor: isActive ? opt.bg : '#FFFFFF',
                      color: isActive ? opt.color : '#475569',
                      fontWeight: isActive ? '700' : '600',
                      fontSize: '12px',
                      cursor: 'pointer',
                    }}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            {/* Insert Dynamic Tag Pills */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
              <span style={{ fontSize: '11px', fontWeight: '700', color: '#64748B' }}>
                Insert Tag:
              </span>
              {['{customerName}', '{appName}', '{requirement}', '{quoteValue}', '{nextFollowUp}', '{status}', '{salesperson}', '{storePhone}'].map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => handleInsertTag(tag)}
                  style={{ fontSize: '11px', fontWeight: '700', fontFamily: 'monospace', backgroundColor: '#FFFFFF', border: '1px solid #BFDBFE', color: '#2563EB', padding: '2px 7px', borderRadius: '6px', cursor: 'pointer' }}
                >
                  + {tag}
                </button>
              ))}
            </div>

            {/* Template Editor Textarea */}
            <textarea
              rows={6}
              value={waTemplates[activeWaStatusKey] || ''}
              onChange={(e) => setWaTemplates({ ...waTemplates, [activeWaStatusKey]: e.target.value })}
              className="form-textarea" style={{ fontFamily: 'var(--font-sans)', lineHeight: 1.6 }}
            />

            {/* Live Rendered Message Preview Box */}
            <div style={{ backgroundColor: '#F0FDF4', borderRadius: '10px', border: '1px solid #BBF7D0', padding: '12px 14px' }}>
              <div style={{ fontSize: '11px', fontWeight: '700', color: '#166534', marginBottom: '4px' }}>
                Preview ({waStatusOptions.find(o => o.key === activeWaStatusKey)?.label})
              </div>
              <div style={{ fontSize: '12.5px', color: '#14532D', whiteSpace: 'pre-wrap', lineHeight: 1.45 }}>
                {sampleRenderedMsg}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '10px' }}>
            <button
              type="submit"
              style={{
                background: 'linear-gradient(135deg, #2563EB 0%, #1D4ED8 100%)',
                color: '#FFFFFF',
                border: 'none',
                borderRadius: '10px',
                padding: '10px 24px',
                fontSize: '13px',
                fontWeight: '800',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                boxShadow: '0 4px 12px rgba(37, 99, 235, 0.3)',
              }}
            >
              <Save size={15} />
              <span>Save Business Profile & WhatsApp Templates</span>
            </button>
          </div>
        </form>
      )}

      {/* TAB 5: DATA BACKUP & SYSTEM */}
      {activeSettingsTab === 'backup' && (
        <div role="tabpanel" id="panel-backup" aria-labelledby="tab-backup" style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          {/* Daily Auto-Backup & 30-Day Retention Policy Card */}
          <div style={{ backgroundColor: '#FFFFFF', borderRadius: '20px', border: '1px solid #E2E8F0', padding: '24px', boxShadow: '0 4px 15px rgba(0,0,0,0.03)', display: 'flex', flexDirection: 'column', gap: '18px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid #F1F5F9', paddingBottom: '14px', flexWrap: 'wrap', gap: '10px' }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <RotateCcw size={18} color="#2563EB" />
                  <h2 style={{ fontSize: '17px', fontWeight: '800', color: '#0F172A', margin: 0 }}>
                    Daily Auto-Backup & Retention Policy (Max 30 Backups)
                  </h2>
                </div>
                <p style={{ fontSize: '12.5px', color: '#64748B', margin: '4px 0 0' }}>
                  Automatic daily backup triggers once when desktop app opens. Retains up to 30 backups; older files are automatically purged.
                </p>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span style={{ fontSize: '11.5px', fontWeight: '800', backgroundColor: '#EFF6FF', color: '#2563EB', border: '1px solid #BFDBFE', padding: '4px 10px', borderRadius: '8px' }}>
                  Retention: Max 30 Backups
                </span>
                {backupConfig?.lastAutoBackupDate === new Date().toISOString().split('T')[0] && (
                  <span style={{ fontSize: '11.5px', fontWeight: '800', backgroundColor: '#DCFCE7', color: '#15803D', border: '1px solid #86EFAC', padding: '4px 10px', borderRadius: '8px' }}>
                    ✓ Backed Up Today
                  </span>
                )}
              </div>
            </div>

            {backupSuccessMsg && (
              <div style={{ padding: '10px 14px', borderRadius: '10px', backgroundColor: '#DCFCE7', border: '1px solid #86EFAC', color: '#15803D', fontSize: '12.5px', fontWeight: '700' }}>
                {backupSuccessMsg}
              </div>
            )}

            {/* Configurable Backup Storage Directory */}
            <div style={{ backgroundColor: '#F8FAFC', borderRadius: '14px', border: '1px solid #E2E8F0', padding: '16px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
                <label style={{ fontSize: '12px', fontWeight: '800', color: '#0F172A', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <FolderOpen size={16} color="#2563EB" />
                  <span>BACKUP STORAGE FOLDER LOCATION (CONFIGURABLE)</span>
                </label>
                <div style={{ display: 'flex', gap: '6px' }}>
                  <button
                    type="button"
                    onClick={() => setBackupPathInput('C:\\Vasantham_CRM_Backups')}
                    style={{ fontSize: '11px', fontWeight: '700', padding: '4px 10px', borderRadius: '6px', border: '1px solid #CBD5E1', backgroundColor: '#FFFFFF', color: '#334155', cursor: 'pointer' }}
                  >
                    Preset: C:\Vasantham_CRM_Backups
                  </button>
                  <button
                    type="button"
                    onClick={() => setBackupPathInput('C:\\Users\\Public\\Vasantham_CRM_Backups')}
                    style={{ fontSize: '11px', fontWeight: '700', padding: '4px 10px', borderRadius: '6px', border: '1px solid #CBD5E1', backgroundColor: '#FFFFFF', color: '#334155', cursor: 'pointer' }}
                  >
                    Preset: Public Share
                  </button>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                <input
                  type="text"
                  value={backupPathInput}
                  onChange={(e) => setBackupPathInput(e.target.value)}
                  placeholder="e.g. C:\Vasantham_CRM_Backups"
                  style={{ flex: '1 1 240px', minWidth: 0, padding: '9px 12px', borderRadius: '10px', border: '1px solid #CBD5E1', fontSize: '13px', color: '#0F172A', fontFamily: 'monospace', backgroundColor: '#FFFFFF' }}
                />
                <button
                  type="button"
                  onClick={handleUpdateBackupPath}
                  disabled={savingBackupPath}
                  style={{ backgroundColor: '#0F172A', color: '#FFFFFF', border: 'none', borderRadius: '10px', padding: '10px 18px', fontSize: '12.5px', fontWeight: '800', cursor: 'pointer', whiteSpace: 'nowrap' }}
                >
                  {savingBackupPath ? 'Saving...' : 'Set Storage Path'}
                </button>
                <button
                  type="button"
                  onClick={handleOpenBackupFolder}
                  disabled={openingFolder}
                  style={{ backgroundColor: '#EFF6FF', color: '#1D4ED8', border: '1px solid #BFDBFE', borderRadius: '10px', padding: '10px 16px', fontSize: '12.5px', fontWeight: '800', cursor: 'pointer', whiteSpace: 'nowrap', display: 'flex', alignItems: 'center', gap: '6px' }}
                >
                  <FolderOpen size={14} />
                  <span>{openingFolder ? 'Opening...' : 'Open in Explorer'}</span>
                </button>
              </div>
              <p style={{ fontSize: '11.5px', color: '#64748B', margin: 0 }}>
                All customer records, follow-ups, lost sales, KPIs, schemas, branding, and staff metrics are written to this folder.
              </p>

              {/* Secondary Off-PC Backup Mirror */}
              <div style={{ marginTop: '12px', paddingTop: '12px', borderTop: '1px solid #E2E8F0', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
                  <label style={{ fontSize: '12px', fontWeight: '800', color: '#334155', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                    Secondary Off-PC Mirror Folder (OneDrive / Google Drive / USB / LAN)
                  </label>
                  {backupConfig?.mirrorActive ? (
                    <span style={{ fontSize: '11px', fontWeight: '700', padding: '2px 8px', borderRadius: '999px', background: '#ECFDF5', color: '#059669' }}>
                      Mirror Active{backupConfig.lastMirrorDate ? ` · Last: ${backupConfig.lastMirrorDate}` : ''}
                    </span>
                  ) : (
                    <span style={{ fontSize: '11px', fontWeight: '700', padding: '2px 8px', borderRadius: '999px', background: '#FEF3C7', color: '#B45309' }}>
                      Local drive only — set a mirror folder for safety
                    </span>
                  )}
                </div>
                <input
                  type="text"
                  value={mirrorPathInput}
                  onChange={(e) => setMirrorPathInput(e.target.value)}
                  placeholder="Optional: e.g. C:\Users\You\OneDrive\Vasantham_Backups or E:\CRM_Backup"
                  style={{ width: '100%', boxSizing: 'border-box', padding: '9px 12px', borderRadius: '10px', border: '1px solid #CBD5E1', fontSize: '13px', color: '#0F172A', fontFamily: 'monospace', backgroundColor: '#FFFFFF' }}
                />
                {backupConfig?.lastMirrorError && (
                  <p style={{ fontSize: '11.5px', color: '#DC2626', margin: 0 }}>
                    Last mirror error: {backupConfig.lastMirrorError}
                  </p>
                )}
              </div>
            </div>

            {/* Manual Run & History List */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
              <div style={{ fontSize: '13px', color: '#334155', fontWeight: '700' }}>
                Total Retained Auto-Backups: <span style={{ color: '#2563EB', fontWeight: '900' }}>{backupConfig?.totalBackupsCount || 0} / 30</span>
              </div>

              <button
                type="button"
                onClick={handleRunManualAutoBackup}
                disabled={runningAutoBackup}
                style={{
                  background: 'linear-gradient(135deg, #2563EB 0%, #1D4ED8 100%)',
                  color: '#FFFFFF',
                  border: 'none',
                  borderRadius: '10px',
                  padding: '10px 20px',
                  fontSize: '12.5px',
                  fontWeight: '800',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  boxShadow: '0 4px 12px rgba(37, 99, 235, 0.25)',
                }}
              >
                <RotateCcw size={15} className={runningAutoBackup ? 'spin-anim' : ''} />
                <span>{runningAutoBackup ? 'Running Backup...' : 'Run Auto-Backup Now'}</span>
              </button>
            </div>

            {/* Backup Files History Table */}
            {backupConfig?.backups && backupConfig.backups.length > 0 && (
              <div style={{ border: '1px solid #E2E8F0', borderRadius: '12px', overflowX: 'auto', marginTop: '4px' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '12.5px' }}>
                  <thead>
                    <tr style={{ backgroundColor: '#F8FAFC', borderBottom: '1px solid #E2E8F0' }}>
                      <th style={{ padding: '10px 14px', fontWeight: '800', color: '#475569' }}>Backup File Name</th>
                      <th style={{ padding: '10px 14px', fontWeight: '800', color: '#475569' }}>File Size</th>
                      <th style={{ padding: '10px 14px', fontWeight: '800', color: '#475569' }}>Created Date</th>
                      <th style={{ padding: '10px 14px', fontWeight: '800', color: '#475569', textAlign: 'right' }}>Retention Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {backupConfig.backups.slice(0, 10).map((b, idx) => (
                      <tr key={b.name} style={{ borderBottom: idx < backupConfig.backups.length - 1 ? '1px solid #F1F5F9' : 'none' }}>
                        <td style={{ padding: '10px 14px', fontFamily: 'monospace', fontWeight: '700', color: '#0F172A' }}>
                          📄 {b.name}
                        </td>
                        <td style={{ padding: '10px 14px', color: '#475569', fontWeight: '600' }}>
                          {b.sizeFormatted}
                        </td>
                        <td style={{ padding: '10px 14px', color: '#64748B' }}>
                          {new Date(b.createdAt).toLocaleString('en-IN')}
                        </td>
                        <td style={{ padding: '10px 14px', textAlign: 'right' }}>
                          <span style={{ fontSize: '10.5px', fontWeight: '800', color: '#059669', backgroundColor: '#ECFDF5', padding: '2px 8px', borderRadius: '6px' }}>
                            Retained ({idx + 1}/30)
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
          <PerformanceModeCard />
          {/* Backup & Export Options */}
          <div style={{ backgroundColor: '#FFFFFF', borderRadius: '20px', border: '1px solid #E2E8F0', padding: '24px', boxShadow: '0 4px 15px rgba(0,0,0,0.03)', display: 'flex', flexDirection: 'column', gap: '18px' }}>
            <div style={{ borderBottom: '1px solid #F1F5F9', paddingBottom: '14px' }}>
              <h2 style={{ fontSize: '17px', fontWeight: '800', color: '#0F172A', margin: 0 }}>
                Data Export & Database Backup
              </h2>
              <p style={{ fontSize: '12.5px', color: '#64748B', margin: '4px 0 0' }}>
                Export your showroom records to CSV or create full JSON database snapshots for offline backup and migration.
              </p>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px' }}>
              <button
                type="button"
                onClick={handleExportCustomersCSV}
                style={{ padding: '16px', borderRadius: '14px', border: '1px solid #CBD5E1', backgroundColor: '#F8FAFC', textAlign: 'left', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '14px' }}
              >
                <div style={{ width: '40px', height: '40px', borderRadius: '10px', backgroundColor: '#DCFCE7', color: '#15803D', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                  <FileSpreadsheet size={20} />
                </div>
                <div>
                  <div style={{ fontSize: '14px', fontWeight: '800', color: '#0F172A' }}>Export Customers CSV</div>
                  <div style={{ fontSize: '12px', color: '#64748B', marginTop: '2px' }}>Download Excel spreadsheet file of customer lead database</div>
                </div>
              </button>

              <button
                type="button"
                onClick={handleExportJSONBackup}
                style={{ padding: '16px', borderRadius: '14px', border: '1px solid #CBD5E1', backgroundColor: '#F8FAFC', textAlign: 'left', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '14px' }}
              >
                <div style={{ width: '40px', height: '40px', borderRadius: '10px', backgroundColor: '#EFF6FF', color: '#2563EB', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                  <Download size={20} />
                </div>
                <div>
                  <div style={{ fontSize: '14px', fontWeight: '800', color: '#0F172A' }}>Export JSON Database Snapshot</div>
                  <div style={{ fontSize: '12px', color: '#64748B', marginTop: '2px' }}>Full database backup file including schemas and settings</div>
                </div>
              </button>
            </div>

            {/* Import Launchers */}
            <div style={{ display: 'flex', gap: '10px', marginTop: '8px', flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={() => setImportModalMode('csv')}
                style={{ backgroundColor: '#2563EB', color: '#FFFFFF', border: 'none', borderRadius: '10px', padding: '10px 18px', fontSize: '12.5px', fontWeight: '800', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
              >
                <Upload size={15} />
                <span>Import Customers from CSV File</span>
              </button>

              <button
                type="button"
                onClick={() => setImportModalMode('json')}
                style={{ backgroundColor: '#F1F5F9', border: '1px solid #CBD5E1', color: '#475569', borderRadius: '10px', padding: '10px 18px', fontSize: '12.5px', fontWeight: '700', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
              >
                <Upload size={15} />
                <span>Restore JSON Backup</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAB 6: DEVELOPER MODE (DATA WIPE & PURGE UTILITIES) */}
      {devModeUnlocked && activeSettingsTab === 'dev' && (
        <div role="tabpanel" id="panel-dev" aria-labelledby="tab-dev" style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          {/* Developer Mode Banner */}
          <div style={{ backgroundColor: '#1E293B', color: '#FFFFFF', borderRadius: '20px', padding: '24px', boxShadow: '0 4px 20px rgba(0,0,0,0.12)' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                <div style={{ width: '44px', height: '44px', borderRadius: '12px', backgroundColor: '#334155', color: '#38BDF8', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Terminal size={24} />
                </div>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <h2 style={{ fontSize: '18px', fontWeight: '900', color: '#F8FAFC', margin: 0 }}>
                      Developer Mode
                    </h2>
                    <span style={{ fontSize: '11px', fontWeight: '800', backgroundColor: '#0284C7', color: '#FFFFFF', padding: '2px 8px', borderRadius: '6px' }}>
                      DEV UNLOCKED
                    </span>
                  </div>
                  <p style={{ fontSize: '12.5px', color: '#94A3B8', margin: '4px 0 0' }}>
                    Activated via 5-click sequence on Settings & System Configuration header. Allows developer database purge and environment operations.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  if (onLockDevMode) onLockDevMode();
                  setActiveSettingsTab('branding');
                }}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '9px 16px',
                  backgroundColor: '#334155',
                  color: '#F8FAFC',
                  border: '1px solid #475569',
                  borderRadius: '10px',
                  fontSize: '12.5px',
                  fontWeight: '700',
                  cursor: 'pointer',
                  transition: 'all 0.15s ease',
                }}
                onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = '#475569'; }}
                onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = '#334155'; }}
                title="Lock developer mode and return to showroom identity"
              >
                <Lock size={14} />
                <span>Lock & Hide Developer Mode</span>
              </button>
            </div>
          </div>
          {/* AI Intelligence Configuration (Developer Mode) */}
          <div style={{ backgroundColor: '#F8FAFC', borderRadius: '20px', border: '1.5px solid #E2E8F0', padding: '24px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div style={{ width: '40px', height: '40px', borderRadius: '12px', background: 'linear-gradient(135deg, #10A37F 0%, #6366F1 100%)', color: '#FFFFFF', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 4px 12px rgba(16, 163, 127, 0.25)' }}>
                  <Sparkles size={20} />
                </div>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <h3 style={{ fontSize: '15.5px', fontWeight: '800', color: '#1E293B', margin: 0 }}>
                      AI Strategic Intelligence & Model Settings
                    </h3>
                    <span style={{
                      fontSize: '11px',
                      fontWeight: '700',
                      padding: '2px 8px',
                      borderRadius: '12px',
                      backgroundColor: (activeAiTab === 'openai' ? aiConfig.hasOpenAiKey : aiConfig.hasApiKey) ? '#DCFCE7' : '#FEF3C7',
                      color: (activeAiTab === 'openai' ? aiConfig.hasOpenAiKey : aiConfig.hasApiKey) ? '#15803D' : '#B45309',
                      border: `1px solid ${(activeAiTab === 'openai' ? aiConfig.hasOpenAiKey : aiConfig.hasApiKey) ? '#86EFAC' : '#FDE68A'}`
                    }}>
                      {activeAiTab === 'openai' 
                        ? (aiConfig.hasOpenAiKey ? `OpenAI Configured (${aiConfig.maskedOpenAiKey || 'Saved'})` : 'OpenAI Key Missing')
                        : (aiConfig.hasApiKey ? `Gemini Configured (${aiConfig.maskedKey || 'Saved'})` : 'Gemini Key Missing')
                      }
                    </span>
                  </div>
                  <p style={{ fontSize: '12.5px', color: '#64748B', margin: '3px 0 0' }}>
                    Powers automated Lost Sales intelligence reports and 1-click ChatGPT.com executive exports.
                  </p>
                </div>
              </div>

              {/* Provider Tabs */}
              <div style={{ display: 'flex', gap: '6px', backgroundColor: '#E2E8F0', padding: '4px', borderRadius: '12px' }}>
                <button
                  type="button"
                  onClick={() => setActiveAiTab('openai')}
                  style={{
                    padding: '6px 14px',
                    borderRadius: '8px',
                    border: 'none',
                    fontSize: '12px',
                    fontWeight: '700',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    backgroundColor: activeAiTab === 'openai' ? '#10A37F' : 'transparent',
                    color: activeAiTab === 'openai' ? '#FFFFFF' : '#475569',
                    boxShadow: activeAiTab === 'openai' ? '0 2px 6px rgba(16, 163, 127, 0.3)' : 'none',
                    transition: 'all 0.15s ease',
                  }}
                >
                  <span>ChatGPT (OpenAI)</span>
                  {aiConfig.provider === 'openai' && (
                    <span style={{ fontSize: '9px', background: 'rgba(255,255,255,0.25)', padding: '1px 5px', borderRadius: '4px' }}>ACTIVE</span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setActiveAiTab('gemini')}
                  style={{
                    padding: '6px 14px',
                    borderRadius: '8px',
                    border: 'none',
                    fontSize: '12px',
                    fontWeight: '700',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    backgroundColor: activeAiTab === 'gemini' ? '#7C3AED' : 'transparent',
                    color: activeAiTab === 'gemini' ? '#FFFFFF' : '#475569',
                    boxShadow: activeAiTab === 'gemini' ? '0 2px 6px rgba(124, 58, 237, 0.3)' : 'none',
                    transition: 'all 0.15s ease',
                  }}
                >
                  <span>Google Gemini</span>
                  {aiConfig.provider === 'gemini' && (
                    <span style={{ fontSize: '9px', background: 'rgba(255,255,255,0.25)', padding: '1px 5px', borderRadius: '4px' }}>ACTIVE</span>
                  )}
                </button>
              </div>
            </div>

            {aiSaveSuccess && (
              <div style={{ padding: '10px 14px', borderRadius: '10px', backgroundColor: '#DCFCE7', border: '1px solid #86EFAC', color: '#15803D', fontSize: '12.5px', fontWeight: '700' }}>
                AI Configuration saved successfully! Active engine set to {activeAiTab === 'openai' ? 'OpenAI ChatGPT' : 'Google Gemini'}.
              </div>
            )}

            {aiTestResult && (
              <div style={{
                padding: '10px 14px',
                borderRadius: '10px',
                backgroundColor: aiTestResult.success ? '#DCFCE7' : '#FEE2E2',
                border: `1px solid ${aiTestResult.success ? '#86EFAC' : '#FECDD3'}`,
                color: aiTestResult.success ? '#15803D' : '#DC2626',
                fontSize: '12.5px',
                fontWeight: '600'
              }}>
                {aiTestResult.message}
              </div>
            )}

            {/* OPENAI TAB */}
            {activeAiTab === 'openai' && (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '16px', marginTop: '4px' }}>
                <div>
                  <label className="form-label">
                    OpenAI API Key (ChatGPT)
                  </label>
                  <div style={{ position: 'relative' }}>
                    <input
                      type={showOpenAiKey ? 'text' : 'password'}
                      placeholder={aiConfig.hasOpenAiKey ? `Current: ${aiConfig.maskedOpenAiKey} (Enter new to replace)` : 'sk-proj-...'}
                      value={openAiApiKeyInput}
                      onChange={(e) => setOpenAiApiKeyInput(e.target.value)}
                      style={{
                        width: '100%',
                        padding: '10px 42px 10px 14px',
                        borderRadius: '10px',
                        border: '1.5px solid #CBD5E1',
                        fontSize: '13px',
                        fontFamily: 'monospace',
                        outline: 'none',
                        backgroundColor: '#FFFFFF',
                        boxSizing: 'border-box'
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => setShowOpenAiKey(!showOpenAiKey)}
                      style={{
                        position: 'absolute',
                        right: '10px',
                        top: '50%',
                        transform: 'translateY(-50%)',
                        border: 'none',
                        backgroundColor: 'transparent',
                        color: '#64748B',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        padding: '4px'
                      }}
                      title={showOpenAiKey ? 'Hide key' : 'Show key'}
                    >
                      {showOpenAiKey ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                  <span style={{ fontSize: '11px', color: '#64748B', display: 'block', marginTop: '4px' }}>
                    Get an API key from <a href="https://platform.openai.com/api-keys" target="_blank" rel="noreferrer" style={{ color: '#0284C7', textDecoration: 'underline' }}>OpenAI Platform</a>. Enables both native in-app reports and 1-click ChatGPT.com export.
                  </span>
                </div>

                <div>
                  <label className="form-label">
                    OpenAI Model
                  </label>
                  <select
                    value={isOpenAiCustomModel ? 'custom' : openAiModelInput}
                    onChange={(e) => {
                      if (e.target.value === 'custom') {
                        setIsOpenAiCustomModel(true);
                        if (openAiCustomModelInput.trim()) {
                          setOpenAiModelInput(openAiCustomModelInput.trim());
                        }
                      } else {
                        setIsOpenAiCustomModel(false);
                        setOpenAiModelInput(e.target.value);
                      }
                    }}
                    style={{
                      width: '100%',
                      padding: '10px 14px',
                      borderRadius: '10px',
                      border: '1.5px solid #CBD5E1',
                      fontSize: '13px',
                      outline: 'none',
                      backgroundColor: '#FFFFFF',
                      cursor: 'pointer',
                      boxSizing: 'border-box'
                    }}
                  >
                    <option value="gpt-4o-mini">gpt-4o-mini (Fast, highly cost-effective, recommended)</option>
                    <option value="gpt-4o">gpt-4o (Flagship reasoning & deep intelligence)</option>
                    <option value="o3-mini">o3-mini (Advanced mathematical & strategic reasoning)</option>
                    <option value="o1-mini">o1-mini (Specialized reasoning model)</option>
                    <option value="custom">⚙️ Custom Model (Enter your own OpenAI model)...</option>
                  </select>

                  {isOpenAiCustomModel && (
                    <div style={{ marginTop: '8px' }}>
                      <label className="form-label">
                        Custom OpenAI Model Identifier:
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. gpt-4-turbo, gpt-3.5-turbo, ft:gpt-4o-mini..."
                        value={openAiCustomModelInput}
                        onChange={(e) => {
                          setOpenAiCustomModelInput(e.target.value);
                          setOpenAiModelInput(e.target.value);
                        }}
                        style={{
                          width: '100%',
                          padding: '9px 13px',
                          borderRadius: '9px',
                          border: '1.5px solid #CBD5E1',
                          fontSize: '13px',
                          outline: 'none',
                          boxSizing: 'border-box',
                          backgroundColor: '#F8FAFC',
                          fontFamily: 'monospace',
                        }}
                      />
                    </div>
                  )}

                  <span style={{ fontSize: '11px', color: '#64748B', display: 'block', marginTop: '4px' }}>
                    Select the model used for executive lost sales analysis and action plans.
                  </span>
                </div>
              </div>
            )}

            {/* GEMINI TAB */}
            {activeAiTab === 'gemini' && (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '16px', marginTop: '4px' }}>
                <div>
                  <label className="form-label">
                    Gemini API Key
                  </label>
                  <div style={{ position: 'relative' }}>
                    <input
                      type={showAiKey ? 'text' : 'password'}
                      placeholder={aiConfig.hasApiKey ? `Current: ${aiConfig.maskedKey} (Enter new to replace)` : 'AIzaSy...'}
                      value={aiApiKeyInput}
                      onChange={(e) => setAiApiKeyInput(e.target.value)}
                      style={{
                        width: '100%',
                        padding: '10px 42px 10px 14px',
                        borderRadius: '10px',
                        border: '1.5px solid #CBD5E1',
                        fontSize: '13px',
                        fontFamily: 'monospace',
                        outline: 'none',
                        backgroundColor: '#FFFFFF',
                        boxSizing: 'border-box'
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => setShowAiKey(!showAiKey)}
                      style={{
                        position: 'absolute',
                        right: '10px',
                        top: '50%',
                        transform: 'translateY(-50%)',
                        border: 'none',
                        backgroundColor: 'transparent',
                        color: '#64748B',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        padding: '4px'
                      }}
                      title={showAiKey ? 'Hide key' : 'Show key'}
                    >
                      {showAiKey ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                  <span style={{ fontSize: '11px', color: '#64748B', display: 'block', marginTop: '4px' }}>
                    Get an API key from <a href="https://aistudio.google.com" target="_blank" rel="noreferrer" style={{ color: '#0284C7', textDecoration: 'underline' }}>Google AI Studio</a>.
                  </span>
                </div>

                <div>
                  <label className="form-label">
                    Gemini Model
                  </label>
                  <select
                    value={isCustomModel ? 'custom' : aiModelInput}
                    onChange={(e) => {
                      if (e.target.value === 'custom') {
                        setIsCustomModel(true);
                        if (customModelInput.trim()) {
                          setAiModelInput(customModelInput.trim());
                        }
                      } else {
                        setIsCustomModel(false);
                        setAiModelInput(e.target.value);
                      }
                    }}
                    style={{
                      width: '100%',
                      padding: '10px 14px',
                      borderRadius: '10px',
                      border: '1.5px solid #CBD5E1',
                      fontSize: '13px',
                      outline: 'none',
                      backgroundColor: '#FFFFFF',
                      cursor: 'pointer',
                      boxSizing: 'border-box'
                    }}
                  >
                    <option value="gemini-3.5-flash">gemini-3.5-flash (High speed, latest 3.5 generation)</option>
                    <option value="gemini-2.0-flash">gemini-2.0-flash (Next-generation fast model)</option>
                    <option value="gemini-1.5-flash">gemini-1.5-flash (Fast, recommended)</option>
                    <option value="gemini-1.5-pro">gemini-1.5-pro (High intelligence & reasoning)</option>
                    <option value="custom">⚙️ Custom Model (Enter your own model identifier)...</option>
                  </select>

                  {isCustomModel && (
                    <div style={{ marginTop: '8px' }}>
                      <label className="form-label">
                        Custom Model Identifier / String:
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. gemini-2.5-flash, gemini-exp-1206, tunedModels/my-model"
                        value={customModelInput}
                        onChange={(e) => {
                          setCustomModelInput(e.target.value);
                          setAiModelInput(e.target.value);
                        }}
                        style={{
                          width: '100%',
                          padding: '9px 13px',
                          borderRadius: '9px',
                          border: '1.5px solid #CBD5E1',
                          fontSize: '13px',
                          outline: 'none',
                          boxSizing: 'border-box',
                          backgroundColor: '#F8FAFC',
                          fontFamily: 'monospace',
                        }}
                      />
                      <span style={{ fontSize: '10.5px', color: '#64748B', display: 'block', marginTop: '3px' }}>
                        Enter any valid Google Gemini model identifier supported by your Google AI Studio API key.
                      </span>
                    </div>
                  )}

                  <span style={{ fontSize: '11px', color: '#64748B', display: 'block', marginTop: '4px' }}>
                    Select or specify the Google Gemini model used to analyze lost leads.
                  </span>
                </div>
              </div>
            )}

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px', marginTop: '6px' }}>
              <div style={{ fontSize: '12px', color: '#64748B' }}>
                Active CRM Provider: <strong style={{ color: activeAiTab === 'openai' ? '#10A37F' : '#7C3AED' }}>{activeAiTab === 'openai' ? 'OpenAI ChatGPT' : 'Google Gemini'}</strong>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <button
                  type="button"
                  onClick={handleTestAiConnection}
                  disabled={testingAi}
                  style={{
                    padding: '9px 16px',
                    borderRadius: '10px',
                    border: '1.5px solid #CBD5E1',
                    backgroundColor: '#FFFFFF',
                    color: '#334155',
                    fontSize: '13px',
                    fontWeight: '700',
                    cursor: testingAi ? 'not-allowed' : 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    opacity: testingAi ? 0.7 : 1
                  }}
                >
                  <RefreshCw size={14} className={testingAi ? 'spin' : ''} />
                  <span>{testingAi ? 'Testing...' : `Test ${activeAiTab === 'openai' ? 'OpenAI' : 'Gemini'} Connection`}</span>
                </button>

                <button
                  type="button"
                  onClick={handleSaveAiConfig}
                  disabled={savingAi}
                  style={{
                    padding: '9px 18px',
                    borderRadius: '10px',
                    border: 'none',
                    background: activeAiTab === 'openai' ? 'linear-gradient(135deg, #10A37F 0%, #059669 100%)' : 'linear-gradient(135deg, #7C3AED 0%, #6366F1 100%)',
                    color: '#FFFFFF',
                    fontSize: '13px',
                    fontWeight: '700',
                    cursor: savingAi ? 'not-allowed' : 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    boxShadow: activeAiTab === 'openai' ? '0 2px 8px rgba(16, 163, 127, 0.3)' : '0 2px 8px rgba(124, 58, 237, 0.3)',
                    opacity: savingAi ? 0.7 : 1
                  }}
                >
                  <Save size={14} />
                  <span>{savingAi ? 'Saving...' : 'Save AI Configuration'}</span>
                </button>
              </div>
            </div>
          </div>


          <div style={{ backgroundColor: '#FEF2F2', borderRadius: '20px', border: '1.5px solid #FECDD3', padding: '24px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <div style={{ width: '36px', height: '36px', borderRadius: '10px', backgroundColor: '#FEE2E2', color: '#DC2626', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Key size={18} />
              </div>
              <div>
                <h3 style={{ fontSize: '15px', fontWeight: '800', color: '#991B1B', margin: 0 }}>
                  Developer Database Reset & Data Wipe Zone
                </h3>
                <p style={{ fontSize: '12px', color: '#991B1B', margin: '2px 0 0' }}>
                  Requires developer security key configured in backend `.env` file (<code style={{ backgroundColor: '#FEE2E2', padding: '2px 6px', borderRadius: '4px', fontWeight: '700' }}>vasantham_dev_secret_wipe_key_2026</code>).
                </p>
              </div>
            </div>

            {wipeSuccess && (
              <div style={{ padding: '10px 14px', borderRadius: '10px', backgroundColor: '#DCFCE7', border: '1px solid #86EFAC', color: '#15803D', fontSize: '12.5px', fontWeight: '700' }}>
                {wipeSuccess}
              </div>
            )}

            {wipeError && (
              <div style={{ padding: '10px 14px', borderRadius: '10px', backgroundColor: '#FEE2E2', border: '1px solid #FECDD3', color: '#DC2626', fontSize: '12.5px', fontWeight: '700' }}>
                {wipeError}
              </div>
            )}

            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', maxWidth: '520px' }}>
              <input
                type={showDevKey ? 'text' : 'password'}
                placeholder="Enter DEV_KEY to authorize"
                value={devKeyInput}
                onChange={(e) => setDevKeyInput(e.target.value)}
                style={{ flex: 1, padding: '9.5px 14px', borderRadius: '10px', border: '1px solid #FECDD3', fontSize: '13px', color: '#0F172A', backgroundColor: '#FFFFFF' }}
              />
              <button
                type="button"
                onClick={() => setShowDevKey(!showDevKey)}
                style={{ backgroundColor: '#FFFFFF', border: '1px solid #FECDD3', color: '#991B1B', borderRadius: '10px', padding: '9.5px 12px', cursor: 'pointer', fontSize: '12px', fontWeight: '700' }}
              >
                {showDevKey ? 'Hide Key' : 'Show Key'}
              </button>
              <button
                type="button"
                onClick={handleWipeDatabase}
                disabled={wipingData}
                style={{ backgroundColor: '#DC2626', color: '#FFFFFF', border: 'none', borderRadius: '10px', padding: '9.5px 18px', fontSize: '12.5px', fontWeight: '800', cursor: 'pointer', boxShadow: '0 2px 6px rgba(220, 38, 38, 0.3)', whiteSpace: 'nowrap' }}
              >
                {wipingData ? 'Purging Data...' : 'Purge Database'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Import Modal */}
      {importModalMode && (
        <DataImportModal
          mode={importModalMode}
          onClose={() => setImportModalMode(null)}
          onImportSuccess={() => window.location.reload()}
        />
      )}
    </div>
  );
};
