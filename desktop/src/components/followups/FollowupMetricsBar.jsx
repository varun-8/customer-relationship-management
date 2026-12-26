import React from 'react';
import { AlertTriangle, Calendar, Clock, Flame } from 'lucide-react';

export const FollowupMetricsBar = ({
  activeTab,
  setActiveTab,
  temperatureFilter,
  setTemperatureFilter,
  counts,
}) => (
  <div
    className="stat-row"
    style={{
      display: 'grid',
      gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
      gap: '14px',
    }}
  >
    <div
      role="button"
      tabIndex={0}
      onClick={() => setActiveTab('overdue')}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setActiveTab('overdue'); } }}
      style={{
        backgroundColor: '#FFFFFF',
        borderRadius: '18px',
        border: `1.5px solid ${activeTab === 'overdue' ? '#0F172A' : '#E2E8F0'}`,
        padding: '16px 20px',
        cursor: 'pointer',
        boxShadow: '0 2px 8px rgba(0, 0, 0, 0.02)',
        transition: 'all 0.2s ease',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <span style={{ fontSize: '11px', fontWeight: '800', color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
          OVERDUE FOLLOW-UPS
        </span>
        <div style={{ width: '36px', height: '36px', borderRadius: '10px', backgroundColor: counts.overdue > 0 ? '#FEF2F2' : '#F8FAFC', color: counts.overdue > 0 ? '#DC2626' : '#0F172A', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <AlertTriangle size={18} />
        </div>
      </div>
      <div style={{ fontSize: '22px', fontWeight: '900', color: counts.overdue > 0 ? '#DC2626' : '#0F172A', marginTop: '6px' }}>
        {counts.overdue} {counts.overdue === 1 ? 'Lead' : 'Leads'}
      </div>
      <div style={{ fontSize: '12px', color: '#64748B', marginTop: '4px' }}>
        Scheduled date has passed
      </div>
    </div>

    <div
      role="button"
      tabIndex={0}
      onClick={() => setActiveTab('today')}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setActiveTab('today'); } }}
      style={{
        backgroundColor: '#FFFFFF',
        borderRadius: '18px',
        border: `1.5px solid ${activeTab === 'today' ? '#0F172A' : '#E2E8F0'}`,
        padding: '16px 20px',
        cursor: 'pointer',
        boxShadow: '0 2px 8px rgba(0, 0, 0, 0.02)',
        transition: 'all 0.2s ease',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <span style={{ fontSize: '11px', fontWeight: '800', color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
          TODAY&apos;S CALL SCHEDULE
        </span>
        <div style={{ width: '36px', height: '36px', borderRadius: '10px', backgroundColor: '#F8FAFC', color: '#0F172A', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <Clock size={18} />
        </div>
      </div>
      <div style={{ fontSize: '22px', fontWeight: '900', color: '#0F172A', marginTop: '6px' }}>
        {counts.today} {counts.today === 1 ? 'Call' : 'Calls'}
      </div>
      <div style={{ fontSize: '12px', color: '#64748B', marginTop: '4px' }}>
        Active calls &amp; showroom visits
      </div>
    </div>

    <div
      role="button"
      tabIndex={0}
      onClick={() => setActiveTab('upcoming')}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setActiveTab('upcoming'); } }}
      style={{
        backgroundColor: '#FFFFFF',
        borderRadius: '18px',
        border: `1.5px solid ${activeTab === 'upcoming' ? '#0F172A' : '#E2E8F0'}`,
        padding: '16px 20px',
        cursor: 'pointer',
        boxShadow: '0 2px 8px rgba(0, 0, 0, 0.02)',
        transition: 'all 0.2s ease',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <span style={{ fontSize: '11px', fontWeight: '800', color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
          UPCOMING (NEXT 7 DAYS)
        </span>
        <div style={{ width: '36px', height: '36px', borderRadius: '10px', backgroundColor: '#F8FAFC', color: '#0F172A', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <Calendar size={18} />
        </div>
      </div>
      <div style={{ fontSize: '22px', fontWeight: '900', color: '#0F172A', marginTop: '6px' }}>
        {counts.upcoming} Scheduled
      </div>
      <div style={{ fontSize: '12px', color: '#64748B', marginTop: '4px' }}>
        Upcoming pipeline nurture
      </div>
    </div>

    <div
      role="button"
      tabIndex={0}
      onClick={() => setTemperatureFilter(temperatureFilter === 'Hot' ? 'all' : 'Hot')}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setTemperatureFilter(temperatureFilter === 'Hot' ? 'all' : 'Hot'); } }}
      style={{
        backgroundColor: '#FFFFFF',
        borderRadius: '18px',
        border: `1.5px solid ${temperatureFilter === 'Hot' ? '#0F172A' : '#E2E8F0'}`,
        padding: '16px 20px',
        cursor: 'pointer',
        boxShadow: '0 2px 8px rgba(0, 0, 0, 0.02)',
        transition: 'all 0.2s ease',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <span style={{ fontSize: '11px', fontWeight: '800', color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
          HOT PIPELINE VALUE
        </span>
        <div style={{ width: '36px', height: '36px', borderRadius: '10px', backgroundColor: '#F8FAFC', color: '#0F172A', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <Flame size={18} />
        </div>
      </div>
      <div style={{ fontSize: '20px', fontWeight: '900', color: '#0F172A', marginTop: '6px' }}>
        ₹{(counts.totalPipelineValue || 0).toLocaleString('en-IN')}
      </div>
      <div style={{ fontSize: '12px', color: '#64748B', marginTop: '4px' }}>
        {counts.hot} Hot conversion deals
      </div>
    </div>
  </div>
);
