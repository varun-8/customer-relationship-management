import React, { useEffect, useState } from 'react';
import { Cpu, Gauge, Zap, CheckCircle2 } from 'lucide-react';
import { api } from '../../services/api';
import { useToast } from '../../context/ToastContext';

const MODES = [
  {
    id: 'auto',
    title: 'Auto (Recommended)',
    desc: 'Automatically switches to Lite Mode on PCs with ≤ 4.5 GB RAM or ≤ 2 CPU cores.',
    icon: Cpu,
  },
  {
    id: 'standard',
    title: 'Standard Mode',
    desc: 'Smooth animations, full blur effects, higher caches, and 60 DB connections.',
    icon: Gauge,
  },
  {
    id: 'lite',
    title: 'Low-Resource (Lite) Mode',
    desc: 'Lower RAM ceiling, smaller caches, no heavy blurs/animations & lighter polling. All features kept.',
    icon: Zap,
  },
];

export const PerformanceModeCard = () => {
  const toast = useToast();
  const [info, setInfo] = useState(null);
  const [saving, setSaving] = useState('');

  useEffect(() => {
    api.getResourceProfile()
      .then((res) => {
        if (res?.success && res.data) setInfo(res.data);
      })
      .catch(() => {});
  }, []);

  const chooseMode = async (mode) => {
    setSaving(mode);
    try {
      const res = await api.updateResourceProfile(mode);
      if (res?.success) {
        setInfo((prev) => ({ ...(prev || {}), savedMode: mode, source: 'settings' }));
        if (mode === 'lite' || mode === 'standard') {
          document.documentElement.setAttribute('data-perf-mode', mode);
          try { localStorage.setItem('vasantham_perf_mode', mode); } catch { /* ignore */ }
        } else if (mode === 'auto' && res.data?.activeMode) {
          document.documentElement.setAttribute('data-perf-mode', res.data.activeMode);
          try { localStorage.setItem('vasantham_perf_mode', res.data.activeMode); } catch { /* ignore */ }
        }
        toast.success(res.message || 'Performance mode updated.');
      }
    } catch (e) {
      toast.error(e.message || 'Could not update performance mode.');
    } finally {
      setSaving('');
    }
  };

  const activeLabel = info?.activeMode === 'lite' ? 'Lite Mode' : 'Standard Mode';
  const savedMode = info?.savedMode || 'auto';

  return (
    <div style={{ backgroundColor: '#FFFFFF', borderRadius: '20px', border: '1px solid #E2E8F0', padding: '24px', boxShadow: '0 4px 15px rgba(0,0,0,0.03)', display: 'flex', flexDirection: 'column', gap: '14px' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px', borderBottom: '1px solid #F1F5F9', paddingBottom: '12px' }}>
        <div>
          <h2 style={{ fontSize: '17px', fontWeight: '800', color: '#0F172A', margin: 0 }}>
            Performance Mode (Standard vs Lite)
          </h2>
          <p style={{ fontSize: '12.5px', color: '#64748B', margin: '4px 0 0' }}>
            Keep older or 4 GB RAM showroom PCs fast without disabling any CRM feature.
            {info?.totalMemGB ? ` Detected: ${info.totalMemGB} GB RAM · ${info.cpuCores} CPU cores.` : ''}
          </p>
        </div>
        {info && (
          <span
            style={{
              fontSize: '11.5px',
              fontWeight: '800',
              padding: '4px 10px',
              borderRadius: '999px',
              background: info.activeMode === 'lite' ? '#FEF3C7' : '#EFF6FF',
              color: info.activeMode === 'lite' ? '#B45309' : '#1D4ED8',
              border: `1px solid ${info.activeMode === 'lite' ? '#FDE68A' : '#BFDBFE'}`,
            }}
          >
            Running: {activeLabel}
          </span>
        )}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px' }}>
        {MODES.map((m) => {
          const Icon = m.icon;
          const isSelected = savedMode === m.id;
          return (
            <button
              key={m.id}
              type="button"
              disabled={Boolean(saving)}
              onClick={() => chooseMode(m.id)}
              style={{
                textAlign: 'left',
                padding: '14px 16px',
                borderRadius: '12px',
                border: isSelected ? '1.5px solid #2563EB' : '1px solid #E2E8F0',
                background: isSelected ? '#EFF6FF' : '#F8FAFC',
                cursor: saving ? 'wait' : 'pointer',
                display: 'flex',
                flexDirection: 'column',
                gap: '6px',
                transition: 'border-color 0.15s, background 0.15s',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '7px', fontSize: '13px', fontWeight: '800', color: '#0F172A' }}>
                  <Icon size={15} color={isSelected ? '#2563EB' : '#475569'} />
                  {m.title}
                </span>
                {isSelected && <CheckCircle2 size={15} color="#2563EB" />}
              </div>
              <span style={{ fontSize: '12px', color: '#475569', lineHeight: '1.45' }}>{m.desc}</span>
            </button>
          );
        })}
      </div>
      <p style={{ margin: 0, fontSize: '11.5px', color: '#64748B' }}>
        Animations and blur effects toggle immediately; renderer memory limits and MongoDB connection caps apply on the next app restart.
      </p>
    </div>
  );
};
