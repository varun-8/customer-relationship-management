import React, { useState, useEffect } from 'react';
import {
  Palette,
  Layers,
  Hash,
  Building2,
  Database,
  FileText,
  LayoutTemplate,
  Terminal,
} from 'lucide-react';
import { CatalogSettingsView } from '../quotations/CatalogSettingsView';
import { QuotationTemplateSettings } from '../quotations/QuotationTemplateSettings';
import { api } from '../../services/api';
import { useBranding } from '../../context/BrandingContext';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useCustomer } from '../../context/CustomerContext';
import { useSafeTimeout } from '../../hooks/useSafeTimeout';
import { FormBuilderView } from '../form-builder/FormBuilderView';
import { SequenceConfigModal } from './SequenceConfigModal';
import { DataImportModal } from './DataImportModal';
import { BrandingTab } from './tabs/BrandingTab';
import { BusinessWhatsAppTab } from './tabs/BusinessWhatsAppTab';
import { BackupSystemTab } from './tabs/BackupSystemTab';
import { DeveloperModeTab } from './tabs/DeveloperModeTab';
import {
  getStatusTemplates,
  saveStatusTemplates,
  renderWhatsAppMessageText,
  DEFAULT_STATUS_TEMPLATES,
} from '../../utils/whatsappHelper';

const PRESET_GEMINI_MODELS = ['gemini-3.5-flash', 'gemini-2.0-flash', 'gemini-1.5-flash', 'gemini-1.5-pro'];
const PRESET_OPENAI_MODELS = ['gpt-4o-mini', 'gpt-4o', 'o3-mini', 'o1-mini'];

