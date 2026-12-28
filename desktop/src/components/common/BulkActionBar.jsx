import React, { useState } from 'react';
import { CheckSquare, Download, Calendar, UserCheck, X } from 'lucide-react';

export const BulkActionBar = ({
  selectedCount,
  staffOptions = [],
  onApply,
  onExportSelected,
  onClear,
  busy = false,
}) => {
  const [salesperson, setSalesperson] = useState('');
  const [nextFollowUp, setNextFollowUp] = useState('');

  if (!selectedCount) return null;

  const handleApply = async () => {
    if (!salesperson && !nextFollowUp) return;
    await onApply({ salesperson: salesperson || undefined, nextFollowUp: nextFollowUp || undefined });
    setSalesperson('');
    setNextFollowUp('');
  };

  return (
    <div
      style={{
        position: 'sticky',
        top: '8px',
        zIndex: 12,
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: '10px',
        padding: '10px 14px',
        marginBottom: '10px',
        borderRadius: '10px',
        background: '#EFF6FF',
        border: '1px solid #BFDBFE',
        boxShadow: '0 8px 20px -10px rgba(37, 99, 235, 0.25)',
        fontSize: '12.5px',
      }}
    >
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontWeight: 700, color: '#1D4ED8' }}>
        <CheckSquare size={15} />
        {selectedCount} selected
      </span>

      <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
        <UserCheck size={14} style={{ color: '#475569' }} />
        <select
          value={salesperson}
          onChange={(e) => setSalesperson(e.target.value)}
          style={{ padding: '5px 8px', borderRadius: '7px', border: '1px solid #CBD5E1', background: '#fff', fontSize: '12px', color: '#0F172A' }}
        >
          <option value="">Reassign staff...</option>
          {staffOptions.map((name) => (
            <option key={name} value={name}>{name}</option>
          ))}
        </select>
      </div>

      <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
        <Calendar size={14} style={{ color: '#475569' }} />
        <input
          type="date"
          value={nextFollowUp}
          onChange={(e) => setNextFollowUp(e.target.value)}
          title="Reschedule next follow-up"
          style={{ padding: '4px 8px', borderRadius: '7px', border: '1px solid #CBD5E1', background: '#fff', fontSize: '12px', color: '#0F172A' }}
        />
      </div>

      <button
        type="button"
        disabled={busy || (!salesperson && !nextFollowUp)}
        onClick={handleApply}
        style={{
          border: 'none',
          borderRadius: '7px',
          background: (!salesperson && !nextFollowUp) ? '#93C5FD' : '#2563EB',
          color: '#fff',
          padding: '6px 12px',
          fontSize: '12px',
          fontWeight: 700,
          cursor: (!salesperson && !nextFollowUp) || busy ? 'not-allowed' : 'pointer',
        }}
      >
        {busy ? 'Applying...' : 'Apply'}
      </button>

      {onExportSelected && (
        <button
          type="button"
          disabled={busy}
          onClick={onExportSelected}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '5px',
            border: '1px solid #CBD5E1',
            borderRadius: '7px',
            background: '#fff',
            color: '#334155',
            padding: '5px 10px',
            fontSize: '12px',
            fontWeight: 600,
            cursor: 'pointer',
          }}
        >
          <Download size={13} /> Export
        </button>
      )}

      <button
        type="button"
        onClick={onClear}
        style={{
          marginLeft: 'auto',
          display: 'inline-flex',
          alignItems: 'center',
          gap: '4px',
          border: 'none',
          background: 'transparent',
          color: '#475569',
          fontSize: '12px',
          fontWeight: 600,
          cursor: 'pointer',
        }}
      >
        <X size={14} /> Clear
      </button>
    </div>
  );
};
