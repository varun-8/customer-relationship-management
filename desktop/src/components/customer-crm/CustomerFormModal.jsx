import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  UserPlus,
  Edit3,
  Check,
  AlertCircle,
  Hash,
  User,
  Layers,
  IndianRupee,
  Clock,
  LayoutGrid,
  ChevronRight,
  ChevronLeft,
  Sparkles,
  ShieldCheck,
  Building2,
} from 'lucide-react';
import { DynamicFieldInput } from './DynamicFieldInput';
import { ReferrerQuickAdd } from '../referrers/ReferrerQuickAdd';
import { useCustomer } from '../../context/CustomerContext';
import { api } from '../../services/api';
import { LostSaleModal } from '../lost-sales/LostSaleModal';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { useEscapeKey } from '../../hooks/useEscapeKey';
import { useFocusTrap } from '../../hooks/useFocusTrap';
import './customerForm.css';

const STANDARD_MOBILE_FIELDS = [
  // Section 1: Contact & Profile
  { id: 'field_customer_id', name: 'customerId', label: 'Customer ID', type: 'auto_number', active: true, order: 0 },
  { id: 'field_date', name: 'entryDate', label: 'Date', type: 'date', required: true, active: true, order: 1 },
  { id: 'field_customer_number', name: 'customerName', label: 'Customer Name', type: 'text', required: true, active: true, order: 2, placeholder: 'Enter client or firm name' },
  { id: 'field_mobile_number', name: 'phone', label: 'Mobile Number', type: 'phone', required: true, active: true, order: 3, placeholder: '10-digit mobile number' },
  { id: 'field_location', name: 'location', label: 'Location / City', type: 'text', active: true, order: 4, placeholder: 'e.g. Madurai, Bypass Road' },
  {
    id: 'field_lead_source',
    name: 'leadSource',
    label: 'Lead Source',
    type: 'select',
    active: true,
    order: 5,
    options: [
      { label: 'Walk-in', value: 'Walk-in' },
      { label: 'Existing Customer', value: 'Existing Customer' },
      { label: 'Engineer', value: 'Engineer' },
      { label: 'Contractor', value: 'Contractor' },
      { label: 'Builder', value: 'Builder' },
      { label: 'Referral', value: 'Referral' },
      { label: 'Other', value: 'Other' },
    ],
  },
  {
    id: 'field_salesperson',
    name: 'salesperson',
    label: 'Salesperson Assigned',
    type: 'select',
    active: true,
    order: 6,
    options: [],
  },
  {
    id: 'field_customer_type',
    name: 'customerType',
    label: 'Customer Type',
    type: 'select',
    required: true,
    active: true,
    order: 7,
    options: [
      { label: 'Building Owner', value: 'Building Owner' },
      { label: 'Mason', value: 'Mason' },
      { label: 'Architect', value: 'Architect' },
    ],
  },

  // Section 2: Project Requirements
  {
    id: 'field_house_stage',
    name: 'houseStage',
    label: 'House / Project Stage',
    type: 'select',
    active: true,
    order: 8,
    options: [
      { label: 'Foundation', value: 'Foundation' },
      { label: 'Brickwork', value: 'Brickwork' },
      { label: 'Plastering', value: 'Plastering' },
      { label: 'Painting', value: 'Painting' },
      { label: 'Building Completion', value: 'Building Completion' },
    ],
  },
  {
    id: 'field_requirement',
    name: 'requirement',
    label: 'Requirement Categories',
    type: 'multiselect',
    active: true,
    order: 9,
    options: [
      { label: 'Tiles', value: 'Tiles' },
      { label: 'Sanitary', value: 'Sanitary' },
      { label: 'Adhesive / Epoxy', value: 'Adhesive / Epoxy' },
      { label: 'CP Fittings', value: 'CP Fittings' },
    ],
  },
  { id: 'field_approx_quantity', name: 'approxQuantity', label: 'Approx. Quantity (Sq.Ft / Units)', type: 'number', active: true, order: 10, placeholder: 'e.g. 1200 sq.ft' },
  { id: 'field_tile_budget', name: 'tileBudget', label: 'Tile Budget', type: 'currency', active: true, order: 11, placeholder: '50000' },
  { id: 'field_adhesive_req', name: 'adhesiveRequirement', label: 'Adhesive Requirement', type: 'radio', active: true, order: 12, options: [{ label: 'Yes', value: 'Yes' }, { label: 'No', value: 'No' }] },

  // Section 3: Quotation & Commercials
  { id: 'field_quotation_val', name: 'quotationValue', label: 'Quotation Value', type: 'currency', active: true, order: 13, placeholder: '75000' },
  { id: 'field_quotation_date', name: 'quotationDate', label: 'Quotation Date', type: 'date', active: true, order: 14 },
  {
    id: 'field_status',
    name: 'status',
    label: 'Pipeline Status',
    type: 'select',
    required: true,
    active: true,
    order: 15,
    options: [
      { label: 'New Lead', value: 'New Lead' },
      { label: 'Quotation', value: 'Quotation' },
      { label: 'Follow-up', value: 'Follow-up' },
      { label: 'Negotiation', value: 'Negotiation' },
      { label: 'Order Confirmed', value: 'Order Confirmed' },
      { label: 'Lost', value: 'Lost' },
      { label: 'Future Requirement', value: 'Future Requirement' },
    ],
  },
  { id: 'field_order_value', name: 'orderValue', label: 'Order Value', type: 'currency', active: true, order: 16, placeholder: '0' },
  {
    id: 'field_cross_sell',
    name: 'crossSell',
    label: 'Cross-sell Products',
    type: 'multiselect',
    active: true,
    order: 17,
    options: [
      { label: 'Grout & Epoxy', value: 'Grout & Epoxy' },
      { label: 'Tile Spacers & Levellers', value: 'Tile Spacers & Levellers' },
      { label: 'Waterproofing Chemicals', value: 'Waterproofing Chemicals' },
      { label: 'Bath Fittings & Faucets', value: 'Bath Fittings & Faucets' },
      { label: 'Kitchen Sinks', value: 'Kitchen Sinks' },
      { label: 'Mirror Cabinets & Vanity', value: 'Mirror Cabinets & Vanity' },
    ],
  },

  // Section 4: Follow-up & Activity
  { id: 'field_next_follow_up', name: 'nextFollowUp', label: 'Next Follow-up', type: 'date', active: true, order: 18 },
  { id: 'field_last_follow_up', name: 'lastFollowUp', label: 'Last Follow-up', type: 'date', readOnly: true, active: true, order: 19 },
  { id: 'field_follow_up_count', name: 'followUpCount', label: 'Follow-up Count', type: 'number', readOnly: true, active: true, order: 20 },
  { id: 'field_last_reason', name: 'lastReason', label: 'Last Reason / Notes', type: 'text', active: true, order: 21, placeholder: 'e.g. Needs quote revision with 800x1600 tiles' },
];

