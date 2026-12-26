import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  resolveWhatsAppTemplateKey,
  renderWhatsAppMessageText,
  getWhatsAppUrl,
} from '../whatsappHelper.js';

describe('whatsappHelper', () => {
  it('maps statuses and follow-up buckets to the right template key', () => {
    assert.equal(resolveWhatsAppTemplateKey({ status: 'Order Confirmed' }), 'order_confirmed');
    assert.equal(resolveWhatsAppTemplateKey({ status: 'Confirmed' }), 'order_confirmed');
    assert.equal(resolveWhatsAppTemplateKey({ status: 'Lost Sale' }), 'lost');
    assert.equal(resolveWhatsAppTemplateKey({ status: 'Lost' }), 'lost');
    assert.equal(resolveWhatsAppTemplateKey({ status: 'Negotiation' }), 'negotiation');
    assert.equal(resolveWhatsAppTemplateKey({ status: 'Quotation Shared' }), 'quotation');
    assert.equal(resolveWhatsAppTemplateKey({ status: 'Future Requirement' }), 'future_requirement');
    assert.equal(resolveWhatsAppTemplateKey({ status: 'Follow-up', bucket: 'overdue' }), 'overdue_followup');
    assert.equal(resolveWhatsAppTemplateKey({ status: 'Follow-up', bucket: 'today' }), 'today_followup');
    assert.equal(resolveWhatsAppTemplateKey({ status: 'New Lead' }), 'new_lead');
  });

  it('renders dynamic placeholders cleanly and handles missing quote value', () => {
    const text = renderWhatsAppMessageText(
      { customerName: 'Karthik', requirement: ['Tiles', 'CP Fittings'], quotationValue: 150000, status: 'Quotation' },
      'Vasantham Tiles',
      '9840123456'
    );
    assert.match(text, /Karthik/);
    assert.match(text, /Tiles, CP Fittings/);
    assert.match(text, /₹1,50,000/);
    assert.match(text, /Vasantham Tiles/);

    const noQuote = renderWhatsAppMessageText(
      { customerName: 'Siva', status: 'Follow-up', nextFollowUp: '2026-12-30' },
      'Vasantham Tiles',
      '9840123456',
      'today_followup'
    );
    assert.doesNotMatch(noQuote, /\{quoteValue\}/);
    assert.match(noQuote, /30\/12\/2026/);
  });

  it('normalizes 10-digit Indian phone numbers in wa.me links', () => {
    const url = getWhatsAppUrl('9876543210', { customerName: 'A', status: 'New Lead' }, 'Showroom', '9840123456');
    assert.match(url, /^https:\/\/wa\.me\/919876543210\?text=/);
    assert.equal(getWhatsAppUrl('', {}), '#');
  });
});
