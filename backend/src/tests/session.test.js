const test = require('node:test');
const assert = require('node:assert/strict');
const { issueTicket, redeemTicket } = require('../utils/streamTickets');

test('expired stream tickets are rejected even before the next ticket cleanup', (t) => {
  const start = Date.now();
  let ticket;
  issueTicket({ headers: { authorization: 'Bearer synthetic' } }, {
    set() { return this; },
    json(result) { ticket = result.ticket; },
  });
  t.mock.method(Date, 'now', () => start + 16000);
  let status;
  redeemTicket({ query: { ticket }, headers: {} }, {
    status(value) { status = value; return this; },
    end() {},
  }, () => assert.fail('expired stream opened'));
  assert.equal(status, 401);
});

test('connection failure never selects a different database or logs the URI', async (t) => {
  const mongoose = require('mongoose');
  const connectDB = require('../config/db');
  const uri = 'mongodb://db.invalid/synthetic_test';
  const previous = process.env.MONGODB_URI;
  process.env.MONGODB_URI = uri;
  t.after(() => {
    if (previous === undefined) delete process.env.MONGODB_URI;
    else process.env.MONGODB_URI = previous;
  });
  const calls = [];
  t.mock.method(mongoose, 'connect', async target => {
    calls.push(target);
    throw new Error(uri);
  });
  const warnings = [];
  t.mock.method(console, 'error', (...args) => warnings.push(args.join(' ')));
  t.mock.method(global, 'setInterval', () => 1);
  await connectDB();
  assert.deepEqual(calls, [uri]);
  assert.ok(!warnings.join(' ').includes(uri));
});
