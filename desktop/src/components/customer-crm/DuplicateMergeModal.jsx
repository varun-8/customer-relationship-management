import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, Merge, Phone, RefreshCw, CheckCircle2, AlertTriangle } from 'lucide-react';
import { api } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { useEscapeKey } from '../../hooks/useEscapeKey';
import { useFocusTrap } from '../../hooks/useFocusTrap';

const fmtMoney = (n) => `₹${Number(n || 0).toLocaleString('en-IN')}`;

export const DuplicateMergeModal = ({ onClose, onMerged }) => {
  const toast = useToast();
  const [groups, setGroups] = useState([]);
  const [loading, setLoading] = useState(true);
  const [mergingKey, setMergingKey] = useState('');
  const [primaryByGroup, setPrimaryByGroup] = useState({});

  useEscapeKey(true, onClose);
  const dialogRef = useFocusTrap(true);

  const loadDuplicates = async () => {
    setLoading(true);
    try {
      const res = await api.getDuplicateCustomers();
      const list = Array.isArray(res?.data) ? res.data : [];
      setGroups(list);
      const defaults = {};
      list.forEach((g) => {
        if (g.records?.length) defaults[g.phoneKey] = g.records[0]._id;
      });
      setPrimaryByGroup(defaults);
    } catch (err) {
      toast.error(err.message || 'Could not scan for duplicate customers');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDuplicates();
  }, []);

  const handleMergePair = async (group) => {
    const primaryId = primaryByGroup[group.phoneKey] || group.records[0]._id;
    const duplicates = group.records.filter((r) => r._id !== primaryId);
    if (duplicates.length === 0) return;

    setMergingKey(group.phoneKey);
    try {
      for (const dup of duplicates) {
        await api.mergeCustomers(primaryId, dup._id);
      }
      toast.success(`Merged ${duplicates.length} duplicate${duplicates.length === 1 ? '' : 's'} for ${group.phoneKey}`);
      await loadDuplicates();
      if (onMerged) onMerged();
    } catch (err) {
      toast.error(err.message || 'Merge failed');
    } finally {
      setMergingKey('');
    }
  };

  return createPortal(
    <div
      className="modal-backdrop"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 100018,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '20px',
        background: 'rgba(15, 23, 42, 0.45)',
        backdropFilter: 'blur(6px)',
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        className="modal-card"
        role="dialog"
        aria-modal="true"
        aria-label="Duplicate Phone Merge"
        style={{
          width: '100%',
          maxWidth: '780px',
          maxHeight: '85vh',
          display: 'flex',
          flexDirection: 'column',
          background: '#FFFFFF',
          borderRadius: '14px',
          border: '1px solid #E2E8F0',
          boxShadow: '0 24px 60px -16px rgba(15, 23, 42, 0.28)',
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '16px 20px',
            borderBottom: '1px solid #E2E8F0',
            background: '#F8FAFC',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div style={{ width: 34, height: 34, borderRadius: 10, background: '#FEF3C7', color: '#D97706', display: 'grid', placeItems: 'center' }}>
              <Merge size={18} />
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: '15px', fontWeight: 700, color: '#0F172A' }}>Duplicate Phone Merge</h3>
              <p style={{ margin: '2px 0 0', fontSize: '12px', color: '#64748B' }}>
                Combine duplicate walk-in entries sharing the same 10-digit phone number. Quotations, lost sales &amp; commissions move automatically.
              </p>
            </div>
          </div>
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            <button type="button" onClick={loadDuplicates} title="Rescan" aria-label="Rescan duplicates" style={{ border: '1px solid #E2E8F0', background: '#fff', borderRadius: 8, padding: '6px 8px', cursor: 'pointer', color: '#475569' }}>
              <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
            </button>
            <button type="button" onClick={onClose} aria-label="Close duplicate merge modal" style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: '#64748B', padding: 4 }}>
              <X size={18} />
            </button>
          </div>
        </div>

        <div style={{ padding: '16px 20px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '14px' }}>
          {loading ? (
            <div style={{ padding: '32px', textAlign: 'center', color: '#64748B', fontSize: '13px' }}>Scanning customers for duplicate phone numbers...</div>
          ) : groups.length === 0 ? (
            <div style={{ padding: '36px 20px', textAlign: 'center', color: '#059669' }}>
              <CheckCircle2 size={36} style={{ margin: '0 auto 10px' }} />
              <div style={{ fontSize: '14px', fontWeight: 700, color: '#0F172A' }}>No duplicate phone numbers found</div>
              <div style={{ fontSize: '12.5px', color: '#64748B', marginTop: '4px' }}>Every customer phone number in the database is unique.</div>
            </div>
          ) : (
            groups.map((g) => {
              const selectedPrimary = primaryByGroup[g.phoneKey] || g.records[0]._id;
              return (
                <div key={g.phoneKey} style={{ border: '1px solid #E2E8F0', borderRadius: '12px', overflow: 'hidden' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 14px', background: '#FFFBEB', borderBottom: '1px solid #FDE68A' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', fontWeight: 700, color: '#92400E' }}>
                      <Phone size={14} /> {g.phoneKey}
                      <span style={{ fontSize: '11px', fontWeight: 600, background: '#FEF3C7', padding: '2px 8px', borderRadius: '999px' }}>
                        {g.records.length} records
                      </span>
                    </div>
                    <button
                      type="button"
                      disabled={mergingKey === g.phoneKey}
                      onClick={() => handleMergePair(g)}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                        border: 'none',
                        borderRadius: '8px',
                        background: '#2563EB',
                        color: '#fff',
                        padding: '6px 12px',
                        fontSize: '12px',
                        fontWeight: 700,
                        cursor: 'pointer',
                        opacity: mergingKey === g.phoneKey ? 0.65 : 1,
                      }}
                    >
                      <Merge size={13} />
                      {mergingKey === g.phoneKey ? 'Merging...' : 'Merge into Selected'}
                    </button>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '10px', padding: '12px' }}>
                    {g.records.map((r) => {
                      const isPrimary = selectedPrimary === r._id;
                      return (
                        <label
                          key={r._id}
                          style={{
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '4px',
                            padding: '10px 12px',
                            borderRadius: '10px',
                            border: isPrimary ? '1.5px solid #2563EB' : '1px solid #E2E8F0',
                            background: isPrimary ? '#EFF6FF' : '#FFFFFF',
                            cursor: 'pointer',
                            fontSize: '12px',
                          }}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <span style={{ fontWeight: 700, color: '#0F172A' }}>{r.customerId}</span>
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '11px', fontWeight: 700, color: isPrimary ? '#1D4ED8' : '#64748B' }}>
                              <input
                                type="radio"
                                name={`primary-${g.phoneKey}`}
                                checked={isPrimary}
                                onChange={() => setPrimaryByGroup((p) => ({ ...p, [g.phoneKey]: r._id }))}
                              />
                              {isPrimary ? 'Keep' : 'Merge'}
                            </span>
                          </div>
                          <div style={{ fontWeight: 600, color: '#1E293B' }}>{r.customerName}</div>
                          <div style={{ color: '#64748B' }}>{r.status} · {r.salesperson || 'Unassigned'}</div>
                          <div style={{ color: '#334155', fontVariantNumeric: 'tabular-nums' }}>
                            Quote: {fmtMoney(r.quotationValue)}{r.orderValue > 0 ? ` · Order: ${fmtMoney(r.orderValue)}` : ''}
                          </div>
                          {r.nextFollowUp && <div style={{ color: '#64748B' }}>Next follow-up: {r.nextFollowUp}</div>}
                        </label>
                      );
                    })}
                  </div>
                </div>
              );
            })
          )}
          {groups.length > 0 && (
            <div style={{ display: 'flex', gap: '8px', alignItems: 'flex-start', fontSize: '11.5px', color: '#64748B', background: '#F8FAFC', border: '1px solid #E2E8F0', padding: '8px 12px', borderRadius: '8px' }}>
              <AlertTriangle size={14} style={{ flexShrink: 0, marginTop: 1, color: '#D97706' }} />
              <span>Merging fills empty fields from duplicates, preserves the highest quote/order value, appends duplicate notes, and removes the duplicate entry.</span>
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};