const FIELD_SECTIONS = [
  {
    id: 'contact',
    title: '1. Contact & Lead Profile',
    shortTitle: 'Contact Profile',
    icon: User,
    fieldNames: ['customerId', 'entryDate', 'customerName', 'phone', 'location', 'leadSource', 'referrer', 'salesperson', 'customerType'],
    description: 'Basic client details, phone number, location, and showroom lead assignment.',
  },
  {
    id: 'requirements',
    title: '2. Project & Material Specifications',
    shortTitle: 'Material Specs',
    icon: Layers,
    fieldNames: ['houseStage', 'requirement', 'approxQuantity', 'tileBudget', 'sanitaryRequirement', 'adhesiveRequirement'],
    description: 'Flooring stage, tile area, and adhesive requirements.',
  },
  {
    id: 'quotation',
    title: '3. Quotation & Pipeline Stage',
    shortTitle: 'Quotation & Stage',
    icon: IndianRupee,
    fieldNames: ['quotationValue', 'quotationDate', 'status', 'orderValue', 'crossSell'],
    description: 'Shared quotation price, quotation date, deal status, and cross-sell items.',
  },
  {
    id: 'followup',
    title: '4. Follow-up & Interaction Timeline',
    shortTitle: 'Follow-up & Notes',
    icon: Clock,
    fieldNames: ['nextFollowUp', 'lastFollowUp', 'followUpCount', 'lastReason'],
    description: 'Follow-up reminders, interaction count, and latest client discussion remarks.',
  },
];

// One field of the form. "Referred By" also offers a quick way to add a new referrer on the spot.
const FieldCell = ({ field, value, onChange, error }) =>
  field.name === 'referrer' ? (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <DynamicFieldInput field={field} value={value} onChange={onChange} error={error} />
      <ReferrerQuickAdd onChosen={(code) => onChange('referrer', code)} />
    </div>
  ) : (
    <DynamicFieldInput field={field} value={value} onChange={onChange} error={error} />
  );

