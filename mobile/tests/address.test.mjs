import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isSafeApiBase, probe } from '../src/api/discovery.js';

test('pairing accepts local addresses and TLS but rejects public HTTP and credentials', async () => {
  for (const host of ['http://192.168.1.4:5000/api', 'http://10.0.2.2:5000/api', 'http://localhost:5000/api',
    'http://showroom.local:5000/api', 'https://crm.example.com/api']) assert.ok(isSafeApiBase(host), host);
  for (const host of ['http://192.168.1.4.example.com/api', 'http://203.0.113.1:5000/api',
    'http://user@localhost:5000/api', 'file:///api', 'http://example.org/api']) {
    assert.equal(isSafeApiBase(host), false, host);
    let contacted = false;
    await probe(host, { fetchImpl: () => { contacted = true; } });
    assert.equal(contacted, false);
  }
});
