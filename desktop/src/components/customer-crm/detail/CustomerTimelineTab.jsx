import React from 'react';
import { History, MessageSquare, ShieldCheck } from 'lucide-react';

export const CustomerTimelineTab = ({ timelineEntries = [], auditEntries = [] }) => (
  <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
    <div style={{ backgroundColor: '#FFFFFF', borderRadius: '16px', border: '1px solid #E2E8F0', padding: '24px' }}>
      <h3 style={{ fontSize: '14px', fontWeight: '800', color: '#0F172A', letterSpacing: '-0.005em', margin: '0 0 16px 0', display: 'flex', alignItems: 'center', gap: '8px' }}>
        <History size={17} color="#2563EB" />
        <span>Chronological Follow-up &amp; Discussion Timeline</span>
      </h3>

      {timelineEntries.length > 0 ? (
        <div style={{ position: 'relative', paddingLeft: '24px', borderLeft: '2px dashed #CBD5E1', marginLeft: '10px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
          {timelineEntries.map((item, idx) => (
            <div key={idx} style={{ position: 'relative' }}>
              <div
                style={{
                  position: 'absolute',
                  left: '-31px',
                  top: '2px',
                  width: '12px',
                  height: '12px',
                  borderRadius: '50%',
                  backgroundColor: '#0F172A',
                  border: '3px solid #FFFFFF',
                  boxShadow: '0 0 0 1px #0F172A',
                }}
              />
              <div style={{ backgroundColor: '#F8FAFC', borderRadius: '12px', border: '1px solid #E2E8F0', padding: '12px 16px' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', marginBottom: '6px', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: '12.5px', fontWeight: '800', color: '#0F172A' }}>
                    {item.outcome}
                  </span>
                  {item.date && (
                    <span style={{ fontSize: '11px', fontWeight: '700', color: '#64748B', backgroundColor: '#FFFFFF', padding: '2px 8px', borderRadius: '6px', border: '1px solid #E2E8F0' }}>
                      {item.date}
                    </span>
                  )}
                </div>
                <p style={{ margin: 0, fontSize: '13px', color: '#334155', lineHeight: '1.5', fontWeight: '500' }}>
                  {item.text}
                </p>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div style={{ textAlign: 'center', padding: '36px 20px', color: '#94A3B8' }}>
          <MessageSquare size={32} color="#CBD5E1" style={{ margin: '0 auto 10px' }} />
          <p style={{ fontSize: '13px', fontWeight: '600', margin: 0 }}>No discussion notes logged yet for this client.</p>
          <p style={{ fontSize: '12px', margin: '4px 0 0' }}>Log an activity in the "Quick Activity Logger" tab to add records to this timeline.</p>
        </div>
      )}
    </div>

    <div style={{ backgroundColor: '#FFFFFF', borderRadius: '16px', border: '1px solid #E2E8F0', padding: '24px' }}>
      <h3 style={{ fontSize: '14px', fontWeight: '800', color: '#0F172A', letterSpacing: '-0.005em', margin: '0 0 14px 0', display: 'flex', alignItems: 'center', gap: '8px' }}>
        <ShieldCheck size={17} color="#0F766E" />
        <span>Field Change History (Audit Log)</span>
        {auditEntries.length > 0 && (
          <span style={{ marginLeft: 'auto', fontSize: '11px', fontWeight: '700', color: '#475569', backgroundColor: '#F1F5F9', padding: '2px 8px', borderRadius: '999px' }}>
            {auditEntries.length} change{auditEntries.length === 1 ? '' : 's'}
          </span>
        )}
      </h3>
      {auditEntries.length > 0 ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {auditEntries.map((entry, idx) => (
            <div
              key={`${entry.at || idx}-${entry.field}-${idx}`}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '12px',
                flexWrap: 'wrap',
                padding: '10px 14px',
                borderRadius: '10px',
                backgroundColor: '#F8FAFC',
                border: '1px solid #E2E8F0',
                fontSize: '12.5px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', minWidth: 0 }}>
                <span style={{ fontWeight: '800', color: '#0F172A', textTransform: 'capitalize' }}>
                  {String(entry.field || 'field').replace(/([A-Z])/g, ' $1')}
                </span>
                <span style={{ color: '#64748B' }}>{entry.from ? String(entry.from) : '(empty)'}</span>
                <span style={{ color: '#94A3B8', fontWeight: '700' }}>→</span>
                <span style={{ fontWeight: '700', color: '#0F766E' }}>{entry.to ? String(entry.to) : '(empty)'}</span>
              </div>
              <div style={{ fontSize: '11px', color: '#64748B', fontWeight: '600', whiteSpace: 'nowrap' }}>
                {entry.by || 'System'}
                {entry.at ? ` · ${new Date(entry.at).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}` : ''}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <p style={{ margin: 0, fontSize: '12.5px', color: '#94A3B8' }}>
          No status, value, reassignment, or follow-up date changes recorded yet.
        </p>
      )}
    </div>
  </div>
);
