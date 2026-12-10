import React from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  Calendar,
  Phone,
  AlertCircle,
  CheckCircle2,
  Edit2,
  RotateCcw,
  Layers,
  User,
  Building2,
  TrendingDown,
  IndianRupee,
} from 'lucide-react';
import { useEscapeKey } from '../../hooks/useEscapeKey';
import './lostSales.css';

const inr = (n) => `₹${Number(n || 0).toLocaleString('en-IN')}`;

export const LostSaleDetailModal = ({ record, onClose, onEdit, onReopen }) => {
  useEscapeKey(Boolean(record), onClose);
  if (!record) return null;

  const isWinBack = record.status === 'win_back';
  const initial = (record.customerName || 'C').charAt(0).toUpperCase();
  const hasGap = record.priceDifference > 0;

  const prods = (Array.isArray(record.requirements) && record.requirements.length > 0)
    ? record.requirements
    : (Array.isArray(record.products) && record.products.length > 0 ? record.products : []);

  const formatDateLabel = (dateStr) => {
    if (!dateStr) return '—';
    try {
      const parts = dateStr.split('-');
      if (parts.length === 3) {
        const d = new Date(parts[0], parts[1] - 1, parts[2]);
        return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
      }
    } catch (e) {}
    return dateStr;
  };

  const modalContent = (
    <div className="lsd-backdrop" onClick={onClose} role="presentation">
      <div className="lsd-modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <header className="lsd-head">
          <div className="lsd-head-main">
            <span className="lsd-avatar">{initial}</span>
            <div className="lsd-head-text">
              <div className="lsd-title-row">
                <h3>{record.customerName}</h3>
                <span className={`ls-pill ${isWinBack ? 'ls-pill-win' : 'ls-pill-lost'}`}>
                  <i />{isWinBack ? 'Win-Back Opportunity' : 'Lost Deal'}
                </span>
              </div>
              <div className="lsd-sub">
                <span className="lsd-chip">{record.customerType || record.customerRef?.customerType || 'Direct Client'}</span>
                {record.customerId && <span className="lsd-id">#{record.customerId}</span>}
                <span className="lsd-date"><Calendar size={12} /> Logged {formatDateLabel(record.dateString)}</span>
              </div>
            </div>
          </div>
          <button type="button" className="lsd-x" onClick={onClose} aria-label="Close"><X size={18} /></button>
        </header>

        <div className="lsd-body">
          <div className="lsd-stats">
            <div className="lsd-stat">
              <span><IndianRupee size={12} /> Quote value</span>
              <b>{inr(record.quoteValue)}</b>
            </div>
            <div className="lsd-stat">
              <span><Building2 size={12} /> Winning rival</span>
              <b className="lsd-text">{record.competitor || 'Local Dealer'}</b>
            </div>
            <div className="lsd-stat">
              <span><TrendingDown size={12} /> Rival price</span>
              <b className={record.competitorPrice > 0 ? '' : 'lsd-muted'}>
                {record.competitorPrice > 0 ? inr(record.competitorPrice) : 'Not disclosed'}
              </b>
            </div>
            <div className={`lsd-stat ${hasGap ? 'is-alert' : ''}`}>
              <span><AlertCircle size={12} /> Price undercut</span>
              <b>{hasGap ? `−${inr(record.priceDifference)}` : 'None'}</b>
              {hasGap && <em>{record.priceDiffPercentage}% below our quote</em>}
            </div>
          </div>

          <section className="lsd-reason">
            <div className="lsd-label"><AlertCircle size={14} /> Primary reason for loss</div>
            <div className="lsd-reason-text">{record.lostReason}</div>
            {record.notes && (
              <div className="lsd-notes">
                <div className="lsd-label lsd-label-soft">Executive remarks &amp; intel</div>
                <p>{record.notes}</p>
              </div>
            )}
          </section>

          <section className="lsd-card">
            <dl className="lsd-grid">
              <div>
                <dt>Assigned sales executive</dt>
                <dd>
                  <span className="lsd-mini-avatar">{(record.salesperson || 'S').charAt(0).toUpperCase()}</span>
                  {record.salesperson || '—'}
                </dd>
              </div>
              <div>
                <dt>Contact phone</dt>
                <dd><Phone size={14} className="lsd-ico" /> {record.phone || 'Not provided'}</dd>
              </div>
            </dl>
          </section>

          <section className="lsd-card">
            <div className="lsd-label lsd-label-soft"><Layers size={13} /> Quoted product categories</div>
            {prods.length > 0 ? (
              <div className="lsd-tags">
                {prods.map((p, idx) => <span key={idx}>{p}</span>)}
              </div>
            ) : (
              <span className="lsd-muted-sm">No specific products tagged.</span>
            )}
          </section>

          {isWinBack && (
            <section className="lsd-win">
              <div><CheckCircle2 size={15} /> Reopened as Win-Back opportunity{record.winBackDate ? ` · ${formatDateLabel(String(record.winBackDate).slice(0, 10))}` : ''}</div>
              {record.winBackOffer?.counterValue !== undefined && (
                <p className="lsd-win-offer">
                  Counter offer <b>{inr(record.winBackOffer.counterValue)}</b>
                  {record.winBackOffer.discountAmount > 0
                    ? ` (${inr(record.winBackOffer.discountAmount)} / ${record.winBackOffer.discountPct}% off the ${inr(record.quoteValue)} quote)`
                    : ' (price held, value added)'}
                </p>
              )}
              {record.winBackFollowUp && <p>Follow-up scheduled for {formatDateLabel(record.winBackFollowUp)}</p>}
              {record.winBackNotes && <p>{record.winBackNotes}</p>}
            </section>
          )}
        </div>

        <footer className="lsd-foot">
          <div>
            {!isWinBack && onReopen && (
              <button type="button" className="lsd-btn lsd-btn-win" onClick={() => { onClose(); onReopen(record); }}>
                <RotateCcw size={14} /> Reopen as Win-Back
              </button>
            )}
          </div>
          <div className="lsd-foot-right">
            <button type="button" className="lsd-btn" onClick={() => { onClose(); onEdit(record); }}>
              <Edit2 size={14} /> Edit Record
            </button>
            <button type="button" className="lsd-btn lsd-btn-dark" onClick={onClose}>Close</button>
          </div>
        </footer>
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
};
