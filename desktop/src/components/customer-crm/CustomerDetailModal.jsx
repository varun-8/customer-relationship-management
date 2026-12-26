import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  Edit3,
  Trash2,
  Phone,
  Copy,
  Check,
  MessageSquare,
  Sparkles,
  MapPin,
  Calendar,
  Building2,
  User,
  Tag,
  DollarSign,
  Clock,
  Send,
  FileText,
  CheckCircle2,
  AlertCircle,
  IndianRupee,
  Layers,
  Compass,
  Lock,
  Package,
  CalendarDays,
  Target,
  History,
  Info,
  ShieldCheck,
  ExternalLink,
} from 'lucide-react';
import { useCustomer } from '../../context/CustomerContext';
import { useBranding } from '../../context/BrandingContext';
import { useToast } from '../../context/ToastContext';
import { api } from '../../services/api';
import { getWhatsAppUrl } from '../../utils/whatsappHelper';
import { copyText } from '../../utils/clipboard';
import { isConfirmedStatus } from '../../utils/status';
import { useEscapeKey } from '../../hooks/useEscapeKey';
import { useFocusTrap } from '../../hooks/useFocusTrap';
import { useSafeTimeout } from '../../hooks/useSafeTimeout';
import { CustomerQuotesModal } from '../quotations/CustomerQuotesModal';
import { CustomerTimelineTab } from './detail/CustomerTimelineTab';
import { CustomerQuickLogTab } from './detail/CustomerQuickLogTab';
import {
  STANDARD_FIELD_KEYS,
  getStatusStyle,
  formatCurrency,
  parseActivityTimeline,
} from './detail/customerDetailHelpers';

