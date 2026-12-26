import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { isLostStatus, isConfirmedStatus, normalizeStatus } from '../status.js';
import { parseCsvLine, parseCustomerCsvText } from '../csvParser.js';
import { summarizeJsonBackup } from '../backupSummary.js';

describe('status helper', () => {
  it('normalizes lost and confirmed status variants canonically', () => {
    assert.equal(isLostStatus('Lost'), true);
    assert.equal(isLostStatus('Lost Sale'), true);
    assert.equal(isLostStatus('Sale Lost'), true);
    assert.equal(isLostStatus('Quotation'), false);

    assert.equal(isConfirmedStatus('Order Confirmed'), true);
    assert.equal(isConfirmedStatus('Confirmed'), true);
    assert.equal(isConfirmedStatus('Won'), true);

    assert.equal(normalizeStatus('Lost Sale'), 'Lost');
    assert.equal(normalizeStatus('Confirmed'), 'Order Confirmed');
    assert.equal(normalizeStatus('Negotiation'), 'Negotiation');
  });
});

describe('csvParser', () => {
  it('parses quoted commas, escaped quotes, and UTF-8 BOM', () => {
    assert.deepEqual(parseCsvLine('"Ramesh, K","""Villa"" Project",50000'), ['Ramesh, K', '"Villa" Project', '50000']);
    const csv = '\uFEFFCustomer Name,Phone,Location,Quotation Value\n"Arun, B",9876543210,"Madurai, TN","₹1,25,000"';
    const res = parseCustomerCsvText(csv);
    assert.equal(res.error, '');
    assert.equal(res.rows.length, 1);
    assert.equal(res.rows[0].customerName, 'Arun, B');
    assert.equal(res.rows[0].phone, '9876543210');
    assert.equal(res.rows[0].quotationValue, 125000);
  });

  it('rejects empty CSV files cleanly', () => {
    const res = parseCustomerCsvText('Customer Name,Phone\n');
    assert.ok(res.error);
    assert.equal(res.rows.length, 0);
  });
});

describe('backupSummary', () => {
  it('recognizes v2 backups, legacy arrays, and non-customer-only backups', () => {
    const v2 = summarizeJsonBackup({
      schemaVersion: 2,
      checksum: 'abc',
      data: { customers: [{ customerId: 'CUS-1' }], quotations: [{ number: 'QT-1' }], yearlyTargets: [{ year: '2026' }] },
    });
    assert.equal(v2.valid, true);
    assert.equal(v2.summary.format, 'Full v2 Backup');
    assert.equal(v2.summary.hasChecksum, true);
    assert.equal(v2.summary.quotations, 1);

    const legacyArr = summarizeJsonBackup([{ name: 'Old Client', mobile: '9999999999' }]);
    assert.equal(legacyArr.valid, true);
    assert.equal(legacyArr.summary.format, 'Old Basic Customers List');
    assert.equal(legacyArr.customersList.length, 1);

    const quoteOnly = summarizeJsonBackup({ data: { customers: [], quotations: [{ number: 'QT-2' }] } });
    assert.equal(quoteOnly.valid, true);
    assert.equal(quoteOnly.summary.customers, 0);
    assert.equal(quoteOnly.summary.quotations, 1);

    const bad = summarizeJsonBackup({ foo: 'bar' });
    assert.equal(bad.valid, false);
  });
});
