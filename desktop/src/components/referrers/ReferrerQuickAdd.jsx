import React, { useState } from 'react';
import { Plus } from 'lucide-react';
import { api } from '../../services/api';
import { useCustomer } from '../../context/CustomerContext';
import { useToast } from '../../context/ToastContext';
import { ReferrerFormModal } from './ReferrerFormModal';

/**
 * "New referrer" link under the Referred By field of the lead form. The person is added, the list is refreshed,
 * and they are chosen for this lead. If their mobile number is already listed, that person is chosen instead.
 */
export const ReferrerQuickAdd = ({ onChosen }) => {
  const toast = useToast();
  const { fetchActiveForm } = useCustomer();
  const [open, setOpen] = useState(false);
  const [types, setTypes] = useState([]);

  const start = async () => {
    try {
      setTypes((await api.getReferrerOptions()).data?.types || []);
    } catch (e) {
      // the form still works with its own list of types
    }
    setOpen(true);
  };

  const choose = async (code) => {
    if (fetchActiveForm) await fetchActiveForm();
    onChosen(code);
    setOpen(false);
  };

  return (
    <>
      <button
        type="button"
        onClick={start}
        style={{ alignSelf: 'flex-start', background: 'none', border: 'none', padding: '0 2px', color: '#2563EB', fontSize: 12, fontWeight: 700, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 4 }}
      >
        <Plus size={13} /> New referrer
      </button>
      {open ? (
        <ReferrerFormModal
          types={types}
          onClose={() => setOpen(false)}
          onSaved={(created) => choose(created.code)}
          onDuplicate={(existing) => {
            toast.info(`${existing.name} (${existing.code}) is already listed, so they were chosen.`, 'Already added');
            choose(existing.code);
          }}
        />
      ) : null}
    </>
  );
};
