import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openPipeline } from '../src/utils/pipeline.js';

test('open pipeline excludes closed records and prefers quoted value', () => {
  assert.deepEqual(openPipeline([
    { data: { status: 'Order Confirmed', orderValue: 52000 } },
    { status: 'Sale Lost', data: { quotationValue: 68000 } },
    { status: 'archived', data: { status: 'Quotation', quotationValue: 10000 } },
    { data: new Map([['status', 'Quotation'], ['quotationValue', '100'], ['orderValue', 55]]) },
    { status: 'New Lead', tileBudget: 80 },
  ]), { count: 2, value: 180 });
});
