import React, { useEffect, useState } from 'react';
import { Handshake, ChevronRight } from 'lucide-react';
import { api } from '../../services/api';
import { rupees } from './referralUtils';
import './referrers.css';

/**
 * Small card for the Executive Dashboard: what is waiting for approval, what is owed, and the referrers who
 * bring the most business. It stays hidden for people without access and while there are no referrers.
 */
export const ReferralDashboardCard = ({ onOpen }) => {
  const [data, setData] = useState(null);

  useEffect(() => {
    let alive = true;
    api
      .getReferrerSummary()
      .then((res) => alive && setData(res.data))
      .catch(() => alive && setData(null)); // no access, or the feature is not used yet
    return () => {
      alive = false;
    };
  }, []);

  if (!data || data.referrers === 0) return null;

  return (
    <div className="rf-dash-card">
      <div className="rf-dash-head">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span className="rf-stat-icon" style={{ background: '#EFF6FF', color: '#2563EB', width: 34, height: 34 }}>
            <Handshake size={18} />
          </span>
          <div>
            <div className="rf-dash-title">Referrers &amp; commission</div>
            <div className="rf-sub" style={{ marginTop: 0 }}>Who sends you business, and what you owe them</div>
          </div>
        </div>
        {onOpen ? (
          <button type="button" className="rf-open-link" onClick={onOpen} aria-label="Open Referrers & Commission">
            Open Referrers <ChevronRight size={14} />
          </button>
        ) : null}
      </div>

      <div className="rf-dash-body">
        <div className="rf-dash-figures">
          <div className={`rf-mini ${data.pending.count > 0 ? 'is-owed' : ''}`}>
            <b>{rupees(data.pending.amount)}</b>
            <span>Waiting for approval{data.pending.count ? ` (${data.pending.count})` : ''}</span>
          </div>
          <div className="rf-mini">
            <b>{rupees(data.owed)}</b>
            <span>Owed to referrers</span>
          </div>
          {data.needsReview > 0 ? (
            <div className="rf-mini is-owed">
              <b>{data.needsReview}</b>
              <span>Changed after approval</span>
            </div>
          ) : null}
        </div>

        {data.top.length > 0 ? (
          <div className="rf-dash-top">
            <div className="rf-stat-label" style={{ marginBottom: 6 }}>Top referrers by order value</div>
            {data.top.map((r) => (
              <div className="rf-dash-row" key={r.code}>
                <div style={{ minWidth: 0 }}>
                  <div className="rf-name" style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{r.name}</div>
                  <div className="rf-sub">{r.type} · {r.orders} order{r.orders === 1 ? '' : 's'}</div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div className="rf-name">{rupees(r.orderValue)}</div>
                  <div className={`rf-sub ${r.owed > 0 ? 'rf-owed is-due' : ''}`}>{r.owed > 0 ? `${rupees(r.owed)} owed` : 'Nothing owed'}</div>
                </div>
              </div>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
};
