import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseRemarksLines,
  parseNotesHistory,
  parseRecordRemarks,
} from '../../components/followups/followupHelpers.js';
import {
  resolveActiveAiProviderName,
  buildExternalAiPromptNotice,
} from '../../components/lost-sales/aiReportHelpers.js';

test('parseRemarksLines extracts dated outcomes and plain remarks', () => {
  const parsed = parseRemarksLines('[2026-04-01] Call: Client wants matte finish\n[2026-04-02] Follow-up soon\nGeneral note');
  assert.deepEqual(parsed, [
    { date: '2026-04-01', outcome: 'Call', text: 'Client wants matte finish' },
    { date: '2026-04-02', outcome: null, text: 'Follow-up soon' },
    { date: null, outcome: null, text: 'General note' },
  ]);
});

test('parseNotesHistory deduplicates and returns newest entry first', () => {
  const history = parseNotesHistory({
    notes: '[2026-04-01] Visit: Shortlisted 2x4 tiles\n[2026-04-01] Visit: Shortlisted 2x4 tiles',
    lastReason: '[2026-04-02] Quote: Sent revised quote',
  });
  assert.equal(history.length, 2);
  assert.equal(history[0].date, '2026-04-02');
  assert.equal(history[1].date, '2026-04-01');
});

test('parseRecordRemarks handles missing records safely', () => {
  assert.deepEqual(parseRecordRemarks(null), []);
  assert.equal(parseRecordRemarks({ lastReason: 'Callback requested' }).length, 1);
});

test('resolveActiveAiProviderName and notice builder format provider strings', () => {
  assert.equal(resolveActiveAiProviderName({ hasOpenAiKey: true, openaiModel: 'gpt-4o-mini' }, null), 'OpenAI (gpt-4o-mini)');
  assert.equal(resolveActiveAiProviderName({ hasApiKey: true, model: 'gemini-2.0-flash' }, null), 'Gemini (gemini-2.0-flash)');
  assert.equal(resolveActiveAiProviderName({}, { activeProvider: 'openai' }), 'OpenAI ChatGPT');
  assert.equal(resolveActiveAiProviderName({}, {}), null);

  const notice = buildExternalAiPromptNotice('2026-04', 'monthly', 'ChatGPT');
  assert.equal(notice.period, '2026-04');
  assert.equal(notice.provider, 'ChatGPT');
  assert.match(notice.message, /ChatGPT/);
});
