const CatalogCategory = require('../models/CatalogCategory');
const CatalogItem = require('../models/CatalogItem');
const { ensureStarterCategories, getSettings } = require('../utils/quotation');

const clean = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const isId = (v) => typeof v === 'string' && /^[0-9a-fA-F]{24}$/.test(v);
const numOrNull = (v) => (v === '' || v === null || v === undefined ? null : Number(v));
const fail = (res, message, code = 400) => res.status(code).json({ success: false, message });

// Turns an unexpected exception into a safe answer: bad ids and duplicates get their own plain message,
// and anything else is logged here and reported without internal details.
const serverFail = (res, e) => {
  if (e && e.name === 'CastError') return res.status(404).json({ success: false, message: 'That record was not found.' });
  if (e && e.code === 11000) return res.status(409).json({ success: false, message: 'Something with the same name already exists. Use a different name.' });
  if (e && e.name === 'ValidationError') return res.status(400).json({ success: false, message: Object.values(e.errors || {}).map((x) => x.message).join(' ') || 'Some details are not valid.' });
  console.error('Quotation/catalog error:', e);
  return res.status(500).json({ success: false, message: 'The server could not complete that. Nothing was changed. Please try again.' });
};

const readCategory = (body, partial = false) => {
  const out = {};
  if (!partial || body.name !== undefined) {
    const name = clean(body.name, 60);
    if (!name) return { error: 'Enter a category name.' };
    out.name = name;
    out.nameKey = name.toLowerCase();
  }
  if (body.unit !== undefined) out.unit = clean(body.unit, 20) || 'nos';
  if (body.areaBased !== undefined) out.areaBased = Boolean(body.areaBased);
  if (body.defaultWastagePct !== undefined) {
    const w = Number(body.defaultWastagePct);
    if (!Number.isFinite(w) || w < 0 || w > 100) return { error: 'Wastage must be between 0 and 100.' };
    out.defaultWastagePct = w;
  }
  if (body.color !== undefined) {
    if (!/^#([0-9A-Fa-f]{3}|[0-9A-Fa-f]{6})$/.test(String(body.color))) return { error: 'Choose the colour as a hex code such as #2563EB.' };
    out.color = body.color;
  }
  if (body.sortOrder !== undefined && Number.isFinite(Number(body.sortOrder))) out.sortOrder = Number(body.sortOrder);
  if (body.active !== undefined) out.active = Boolean(body.active);
  return { value: out };
};

const readItem = (body, partial = false) => {
  const out = {};
  if (!partial || body.name !== undefined) {
    const name = clean(body.name, 120);
    if (!name) return { error: 'Enter the item name.' };
    out.name = name;
  }
  if (!partial || body.price !== undefined) {
    if (body.price === '' || body.price === null || body.price === undefined) {
      out.price = 0;
    } else {
      const price = Number(body.price);
      if (!Number.isFinite(price) || price < 0 || price > 1e9) return { error: 'Enter a valid price of 0 or more.' };
      out.price = price;
    }
  }
  if (body.sku !== undefined) out.sku = clean(body.sku, 40);
  if (body.size !== undefined) out.size = clean(body.size, 40);
  if (body.unit !== undefined) out.unit = clean(body.unit, 20);
  if (body.taxPct !== undefined) {
    const t = numOrNull(body.taxPct);
    if (t !== null && (!Number.isFinite(t) || t < 0 || t > 100)) return { error: 'Tax must be between 0 and 100.' };
    out.taxPct = t;
  }
  if (body.coveragePerUnit !== undefined) {
    const c = Number(body.coveragePerUnit || 0);
    if (!Number.isFinite(c) || c < 0) return { error: 'Coverage must be zero or more.' };
    out.coveragePerUnit = c;
  }
  if (body.active !== undefined) out.active = Boolean(body.active);
  return { value: out };
};

// ---------- categories ----------
exports.listCategories = async (req, res) => {
  try {
    await ensureStarterCategories();
    const query = req.query.includeInactive === 'true' ? {} : { active: true };
    const categories = await CatalogCategory.find(query).sort({ sortOrder: 1, name: 1 }).lean();
    const counts = await CatalogItem.aggregate([{ $group: { _id: '$category', n: { $sum: 1 } } }]);
    const byId = new Map(counts.map((c) => [String(c._id), c.n]));
    res.json({ success: true, data: categories.map((c) => ({ ...c, itemCount: byId.get(String(c._id)) || 0 })) });
  } catch (e) {
    serverFail(res, e);
  }
};

exports.createCategory = async (req, res) => {
  try {
    const { value, error } = readCategory(req.body || {});
    if (error) return fail(res, error);
    if (await CatalogCategory.findOne({ nameKey: value.nameKey })) return fail(res, `A category named "${value.name}" already exists.`, 409);
    const last = await CatalogCategory.findOne().sort({ sortOrder: -1 }).lean();
    const created = await CatalogCategory.create({ sortOrder: (last?.sortOrder ?? -1) + 1, ...value });
    res.status(201).json({ success: true, data: created });
  } catch (e) {
    serverFail(res, e);
  }
};

exports.updateCategory = async (req, res) => {
  try {
    const { value, error } = readCategory(req.body || {}, true);
    if (error) return fail(res, error);
    if (value.nameKey) {
      const dup = await CatalogCategory.findOne({ nameKey: value.nameKey, _id: { $ne: req.params.id } });
      if (dup) return fail(res, `A category named "${value.name}" already exists.`, 409);
    }
    const updated = await CatalogCategory.findByIdAndUpdate(req.params.id, { $set: value }, { new: true, runValidators: true });
    if (!updated) return fail(res, 'Category not found', 404);
    res.json({ success: true, data: updated });
  } catch (e) {
    serverFail(res, e);
  }
};

exports.reorderCategories = async (req, res) => {
  try {
    const ids = Array.isArray(req.body?.ids) ? req.body.ids.filter(isId) : [];
    await Promise.all(ids.map((id, i) => CatalogCategory.updateOne({ _id: id }, { $set: { sortOrder: i } })));
    res.json({ success: true });
  } catch (e) {
    serverFail(res, e);
  }
};

exports.deleteCategory = async (req, res) => {
  try {
    const n = await CatalogItem.countDocuments({ category: req.params.id });
    if (n > 0) return fail(res, `This category still has ${n} item${n === 1 ? '' : 's'}. Delete or move them first, or switch the category off instead.`, 409);
    const gone = await CatalogCategory.findByIdAndDelete(req.params.id);
    if (!gone) return fail(res, 'Category not found', 404);
    res.json({ success: true });
  } catch (e) {
    serverFail(res, e);
  }
};

// ---------- items ----------
exports.listItems = async (req, res) => {
  try {
    const { category, search } = req.query;
    const query = {};
    if (req.query.includeInactive !== 'true') query.active = true;
    if (category) {
      if (!isId(String(category))) return fail(res, 'Pick a valid category.');
      query.category = category;
    }
    if (search && typeof search === 'string' && search.trim()) {
      const rx = new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&').slice(0, 60), 'i');
      query.$or = [{ name: rx }, { sku: rx }, { size: rx }];
    }
    const items = await CatalogItem.find(query).sort({ name: 1 }).limit(2000).lean();
    res.json({ success: true, data: items });
  } catch (e) {
    serverFail(res, e);
  }
};

exports.createItem = async (req, res) => {
  try {
    const body = req.body || {};
    if (!isId(String(body.category))) return fail(res, 'Pick a category for the item.');
    if (!(await CatalogCategory.exists({ _id: body.category }))) return fail(res, 'That category no longer exists.', 404);
    const { value, error } = readItem(body);
    if (error) return fail(res, error);
    const created = await CatalogItem.create({ category: body.category, ...value });
    res.status(201).json({ success: true, data: created });
  } catch (e) {
    serverFail(res, e);
  }
};

exports.updateItem = async (req, res) => {
  try {
    const body = req.body || {};
    const { value, error } = readItem(body, true);
    if (error) return fail(res, error);
    if (body.category !== undefined) {
      if (!isId(String(body.category)) || !(await CatalogCategory.exists({ _id: body.category }))) return fail(res, 'Pick a valid category.');
      value.category = body.category;
    }
    const updated = await CatalogItem.findByIdAndUpdate(req.params.id, { $set: value }, { new: true, runValidators: true });
    if (!updated) return fail(res, 'Item not found', 404);
    res.json({ success: true, data: updated });
  } catch (e) {
    serverFail(res, e);
  }
};

exports.deleteItem = async (req, res) => {
  try {
    const gone = await CatalogItem.findByIdAndDelete(req.params.id);
    if (!gone) return fail(res, 'Item not found', 404);
    res.json({ success: true });
  } catch (e) {
    serverFail(res, e);
  }
};

/** Import rows from a spreadsheet: [{ category, name, size, unit, price, sku, taxPct, coveragePerUnit }]. Missing categories are created. */
exports.bulkImport = async (req, res) => {
  try {
    const rows = Array.isArray(req.body?.rows) ? req.body.rows : null;
    if (!rows || rows.length === 0) return fail(res, 'There are no rows to import.');
    if (rows.length > 2000) return fail(res, 'Import up to 2000 rows at a time.');
    await ensureStarterCategories();
    const cats = new Map((await CatalogCategory.find().lean()).map((c) => [c.nameKey, c]));
    let created = 0;
    let updated = 0;
    const skipped = [];
    for (let i = 0; i < rows.length; i += 1) {
      const r = rows[i] || {};
      const catName = clean(r.category, 60);
      if (!catName) { skipped.push({ row: i + 1, reason: 'No category' }); continue; }
      const { value, error } = readItem(r);
      if (error) { skipped.push({ row: i + 1, reason: error }); continue; }
      let cat = cats.get(catName.toLowerCase());
      if (!cat) {
        cat = (await CatalogCategory.create({ name: catName, nameKey: catName.toLowerCase(), sortOrder: cats.size })).toObject();
        cats.set(cat.nameKey, cat);
      }
      const existing = await CatalogItem.findOne({ category: cat._id, name: value.name, size: value.size || '' });
      if (existing) { await CatalogItem.updateOne({ _id: existing._id }, { $set: value }); updated += 1; }
      else { await CatalogItem.create({ category: cat._id, ...value }); created += 1; }
    }
    res.json({ success: true, data: { created, updated, skipped } });
  } catch (e) {
    serverFail(res, e);
  }
};

/** Everything the phone or a quotation form needs in one call. */
exports.getCatalog = async (req, res) => {
  try {
    await ensureStarterCategories();
    const [categories, items, settings] = await Promise.all([
      CatalogCategory.find({ active: true }).sort({ sortOrder: 1, name: 1 }).lean(),
      CatalogItem.find({ active: true }).sort({ name: 1 }).limit(5000).lean(),
      getSettings(),
    ]);
    res.json({ success: true, data: { categories, items, settings } });
  } catch (e) {
    serverFail(res, e);
  }
};