const WA_STATUS_OPTIONS = [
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

export const SettingsView = ({
  initialTab = 'branding',
  devModeUnlocked = false,
  onLockDevMode,
  onOpenQuotations,
}) => {
  const toast = useToast();
  const { user } = useAuth();
  const { refreshAll } = useCustomer();
  const { setSafeTimeout } = useSafeTimeout();
  const isOwner = user?.role === 'owner' || user?.role === 'admin';
  const safeInitialTab = initialTab === 'quotation-template' && !isOwner ? 'branding' : initialTab;
  const [activeSettingsTab, setActiveSettingsTab] = useState(safeInitialTab);
  useEffect(() => {
    if (initialTab) setActiveSettingsTab(initialTab === 'quotation-template' && !isOwner ? 'branding' : initialTab);
  }, [initialTab, isOwner]);

  const [importModalMode, setImportModalMode] = useState(null);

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

  // Branding state
  const [appName, setAppName] = useState(currentAppName || 'Vasantham Tiles & Sanitary Wares');
  const [appShortName, setAppShortName] = useState(currentAppShortName || 'Vasantham CRM');
  const [tagline, setTagline] = useState(currentTagline || 'Tiles, Sanitary Wares, CP Fittings & Adhesives');
  const [logoImage, setLogoImage] = useState(currentLogoImage || '');
  const [primaryColor] = useState(currentPrimaryColor || '#2563EB');
  const [saving, setSaving] = useState(false);
  const [savedSuccess, setSavedSuccess] = useState(false);
  const [error, setError] = useState('');

  // Business profile & WhatsApp templates
  const [storeAddress, setStoreAddress] = useState(branding?.address || '124, Bypass Road, Near Bus Stand, Madurai, Tamil Nadu - 625001');
  const [gstin, setGstin] = useState(branding?.gstin || '33AAAAA0000A1Z5');
  const [storePhone, setStorePhone] = useState(branding?.phone || '+91 98401 23456');
  const [businessSavedSuccess, setBusinessSavedSuccess] = useState(false);
  const [waTemplates, setWaTemplates] = useState(() => getStatusTemplates());
  const [activeWaStatusKey, setActiveWaStatusKey] = useState('followup');

  useEffect(() => {
    if (branding?.address) setStoreAddress(branding.address);
    if (branding?.phone) setStorePhone(branding.phone);
    if (branding?.gstin) setGstin(branding.gstin);
  }, [branding]);

  useEffect(() => {
    api.getWhatsAppTemplates()
      .then((res) => {
        if (res?.success && res.data) setWaTemplates(saveStatusTemplates(res.data));
      })
      .catch(() => {});
  }, []);

  // Developer Mode & AI Config state
  const [devKeyInput, setDevKeyInput] = useState('');
  const [showDevKey, setShowDevKey] = useState(false);
  const [wipingData, setWipingData] = useState(false);
  const [wipeError, setWipeError] = useState('');
  const [wipeSuccess, setWipeSuccess] = useState('');

  const [aiConfig, setAiConfig] = useState({
    provider: 'openai',
    hasApiKey: false,
    maskedKey: '',
    model: 'gemini-1.5-flash',
    hasOpenAiKey: false,
    maskedOpenAiKey: '',
    openaiModel: 'gpt-4o-mini',
  });
  const [activeAiTab, setActiveAiTab] = useState('openai');
  const [aiApiKeyInput, setAiApiKeyInput] = useState('');
  const [aiModelInput, setAiModelInput] = useState('gemini-1.5-flash');
  const [isCustomModel, setIsCustomModel] = useState(false);
  const [customModelInput, setCustomModelInput] = useState('');
  const [showAiKey, setShowAiKey] = useState(false);
  const [openAiApiKeyInput, setOpenAiApiKeyInput] = useState('');
  const [openAiModelInput, setOpenAiModelInput] = useState('gpt-4o-mini');
  const [isOpenAiCustomModel, setIsOpenAiCustomModel] = useState(false);
  const [openAiCustomModelInput, setOpenAiCustomModelInput] = useState('');
  const [showOpenAiKey, setShowOpenAiKey] = useState(false);
  const [testingAi, setTestingAi] = useState(false);
  const [savingAi, setSavingAi] = useState(false);
  const [aiTestResult, setAiTestResult] = useState(null);
  const [aiSaveSuccess, setAiSaveSuccess] = useState(false);

  const syncAiModels = (cfg) => {
    setAiConfig(cfg);
    if (cfg.provider) setActiveAiTab(cfg.provider);
    if (cfg.model) {
      if (PRESET_GEMINI_MODELS.includes(cfg.model)) {
        setAiModelInput(cfg.model);
        setIsCustomModel(false);
      } else {
        setIsCustomModel(true);
        setCustomModelInput(cfg.model);
        setAiModelInput(cfg.model);
      }
    }
    if (cfg.openaiModel) {
      if (PRESET_OPENAI_MODELS.includes(cfg.openaiModel)) {
        setOpenAiModelInput(cfg.openaiModel);
        setIsOpenAiCustomModel(false);
      } else {
        setIsOpenAiCustomModel(true);
        setOpenAiCustomModelInput(cfg.openaiModel);
        setOpenAiModelInput(cfg.openaiModel);
      }
    }
  };

  useEffect(() => {
    if (!devModeUnlocked || activeSettingsTab !== 'dev') return;
    api.getAiConfig()
      .then((res) => { if (res?.success) syncAiModels(res); })
      .catch((e) => console.warn('Could not load AI config:', e));
  }, [devModeUnlocked, activeSettingsTab]);

  // Daily Auto-Backup state
  const [backupConfig, setBackupConfig] = useState(null);
  const [backupPathInput, setBackupPathInput] = useState('');
  const [mirrorPathInput, setMirrorPathInput] = useState('');
  const [savingBackupPath, setSavingBackupPath] = useState(false);
  const [runningAutoBackup, setRunningAutoBackup] = useState(false);
  const [openingFolder, setOpeningFolder] = useState(false);
  const [backupSuccessMsg, setBackupSuccessMsg] = useState('');

  const fetchBackupConfig = async () => {
    try {
      const res = await api.getBackupConfig();
      if (res?.success && res.data) {
        setBackupConfig(res.data);
        setBackupPathInput(res.data.backupDir || '');
        setMirrorPathInput(res.data.mirrorDir || '');
      }
    } catch (e) {
      console.warn('Backup config fetch error:', e);
    }
  };

  useEffect(() => {
    if (activeSettingsTab === 'backup') fetchBackupConfig();
  }, [activeSettingsTab]);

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
    if (res?.success) {
      setSavedSuccess(true);
      setSafeTimeout(() => setSavedSuccess(false), 3000);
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
        if (waRes?.success && waRes.data) setWaTemplates(saveStatusTemplates(waRes.data));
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
    setSafeTimeout(() => setBusinessSavedSuccess(false), 3000);
  };

  const handleUpdateBackupPath = async () => {
    if (!backupPathInput.trim()) return;
    setSavingBackupPath(true);
    setBackupSuccessMsg('');
    try {
      const res = await api.updateBackupConfig({
        backupDir: backupPathInput.trim(),
        mirrorDir: mirrorPathInput.trim(),
      });
      if (res?.success) {
        setBackupSuccessMsg('Backup storage folder location updated successfully!');
        fetchBackupConfig();
      }
    } catch (e) {
      toast.error(e.message || 'Failed to update backup directory path');
    } finally {
      setSavingBackupPath(false);
    }
  };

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
      if (res?.success) {
        setBackupSuccessMsg(`🎉 ${res.message || 'Full backup completed!'}`);
        fetchBackupConfig();
      }
    } catch (e) {
      toast.error(e.message || 'Failed to run backup');
    } finally {
      setRunningAutoBackup(false);
    }
  };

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
      const url = URL.createObjectURL(new Blob([csvString], { type: 'text/csv;charset=utf-8;' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = `Vasantham_CRM_Customers_Export_${new Date().toISOString().split('T')[0]}.csv`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      toast.error(err.message || 'Failed to export customer CSV');
    }
  };

  const handleExportJSONBackup = async () => {
    try {
      const res = await api.exportBackup();
      if (!res?.success || !res.data) throw new Error(res?.message || 'Could not build the backup');
      const backupData = res.data?.data?.whatsappTemplates
        ? res.data
        : { ...res.data, whatsappTemplates: waTemplates };
      const url = URL.createObjectURL(new Blob([JSON.stringify(backupData)], { type: 'application/json' }));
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

  const handleTestAiConnection = async () => {
    const activeGeminiModel = (isCustomModel ? customModelInput.trim() : aiModelInput) || 'gemini-1.5-flash';
    const activeOpenAiModel = (isOpenAiCustomModel ? openAiCustomModelInput.trim() : openAiModelInput) || 'gpt-4o-mini';
    if (activeAiTab === 'gemini' && isCustomModel && !customModelInput.trim()) {
      toast.warning('Please specify your custom Gemini model identifier before testing.');
      return;
    }
    if (activeAiTab === 'openai' && isOpenAiCustomModel && !openAiCustomModelInput.trim()) {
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
      if (res?.success) {
        setAiSaveSuccess(true);
        setAiApiKeyInput('');
        setOpenAiApiKeyInput('');
        const refreshed = await api.getAiConfig();
        if (refreshed?.success) syncAiModels(refreshed);
        setSafeTimeout(() => setAiSaveSuccess(false), 3000);
      }
    } catch (err) {
      toast.error(err.message || 'Failed to save AI configuration');
    } finally {
      setSavingAi(false);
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
      if (res?.success) {
        setWipeSuccess(res.message || 'Database wiped successfully!');
        setDevKeyInput('');
        setTimeout(() => window.location.reload(), 1500);
      } else {
        setWipeError(res?.message || 'Failed to wipe database.');
      }
    } catch (e) {
      setWipeError(e.message || 'Verification failed. Incorrect DEV_KEY.');
    } finally {
      setWipingData(false);
    }
  };

  const tabs = [
    { id: 'branding', label: 'Showroom Branding', icon: Palette },
    { id: 'builder', label: 'Form Builder', icon: Layers },
    { id: 'catalog', label: 'Catalog & Rules', icon: FileText },
    ...(isOwner ? [{ id: 'quotation-template', label: 'Quotation Template', icon: LayoutTemplate }] : []),
    { id: 'sequence', label: 'ID Sequence', icon: Hash },
    { id: 'business', label: 'Business & WhatsApp', icon: Building2 },
    { id: 'backup', label: 'Data Backup & System', icon: Database },
    ...(devModeUnlocked ? [{ id: 'dev', label: 'Developer Mode', icon: Terminal }] : []),
  ];

  const sampleRenderedMsg = renderWhatsAppMessageText(
    {
      customerName: 'Sivaraman Builders',
      requirement: 'Italian Marble Vitrified Tiles, Kohler Sanitaryware',
      quotationValue: 245000,
      nextFollowUp: new Date().toISOString().slice(0, 10),
      status: WA_STATUS_OPTIONS.find((o) => o.key === activeWaStatusKey)?.label || 'Follow-up',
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
      <div role="tablist" aria-label="Settings Navigation" className="settings-tab-dock">
        <div className="settings-tab-list">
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
                className={`settings-tab-btn ${isActive ? 'is-active' : ''}`}
              >
                <Icon size={15} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {devModeUnlocked && <span className="settings-dev-badge">Developer Mode Active</span>}
      </div>

      {activeSettingsTab === 'branding' && (
        <BrandingTab
          appName={appName}
          setAppName={setAppName}
          appShortName={appShortName}
          setAppShortName={setAppShortName}
          tagline={tagline}
          setTagline={setTagline}
          logoImage={logoImage}
          setLogoImage={setLogoImage}
          renderLogo={renderLogo}
          saving={saving}
          savedSuccess={savedSuccess}
          error={error}
          onImageUpload={handleImageUpload}
          onSaveBranding={handleSaveBranding}
        />
      )}

      {activeSettingsTab === 'builder' && (
        <div role="tabpanel" id="panel-builder" aria-labelledby="tab-builder">
          <FormBuilderView />
        </div>
      )}

      {activeSettingsTab === 'catalog' && (
        <div role="tabpanel" id="panel-catalog" aria-labelledby="tab-catalog">
          <CatalogSettingsView
            inSettings={true}
            onOpenTemplate={isOwner ? () => setActiveSettingsTab('quotation-template') : undefined}
            onOpenQuotations={onOpenQuotations}
          />
        </div>
      )}

      {activeSettingsTab === 'quotation-template' && isOwner && (
        <div role="tabpanel" id="panel-quotation-template" aria-labelledby="tab-quotation-template">
          <QuotationTemplateSettings />
        </div>
      )}

      {activeSettingsTab === 'sequence' && (
        <div role="tabpanel" id="panel-sequence" aria-labelledby="tab-sequence">
          <SequenceConfigModal isEmbedded={true} />
        </div>
      )}

      {activeSettingsTab === 'business' && (
        <BusinessWhatsAppTab
          storePhone={storePhone}
          setStorePhone={setStorePhone}
          gstin={gstin}
          setGstin={setGstin}
          storeAddress={storeAddress}
          setStoreAddress={setStoreAddress}
          businessSavedSuccess={businessSavedSuccess}
          waStatusOptions={WA_STATUS_OPTIONS}
          activeWaStatusKey={activeWaStatusKey}
          setActiveWaStatusKey={setActiveWaStatusKey}
          waTemplates={waTemplates}
          setWaTemplates={setWaTemplates}
          sampleRenderedMsg={sampleRenderedMsg}
          onResetWaTemplate={() =>
            setWaTemplates({ ...waTemplates, [activeWaStatusKey]: DEFAULT_STATUS_TEMPLATES[activeWaStatusKey] })
          }
          onInsertTag={(tag) =>
            setWaTemplates({ ...waTemplates, [activeWaStatusKey]: (waTemplates[activeWaStatusKey] || '') + ` ${tag} ` })
          }
          onSaveBusinessProfile={handleSaveBusinessProfile}
        />
      )}

      {activeSettingsTab === 'backup' && (
        <BackupSystemTab
          backupConfig={backupConfig}
          backupPathInput={backupPathInput}
          setBackupPathInput={setBackupPathInput}
          mirrorPathInput={mirrorPathInput}
          setMirrorPathInput={setMirrorPathInput}
          savingBackupPath={savingBackupPath}
          runningAutoBackup={runningAutoBackup}
          openingFolder={openingFolder}
          backupSuccessMsg={backupSuccessMsg}
          onUpdateBackupPath={handleUpdateBackupPath}
          onOpenBackupFolder={handleOpenBackupFolder}
          onRunManualAutoBackup={handleRunManualAutoBackup}
          onExportCustomersCSV={handleExportCustomersCSV}
          onExportJSONBackup={handleExportJSONBackup}
          onOpenImport={setImportModalMode}
        />
      )}

      {devModeUnlocked && activeSettingsTab === 'dev' && (
        <DeveloperModeTab
          onLockAndExit={() => {
            if (onLockDevMode) onLockDevMode();
            setActiveSettingsTab('branding');
          }}
          aiConfig={aiConfig}
          activeAiTab={activeAiTab}
          setActiveAiTab={setActiveAiTab}
          openAiApiKeyInput={openAiApiKeyInput}
          setOpenAiApiKeyInput={setOpenAiApiKeyInput}
          showOpenAiKey={showOpenAiKey}
          setShowOpenAiKey={setShowOpenAiKey}
          openAiModelInput={openAiModelInput}
          setOpenAiModelInput={setOpenAiModelInput}
          isOpenAiCustomModel={isOpenAiCustomModel}
          setIsOpenAiCustomModel={setIsOpenAiCustomModel}
          openAiCustomModelInput={openAiCustomModelInput}
          setOpenAiCustomModelInput={setOpenAiCustomModelInput}
          aiApiKeyInput={aiApiKeyInput}
          setAiApiKeyInput={setAiApiKeyInput}
          showAiKey={showAiKey}
          setShowAiKey={setShowAiKey}
          aiModelInput={aiModelInput}
          setAiModelInput={setAiModelInput}
          isCustomModel={isCustomModel}
          setIsCustomModel={setIsCustomModel}
          customModelInput={customModelInput}
          setCustomModelInput={setCustomModelInput}
          aiSaveSuccess={aiSaveSuccess}
          aiTestResult={aiTestResult}
          testingAi={testingAi}
          savingAi={savingAi}
          onTestAiConnection={handleTestAiConnection}
          onSaveAiConfig={handleSaveAiConfig}
          devKeyInput={devKeyInput}
          setDevKeyInput={setDevKeyInput}
          showDevKey={showDevKey}
          setShowDevKey={setShowDevKey}
          wipingData={wipingData}
          wipeSuccess={wipeSuccess}
          wipeError={wipeError}
          onWipeDatabase={handleWipeDatabase}
        />
      )}

      {importModalMode && (
        <DataImportModal
          mode={importModalMode}
          onClose={() => setImportModalMode(null)}
          onImportSuccess={() => {
            if (refreshAll) refreshAll(true);
            window.dispatchEvent(new CustomEvent('vasantham_manual_refresh'));
          }}
        />
      )}
    </div>
  );
};
