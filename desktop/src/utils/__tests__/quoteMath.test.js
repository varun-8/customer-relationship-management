import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  qtyForArea,
  lineQty,
  computeTotals,
  inr,
  dmy,
  quotationMessage,
  DEFAULT_TEMPLATE,
} from '../../components/quotations/quoteMath.js';

describe('quoteMath', () => {
  it('calculates boxes required from area, wastage %, and coverage per unit', () => {
    assert.equal(qtyForArea(480, 10, 15.5), 35);
    assert.equal(qtyForArea(100, 0, 10), 10);
    assert.equal(lineQty({ area: 480, wastagePct: 10, coveragePerUnit: 15.5, qty: 1 }), 35);
    assert.equal(lineQty({ area: 0, qty: 7 }), 7);
  });

  it('computes line discounts, overall discount, proportional tax, and additional charges', () => {
    const res = computeTotals(
      [
        { name: 'Tile', qty: 10, rate: 1000, discountPct: 10, taxPct: 18 },
        { name: 'Adhesive', qty: 2, rate: 500, discountPct: 0, taxPct: 18 },
      ],
      'amount',
      1000,
      [{ label: 'Delivery', amount: 500 }]
    );
    assert.equal(res.subtotal, 11000);
    assert.equal(res.lineDiscountTotal, 1000);
    assert.equal(res.overallDiscount, 1000);
    assert.equal(res.discountTotal, 2000);
    assert.equal(res.chargesTotal, 500);
    assert.equal(res.taxTotal, 1620); // 18% of 9000 net after both discounts
    assert.equal(res.total, 11120);
  });

  it('formats INR and DMY dates accurately', () => {
    assert.equal(inr(125000), '₹1,25,000');
    assert.equal(dmy('2026-12-26'), '26/12/2026');
    assert.equal(dmy(''), '');
  });

  it('builds a clean WhatsApp quotation summary', () => {
    const msg = quotationMessage(
      {
        number: 'QT-00012',
        customerName: 'Ramesh',
        lines: [{ name: 'Floor Tile', size: '600x600', qty: 10, unit: 'box', rate: 800, amount: 8000 }],
        discountTotal: 500,
        taxTotal: 1350,
        total: 8850,
        validUntil: '2026-12-31',
      },
      { appName: 'Vasantham Tiles', phone: '9876543210' }
    );
    assert.match(msg, /QT-00012/);
    assert.match(msg, /Vasantham Tiles/);
    assert.match(msg, /31\/12\/2026/);
    assert.match(msg, /₹8,850/);
  });

  it('defaults to monochrome black & white template accent', () => {
    assert.equal(DEFAULT_TEMPLATE.accentColor, '#111111');
  });
});
