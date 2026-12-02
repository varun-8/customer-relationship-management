/**
 * Commission rules and the calculator. No database work except reading/saving the settings.
 *
 * A rule is { mode, rate, slabs, cap }:
 *   percent: rate is a percentage of the order value (2 means 2%)
 *   flat:    rate is a fixed rupee amount per order
 *   slab:    the band with the highest `from` that is not above the order value decides the rate:
 *            slabs: [{ from: 0, mode: 'percent', rate: 1 }, { from: 100000, mode: 'percent', rate: 2 }]
 *   cap:     the most one order can earn (optional)
 */
const SystemSetting = require('../models/SystemSetting');

const SETTINGS_KEY = 'commissionSettings';
const REFERRER_TYPES = ['Architect', 'Engineer', 'Mason', 'Contractor', 'Builder', 'Interior Designer', 'Other'];

const DEFAULT_SETTINGS = {
  enabled: true,
  startDate: '', // leads entered before this date never earn commission ('' = no limit)
  minOrderValue: 0, // orders below this earn nothing
  fallback: { mode: 'percent', rate: 0, slabs: [], cap: null },
  defaults: {}, // referrer type -> rule
  types: REFERRER_TYPES,
};

const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
const isMoney = (n) => typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= 1e10;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Cleans a rule from the outside. Throws an Error with a plain message when something is not usable. */
const normalizeRule = (input, { label = 'Rule' } = {}) => {
  const raw = input && typeof input === 'object' ? input : {};
  const mode = String(raw.mode || 'percent');
  if (!['percent', 'flat', 'slab'].includes(mode)) throw new Error(`${label}: choose percent, flat or slab.`);

  const cap = raw.cap === null || raw.cap === undefined || raw.cap === '' ? null : Number(raw.cap);
  if (cap !== null && !isMoney(cap)) throw new Error(`${label}: the cap must be zero or more.`);

  if (mode === 'slab') {
    const slabs = (Array.isArray(raw.slabs) ? raw.slabs : []).map((s) => ({ from: Number(s.from), mode: String(s.mode || 'percent'), rate: Number(s.rate) }));
    if (slabs.length === 0) throw new Error(`${label}: add at least one value band.`);
    for (const s of slabs) {
      if (!isMoney(s.from) || !isMoney(s.rate) || !['percent', 'flat'].includes(s.mode)) throw new Error(`${label}: each band needs a start value, a type and a rate.`);
      if (s.mode === 'percent' && s.rate > 100) throw new Error(`${label}: a percentage cannot be more than 100.`);
    }
    slabs.sort((a, b) => a.from - b.from);
    if (new Set(slabs.map((s) => s.from)).size !== slabs.length) throw new Error(`${label}: two bands start at the same value.`);
    return { mode, rate: 0, slabs, cap };
  }

  const rate = Number(raw.rate);
  if (!isMoney(rate)) throw new Error(`${label}: the rate must be zero or more.`);
  if (mode === 'percent' && rate > 100) throw new Error(`${label}: a percentage cannot be more than 100.`);
  return { mode, rate, slabs: [], cap };
};

/** What an order of `orderValue` earns under `rule`. Always a plain number with at most two decimals. */
const computeAmount = (orderValue, rule, { minOrderValue = 0 } = {}) => {
  const value = Number(orderValue) || 0;
  if (value <= 0 || !rule) return 0;
  if (minOrderValue > 0 && value < minOrderValue) return 0;

  let mode = rule.mode;
  let rate = Number(rule.rate) || 0;
  if (mode === 'slab') {
    const band = [...(rule.slabs || [])].filter((s) => Number(s.from) <= value).sort((a, b) => b.from - a.from)[0];
    if (!band) return 0;
    mode = band.mode;
    rate = Number(band.rate) || 0;
  }

  let amount = mode === 'flat' ? rate : (value * rate) / 100;
  if (rule.cap !== null && rule.cap !== undefined && Number(rule.cap) > 0) amount = Math.min(amount, Number(rule.cap));
  return round2(amount);
};

const getSettings = async () => {
  const row = await SystemSetting.findOne({ key: SETTINGS_KEY }).lean();
  const saved = row?.value && typeof row.value === 'object' ? row.value : {};
  return {
    ...DEFAULT_SETTINGS,
    ...saved,
    fallback: saved.fallback || DEFAULT_SETTINGS.fallback,
    defaults: saved.defaults || {},
    types: Array.isArray(saved.types) && saved.types.length > 0 ? saved.types : REFERRER_TYPES,
  };
};

/** Validates and stores the settings sent from the desktop. Returns what was saved. */
const saveSettings = async (input = {}) => {
  const current = await getSettings();
  const next = { ...current };

  if (input.enabled !== undefined) next.enabled = Boolean(input.enabled);
  if (input.startDate !== undefined) {
    const d = String(input.startDate || '');
    if (d && !DATE_RE.test(d)) throw new Error('Start date must look like 2026-04-01.');
    next.startDate = d;
  }
  if (input.minOrderValue !== undefined) {
    const v = Number(input.minOrderValue) || 0;
    if (!isMoney(v)) throw new Error('Minimum order value must be zero or more.');
    next.minOrderValue = v;
  }
  if (input.types !== undefined) {
    const types = [...new Set((Array.isArray(input.types) ? input.types : []).map((t) => String(t).trim()).filter(Boolean))];
    if (types.length === 0 || types.length > 20 || types.some((t) => t.length > 40)) throw new Error('Give between 1 and 20 referrer types, each up to 40 letters.');
    next.types = types;
  }
  if (input.fallback !== undefined) next.fallback = normalizeRule(input.fallback, { label: 'Default rate' });
  if (input.defaults !== undefined) {
    const defaults = {};
    for (const [type, rule] of Object.entries(input.defaults || {})) {
      if (rule === null || rule === undefined) continue;
      defaults[type] = normalizeRule(rule, { label: type });
    }
    next.defaults = defaults;
  }

  await SystemSetting.findOneAndUpdate({ key: SETTINGS_KEY }, { $set: { value: next } }, { upsert: true, new: true });
  return next;
};

/** The rule that applies to this referrer, and where it came from. */
const resolveRule = (referrer, settings) => {
  const own = referrer?.rule;
  if (own && own.mode && own.mode !== 'default') {
    return { rule: normalizeRule({ mode: own.mode, rate: own.rate, slabs: own.slabs, cap: own.cap }, { label: 'Referrer rate' }), source: 'referrer' };
  }
  const byType = settings.defaults?.[referrer?.type];
  if (byType) return { rule: normalizeRule(byType), source: 'type' };
  return { rule: normalizeRule(settings.fallback), source: 'fallback' };
};

const phoneKeyOf = (phone) => String(phone || '').replace(/\D/g, '').slice(-10);

module.exports = {
  SETTINGS_KEY,
  REFERRER_TYPES,
  DEFAULT_SETTINGS,
  round2,
  normalizeRule,
  computeAmount,
  getSettings,
  saveSettings,
  resolveRule,
  phoneKeyOf,
};