export const CustomerFormModal = ({ customer, onClose, onSuccess }) => {
  const { activeForm, createCustomer, updateCustomer, sequenceConfig, fetchActiveForm } = useCustomer();
  const isEdit = Boolean(customer);

  const [activeTab, setActiveTab] = useState('contact');
  const [formData, setFormData] = useState({});
  const [notes, setNotes] = useState('');
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [generalError, setGeneralError] = useState('');
  const [existingCustomer, setExistingCustomer] = useState(null);
  const [lookingUpPhone, setLookingUpPhone] = useState(false);
  const [staffOptions, setStaffOptions] = useState([]);
  const initialisedFor = useRef(null);
  const autoValues = useRef({}); // values we pre-filled, so a late-arriving schema can replace untouched ones

  // Always open with the latest published form (it may have been changed in the Form Builder)
  useEffect(() => {
    fetchActiveForm && fetchActiveForm();
  }, [fetchActiveForm]);
  const [pendingLostCustomer, setPendingLostCustomer] = useState(null);
  const [isDirty, setIsDirty] = useState(false);
  const [showDiscardConfirm, setShowDiscardConfirm] = useState(false);

  const requestClose = () => {
    if (submitting) return;
    if (isDirty) setShowDiscardConfirm(true);
    else onClose();
  };

  useEscapeKey(!pendingLostCustomer && !showDiscardConfirm, requestClose);

  // Fetch live showroom sales executives to populate salesperson dropdown
  useEffect(() => {
    const fetchStaff = async () => {
      try {
        const res = await api.getUsers();
        if (res && res.success && Array.isArray(res.data)) {
          const activeUsers = res.data.filter((u) => u.active !== false);
          setStaffOptions(activeUsers.map((u) => ({ label: u.name, value: u.name })));
        }
      } catch (e) {
        console.warn('Error fetching staff in CustomerFormModal:', e);
      }
    };
    fetchStaff();
  }, []);

  useEffect(() => {
    const recordKey = isEdit ? String(customer?._id || customer?.customerId || 'edit') : 'new';

    const defaultsFromForm = () => {
      const published = (activeForm?.fields || []).filter((f) => f.active !== false);
      const source = published.length > 0 ? published : STANDARD_MOBILE_FIELDS;
      const values = {};
      source.forEach((field) => {
        if (field.defaultValue !== null && field.defaultValue !== undefined && field.defaultValue !== '') {
          values[field.name] = field.defaultValue;
        }
      });
      return values;
    };

    if (initialisedFor.current === recordKey) {
      // Same record, newer schema: replace values the user has not touched, keep everything they typed
      if (!isEdit) {
        const previousAuto = autoValues.current;
        const fresh = defaultsFromForm();
        autoValues.current = { ...previousAuto, ...fresh };
        setFormData((prev) => {
          const next = { ...prev };
          Object.keys(fresh).forEach((name) => {
            if (prev[name] === undefined || prev[name] === previousAuto[name]) next[name] = fresh[name];
          });
          return next;
        });
      }
      return;
    }
    initialisedFor.current = recordKey;

    if (isEdit && customer) {
      const initialData = {};
      if (customer.data) {
        if (customer.data instanceof Map) {
          customer.data.forEach((v, k) => { initialData[k] = v; });
        } else if (typeof customer.data === 'object') {
          Object.assign(initialData, customer.data);
        }
      }
      setFormData(initialData);
      setNotes(customer.notes || '');
    } else {
      const initialData = defaultsFromForm();
      if (!initialData.entryDate) {
        const now = new Date();
        initialData.entryDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
      }
      if (!initialData.status) {
        initialData.status = 'New Lead';
      }
      if (!initialData.customerType) {
        initialData.customerType = 'Building Owner';
      }
      if (!initialData.requirement) {
        initialData.requirement = ['Tiles'];
      }
      autoValues.current = initialData;
      setFormData(initialData);
    }
  }, [customer, activeForm, isEdit]);

  const checkPhoneLookup = async (phoneVal) => {
    if (isEdit || !phoneVal) return;
    const clean = String(phoneVal).replace(/[^0-9]/g, '');
    if (clean.length >= 10) {
      setLookingUpPhone(true);
      try {
        const res = await api.lookupCustomerByPhone(clean);
        if (res.success && res.exists && res.customer) {
          setExistingCustomer(res.customer);
        } else {
          setExistingCustomer(null);
        }
      } catch (e) {
        console.warn('Phone check error:', e);
      } finally {
        setLookingUpPhone(false);
      }
    } else {
      setExistingCustomer(null);
    }
  };

  const handleFieldChange = (name, value) => {
    setIsDirty(true);
    setFormData((prev) => ({ ...prev, [name]: value }));
    if (name === 'phone') {
      checkPhoneLookup(value);
    }
    if (errors[name]) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[name];
        return next;
      });
    }
    setGeneralError('');
  };

  const validate = () => {
    const newErrors = {};
    activeFields.forEach((field) => {
      if (!field.active) return;
      const val = formData[field.name];
      const isMissing = val === undefined || val === null || val === '' || (Array.isArray(val) && val.length === 0);

      if (field.required && isMissing && field.type !== 'auto_number') {
        newErrors[field.name] = `${field.label} is required`;
      }
    });

    setErrors(newErrors);

    if (Object.keys(newErrors).length > 0) {
      // Automatically switch to the first section with an error
      for (const sec of activeSections) {
        const secFields = getFieldsForSection(sec.fieldNames);
        if (secFields.some((f) => newErrors[f.name])) {
          setActiveTab(sec.id);
          break;
        }
      }
      return false;
    }

    return true;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validate()) {
      setGeneralError('Please fill in all mandatory customer fields marked with *');
      return;
    }

    setSubmitting(true);
    setGeneralError('');

    try {
      const payloadData = { ...formData };
      const stLower = (payloadData.status || '').toLowerCase();
      if (['order confirmed', 'confirmed', 'won'].includes(stLower)) {
        payloadData.status = 'Order Confirmed';
        if (!payloadData.orderValue || Number(payloadData.orderValue) <= 0) {
          setGeneralError('Enter a positive confirmed order amount.');
          return;
        }
      } else if (stLower.includes('lost')) {
        payloadData.status = 'Lost';
      }

      let savedCustomerObj = null;

      if (isEdit) {
        const customerIdToUpdate = customer?._id || customer?.customerId || customer?.id;
        const res = await updateCustomer(customerIdToUpdate, payloadData, notes);
        if (res && res.success) {
          savedCustomerObj = res.customer;
        } else {
          setGeneralError(res?.message || 'Failed to update customer');
          if (res?.errors) setErrors(res.errors);
          return;
        }
      } else {
        const res = await createCustomer(payloadData, notes);
        if (res.success) {
          savedCustomerObj = res.customer;
        } else {
          setGeneralError(res.message || 'Failed to create customer');
          if (res.errors) setErrors(res.errors);
          return;
        }
      }

      if (stLower.includes('lost') && savedCustomerObj) {
        setPendingLostCustomer(savedCustomerObj);
      } else {
        onSuccess && onSuccess(savedCustomerObj);
        onClose();
      }
    } catch (err) {
      setGeneralError(err.message || 'An unexpected error occurred.');
    } finally {
      setSubmitting(false);
    }
  };

  // The PUBLISHED form is the source of truth (label, required, active, type, order, options) — the same schema the
  // mobile app renders. The built-in list is only a fallback for when the server form has not loaded yet; it also
  // fills presentation details (placeholder, read-only) the stored form may leave empty.
  const publishedFields = activeForm?.fields || [];
  const activeFields =
    publishedFields.length === 0
      ? STANDARD_MOBILE_FIELDS
      : publishedFields
          .filter((f) => f.active !== false)
          .filter((f, i, all) => all.findIndex((x) => x.name === f.name) === i)
          .map((f) => {
            const builtIn = STANDARD_MOBILE_FIELDS.find((x) => x.name === f.name) || {};
            const merged = { ...builtIn, ...f };
            if (!f.placeholder && builtIn.placeholder) merged.placeholder = builtIn.placeholder;
            if ((!f.options || f.options.length === 0) && builtIn.options) merged.options = builtIn.options;
            if (f.name === 'salesperson' && (!f.options || f.options.length === 0)) merged.options = staffOptions;
            if (builtIn.readOnly) merged.readOnly = true;
            return merged;
          })
          .sort((x, y) => (x.order ?? 0) - (y.order ?? 0));

  const getFieldsForSection = (fieldNames) => {
    return activeFields
      .filter((f) => fieldNames.includes(f.name))
      .filter((f) => {
        if (f.name === 'orderValue' && formData.status !== 'Order Confirmed') {
          return false;
        }
        return true;
      });
  };

  const builtInNames = FIELD_SECTIONS.flatMap((s) => s.fieldNames);
  const customNames = activeFields.map((f) => f.name).filter((n) => !builtInNames.includes(n));
  const activeSections = FIELD_SECTIONS.map((s) =>
    s.id === 'followup' && customNames.length > 0 ? { ...s, fieldNames: [...s.fieldNames, ...customNames] } : s
  );

  const currentSectionIndex = activeSections.findIndex((s) => s.id === activeTab);
  const currentSection = activeSections[currentSectionIndex] || activeSections[0];

  // How much of the mandatory part is done (shown on the left rail)
  const requiredFields = activeFields.filter((f) => f.required && f.type !== 'auto_number');
  const isFilled = (f) => {
    const v = formData[f.name];
    return !(v === undefined || v === null || v === '' || (Array.isArray(v) && v.length === 0));
  };
  const requiredDone = requiredFields.filter(isFilled).length;
  const goStep = (offset) => {
    const next = activeSections[currentSectionIndex + offset];
    if (next) setActiveTab(next.id);
  };
  const showAll = activeTab === 'all';
  const isLastStep = showAll || currentSectionIndex >= activeSections.length - 1;
  const recordId = isEdit ? customer.customerId : (sequenceConfig?.nextPreview || 'CUS-AUTO');

  const renderFields = (names) => (
    <div className="form-grid cf-grid">
      {getFieldsForSection(names).map((field) => (
        <FieldCell
          key={field.id}
          field={field}
          value={formData[field.name]}
          onChange={handleFieldChange}
          error={errors[field.name]}
        />
      ))}
    </div>
  );

  const remarksBox = (
    <div className="form-group cf-remarks">
      <label className="form-label">Internal Showroom Remarks & Special Delivery Notes</label>
      <textarea
        className="form-textarea"
        placeholder="Add any internal showroom instructions, delivery terms, or quotation notes..."
        value={notes}
        onChange={(e) => { setIsDirty(true); setNotes(e.target.value); }}
        rows={3}
      />
    </div>
  );

  const dialogRef = useFocusTrap(!pendingLostCustomer && !showDiscardConfirm);
  return createPortal(
    <div className="modal-backdrop" onClick={requestClose}>
      <div ref={dialogRef} className="modal-card cf-modal" role="dialog" aria-modal="true" aria-label={isEdit ? 'Edit customer' : 'New customer'} onClick={(e) => e.stopPropagation()}>
        {/* ---------- left rail: who / where am I / how far along ---------- */}
        <aside className="cf-rail">
          <div className="cf-rail-head">
            <div className={`cf-badge ${isEdit ? 'is-edit' : 'is-new'}`}>
              {isEdit ? <Edit3 size={20} /> : <UserPlus size={20} />}
            </div>
            <div className="cf-rail-title">{isEdit ? 'Edit customer' : 'New customer'}</div>
            <div className="cf-rail-id">
              <Hash size={12} />
              <span>{recordId}</span>
            </div>
          </div>

          <nav className="cf-steps" aria-label="Form sections">
            {activeSections.map((sec, idx) => {
              const Icon = sec.icon;
              const isSelected = activeTab === sec.id;
              const hasError = getFieldsForSection(sec.fieldNames).some((f) => errors[f.name]);
              const isDone = !showAll && idx < currentSectionIndex;
              return (
                <button
                  key={sec.id}
                  type="button"
                  onClick={() => setActiveTab(sec.id)}
                  className={`cf-step${isSelected ? ' is-active' : ''}${isDone ? ' is-done' : ''}${hasError ? ' has-error' : ''}`}
                >
                  <span className="cf-step-dot">
                    {hasError ? <AlertCircle size={15} /> : isDone ? <Check size={15} /> : <Icon size={15} />}
                  </span>
                  <span className="cf-step-text">
                    <span className="cf-step-title">{sec.shortTitle}</span>
                    <span className="cf-step-sub">{getFieldsForSection(sec.fieldNames).length} fields</span>
                  </span>
                </button>
              );
            })}
            <button type="button" onClick={() => setActiveTab('all')} className={`cf-step cf-step-all${showAll ? ' is-active' : ''}`}>
              <span className="cf-step-dot"><LayoutGrid size={15} /></span>
              <span className="cf-step-text">
                <span className="cf-step-title">View all fields</span>
                <span className="cf-step-sub">One long page</span>
              </span>
            </button>
          </nav>

          <div className="cf-progress">
            <div className="cf-progress-row">
              <span>Required details</span>
              <strong>{requiredDone} / {requiredFields.length}</strong>
            </div>
            <div className="cf-progress-bar">
              <span style={{ width: `${requiredFields.length ? (requiredDone / requiredFields.length) * 100 : 100}%` }} />
            </div>
          </div>
        </aside>

        {/* ---------- main panel ---------- */}
        <section className="cf-main">
          <header className="cf-main-head">
            <div className="cf-main-title">
              <h2>{showAll ? 'All customer details' : currentSection.title.replace(/^\d+\.\s*/, '')}</h2>
              <p>
                {showAll
                  ? 'Every section on one page.'
                  : currentSection.description}
              </p>
            </div>
            {!showAll && <span className="cf-step-count">Step {currentSectionIndex + 1} of {activeSections.length}</span>}
            <button type="button" onClick={requestClose} className="cf-close" aria-label="Close">
              <X size={18} />
            </button>
          </header>

          <div className="cf-body">
            {generalError && (
              <div className="cf-alert is-error" role="alert">
                <AlertCircle size={16} />
                <span>{generalError}</span>
              </div>
            )}

            {existingCustomer && (
              <div className="cf-alert is-warn">
                <Sparkles size={16} />
                <div className="cf-alert-text">
                  <strong>
                    Existing customer found: {existingCustomer.customerName} (#{existingCustomer.customerId})
                  </strong>
                  <span>
                    {existingCustomer.customerType} · {existingCustomer.location || 'Showroom'} · {existingCustomer.pastOrdersCount} past orders
                  </span>
                </div>
                <button
                  type="button"
                  className="cf-alert-btn"
                  onClick={() => {
                    setFormData((prev) => ({
                      ...prev,
                      customerName: existingCustomer.customerName || prev.customerName,
                      customerType: existingCustomer.customerType || prev.customerType,
                      location: existingCustomer.location || prev.location,
                      leadSource: 'Existing Customer',
                      salesperson: existingCustomer.salesperson || prev.salesperson,
                      isRepeatCustomer: true,
                    }));
                  }}
                >
                  Auto-fill profile
                </button>
              </div>
            )}

            <form id="customer-form-modal" onSubmit={handleSubmit} noValidate>
              {!showAll ? (
                <>
                  {renderFields(currentSection.fieldNames)}
                  {activeTab === 'followup' && remarksBox}
                </>
              ) : (
                activeSections.map((sec) => {
                  if (getFieldsForSection(sec.fieldNames).length === 0) return null;
                  const Icon = sec.icon;
                  return (
                    <div key={sec.id} className="cf-group">
                      <div className="cf-group-head">
                        <span className="cf-group-icon"><Icon size={15} /></span>
                        <h3>{sec.title.replace(/^\d+\.\s*/, '')}</h3>
                      </div>
                      {renderFields(sec.fieldNames)}
                    </div>
                  );
                })
              )}
              {showAll && remarksBox}
            </form>
          </div>

          <footer className="cf-foot">
            <div>
              {!showAll && currentSectionIndex > 0 ? (
                <button type="button" onClick={() => goStep(-1)} className="btn btn-secondary">
                  <ChevronLeft size={16} />
                  <span>Back</span>
                </button>
              ) : null}
            </div>
            <div className="cf-foot-actions">
              <button type="button" onClick={requestClose} className="btn btn-secondary" disabled={submitting}>
                Cancel
              </button>
              {!isLastStep ? (
                <button key="next" type="button" onClick={() => goStep(1)} className="btn btn-primary">
                  <span>Next: {activeSections[currentSectionIndex + 1]?.shortTitle}</span>
                  <ChevronRight size={16} />
                </button>
              ) : (
                <button key="save" type="submit" form="customer-form-modal" className="btn btn-primary" disabled={submitting}>
                  <Check size={16} />
                  <span>{submitting ? 'Saving...' : isEdit ? 'Save customer' : 'Register customer'}</span>
                </button>
              )}
            </div>
          </footer>
        </section>
      </div>

      {pendingLostCustomer && (
        <LostSaleModal
          customer={pendingLostCustomer}
          onClose={() => {
            onSuccess && onSuccess(pendingLostCustomer);
            onClose();
          }}
          onSaved={() => {
            onSuccess && onSuccess(pendingLostCustomer);
            onClose();
          }}
        />
      )}

      <ConfirmDialog
        isOpen={showDiscardConfirm}
        title="Discard Unsaved Changes?"
        message="You have unsaved customer details. Close without saving?"
        confirmLabel="Discard"
        tone="warning"
        onCancel={() => setShowDiscardConfirm(false)}
        onConfirm={() => {
          setShowDiscardConfirm(false);
          onClose();
        }}
      />
    </div>,
    document.body
  );
};
