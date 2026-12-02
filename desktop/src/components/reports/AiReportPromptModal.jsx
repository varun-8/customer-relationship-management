import React from 'react';
import { createPortal } from 'react-dom';
import { Sparkles, Filter, Target, Printer, ArrowRight, X, Info } from 'lucide-react';
import '../lost-sales/aiReport.css';

/**
 * Pop-up shown once at the start of each month / year when an admin logs in,
 * inviting them to generate the AI Showroom Business Report.
 * Styled like the other dialogs (light header, card sections, clear footer actions).
 */
export const AiReportPromptModal = ({ promptInfo, onGenerate, onDismiss }) => {
  if (!promptInfo) return null;

  const isYearly = promptInfo.type === 'yearly';
  const periodLabel = isYearly ? `${promptInfo.year} annual` : `${promptInfo.monthName} ${promptInfo.year}`;

  const points = [
    { icon: Filter, tone: '#2563EB', title: 'Funnel & follow-ups', text: 'Walk-ins to quotes to orders, and where customers are slipping away.' },
    { icon: Target, tone: '#059669', title: 'Revenue vs target', text: 'Progress against your showroom target, with the previous period for comparison.' },
    { icon: Printer, tone: '#7C3AED', title: 'Print or use ChatGPT / Gemini', text: 'Save a PDF, or copy a ready-made prompt for the AI app of your choice.' },
  ];

  return createPortal(
    <div className="ar-prompt-backdrop" onClick={onDismiss} role="dialog" aria-modal="true" aria-label="AI business report">
      <div className="ar-prompt" onClick={(e) => e.stopPropagation()}>
        <div className="ar-modal-head">
          <div className="ar-modal-title">
            <span className="ar-modal-icon"><Sparkles size={20} /></span>
            <div>
              <div className="ar-modal-title-row">
                <h2>Your {periodLabel} business report</h2>
              </div>
              <p>{isYearly ? 'A new year has started. ' : 'A new month has started. '}Review how the showroom performed and what to fix next.</p>
            </div>
          </div>
          <button type="button" className="ar-modal-close" onClick={onDismiss} title="Close" aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <div className="ar-prompt-body">
          <p className="ar-prompt-lead">
            Generate the {isYearly ? 'annual audit' : 'monthly report'} to see revenue, conversion, lost sales and a short action plan built from your own showroom data.
          </p>

          <ul className="ar-prompt-points">
            {points.map(({ icon: Icon, tone, title, text }) => (
              <li key={title}>
                <span style={{ backgroundColor: `${tone}14`, color: tone }}><Icon size={17} /></span>
                <div>
                  <strong>{title}</strong>
                  <p>{text}</p>
                </div>
              </li>
            ))}
          </ul>

          <p className="ar-prompt-note"><Info size={13} /> This reminder appears once per {isYearly ? 'year' : 'month'} when an admin signs in.</p>
        </div>

        <div className="ar-prompt-foot">
          <button type="button" className="ar-btn" onClick={onDismiss}>Maybe later</button>
          <button type="button" className="ar-btn ar-btn-primary" onClick={onGenerate}>
            Open {isYearly ? 'annual' : 'monthly'} report <ArrowRight size={15} />
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};
