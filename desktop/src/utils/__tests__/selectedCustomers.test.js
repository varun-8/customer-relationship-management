import test from 'node:test';
import assert from 'node:assert/strict';
import { loadSelection, togglePage } from '../selectedCustomers.js';

test('cross-page export preserves selection and removes only the toggled page', async () => {
  const page = [{ _id: 'b' }, { _id: 'c' }];
  const ids = togglePage(new Set(['a']), page);
  const result = await loadSelection(ids, async (_id) => ({ success: true, data: { _id } }));
  assert.deepEqual(result.map(r => r._id), ['a', 'b', 'c']);
  assert.deepEqual([...togglePage(ids, page)], ['a']);
});

test('a removed or inaccessible customer stops export', async () => {
  await assert.rejects(loadSelection(['a', 'b'], async (_id) => ({ success: _id === 'a', data: { _id } })), /unavailable/);
});