export const CustomerDetailModal = ({ customer: initialCustomer, onClose, onEdit, onDelete }) => {
  useEscapeKey(true, onClose);
  const dialogRef = useFocusTrap(true);
  const { setSafeTimeout } = useSafeTimeout();
  const { activeForm, updateCustomer } = useCustomer();
  const { appName, branding } = useBranding();
  const toast = useToast();
  const [customer, setCustomer] = useState(initialCustomer);
  const [activeTab, setActiveTab] = useState('details'); // 'details' | 'timeline' | 'quick_log'
  const [copiedId, setCopiedId] = useState(false);
  const [copiedPhone, setCopiedPhone] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [showQuotes, setShowQuotes] = useState(false);

  const data = customer?.data instanceof Map
    ? Object.fromEntries(customer.data)
    : (customer?.data || {});

  // Quick Follow-up logging state
  const [followUpStatus, setFollowUpStatus] = useState(data.status || 'Follow-up');
  const [followUpReason, setFollowUpReason] = useState(data.lastReason || '');
  const [followUpNextDate, setFollowUpNextDate] = useState(data.nextFollowUp || '');
  const [followUpOrderValue, setFollowUpOrderValue] = useState(
    data.orderValue ? String(data.orderValue) : (data.quotationValue ? String(data.quotationValue) : '')
  );
  const [submittingFollowUp, setSubmittingFollowUp] = useState(false);
  const [savedSuccess, setSavedSuccess] = useState(false);

  // Sync local state whenever initialCustomer changes or refreshes externally (e.g. via SSE/edit)
  useEffect(() => {
    if (!initialCustomer) return;
    setCustomer(initialCustomer);
    const nextData = initialCustomer?.data instanceof Map
      ? Object.fromEntries(initialCustomer.data)
      : (initialCustomer?.data || {});
    setFollowUpStatus(nextData.status || 'Follow-up');
    setFollowUpReason(nextData.lastReason || '');
    setFollowUpNextDate(nextData.nextFollowUp || '');
    setFollowUpOrderValue(
      nextData.orderValue ? String(nextData.orderValue) : (nextData.quotationValue ? String(nextData.quotationValue) : '')
    );
  }, [initialCustomer]);

  // Fetch full single customer record on demand so auditLog stays live while list queries omit it for speed
  useEffect(() => {
    const targetId = initialCustomer?._id || initialCustomer?.customerId;
    if (!targetId) return undefined;
    let active = true;
    api.getCustomerById(targetId)
      .then((res) => {
        if (active && res?.success && res.data) {
          setCustomer(res.data);
        }
      })
      .catch((err) => {
        if (active) console.warn('Could not load full customer details/audit log:', err?.message || err);
      });
    return () => { active = false; };
  }, [initialCustomer?._id, initialCustomer?.customerId, initialCustomer?.updatedAt]);

  if (!customer) return null;

  const copyToClipboard = (text, type = 'id') => {
    if (!text) return;
    copyText(text);
    if (type === 'phone') {
      setCopiedPhone(true);
      setSafeTimeout(() => setCopiedPhone(false), 2000);
    } else {
      setCopiedId(true);
      setSafeTimeout(() => setCopiedId(false), 2000);
    }
  };

  const handleLogFollowUp = async (e) => {
    if (e) e.preventDefault();
    const currentCount = Number(data.followUpCount) || 0;
    const newCount = currentCount + 1;
    const todayStr = new Date().toISOString().split('T')[0];

    const updatedData = {
      ...data,
      status: followUpStatus,
      lastReason: followUpReason.trim(),
      nextFollowUp: followUpNextDate.trim(),
      lastFollowUp: todayStr,
      followUpCount: newCount,
      ...(followUpOrderValue ? { orderValue: Number(followUpOrderValue) } : {}),
    };

    setSubmittingFollowUp(true);
    const res = await updateCustomer(customer._id || customer.customerId, updatedData);
    setSubmittingFollowUp(false);

    if (res && res.success) {
      setSavedSuccess(true);
      setCustomer((prev) => ({
        ...prev,
        data: updatedData,
      }));
      setSafeTimeout(() => setSavedSuccess(false), 3500);
    } else {
      toast.error(res?.message || 'Failed to update customer follow-up');
    }
  };

  const renderRequirementTags = (req) => {
    if (!req) {
      return <span className="cdm-req-tag">Tiles</span>;
    }
    const arr = Array.isArray(req)
      ? req
      : String(req).split(',').map((s) => s.trim()).filter(Boolean);

    return arr.map((item, idx) => (
      <span key={idx} className="cdm-req-tag">
        <span className="cdm-req-dot" />
        <span>{item}</span>
      </span>
    ));
  };

  const statusStyle = getStatusStyle(data.status);
  const waUrl = getWhatsAppUrl(
    data.phone,
    {
      ...data,
      status: followUpStatus || data.status,
      nextFollowUp: followUpNextDate || data.nextFollowUp,
    },
    appName,
    branding?.phone
  );

  const rawDate = customer.entryDate || data.entryDate || data.date || customer.createdAt;
  const registeredDateStr = rawDate
    ? new Date(rawDate).toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      })
    : 'Recent';

  const isConfirmed = isConfirmedStatus(data.status);
  const timelineEntries = parseActivityTimeline(customer.notes || data.notes || '');
  const auditEntries = Array.isArray(customer.auditLog)
    ? [...customer.auditLog].reverse()
    : [];
  const customFields = (activeForm?.fields || []).filter(
    (f) => f.active && !STANDARD_FIELD_KEYS.includes(f.name)
  );

  return createPortal(
    <div
      className="modal-backdrop"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`Customer profile: ${data.customerName || customer.customerName || 'Customer'}`}
    >
      <div
        ref={dialogRef}
        className="modal-card cdm-card"
        onClick={(e) => e.stopPropagation()}
      >
        {/* 1. Header Bar */}
        <div className="cdm-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 14, minWidth: 0, flex: 1 }}>
            <div className="cdm-avatar">
              {(data.customerName || 'C').charAt(0).toUpperCase()}
            </div>

            <div style={{ minWidth: 0, flex: 1 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <h1 className="cdm-title">
                  {data.customerName || customer.customerName || 'Unnamed Customer'}
                </h1>

                <div className="cdm-id-badge">
                  <span>{customer.customerId || data.customerId || 'CUS-000000'}</span>
                  <button
                    type="button"
                    aria-label="Copy customer ID"
                    onClick={() => copyToClipboard(customer.customerId || data.customerId, 'id')}
                    style={{ background: 'none', border: 'none', color: '#64748B', cursor: 'pointer', padding: 0, display: 'flex' }}
                    title="Copy Customer ID"
                  >
                    {copiedId ? <Check size={12} color="#059669" /> : <Copy size={12} />}
                  </button>
                </div>

                {/* Customer Classification Tag */}
                <span
                  style={{
                    fontSize: '11.5px',
                    fontWeight: '800',
                    padding: '3px 10px',
                    borderRadius: '16px',
                    backgroundColor: '#F8FAFC',
                    color: '#334155',
                    border: '1px solid #E2E8F0',
                  }}
                >
                  {data.customerType || 'Building Owner'}
                </span>

                {/* Status Pill */}
                <span
                  style={{
                    fontSize: '11.5px',
                    fontWeight: '800',
                    padding: '3px 10px',
                    borderRadius: '16px',
                    backgroundColor: statusStyle.bg,
                    color: statusStyle.text,
                    border: `1px solid ${statusStyle.border}`,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '5px',
                  }}
                >
                  <span style={{ width: '6px', height: '6px', borderRadius: '50%', backgroundColor: statusStyle.dot }} />
                  {statusStyle.label}
                </span>
              </div>

              {/* Subtitle Details Line */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '5px', fontSize: '12.5px', color: '#64748B', flexWrap: 'wrap', fontWeight: '500' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                  <MapPin size={13} color="#64748B" /> {data.location || 'Site Location Not Specified'}
                </span>
                <span>•</span>
                <span>Reg: <strong style={{ color: '#0F172A', fontWeight: '700' }}>{registeredDateStr}</strong></span>
                <span>•</span>
                <span>Salesperson: <strong style={{ color: '#0F172A', fontWeight: '700' }}>{data.salesperson || 'Unassigned'}</strong></span>
              </div>
            </div>
          </div>

          {/* Action Buttons Group */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
            {data.phone && (
              <a
                href={`tel:${data.phone}`}
                style={{
                  backgroundColor: '#FFFFFF',
                  border: '1px solid #CBD5E1',
                  color: '#0F172A',
                  borderRadius: '10px',
                  padding: '8px 14px',
                  fontSize: '12.5px',
                  fontWeight: '700',
                  textDecoration: 'none',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  boxShadow: '0 1px 2px rgba(15, 23, 42, 0.04)',
                }}
              >
                <Phone size={13} color="#0F172A" />
                <span>Call</span>
              </a>
            )}

            {data.phone && (
              <a
                href={waUrl}
                target="_blank"
                rel="noopener noreferrer"
                style={{
                  backgroundColor: '#F0FDF4',
                  border: '1px solid #BBF7D0',
                  color: '#15803D',
                  borderRadius: '10px',
                  padding: '8px 14px',
                  fontSize: '12.5px',
                  fontWeight: '800',
                  textDecoration: 'none',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                }}
              >
                <MessageSquare size={13} color="#15803D" />
                <span>WhatsApp</span>
              </a>
            )}

            <button
              type="button"
              onClick={() => {
                onClose();
                if (onEdit) onEdit(customer);
              }}
              style={{
                backgroundColor: '#FFFFFF',
                border: '1px solid #CBD5E1',
                color: '#334155',
                borderRadius: '10px',
                padding: '8px 14px',
                fontSize: '12.5px',
                fontWeight: '700',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
              }}
            >
              <Edit3 size={13} color="#64748B" />
              <span>Edit</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close customer profile"
              style={{
                backgroundColor: '#F1F5F9',
                border: 'none',
                color: '#64748B',
                borderRadius: '10px',
                width: '34px',
                height: '34px',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
              title="Close Modal"
            >
              <X size={17} />
            </button>
          </div>
        </div>

        {/* 2. Top Metric Highlights Strip (4 KPI Tiles) */}
        <div
          style={{
            backgroundColor: '#F8FAFC',
            borderBottom: '1px solid #E2E8F0',
            padding: '12px 28px',
            display: 'grid',
            gridTemplateColumns: 'repeat(4, 1fr)',
            gap: '12px',
          }}
        >
          <div style={{ backgroundColor: '#FFFFFF', padding: '10px 14px', borderRadius: '12px', border: '1px solid #E2E8F0' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '5px', color: '#64748B', fontSize: '10.5px', fontWeight: '800', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              <DollarSign size={13} color="#0F172A" />
              <span>QUOTATION VALUE</span>
            </div>
            <div style={{ fontSize: '16px', fontWeight: '900', color: '#0F172A', marginTop: '2px' }}>
              {formatCurrency(data.quotationValue)}
            </div>
            <div style={{ fontSize: '11px', color: '#94A3B8', marginTop: '1px' }}>
              Date: {data.quotationDate || 'Not specified'}
            </div>
          </div>

          <div style={{ backgroundColor: isConfirmed ? '#ECFDF5' : '#FFFFFF', padding: '10px 14px', borderRadius: '12px', border: isConfirmed ? '1.5px solid #A7F3D0' : '1px solid #E2E8F0' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '5px', color: isConfirmed ? '#059669' : '#64748B', fontSize: '10.5px', fontWeight: '800', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              <Package size={13} color={isConfirmed ? '#059669' : '#64748B'} />
              <span>ORDER VALUE</span>
            </div>
            <div style={{ fontSize: '16px', fontWeight: '900', color: isConfirmed ? '#059669' : '#64748B', marginTop: '2px' }}>
              {isConfirmed ? formatCurrency(data.orderValue) : 'Pending Confirmation'}
            </div>
            <div style={{ fontSize: '11px', color: isConfirmed ? '#059669' : '#94A3B8', marginTop: '1px', fontWeight: isConfirmed ? '700' : '400' }}>
              {isConfirmed ? '✓ Confirmed Deal' : 'Shown when confirmed'}
            </div>
          </div>

          <div style={{ backgroundColor: '#FFFFFF', padding: '10px 14px', borderRadius: '12px', border: '1px solid #E2E8F0' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '5px', color: '#64748B', fontSize: '10.5px', fontWeight: '800', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              <Layers size={13} color="#0F172A" />
              <span>TILE BUDGET</span>
            </div>
            <div style={{ fontSize: '16px', fontWeight: '900', color: '#0F172A', marginTop: '2px' }}>
              {formatCurrency(data.tileBudget)}
            </div>
            <div style={{ fontSize: '11px', color: '#94A3B8', marginTop: '1px' }}>
              Area: {data.approxQuantity ? `${data.approxQuantity} sq.ft` : '—'}
            </div>
          </div>

          <div style={{ backgroundColor: '#FFFFFF', padding: '10px 14px', borderRadius: '12px', border: '1px solid #E2E8F0' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '5px', color: '#64748B', fontSize: '10.5px', fontWeight: '800', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              <CalendarDays size={13} color="#0F172A" />
              <span>NEXT FOLLOW-UP</span>
            </div>
            <div style={{ fontSize: '15px', fontWeight: '800', color: '#0F172A', marginTop: '2px' }}>
              {data.nextFollowUp || 'None Scheduled'}
            </div>
            <div style={{ fontSize: '11px', color: '#94A3B8', marginTop: '1px' }}>
              Total Logs: {data.followUpCount || 0} interaction(s)
            </div>
          </div>
        </div>

        {/* 3. Segmented Navigation Tabs */}
        <div
          style={{
            backgroundColor: '#FFFFFF',
            borderBottom: '1px solid #E2E8F0',
            padding: '8px 28px',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
          }}
        >
          <button
            type="button"
            onClick={() => setActiveTab('details')}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '8px 16px',
              borderRadius: '10px',
              fontSize: '12.5px',
              fontWeight: '700',
              cursor: 'pointer',
              border: activeTab === 'details' ? '1px solid #0F172A' : '1px solid transparent',
              backgroundColor: activeTab === 'details' ? '#F1F5F9' : 'transparent',
              color: activeTab === 'details' ? '#0F172A' : '#64748B',
              transition: 'all 0.15s ease',
            }}
          >
            <FileText size={14} color={activeTab === 'details' ? '#0F172A' : '#64748B'} />
            <span>All Details & Specifications</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('timeline')}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '8px 16px',
              borderRadius: '10px',
              fontSize: '12.5px',
              fontWeight: '700',
              cursor: 'pointer',
              border: activeTab === 'timeline' ? '1px solid #0F172A' : '1px solid transparent',
              backgroundColor: activeTab === 'timeline' ? '#F1F5F9' : 'transparent',
              color: activeTab === 'timeline' ? '#0F172A' : '#64748B',
              transition: 'all 0.15s ease',
            }}
          >
            <History size={14} color={activeTab === 'timeline' ? '#0F172A' : '#64748B'} />
            <span>Discussion History & Timeline</span>
            {timelineEntries.length > 0 && (
              <span style={{ backgroundColor: activeTab === 'timeline' ? '#0F172A' : '#E2E8F0', color: activeTab === 'timeline' ? '#FFFFFF' : '#475569', fontSize: '10px', fontWeight: '800', padding: '1px 6px', borderRadius: '10px' }}>
                {timelineEntries.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('quick_log')}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '8px 16px',
              borderRadius: '10px',
              fontSize: '12.5px',
              fontWeight: '700',
              cursor: 'pointer',
              border: activeTab === 'quick_log' ? '1px solid #0F172A' : '1px solid transparent',
              backgroundColor: activeTab === 'quick_log' ? '#F1F5F9' : 'transparent',
              color: activeTab === 'quick_log' ? '#0F172A' : '#64748B',
              transition: 'all 0.15s ease',
            }}
          >
            <Target size={14} color={activeTab === 'quick_log' ? '#0F172A' : '#64748B'} />
            <span>Quick Activity Logger</span>
          </button>
        </div>

        {/* 4. Modal Body Content */}
        <div style={{ padding: '22px 28px', overflowY: 'auto', flex: 1, backgroundColor: '#F8FAFC' }}>
          {/* TAB 1: ALL DETAILS & SPECIFICATIONS */}
          {activeTab === 'details' && (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px', alignItems: 'start' }}>
              {/* LEFT COLUMN: Section 1 & Section 2 */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                {/* SECTION 1: CONTACT & LEAD PROFILE */}
                <div
                  style={{
                    backgroundColor: '#FFFFFF',
                    borderRadius: '16px',
                    border: '1px solid #E2E8F0',
                    padding: '20px',
                    boxShadow: '0 2px 6px rgba(37, 99, 235, 0.06)',
                  }}
                >
                  <div style={{ fontSize: '12px', fontWeight: '800', color: '#1E40AF', marginBottom: '16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <div style={{ width: '28px', height: '28px', borderRadius: '8px', backgroundColor: '#EFF6FF', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <User size={16} color="#2563EB" />
                      </div>
                      <span style={{ fontSize: '14.5px', fontWeight: '700', letterSpacing: '-0.005em' }}>Contact & Profile Details</span>
                    </div>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '11px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBottom: '9px', borderBottom: '1px solid #F1F5F9' }}>
                      <span style={{ fontSize: '12.5px', color: '#64748B', fontWeight: '600' }}>Customer ID</span>
                      <span style={{ fontSize: '13px', fontWeight: '800', color: '#1E293B', fontFamily: 'monospace' }}>
                        {customer.customerId || data.customerId || '—'}
                      </span>
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBottom: '9px', borderBottom: '1px solid #F1F5F9' }}>
                      <span style={{ fontSize: '12.5px', color: '#64748B', fontWeight: '600' }}>Registration Date</span>
                      <span style={{ fontSize: '13px', fontWeight: '700', color: '#1E293B' }}>
                        {data.entryDate || registeredDateStr}
                      </span>
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBottom: '9px', borderBottom: '1px solid #F1F5F9' }}>
                      <span style={{ fontSize: '12.5px', color: '#64748B', fontWeight: '600' }}>Full Client Name</span>
                      <span style={{ fontSize: '13.5px', fontWeight: '800', color: '#0F172A' }}>
                        {data.customerName || customer.customerName || '—'}
                      </span>
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBottom: '9px', borderBottom: '1px solid #F1F5F9' }}>
                      <span style={{ fontSize: '12.5px', color: '#64748B', fontWeight: '600' }}>Mobile Phone</span>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <span style={{ fontSize: '13px', fontWeight: '800', color: '#0F172A', fontFamily: 'monospace' }}>
                          {data.phone || '—'}
                        </span>
                        {data.phone && (
                          <button
                            type="button"
                            onClick={() => copyToClipboard(data.phone, 'phone')}
                            style={{ background: 'none', border: 'none', color: '#64748B', cursor: 'pointer', padding: 0, display: 'flex' }}
                            title="Copy Phone Number"
                          >
                            {copiedPhone ? <Check size={12} color="#059669" /> : <Copy size={12} />}
                          </button>
                        )}
                      </div>
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBottom: '9px', borderBottom: '1px solid #F1F5F9' }}>
                      <span style={{ fontSize: '12.5px', color: '#64748B', fontWeight: '600' }}>Site / City Location</span>
                      <span style={{ fontSize: '13px', fontWeight: '700', color: '#0F172A' }}>
                        {data.location || '—'}
                      </span>
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBottom: '9px', borderBottom: '1px solid #F1F5F9' }}>
                      <span style={{ fontSize: '12.5px', color: '#64748B', fontWeight: '600' }}>Customer Type</span>
                      <span style={{ fontSize: '12px', fontWeight: '800', color: '#334155', background: '#F8FAFC', padding: '2px 8px', borderRadius: '6px', border: '1px solid #E2E8F0' }}>
                        {data.customerType || 'Building Owner'}
                      </span>
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBottom: '9px', borderBottom: '1px solid #F1F5F9' }}>
                      <span style={{ fontSize: '12.5px', color: '#64748B', fontWeight: '600' }}>Lead Source</span>
                      <span style={{ fontSize: '13px', fontWeight: '700', color: '#0F172A' }}>
                        {data.leadSource || 'Showroom Walk-in'}
                      </span>
                    </div>

                    {data.referrer ? (
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBottom: '9px', borderBottom: '1px solid #F1F5F9' }}>
                        <span style={{ fontSize: '12.5px', color: '#64748B', fontWeight: '600' }}>Referred By</span>
                        <span style={{ fontSize: '13px', fontWeight: '700', color: '#0F172A' }}>
                          {(activeForm?.fields || []).find((f) => f.name === 'referrer')?.options?.find((o) => o.value === data.referrer)?.label || data.referrer}
                        </span>
                      </div>
                    ) : null}

                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{ fontSize: '12.5px', color: '#64748B', fontWeight: '600' }}>Salesperson Assigned</span>
                      <span style={{ fontSize: '13px', fontWeight: '800', color: '#0F172A' }}>
                        {data.salesperson || 'Unassigned'}
                      </span>
                    </div>
                  </div>
                </div>

                {/* SECTION 2: PROJECT & MATERIAL SPECIFICATIONS */}
                <div
                  style={{
                    backgroundColor: '#FFFFFF',
                    borderRadius: '16px',
                    border: '1px solid #E2E8F0',
                    padding: '20px',
                    boxShadow: '0 2px 6px rgba(5, 150, 105, 0.06)',
                  }}
                >
                  <div style={{ fontSize: '12px', fontWeight: '800', color: '#065F46', marginBottom: '16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <div style={{ width: '28px', height: '28px', borderRadius: '8px', backgroundColor: '#ECFDF5', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <Layers size={16} color="#059669" />
                      </div>
                      <span style={{ fontSize: '14.5px', fontWeight: '700', letterSpacing: '-0.005em' }}>Project & Material Specs</span>
                    </div>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '11px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBottom: '9px', borderBottom: '1px solid #F1F5F9' }}>
                      <span style={{ fontSize: '12.5px', color: '#64748B', fontWeight: '600' }}>House / Project Stage</span>
                      <span style={{ fontSize: '12px', fontWeight: '800', color: '#334155', backgroundColor: '#F8FAFC', padding: '2px 8px', borderRadius: '6px', border: '1px solid #E2E8F0' }}>
                        {data.houseStage || 'Planning'}
                      </span>
                    </div>

                    <div style={{ paddingBottom: '9px', borderBottom: '1px solid #F1F5F9' }}>
                      <div style={{ fontSize: '12.5px', color: '#64748B', fontWeight: '600', marginBottom: '6px' }}>Requirement Categories</div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                        {renderRequirementTags(data.requirement)}
                      </div>
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBottom: '9px', borderBottom: '1px solid #F1F5F9' }}>
                      <span style={{ fontSize: '12.5px', color: '#64748B', fontWeight: '600' }}>Approx Coverage Area</span>
                      <span style={{ fontSize: '13px', fontWeight: '800', color: '#0F172A' }}>
                        {data.approxQuantity ? `${data.approxQuantity} sq.ft / units` : '—'}
                      </span>
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBottom: '9px', borderBottom: '1px solid #F1F5F9' }}>
                      <span style={{ fontSize: '12.5px', color: '#64748B', fontWeight: '600' }}>Tile Target Budget</span>
                      <span style={{ fontSize: '13.5px', fontWeight: '800', color: '#0F172A' }}>
                        {formatCurrency(data.tileBudget)}
                      </span>
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{ fontSize: '12.5px', color: '#64748B', fontWeight: '600' }}>Adhesive / Epoxy Requirement</span>
                      <span
                        style={{
                          fontSize: '11.5px',
                          fontWeight: '800',
                          padding: '2px 8px',
                          borderRadius: '6px',
                          backgroundColor: String(data.adhesiveRequirement).toLowerCase() === 'yes' ? '#ECFDF5' : '#F8FAFC',
                          color: String(data.adhesiveRequirement).toLowerCase() === 'yes' ? '#059669' : '#64748B',
                          border: String(data.adhesiveRequirement).toLowerCase() === 'yes' ? '1px solid #A7F3D0' : '1px solid #E2E8F0',
                        }}
                      >
                        {data.adhesiveRequirement || 'No'}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* RIGHT COLUMN: Section 3 & Section 4 */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                {/* SECTION 3: QUOTATION & COMMERCIAL DETAILS */}
                <div
                  style={{
                    backgroundColor: '#FFFFFF',
                    borderRadius: '16px',
                    border: '1px solid #E2E8F0',
                    padding: '20px',
                    boxShadow: '0 2px 6px rgba(217, 119, 6, 0.06)',
                  }}
                >
                  <div style={{ fontSize: '12px', fontWeight: '800', color: '#92400E', marginBottom: '16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <div style={{ width: '28px', height: '28px', borderRadius: '8px', backgroundColor: '#FEF3C7', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <DollarSign size={16} color="#D97706" />
                      </div>
                      <span style={{ fontSize: '14.5px', fontWeight: '700', letterSpacing: '-0.005em' }}>Quotation & Commercials</span>
                    </div>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '11px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBottom: '9px', borderBottom: '1px solid #F1F5F9' }}>
                      <span style={{ fontSize: '12.5px', color: '#64748B', fontWeight: '600' }}>Quotation Shared Value</span>
                      <span style={{ fontSize: '16px', fontWeight: '900', color: '#0F172A' }}>
                        {formatCurrency(data.quotationValue)}
                      </span>
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBottom: '9px', borderBottom: '1px solid #F1F5F9' }}>
                      <span style={{ fontSize: '12.5px', color: '#64748B', fontWeight: '600' }}>Quotation Date</span>
                      <span style={{ fontSize: '13px', fontWeight: '700', color: '#0F172A' }}>
                        {data.quotationDate || '—'}
                      </span>
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBottom: '9px', borderBottom: '1px solid #F1F5F9' }}>
                      <span style={{ fontSize: '12.5px', color: '#64748B', fontWeight: '600' }}>Pipeline Status</span>
                      <span style={{ fontSize: '12px', fontWeight: '800', color: statusStyle.text }}>
                        {statusStyle.label}
                      </span>
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBottom: '9px', borderBottom: '1px solid #F1F5F9' }}>
                      <span style={{ fontSize: '12.5px', color: '#64748B', fontWeight: '600' }}>Confirmed Order Value</span>
                      <span
                        style={{
                          fontSize: isConfirmed ? '15.5px' : '13px',
                          fontWeight: '800',
                          color: isConfirmed ? '#059669' : '#94A3B8',
                        }}
                      >
                        {isConfirmed ? formatCurrency(data.orderValue) : 'Not Confirmed (Pending)'}
                      </span>
                    </div>

                    <div>
                      <div style={{ fontSize: '12.5px', color: '#64748B', fontWeight: '600', marginBottom: '6px' }}>Cross-Sell Products</div>
                      {data.crossSell && (Array.isArray(data.crossSell) ? data.crossSell.length > 0 : String(data.crossSell).trim() !== '') ? (
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                          {(Array.isArray(data.crossSell) ? data.crossSell : String(data.crossSell).split(',')).map((cs, idx) => (
                            <span
                              key={idx}
                              style={{
                                backgroundColor: '#F8FAFC',
                                border: '1px solid #E2E8F0',
                                color: '#334155',
                                fontSize: '11.5px',
                                fontWeight: '700',
                                padding: '3px 9px',
                                borderRadius: '6px',
                              }}
                            >
                              + {String(cs).trim()}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <span style={{ fontSize: '12.5px', color: '#94A3B8', fontStyle: 'italic' }}>None selected</span>
                      )}
                    </div>
                  </div>
                </div>

                {/* SECTION 4: FOLLOW-UP TRACKING & ACTIVITY */}
                <div
                  style={{
                    backgroundColor: '#FFFFFF',
                    borderRadius: '16px',
                    border: '1px solid #E2E8F0',
                    padding: '20px',
                    boxShadow: '0 2px 6px rgba(124, 58, 237, 0.06)',
                  }}
                >
                  <div style={{ fontSize: '12px', fontWeight: '800', color: '#5B21B6', marginBottom: '16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <div style={{ width: '28px', height: '28px', borderRadius: '8px', backgroundColor: '#F3E8FF', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <Clock size={16} color="#7C3AED" />
                      </div>
                      <span style={{ fontSize: '14.5px', fontWeight: '700', letterSpacing: '-0.005em' }}>Follow-up & Records</span>
                    </div>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '11px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBottom: '9px', borderBottom: '1px solid #F1F5F9' }}>
                      <span style={{ fontSize: '12.5px', color: '#64748B', fontWeight: '600' }}>Next Follow-up Date</span>
                      <span style={{ fontSize: '13.5px', fontWeight: '800', color: '#0F172A' }}>
                        {data.nextFollowUp || 'None Scheduled'}
                      </span>
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBottom: '9px', borderBottom: '1px solid #F1F5F9' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                        <span style={{ fontSize: '12.5px', color: '#64748B', fontWeight: '600' }}>Last Follow-up Date</span>
                        <span style={{ fontSize: '10px', color: '#64748B', backgroundColor: '#F1F5F9', padding: '1px 6px', borderRadius: '4px', display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                          <Lock size={9} /> Auto
                        </span>
                      </div>
                      <span style={{ fontSize: '13px', fontWeight: '700', color: '#0F172A' }}>
                        {data.lastFollowUp || 'Not yet logged'}
                      </span>
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBottom: '9px', borderBottom: '1px solid #F1F5F9' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                        <span style={{ fontSize: '12.5px', color: '#64748B', fontWeight: '600' }}>Follow-up Interactions Count</span>
                        <span style={{ fontSize: '10px', color: '#64748B', backgroundColor: '#F1F5F9', padding: '1px 6px', borderRadius: '4px', display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                          <Lock size={9} /> Auto
                        </span>
                      </div>
                      <span style={{ fontSize: '13px', fontWeight: '800', color: '#0F172A' }}>
                        {data.followUpCount || 0} interaction(s)
                      </span>
                    </div>

                    {data.lastReason && String(data.lastReason).trim() !== '' && (
                      <div style={{ padding: '12px 14px', backgroundColor: '#F8FAFC', borderRadius: '10px', border: '1px solid #E2E8F0' }}>
                        <div style={{ fontSize: '11px', fontWeight: '800', color: '#475569', textTransform: 'uppercase', marginBottom: '4px', letterSpacing: '0.03em' }}>
                          Latest Discussion Remarks / Objective
                        </div>
                        <div style={{ fontSize: '13px', color: '#1E293B', fontWeight: '600', lineHeight: '1.45' }}>
                          {data.lastReason}
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* SECTION 5: AUDIT & CREATION METADATA */}
                <div
                  style={{
                    backgroundColor: '#FFFFFF',
                    borderRadius: '16px',
                    border: '1px solid #E2E8F0',
                    padding: '16px 20px',
                  }}
                >
                  <div style={{ fontSize: '11.5px', fontWeight: '800', color: '#64748B', letterSpacing: '0.04em', textTransform: 'uppercase', marginBottom: '10px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <ShieldCheck size={14} color="#64748B" />
                    <span>System Audit & Record Metadata</span>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', fontSize: '12px', color: '#64748B' }}>
                    <div>
                      <span>Created On: </span>
                      <strong style={{ color: '#0F172A' }}>{registeredDateStr}</strong>
                    </div>
                    <div>
                      <span>Created By: </span>
                      <strong style={{ color: '#0F172A' }}>{customer.createdBy?.name || data.salesperson || 'Sales Team'}</strong>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: ACTIVITY TIMELINE & DISCUSSION HISTORY */}
          {activeTab === 'timeline' && (
            <CustomerTimelineTab timelineEntries={timelineEntries} auditEntries={auditEntries} />
          )}

          {/* TAB 3: QUICK ACTIVITY LOGGER */}
          {activeTab === 'quick_log' && (
            <CustomerQuickLogTab
              followUpStatus={followUpStatus}
              setFollowUpStatus={setFollowUpStatus}
              followUpNextDate={followUpNextDate}
              setFollowUpNextDate={setFollowUpNextDate}
              followUpOrderValue={followUpOrderValue}
              setFollowUpOrderValue={setFollowUpOrderValue}
              followUpReason={followUpReason}
              setFollowUpReason={setFollowUpReason}
              submittingFollowUp={submittingFollowUp}
              savedSuccess={savedSuccess}
              onSubmit={handleLogFollowUp}
            />
          )}
        </div>

        {/* 5. Modal Footer Actions Bar */}
        <div
          style={{
            backgroundColor: '#FFFFFF',
            padding: '14px 28px',
            borderTop: '1px solid #E2E8F0',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          {showDeleteConfirm ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span style={{ fontSize: '12.5px', fontWeight: '800', color: '#DC2626' }}>Confirm delete customer record?</span>
              <button
                type="button"
                onClick={() => {
                  if (onDelete) onDelete(customer._id || customer.customerId);
                  onClose();
                }}
                style={{ backgroundColor: '#DC2626', color: '#FFFFFF', border: 'none', borderRadius: '8px', padding: '7px 14px', fontSize: '12px', fontWeight: '800', cursor: 'pointer' }}
              >
                Yes, Delete
              </button>
              <button
                type="button"
                onClick={() => setShowDeleteConfirm(false)}
                style={{ backgroundColor: '#F1F5F9', border: 'none', borderRadius: '8px', padding: '7px 14px', fontSize: '12px', fontWeight: '700', cursor: 'pointer', color: '#475569' }}
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setShowDeleteConfirm(true)}
              className="cdm-delete-link"
            >
              <Trash2 size={14} color="#DC2626" />
              <span>Delete Customer Record</span>
            </button>
          )}

          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <button type="button" onClick={() => setShowQuotes(true)} className="cdm-footer-btn is-quotes">
              <FileText size={14} />
              <span>Quotations</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                if (onEdit) onEdit(customer);
              }}
              className="cdm-footer-btn is-edit"
            >
              <Edit3 size={14} />
              <span>Edit Full Customer Profile</span>
            </button>
            <button type="button" onClick={onClose} className="cdm-footer-btn is-close">
              Close
            </button>
          </div>
        </div>
      </div>
      {showQuotes && <CustomerQuotesModal customer={customer} onClose={() => setShowQuotes(false)} />}
    </div>,
    document.body
  );
};
