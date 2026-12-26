import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isNetworkFailure,
  formatRuntimeError,
  parseResponseMessage,
} from '../errorHelpers.js';

test('isNetworkFailure detects fetch, connection refused, and network TypeErrors', () => {
  assert.equal(isNetworkFailure(new TypeError('Failed to fetch')), true);
  assert.equal(isNetworkFailure(new TypeError('Load failed')), true);
  assert.equal(isNetworkFailure(new Error('ERR_CONNECTION_REFUSED')), true);
  assert.equal(isNetworkFailure(new Error('Validation failed')), false);
  assert.equal(isNetworkFailure(null), false);
});

test('formatRuntimeError safely formats strings, Errors, and null-prototype objects', () => {
  assert.equal(formatRuntimeError(new Error('Boom')), 'Boom');
  assert.equal(formatRuntimeError('Oops'), 'Oops');
  assert.equal(formatRuntimeError(Object.create(null)), 'An unexpected error occurred.');
  assert.equal(formatRuntimeError({}), 'An unexpected error occurred.');
  assert.equal(formatRuntimeError(null, 'Fallback'), 'Fallback');
});

test('parseResponseMessage turns HTML and empty responses into clean messages', () => {
  assert.match(parseResponseMessage(502, 'text/html', '<!DOCTYPE html><html>Bad Gateway</html>'), /HTTP 502/);
  assert.match(parseResponseMessage(500, 'application/json', ''), /Server error \(HTTP 500\)/);
  assert.equal(parseResponseMessage(400, 'text/plain', 'Invalid phone'), 'Invalid phone');
  assert.equal(parseResponseMessage(400, 'text/plain', 'x'.repeat(300)).length, 241);
});
