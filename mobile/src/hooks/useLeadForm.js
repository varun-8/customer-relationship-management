import { apiClient } from '../api/client';
import { SECTIONS } from '../constants/leadSections';
import { toLocalDateStr } from '../utils/date';

export function useLeadForm({ currentProfile, editingCustomerId, errors, formData, formSchema, loadCustomers, loadFollowups, profiles, setActiveScreen, setCelebrationData, setCheckingMobilePhone, setEditingCustomerId, setErrors, setExistingCustomerAlert, setFormData, setFormSection, setIsOnline, setMarkingLostItem, setShowOrderCelebration, setSubmitting, setUpdatedLeadModal, toast }) {
const handleFieldChange = (name, value) => {
    setFormData((prev) => ({ ...prev, [name]: value }));

    if (name === 'phone') {
      const clean = String(value).replace(/[^0-9]/g, '');
      if (clean.length >= 10) {
        setCheckingMobilePhone(true);
        apiClient.lookupCustomerByPhone(clean)
          .then((res) => {
            setCheckingMobilePhone(false);
            if (res && res.success && res.exists && res.customer) {
              setExistingCustomerAlert(res.customer);
            } else {
              setExistingCustomerAlert(null);
            }
          })
          .catch(() => {
            setCheckingMobilePhone(false);
          });
      } else {
        setExistingCustomerAlert(null);
      }
    }

    if (errors[name]) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[name];
        return next;
      });
    }
  };

  const validateCurrentSection = (sectionId) => {
    const activeFields = (formSchema?.fields || []).filter((f) => f.active);
    const sec = SECTIONS.find((s) => s.id === sectionId);
    if (!sec) return true;

    const sectionFields = activeFields.filter((f) => sec.fieldNames.includes(f.name));
    const secErrors = {};

    sectionFields.forEach((field) => {
      const val = formData[field.name];
      const isMissing = val === undefined || val === null || String(val).trim() === '' || (Array.isArray(val) && val.length === 0);
      if (field.required && isMissing && field.type !== 'auto_number') {
        secErrors[field.name] = `${field.label || field.name} is required`;
      }

      if (field.name === 'phone' && val) {
        const clean = String(val).replace(/[^0-9]/g, '');
        if (clean.length < 10) {
          secErrors[field.name] = 'Mobile number must contain at least 10 digits';
        }
      }
    });

    if (Object.keys(secErrors).length > 0) {
      setErrors((prev) => ({ ...prev, ...secErrors }));
      return false;
    }
    return true;
  };

  const handleCreateCustomer = async () => {
    const activeFields = (formSchema?.fields || []).filter((f) => f.active);
    const newErrors = {};

    const payload = {
      ...formData,
      entryDate: formData.entryDate || toLocalDateStr(),
      status: formData.status || 'New Lead',
      customerType: formData.customerType || 'Building Owner',
      salesperson: formData.salesperson || (currentProfile.role === 'employee' ? currentProfile.name : (profiles.find((p) => p.role === 'employee')?.name || '')),
    };

    let firstFailingSection = null;

    activeFields.forEach((field) => {
      const val = payload[field.name];
      const isMissing = val === undefined || val === null || String(val).trim() === '' || (Array.isArray(val) && val.length === 0);
      if (field.required && isMissing && field.type !== 'auto_number') {
        newErrors[field.name] = `${field.label || field.name} is required`;
        if (!firstFailingSection) {
          const sec = SECTIONS.find((s) => s.fieldNames.includes(field.name));
          if (sec) firstFailingSection = sec.id;
        }
      }

      // Phone digit validation if provided
      if (field.name === 'phone' && val) {
        const clean = String(val).replace(/[^0-9]/g, '');
        if (clean.length < 10) {
          newErrors[field.name] = 'Mobile number must contain at least 10 digits';
          if (!firstFailingSection) firstFailingSection = 'contact';
        }
      }
    });

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      if (firstFailingSection) {
        setFormSection(firstFailingSection);
      }
      const count = Object.keys(newErrors).length;
      toast.warning(`${count} required ${count === 1 ? 'field needs' : 'fields need'} attention. Check the highlighted inputs.`);
      return;
    }

    setSubmitting(true);
    try {
      let res;
      if (editingCustomerId) {
        res = await apiClient.updateCustomer(editingCustomerId, payload);
      } else {
        res = await apiClient.createCustomer(payload);
      }

      if (res && res.success && res.data) {
        if (editingCustomerId) {
          setEditingCustomerId(null);
          if (payload.status === 'Lost') {
            setMarkingLostItem(res.data);
          } else {
            setUpdatedLeadModal({
              visible: true,
              leadName: payload.customerName || 'Lead',
              customerId: res.data.customerId || '',
              customer: res.data,
            });
          }
        } else {
          if (payload.status === 'Lost') {
            setMarkingLostItem(res.data);
            setActiveScreen('list');
          } else {
            setCelebrationData({
              customer: res.data,
              orderValue: payload.orderValue || payload.quotationValue || payload.tileBudget,
              isOrder: payload.status === 'Order Confirmed',
            });
            setShowOrderCelebration(true);
            setActiveScreen('list');
          }
        }

        setFormData({});
        setErrors({});
        setExistingCustomerAlert(null);
        await loadCustomers();
        await loadFollowups();
      } else {
        const msgLower = String(res?.message || '').toLowerCase();
        const isConnErr =
          msgLower.includes("can't reach") ||
          msgLower.includes('connection') ||
          msgLower.includes('network') ||
          msgLower.includes('timed out');
        if (isConnErr) {
          setIsOnline(false);
          toast.error(
            `Can't reach the desktop CRM. Your entries are kept — check Wi-Fi and try again.`,
            { action: { label: 'Retry', onPress: handleCreateCustomer }, duration: 7000 }
          );
        } else {
          const serverErrors = res?.errors || {};
          if (Object.keys(serverErrors).length > 0) {
            setErrors(serverErrors);
            const firstErrKey = Object.keys(serverErrors)[0];
            const sec = SECTIONS.find((s) => s.fieldNames.includes(firstErrKey));
            if (sec) setFormSection(sec.id);
          }
          const errorDetails = Object.keys(serverErrors).length > 0
            ? Object.values(serverErrors)[0]
            : (res?.message || (editingCustomerId ? 'Could not update customer' : 'Could not register customer'));
          toast.error(`${editingCustomerId ? 'Update failed' : 'Registration failed'}: ${errorDetails}`);
        }
      }
    } catch (e) {
      setIsOnline(false);
      toast.error(`Connection failed: ${e.message}. Your entries are kept.`, {
        action: { label: 'Retry', onPress: handleCreateCustomer },
        duration: 7000,
      });
    } finally {
      setSubmitting(false);
    }
  };

  return { handleCreateCustomer, handleFieldChange, validateCurrentSection };
}
