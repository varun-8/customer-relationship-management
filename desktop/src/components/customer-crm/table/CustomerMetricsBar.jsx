import React from 'react';
import { Calendar, Clock, FileText, UserCheck, Users } from 'lucide-react';

export const CustomerMetricsBar = ({
  totalCount,
  buildingOwnersCount,
  totalQuotationsValue,
  activeFollowupsCount,
  confirmedOrdersCount,
}) => (
  <div className="metrics-row-5 stat-row">
    <div className="metric-card-item">
      <div className="metric-icon-box" style={{ background: '#F8FAFC', color: '#0F172A', border: '1px solid #E2E8F0' }}>
        <Users size={18} />
      </div>
      <div>
        <div className="metric-value">{totalCount.toLocaleString('en-IN')}</div>
        <div className="metric-label">Total Customers</div>
      </div>
    </div>

    <div className="metric-card-item">
      <div className="metric-icon-box" style={{ background: '#F8FAFC', color: '#0F172A', border: '1px solid #E2E8F0' }}>
        <UserCheck size={18} />
      </div>
      <div>
        <div className="metric-value">{buildingOwnersCount}</div>
        <div className="metric-label">Building Owners</div>
      </div>
    </div>

    <div className="metric-card-item">
      <div className="metric-icon-box" style={{ background: '#F8FAFC', color: '#0F172A', border: '1px solid #E2E8F0' }}>
        <FileText size={18} />
      </div>
      <div>
        <div className="metric-value">₹{(totalQuotationsValue / 100000).toFixed(2)}L</div>
        <div className="metric-label">Quotes Value</div>
      </div>
    </div>

    <div className="metric-card-item">
      <div className="metric-icon-box" style={{ background: '#F8FAFC', color: '#0F172A', border: '1px solid #E2E8F0' }}>
        <Clock size={18} />
      </div>
      <div>
        <div className="metric-value">{activeFollowupsCount}</div>
        <div className="metric-label">Active Follow-ups</div>
      </div>
    </div>

    <div className="metric-card-item">
      <div className="metric-icon-box" style={{ background: '#ECFDF5', color: '#059669', border: '1px solid #A7F3D0' }}>
        <Calendar size={18} />
      </div>
      <div>
        <div className="metric-value" style={{ color: '#059669' }}>{confirmedOrdersCount}</div>
        <div className="metric-label">Confirmed Orders</div>
      </div>
    </div>
  </div>
);
