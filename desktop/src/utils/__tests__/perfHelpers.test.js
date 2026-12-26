import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { buildCustomerListSignature } from '../customerSignature.js';

const require = createRequire(import.meta.url);
const { resolveResourceProfile } = require('../../../electron/resourceProfile.cjs');

test('buildCustomerListSignature changes on row, status, value, pagination, or summary updates', () => {
  const baseRows = [{ _id: '1', updatedAt: '2026-01-01', data: { status: 'New Lead', quotationValue: 1000 } }];
  const basePg = { total: 1, page: 1, limit: 10, pages: 1 };
  const baseSum = { total: 1, buildingOwnersCount: 1, totalQuotationsValue: 1000, activeFollowupsCount: 0, confirmedOrdersCount: 0 };

  const sig1 = buildCustomerListSignature(baseRows, basePg, baseSum);
  const sigSame = buildCustomerListSignature(baseRows, basePg, baseSum);
  assert.equal(sig1, sigSame);

  const sigStatus = buildCustomerListSignature(
    [{ _id: '1', updatedAt: '2026-01-01', data: { status: 'Order Confirmed', quotationValue: 1000 } }],
    basePg,
    baseSum
  );
  assert.notEqual(sig1, sigStatus);

  const sigSummary = buildCustomerListSignature(baseRows, basePg, { ...baseSum, confirmedOrdersCount: 1 });
  assert.notEqual(sig1, sigSummary);

  const sigEmpty = buildCustomerListSignature(null, null, null);
  assert.equal(sigEmpty, '0##');
});

test('resolveResourceProfile respects VASANTHAM_LOW_END override cleanly', () => {
  const prev = process.env.VASANTHAM_LOW_END;
  try {
    process.env.VASANTHAM_LOW_END = '1';
    const lite = resolveResourceProfile(null);
    assert.equal(lite.mode, 'lite');
    assert.equal(lite.isLite, true);
    assert.equal(lite.rendererHeapMb, 192);
    assert.equal(lite.mongoMaxConns, '30');

    process.env.VASANTHAM_LOW_END = '0';
    const std = resolveResourceProfile(null);
    assert.equal(std.mode, 'standard');
    assert.equal(std.isLite, false);
    assert.equal(std.rendererHeapMb, 384);
  } finally {
    if (prev === undefined) delete process.env.VASANTHAM_LOW_END;
    else process.env.VASANTHAM_LOW_END = prev;
  }
});
