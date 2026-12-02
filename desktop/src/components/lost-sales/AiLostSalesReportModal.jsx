import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  Sparkles,
  Calendar,
  AlertTriangle,
  FileText,
  History,
  CheckCircle2,
  ExternalLink,
  Printer,
  RefreshCw,
  X,
  ChevronRight,
  TrendingUp,
  Target,
  Building2,
  Lightbulb,
  ShieldAlert,
  IndianRupee,
  Layers,
  Check,
  Lock,
  Settings
} from 'lucide-react';
import { api } from '../../services/api';
import { AiReportViewer } from './AiReportViewer';

/**
 * AI Showroom Business Report Modal
 * - Robust CSS inline styles (no Tailwind dependency).
 * - Minimalistic contents with high-contrast text visibility.
 * - In-app AI report is ONLY visible and accessible if an API key (OpenAI or Gemini) is configured in Settings.
 * - If no API key is provided, the In-App AI generator shows a locked notice with clear instructions, while ChatGPT.com 1-Click Export remains available.
 */
export const AiLostSalesReportModal = ({ onClose, initialReportType, initialMonth, initialYear }) => {
  const [activeTab, setActiveTab] = useState('generate'); // 'generate' | 'viewer' | 'history'
  const [status, setStatus] = useState(null);
  const [aiConfig, setAiConfig] = useState(null);

  const todayStr = new Date().toISOString().substring(0, 7);
  const currentYearStr = new Date().getFullYear().toString();
  const [selectedMonth, setSelectedMonth] = useState(initialMonth || todayStr);
  const [selectedYear, setSelectedYear] = useState(initialYear || currentYearStr);

  const [loadingStatus, setLoadingStatus] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [exportingChatGpt, setExportingChatGpt] = useState(false);
  const [exportingGemini, setExportingGemini] = useState(false);
  const [chatGptNotice, setChatGptNotice] = useState(null);
  const [selectedReportType, setSelectedReportType] = useState(initialReportType || 'monthly');
  const [currentReport, setCurrentReport] = useState(null);
  const [reportsHistory, setReportsHistory] = useState([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [error, setError] = useState(null);

  // Fetch report quota status & AI key status
  const fetchStatusAndConfig = async (overrideParams) => {
    try {
      setLoadingStatus(true);
      setError(null);
      const m = overrideParams?.month || selectedMonth;
      const y = overrideParams?.year || selectedYear;

      const [statusRes, configRes] = await Promise.all([
        api.getAiReportStatus({ month: m, year: y }).catch((e) => ({ success: false, message: e.message })),
        api.getAiConfig().catch((e) => ({ success: false, message: e.message })),
      ]);

      if (statusRes && statusRes.success) {
        setStatus(statusRes.data);
      }
      if (configRes && configRes.success) {
        setAiConfig(configRes);
      }
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || 'Error checking AI report settings');
    } finally {
      setLoadingStatus(false);
    }
  };

  // Fetch saved reports
  const fetchHistory = async () => {
    try {
      setLoadingHistory(true);
      const res = await api.getAiReportsHistory();
      if (res && res.success && Array.isArray(res.data)) {
        setReportsHistory(res.data);
      }
    } catch (err) {
      console.error('Failed to load reports history:', err);
    } finally {
      setLoadingHistory(false);
    }
  };

  useEffect(() => {
    fetchStatusAndConfig({ month: selectedMonth, year: selectedYear });
    fetchHistory();
  }, [selectedMonth, selectedYear]);

  // Determine if API Key is configured in settings
  const hasApiKey = Boolean(
    status?.hasApiKey ||
    aiConfig?.hasApiKey ||
    aiConfig?.hasOpenAiKey
  );

  const activeProviderName = aiConfig?.hasOpenAiKey
    ? `OpenAI (${aiConfig.openaiModel || 'GPT-4o'})`
    : aiConfig?.hasApiKey
    ? `Gemini (${aiConfig.model || 'Gemini 1.5'})`
    : status?.activeProvider === 'openai'
    ? 'OpenAI ChatGPT'
    : status?.activeProvider === 'gemini'
    ? 'Google Gemini'
    : null;

  // Handle in-app generation
  const handleGenerate = async (reportType) => {
    if (!hasApiKey) {
      setError('An API Key is required in Settings to generate in-app AI reports.');
      return;
    }

    try {
      setGenerating(true);
      setError(null);
      const periodToUse = reportType === 'monthly' ? selectedMonth : selectedYear;
      const res = await api.generateAiReport({
        reportType,
        period: periodToUse,
      });

      if (res && res.success && res.data) {
        setCurrentReport(res.data);
        setActiveTab('viewer');
        fetchStatusAndConfig();
        fetchHistory();
      } else {
        setError(res?.message || 'Failed to generate AI report');
      }
    } catch (err) {
      const errMsg = err?.response?.data?.message || err?.message || 'Failed to generate AI report';
      setError(errMsg);
    } finally {
      setGenerating(false);
    }
  };

  // Resilient clipboard copy helper
  const copyToClipboard = async (text) => {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch (e) {
      console.warn('navigator.clipboard.writeText failed, using fallback textarea...', e);
    }
    try {
      const textArea = document.createElement('textarea');
      textArea.value = text;
      textArea.style.position = 'fixed';
      textArea.style.left = '-999999px';
      textArea.style.top = '-999999px';
      document.body.appendChild(textArea);
      textArea.focus();
      textArea.select();
      const success = document.execCommand('copy');
      document.body.removeChild(textArea);
      return success;
    } catch (err) {
      console.warn('Fallback copy failed:', err);
      return false;
    }
  };

  // Export full period dataset prompt and launch ChatGPT.com
  const handleOpenInChatGPT = async (reportType) => {
    try {
      setExportingChatGpt(true);
      setChatGptNotice(null);
      setError(null);
      const periodToUse = reportType === 'monthly' ? selectedMonth : selectedYear;
      const res = await api.getChatGptPrompt({ reportType, period: periodToUse });
      const promptText = res?.data?.prompt || res?.prompt;

      if (res && res.success && promptText) {
        await copyToClipboard(promptText);
        window.open('https://chatgpt.com/', '_blank', 'noopener,noreferrer');
        setChatGptNotice({
          period: periodToUse,
          type: reportType,
          provider: 'ChatGPT',
          message: `ChatGPT prompt with showroom data copied to clipboard! Paste (Ctrl+V) in the opened ChatGPT tab.`
        });
      } else {
        setError(res?.message || 'Failed to prepare ChatGPT prompt. Please ensure records exist for the selected period.');
      }
    } catch (err) {
      console.error('Failed to export to ChatGPT:', err);
      setError(err?.response?.data?.message || err?.message || 'Could not export to ChatGPT');
    } finally {
      setExportingChatGpt(false);
    }
  };

  // Export full period dataset prompt and launch Google Gemini (gemini.google.com)
  const handleOpenInGemini = async (reportType) => {
    try {
      setExportingGemini(true);
      setChatGptNotice(null);
      setError(null);
      const periodToUse = reportType === 'monthly' ? selectedMonth : selectedYear;
      const res = await api.getGeminiPrompt({ reportType, period: periodToUse });
      const promptText = res?.data?.prompt || res?.prompt;

      if (res && res.success && promptText) {
        await copyToClipboard(promptText);
        window.open('https://gemini.google.com/app', '_blank', 'noopener,noreferrer');
        setChatGptNotice({
          period: periodToUse,
          type: reportType,
          provider: 'Google Gemini',
          message: `Google Gemini prompt with showroom data copied to clipboard! Paste (Ctrl+V) in the opened Gemini tab.`
        });
      } else {
        setError(res?.message || 'Failed to prepare Gemini prompt. Please ensure records exist for the selected period.');
      }
    } catch (err) {
      console.error('Failed to export to Gemini:', err);
      setError(err?.response?.data?.message || err?.message || 'Could not export to Gemini');
    } finally {
      setExportingGemini(false);
    }
  };

  // View archived report
  const handleViewArchivedReport = async (report) => {
    if (report && report.content && (report.content.rootCauses || report.content.areasToImprove)) {
      setCurrentReport(report);
      setActiveTab('viewer');
      return;
    }
    try {
      if (report && report._id) {
        const res = await api.getAiReportById(report._id);
        if (res && res.success && res.data) {
          setCurrentReport(res.data);
          setActiveTab('viewer');
          return;
        }
      }
    } catch (e) {
      console.warn('Could not fetch full report by ID:', e);
    }
    setCurrentReport(report);
    setActiveTab('viewer');
  };

  const handlePrint = () => {
    window.print();
  };

  const currentPeriodStr = selectedReportType === 'monthly' ? selectedMonth : selectedYear;
  const existingSavedReport = selectedReportType === 'monthly'
    ? status?.monthly?.existingReport
    : status?.yearly?.existingReport;

  return createPortal(
    <div
      className="modal-backdrop modal-overlay"
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        width: '100vw',
        height: '100vh',
        backgroundColor: 'rgba(15, 23, 42, 0.78)',
        backdropFilter: 'blur(6px)',
        WebkitBackdropFilter: 'blur(6px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 99999,
        padding: '24px',
        margin: 0,
        boxSizing: 'border-box',
      }}
      onClick={onClose}
    >
      <div
        className="modal-card"
        style={{
          maxWidth: '1440px',
          width: '98%',
          maxHeight: '94vh',
          display: 'flex',
          flexDirection: 'column',
          borderRadius: '20px',
          overflow: 'hidden',
          boxShadow: '0 25px 50px -12px rgba(15, 23, 42, 0.5), 0 0 0 1px rgba(226, 232, 240, 0.9)',
          background: '#FFFFFF',
          border: '1px solid #E2E8F0',
          color: '#0F172A',
          margin: 'auto',
          alignSelf: 'center',
          animation: 'modalSlideUp 0.25s cubic-bezier(0.16, 1, 0.3, 1)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Header */}
        <div className="ar-modal-head">
          <div className="ar-modal-title">
            <span className="ar-modal-icon"><Sparkles size={20} /></span>
            <div>
              <div className="ar-modal-title-row">
                <h2>AI Showroom Business Report</h2>
                {hasApiKey ? (
                  <span className="ar-status ar-status-ok"><Check size={12} /> In-app AI ready{activeProviderName ? ` · ${activeProviderName}` : ''}</span>
                ) : (
                  <span className="ar-status ar-status-warn"><Lock size={12} /> API key missing</span>
                )}
              </div>
              <p>Revenue, footfall, conversion and lost-sales intelligence with clear next steps for the sales floor.</p>
            </div>
          </div>
          <button type="button" className="ar-modal-close" onClick={onClose} title="Close" aria-label="Close">
            <X size={18} />
          </button>
        </div>

        {/* Navigation Tabs Bar */}
        <div
          style={{
            padding: '12px 24px',
            backgroundColor: '#FFFFFF',
            borderBottom: '1px solid #E2E8F0',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '12px',
          }}
        >
          {/* Segmented Pill Container */}
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              padding: '4px',
              borderRadius: '14px',
              backgroundColor: '#F1F5F9',
              border: '1px solid #E2E8F0',
              gap: '4px',
            }}
          >
            <button
              type="button"
              onClick={() => setActiveTab('generate')}
              style={{
                padding: '8px 18px',
                borderRadius: '10px',
                border: 'none',
                background: activeTab === 'generate' ? 'linear-gradient(135deg, #6D28D9 0%, #4F46E5 100%)' : 'transparent',
                color: activeTab === 'generate' ? '#FFFFFF' : '#475569',
                fontSize: '13px',
                fontWeight: activeTab === 'generate' ? '800' : '600',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                boxShadow: activeTab === 'generate' ? '0 4px 12px rgba(109, 40, 217, 0.3)' : 'none',
                transition: 'all 0.2s cubic-bezier(0.16, 1, 0.3, 1)',
              }}
            >
              <Sparkles size={15} color={activeTab === 'generate' ? '#FFFFFF' : '#64748B'} />
              <span>Generate Business Report</span>
            </button>

            {currentReport && (
              <button
                type="button"
                onClick={() => setActiveTab('viewer')}
                style={{
                  padding: '8px 18px',
                  borderRadius: '10px',
                  border: 'none',
                  background: activeTab === 'viewer' ? 'linear-gradient(135deg, #6D28D9 0%, #4F46E5 100%)' : 'transparent',
                  color: activeTab === 'viewer' ? '#FFFFFF' : '#475569',
                  fontSize: '13px',
                  fontWeight: activeTab === 'viewer' ? '800' : '600',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  boxShadow: activeTab === 'viewer' ? '0 4px 12px rgba(109, 40, 217, 0.3)' : 'none',
                  transition: 'all 0.2s cubic-bezier(0.16, 1, 0.3, 1)',
                }}
              >
                <FileText size={15} color={activeTab === 'viewer' ? '#FFFFFF' : '#64748B'} />
                <span>Active Report ({currentReport.period})</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setActiveTab('history')}
              style={{
                padding: '8px 18px',
                borderRadius: '10px',
                border: 'none',
                background: activeTab === 'history' ? 'linear-gradient(135deg, #6D28D9 0%, #4F46E5 100%)' : 'transparent',
                color: activeTab === 'history' ? '#FFFFFF' : '#475569',
                fontSize: '13px',
                fontWeight: activeTab === 'history' ? '800' : '600',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                boxShadow: activeTab === 'history' ? '0 4px 12px rgba(109, 40, 217, 0.3)' : 'none',
                transition: 'all 0.2s cubic-bezier(0.16, 1, 0.3, 1)',
              }}
            >
              <History size={15} color={activeTab === 'history' ? '#FFFFFF' : '#64748B'} />
              <span>Saved History</span>
              <span
                style={{
                  fontSize: '11px',
                  fontWeight: '800',
                  padding: '1px 7px',
                  borderRadius: '10px',
                  backgroundColor: activeTab === 'history' ? 'rgba(255, 255, 255, 0.25)' : '#E2E8F0',
                  color: activeTab === 'history' ? '#FFFFFF' : '#475569',
                }}
              >
                {reportsHistory.length}
              </span>
            </button>
          </div>

          {activeTab === 'viewer' && currentReport && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <button
                type="button"
                onClick={() => handleOpenInGemini(currentReport.reportType || 'monthly')}
                disabled={exportingGemini || exportingChatGpt}
                style={{
                  padding: '7px 14px',
                  borderRadius: '8px',
                  border: '1.2px solid #BFDBFE',
                  backgroundColor: '#EFF6FF',
                  color: '#1D4ED8',
                  fontSize: '12px',
                  fontWeight: '800',
                  cursor: (exportingGemini || exportingChatGpt) ? 'not-allowed' : 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                }}
              >
                <ExternalLink size={13} />
                <span>{exportingGemini ? 'Copying Prompt...' : 'Analyze on Gemini.google.com'}</span>
              </button>

              <button
                type="button"
                onClick={() => handleOpenInChatGPT(currentReport.reportType || 'monthly')}
                disabled={exportingGemini || exportingChatGpt}
                style={{
                  padding: '7px 14px',
                  borderRadius: '8px',
                  border: '1.2px solid #A7F3D0',
                  backgroundColor: '#ECFDF5',
                  color: '#065F46',
                  fontSize: '12px',
                  fontWeight: '800',
                  cursor: (exportingGemini || exportingChatGpt) ? 'not-allowed' : 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                }}
              >
                <span>{exportingChatGpt ? 'Copying Prompt...' : 'Analyze on ChatGPT.com'}</span>
              </button>

              <button
                type="button"
                onClick={handlePrint}
                style={{
                  padding: '7px 14px',
                  borderRadius: '8px',
                  border: '1.2px solid #CBD5E1',
                  backgroundColor: '#FFFFFF',
                  color: '#334155',
                  fontSize: '12px',
                  fontWeight: '800',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                }}
              >
                <Printer size={13} />
                <span>Print PDF</span>
              </button>
            </div>
          )}
        </div>

        {/* Modal Body */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '24px', backgroundColor: '#F8FAFC' }}>
          {/* Error Notice */}
          {error && (
            <div
              style={{
                backgroundColor: '#FEF2F2',
                border: '1.5px solid #FECDD3',
                borderRadius: '14px',
                padding: '14px 18px',
                display: 'flex',
                alignItems: 'flex-start',
                justifyContent: 'space-between',
                gap: '12px',
                marginBottom: '18px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: '10px' }}>
                <AlertTriangle size={18} color="#DC2626" style={{ marginTop: '2px', flexShrink: 0 }} />
                <div>
                  <h4 style={{ margin: 0, fontSize: '13.5px', fontWeight: '800', color: '#991B1B' }}>Notice</h4>
                  <p style={{ margin: '3px 0 0', fontSize: '12.5px', color: '#B91C1C', fontWeight: '600', lineHeight: 1.45 }}>
                    {error}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setError(null)}
                style={{ background: 'none', border: 'none', color: '#DC2626', cursor: 'pointer', padding: '4px' }}
              >
                <X size={15} />
              </button>
            </div>
          )}

          {/* TAB 1: GENERATE REPORT */}
          {activeTab === 'generate' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
              {chatGptNotice && (
                <div
                  style={{
                    backgroundColor: '#ECFDF5',
                    border: '1.5px solid #A7F3D0',
                    borderRadius: '14px',
                    padding: '14px 18px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '12px',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <div style={{ width: '32px', height: '32px', borderRadius: '8px', backgroundColor: '#D1FAE5', color: '#059669', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                      <Check size={18} />
                    </div>
                    <div>
                      <strong style={{ fontSize: '12.5px', color: '#065F46', display: 'block', fontWeight: '800' }}>
                        Prompt Copied to Clipboard
                      </strong>
                      <span style={{ fontSize: '12px', color: '#047857', fontWeight: '600' }}>
                        {chatGptNotice.message}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setChatGptNotice(null)}
                    style={{ background: 'none', border: 'none', color: '#059669', cursor: 'pointer' }}
                  >
                    <X size={16} />
                  </button>
                </div>
              )}

              {/* Minimalist Period Control Bar */}
              <div
                style={{
                  backgroundColor: '#FFFFFF',
                  borderRadius: '16px',
                  border: '1.2px solid #E2E8F0',
                  padding: '18px 20px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: '14px',
                  boxShadow: '0 2px 6px rgba(15, 23, 42, 0.03)',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                  <div
                    style={{
                      width: '38px',
                      height: '38px',
                      borderRadius: '10px',
                      backgroundColor: '#EEF2FF',
                      color: '#4F46E5',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Calendar size={20} />
                  </div>
                  <div>
                    <h3 style={{ margin: 0, fontSize: '14px', fontWeight: '800', color: '#0F172A' }}>
                      Report Scope & Period
                    </h3>
                    <p style={{ margin: '2px 0 0', fontSize: '12px', color: '#64748B', fontWeight: '600' }}>
                      Select whether you want a single Month analysis or Annual Showroom Audit.
                    </p>
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  {/* Segmented Type Switch */}
                  <div style={{ display: 'inline-flex', padding: '4px', borderRadius: '12px', backgroundColor: '#F1F5F9', border: '1px solid #CBD5E1', gap: '3px' }}>
                    <button
                      type="button"
                      onClick={() => setSelectedReportType('monthly')}
                      style={{
                        padding: '7px 16px',
                        borderRadius: '8px',
                        border: 'none',
                        fontSize: '12.5px',
                        fontWeight: selectedReportType === 'monthly' ? '800' : '600',
                        cursor: 'pointer',
                        background: selectedReportType === 'monthly' ? 'linear-gradient(135deg, #6D28D9 0%, #4F46E5 100%)' : 'transparent',
                        color: selectedReportType === 'monthly' ? '#FFFFFF' : '#475569',
                        boxShadow: selectedReportType === 'monthly' ? '0 2px 6px rgba(109, 40, 217, 0.3)' : 'none',
                        transition: 'all 0.15s ease',
                      }}
                    >
                      Monthly Report
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedReportType('yearly')}
                      style={{
                        padding: '7px 16px',
                        borderRadius: '8px',
                        border: 'none',
                        fontSize: '12.5px',
                        fontWeight: selectedReportType === 'yearly' ? '800' : '600',
                        cursor: 'pointer',
                        background: selectedReportType === 'yearly' ? 'linear-gradient(135deg, #6D28D9 0%, #4F46E5 100%)' : 'transparent',
                        color: selectedReportType === 'yearly' ? '#FFFFFF' : '#475569',
                        boxShadow: selectedReportType === 'yearly' ? '0 2px 6px rgba(109, 40, 217, 0.3)' : 'none',
                        transition: 'all 0.15s ease',
                      }}
                    >
                      Annual Audit
                    </button>
                  </div>

                  {/* Period Input Picker */}
                  {selectedReportType === 'monthly' ? (
                    <input
                      type="month"
                      value={selectedMonth}
                      onChange={(e) => setSelectedMonth(e.target.value)}
                      style={{
                        padding: '6px 12px',
                        borderRadius: '10px',
                        border: '1.2px solid #CBD5E1',
                        fontSize: '12px',
                        fontWeight: '800',
                        color: '#0F172A',
                        backgroundColor: '#FFFFFF',
                        cursor: 'pointer',
                      }}
                    />
                  ) : (
                    <select
                      value={selectedYear}
                      onChange={(e) => setSelectedYear(e.target.value)}
                      style={{
                        padding: '6px 12px',
                        borderRadius: '10px',
                        border: '1.2px solid #CBD5E1',
                        fontSize: '12px',
                        fontWeight: '800',
                        color: '#0F172A',
                        backgroundColor: '#FFFFFF',
                        cursor: 'pointer',
                      }}
                    >
                      {[new Date().getFullYear(), new Date().getFullYear() - 1, new Date().getFullYear() - 2].map((yr) => (
                        <option key={yr} value={String(yr)}>
                          Year {yr}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              </div>

              {/* In-App AI Report Section (CONDITIONALLY VISIBLE BASED ON API KEY IN SETTINGS) */}
              {hasApiKey ? (
                <div
                  style={{
                    backgroundColor: '#FFFFFF',
                    borderRadius: '16px',
                    border: '1.5px solid #C4B5FD',
                    padding: '22px',
                    boxShadow: '0 4px 14px rgba(124, 58, 237, 0.05)',
                    position: 'relative',
                    overflow: 'hidden',
                  }}
                >
                  <div
                    style={{
                      height: '4px',
                      background: 'linear-gradient(90deg, #7C3AED, #6366F1, #10B981)',
                      position: 'absolute',
                      top: 0,
                      left: 0,
                      right: 0,
                    }}
                  />
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '16px', marginTop: '4px' }}>
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <span
                          style={{
                            fontSize: '11px',
                            fontWeight: '800',
                            padding: '2px 8px',
                            borderRadius: '6px',
                            backgroundColor: '#F5F3FF',
                            color: '#6D28D9',
                            border: '1px solid #DDD6FE',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                          }}
                        >
                          <Sparkles size={12} />
                          Direct In-App AI Report
                        </span>
                        <span style={{ fontSize: '12px', fontWeight: '700', color: '#64748B' }}>
                          Powered by {activeProviderName}
                        </span>
                      </div>
                      <h4 style={{ margin: '8px 0 0', fontSize: '16px', fontWeight: '800', color: '#0F172A' }}>
                        Generate {selectedReportType === 'monthly' ? selectedMonth : `Year ${selectedYear}`} In-App AI Report
                      </h4>
                      <p style={{ margin: '4px 0 0', fontSize: '12.5px', color: '#475569', fontWeight: '600', maxWidth: '620px', lineHeight: 1.5 }}>
                        Feeds all showroom inquiries, closed bills, walk-in footfalls, lost sales records, and targets strictly for {currentPeriodStr} into the AI engine.
                      </p>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                      {existingSavedReport && (
                        <button
                          type="button"
                          onClick={() => handleViewArchivedReport(existingSavedReport)}
                          style={{
                            padding: '10px 16px',
                            borderRadius: '10px',
                            border: '1.2px solid #CBD5E1',
                            fontSize: '12px',
                            fontWeight: '800',
                            color: '#334155',
                            backgroundColor: '#F8FAFC',
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '6px',
                          }}
                        >
                          <FileText size={14} color="#6D28D9" />
                          <span>View Saved</span>
                        </button>
                      )}

                      <button
                        type="button"
                        disabled={generating || exportingChatGpt}
                        onClick={() => handleGenerate(selectedReportType)}
                        style={{
                          padding: '10px 20px',
                          borderRadius: '10px',
                          border: 'none',
                          background: 'linear-gradient(135deg, #7C3AED 0%, #6366F1 100%)',
                          color: '#FFFFFF',
                          fontSize: '12.5px',
                          fontWeight: '800',
                          cursor: (generating || exportingChatGpt) ? 'not-allowed' : 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '8px',
                          boxShadow: '0 4px 12px rgba(124, 58, 237, 0.28)',
                          opacity: (generating || exportingChatGpt) ? 0.65 : 1,
                        }}
                      >
                        {generating ? (
                          <>
                            <RefreshCw size={14} className="spin-anim" />
                            <span>Generating Report...</span>
                          </>
                        ) : (
                          <>
                            <Sparkles size={14} />
                            <span>Generate In-App Report</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                /* Sleek Locked Card when API Key is NOT in Settings */
                <div
                  style={{
                    backgroundColor: '#FFFFFF',
                    borderRadius: '16px',
                    border: '1.2px solid #E2E8F0',
                    padding: '20px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: '16px',
                    boxShadow: '0 2px 6px rgba(15, 23, 42, 0.03)',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: '14px' }}>
                    <div
                      style={{
                        width: '38px',
                        height: '38px',
                        borderRadius: '10px',
                        backgroundColor: '#FEF3C7',
                        color: '#B45309',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                      }}
                    >
                      <Lock size={18} />
                    </div>
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <h4 style={{ margin: 0, fontSize: '14px', fontWeight: '800', color: '#0F172A' }}>
                          In-App AI Report Locked
                        </h4>
                        <span style={{ fontSize: '10px', fontWeight: '800', padding: '2px 7px', borderRadius: '5px', backgroundColor: '#FEF3C7', color: '#92400E' }}>
                          API Key Required
                        </span>
                      </div>
                      <p style={{ margin: '4px 0 0', fontSize: '12px', color: '#64748B', fontWeight: '600', maxWidth: '580px', lineHeight: 1.5 }}>
                        The In-App AI Report feature is only visible when an OpenAI (ChatGPT) or Google Gemini API Key is entered in <strong>Settings → AI Configuration</strong>.
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={onClose}
                    style={{
                      padding: '8px 16px',
                      borderRadius: '8px',
                      border: '1.2px solid #C4B5FD',
                      backgroundColor: '#F5F3FF',
                      color: '#6D28D9',
                      fontSize: '12px',
                      fontWeight: '800',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px',
                    }}
                  >
                    <Settings size={14} />
                    <span>Open Settings</span>
                  </button>
                </div>
              )}

              {/* 1-Click Web AI Intelligence Export Card (Always available) */}
              <div
                style={{
                  backgroundColor: '#FFFFFF',
                  borderRadius: '16px',
                  border: '1.2px solid #E2E8F0',
                  padding: '20px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: '16px',
                  boxShadow: '0 2px 6px rgba(15, 23, 42, 0.03)',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: '14px' }}>
                  <div
                    style={{
                      width: '38px',
                      height: '38px',
                      borderRadius: '10px',
                      backgroundColor: '#EFF6FF',
                      color: '#2563EB',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    <ExternalLink size={18} />
                  </div>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <h4 style={{ margin: 0, fontSize: '14px', fontWeight: '800', color: '#0F172A' }}>
                        1-Click Web AI Business Intelligence Export
                      </h4>
                      <span style={{ fontSize: '10px', fontWeight: '800', padding: '2px 7px', borderRadius: '5px', backgroundColor: '#DBEAFE', color: '#1E40AF' }}>
                        Google Gemini & ChatGPT Ready
                      </span>
                    </div>
                    <p style={{ margin: '4px 0 0', fontSize: '12px', color: '#64748B', fontWeight: '600', maxWidth: '540px', lineHeight: 1.5 }}>
                      Compiles 100% of showroom lost sales, footfall, quotations, and staff metrics for {currentPeriodStr} into clean structured markdown tables, copies to clipboard, and opens your chosen AI web app.
                    </p>
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  {/* Google Gemini 1-Click Button */}
                  <button
                    type="button"
                    disabled={generating || exportingGemini || exportingChatGpt}
                    onClick={() => handleOpenInGemini(selectedReportType)}
                    style={{
                      padding: '10px 16px',
                      borderRadius: '10px',
                      border: '1.2px solid #BFDBFE',
                      backgroundColor: '#EFF6FF',
                      color: '#1D4ED8',
                      fontSize: '12.5px',
                      fontWeight: '800',
                      cursor: (generating || exportingGemini || exportingChatGpt) ? 'not-allowed' : 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '7px',
                      boxShadow: '0 2px 6px rgba(37, 99, 235, 0.1)',
                    }}
                  >
                    <ExternalLink size={14} />
                    <span>{exportingGemini ? 'Preparing Prompt...' : 'Open in Google Gemini'}</span>
                  </button>

                  {/* ChatGPT 1-Click Button */}
                  <button
                    type="button"
                    disabled={generating || exportingGemini || exportingChatGpt}
                    onClick={() => handleOpenInChatGPT(selectedReportType)}
                    style={{
                      padding: '10px 16px',
                      borderRadius: '10px',
                      border: '1.2px solid #86EFAC',
                      backgroundColor: '#F0FDF4',
                      color: '#15803D',
                      fontSize: '12.5px',
                      fontWeight: '800',
                      cursor: (generating || exportingGemini || exportingChatGpt) ? 'not-allowed' : 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '7px',
                      boxShadow: '0 2px 6px rgba(16, 185, 129, 0.1)',
                    }}
                  >
                    <ExternalLink size={14} />
                    <span>{exportingChatGpt ? 'Preparing Prompt...' : 'Open in ChatGPT'}</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: ACTIVE REPORT VIEWER */}
          {activeTab === 'viewer' && currentReport && (
            <AiReportViewer report={currentReport} onPrint={handlePrint} />
          )}

          {/* TAB 3: SAVED REPORTS ARCHIVE */}
          {activeTab === 'history' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <h3 style={{ margin: 0, fontSize: '14px', fontWeight: '800', color: '#0F172A' }}>
                  Archived Reports ({reportsHistory.length})
                </h3>
              </div>

              {loadingHistory ? (
                <div style={{ padding: '40px', textAlign: 'center', color: '#64748B' }}>
                  <RefreshCw size={22} className="spin-anim" style={{ margin: '0 auto 8px' }} />
                  <div style={{ fontSize: '12px', fontWeight: '700' }}>Loading report archive...</div>
                </div>
              ) : reportsHistory.length === 0 ? (
                <div style={{ padding: '36px', textAlign: 'center', backgroundColor: '#FFFFFF', borderRadius: '14px', border: '1px solid #E2E8F0' }}>
                  <FileText size={32} color="#94A3B8" style={{ margin: '0 auto 10px' }} />
                  <h4 style={{ margin: 0, fontSize: '14px', fontWeight: '800', color: '#0F172A' }}>No Reports Archived Yet</h4>
                  <p style={{ margin: '4px 0 0', fontSize: '12px', fontWeight: '600', color: '#64748B' }}>
                    Generate an AI report to store historical executive intelligence.
                  </p>
                </div>
              ) : (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '12px' }}>
                  {reportsHistory.map((rep) => (
                    <div
                      key={rep._id}
                      style={{
                        backgroundColor: '#FFFFFF',
                        borderRadius: '12px',
                        border: '1.2px solid #E2E8F0',
                        padding: '16px',
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'space-between',
                        gap: '12px',
                      }}
                    >
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px' }}>
                          <span
                            style={{
                              fontSize: '10px',
                              fontWeight: '800',
                              textTransform: 'uppercase',
                              padding: '2px 7px',
                              borderRadius: '5px',
                              backgroundColor: '#F3E8FF',
                              color: '#7C3AED',
                            }}
                          >
                            {rep.reportType}
                          </span>
                          <span style={{ fontSize: '11px', fontWeight: '700', color: '#64748B' }}>
                            {new Date(rep.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                          </span>
                        </div>
                        <h4 style={{ margin: 0, fontSize: '13.5px', fontWeight: '800', color: '#0F172A' }}>
                          {rep.title || `Report for ${rep.period}`}
                        </h4>
                        <p style={{ margin: '4px 0 0', fontSize: '12px', fontWeight: '600', color: '#64748B', lineHeight: 1.4, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                          {rep.summary}
                        </p>
                      </div>

                      <div style={{ borderTop: '1px solid #F1F5F9', paddingTop: '10px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                        <span style={{ fontSize: '12px', fontWeight: '800', color: '#DC2626' }}>
                          ₹{(rep.metrics?.totalLostValue || 0).toLocaleString('en-IN')} lost
                        </span>
                        <button
                          type="button"
                          onClick={() => handleViewArchivedReport(rep)}
                          style={{
                            padding: '6px 12px',
                            borderRadius: '7px',
                            border: '1px solid #E2E8F0',
                            backgroundColor: '#F8FAFC',
                            color: '#6D28D9',
                            fontSize: '12px',
                            fontWeight: '800',
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '4px',
                          }}
                        >
                          <span>Open</span>
                          <ChevronRight size={13} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};
