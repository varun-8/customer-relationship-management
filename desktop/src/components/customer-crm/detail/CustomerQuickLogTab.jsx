import React from 'react';
import { CheckCircle2, Send, Target } from 'lucide-react';

export const CustomerQuickLogTab = ({
  followUpStatus,
  setFollowUpStatus,
  followUpNextDate,
  setFollowUpNextDate,
  followUpOrderValue,
  setFollowUpOrderValue,
  followUpReason,
  setFollowUpReason,
  submittingFollowUp,
  savedSuccess,
  onSubmit,
}) => (
  <div style={{ maxWidth: '680px', margin: '0 auto', backgroundColor: '#FFFFFF', borderRadius: '18px', border: '1px solid #E2E8F0', padding: '24px', boxShadow: '0 2px 8px rgba(0, 0, 0, 0.03)' }}>
    <div style={{ fontSize: '13px', fontWeight: '800', color: '#0F172A', letterSpacing: '-0.005em', marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
      <Target size={16} color="#0F172A" />
      <span>Record New Follow-up &amp; Discussion Activity</span>
    </div>

    {savedSuccess && (
      <div style={{ padding: '12px 16px', borderRadius: '10px', backgroundColor: '#DCFCE7', border: '1px solid #86EFAC', color: '#15803D', fontSize: '13px', fontWeight: '800', marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
        <CheckCircle2 size={18} color="#15803D" />
        <span>Activity logged successfully! Customer record updated.</span>
      </div>
    )}

    <form onSubmit={onSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <div>
        <label style={{ fontSize: '12.5px', fontWeight: '700', color: '#334155', display: 'block', marginBottom: '6px' }}>
          PIPELINE STATUS
        </label>
        <select
          value={followUpStatus}
          onChange={(e) => setFollowUpStatus(e.target.value)}
          style={{
            width: '100%',
            padding: '10px 12px',
            borderRadius: '10px',
            border: '1.5px solid #CBD5E1',
            backgroundColor: '#FFFFFF',
            fontSize: '13px',
            color: '#0F172A',
            fontWeight: '700',
            outline: 'none',
          }}
        >
          <option value="New Lead">New Lead</option>
          <option value="Quotation">Quotation</option>
          <option value="Follow-up">Follow-up</option>
          <option value="Negotiation">Negotiation</option>
          <option value="Order Confirmed">Order Confirmed</option>
          <option value="Lost">Lost</option>
          <option value="Future Requirement">Future Requirement</option>
        </select>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px' }}>
        <div>
          <label style={{ fontSize: '12.5px', fontWeight: '700', color: '#334155', display: 'block', marginBottom: '6px' }}>
            NEXT FOLLOW-UP DATE
          </label>
          <input
            type="date"
            value={followUpNextDate}
            onChange={(e) => setFollowUpNextDate(e.target.value)}
            style={{
              width: '100%',
              padding: '9px 12px',
              borderRadius: '10px',
              border: '1.5px solid #CBD5E1',
              backgroundColor: '#FFFFFF',
              fontSize: '13px',
              color: '#0F172A',
              fontWeight: '600',
              outline: 'none',
            }}
          />
        </div>

        <div>
          <label style={{ fontSize: '12.5px', fontWeight: '700', color: '#334155', display: 'block', marginBottom: '6px' }}>
            ORDER VALUE (IF CONFIRMED)
          </label>
          <input
            type="number"
            placeholder="₹ Amount"
            value={followUpOrderValue}
            onChange={(e) => setFollowUpOrderValue(e.target.value)}
            style={{
              width: '100%',
              padding: '9px 12px',
              borderRadius: '10px',
              border: '1.5px solid #CBD5E1',
              backgroundColor: '#FFFFFF',
              fontSize: '13px',
              color: '#0F172A',
              fontWeight: '600',
              outline: 'none',
            }}
          />
        </div>
      </div>

      <div>
        <label style={{ fontSize: '12.5px', fontWeight: '700', color: '#334155', display: 'block', marginBottom: '6px' }}>
          DISCUSSION REMARKS &amp; OBJECTIVE
        </label>
        <textarea
          placeholder="Type key points discussed with customer, objections, sample requests or commitments..."
          value={followUpReason}
          onChange={(e) => setFollowUpReason(e.target.value)}
          rows={4}
          style={{
            width: '100%',
            padding: '10px 12px',
            borderRadius: '10px',
            border: '1.5px solid #CBD5E1',
            backgroundColor: '#FFFFFF',
            fontSize: '13px',
            color: '#0F172A',
            fontWeight: '500',
            outline: 'none',
            resize: 'vertical',
            lineHeight: '1.5',
          }}
        />
      </div>

      <button
        type="submit"
        disabled={submittingFollowUp}
        style={{
          padding: '11px 20px',
          borderRadius: '10px',
          backgroundColor: '#0F172A',
          color: '#FFFFFF',
          border: 'none',
          fontSize: '13px',
          fontWeight: '800',
          cursor: submittingFollowUp ? 'not-allowed' : 'pointer',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '8px',
          boxShadow: '0 2px 6px rgba(15, 23, 42, 0.2)',
        }}
      >
        <Send size={15} />
        <span>{submittingFollowUp ? 'Saving Activity...' : 'Save & Log Activity'}</span>
      </button>
    </form>
  </div>
);
