import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Plus, Pencil, Trash2, ChevronUp, ChevronDown, Search, Upload, Download, X, Eye, EyeOff, Save, PackageOpen } from 'lucide-react';
import { api } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { useAuth } from '../../context/AuthContext';
import { useEscapeKey } from '../../hooks/useEscapeKey';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { QuotationsPanel } from './QuotationsPanel';
import { QuoteError } from './QuoteError';
import { notifyError } from './quoteErrors';
import { inr } from './quoteMath';
import './quotations.css';

const COLORS = ['#2563EB', '#0F766E', '#7C3AED', '#D97706', '#DC2626', '#DB2777', '#0891B2', '#65A30D', '#475569', '#EA580C'];
const UNITS = ['nos', 'box', 'sq.ft', 'sq.m', 'kg', 'bag', 'litre', 'set', 'm', 'ft', 'pair', 'roll', 'sheet', 'pack'];

const Modal = ({ title, onClose, children, footer }) => {
  useEscapeKey(true, onClose);
  return createPortal(
    <div className="cs-modal-backdrop" onClick={onClose} role="presentation">
      <div className="cs-modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <header><h3>{title}</h3><button type="button" className="qb-x" onClick={onClose} aria-label="Close"><X size={18} /></button></header>
        <div className="cs-body">{children}</div>
        {footer && <footer>{footer}</footer>}
      </div>
    </div>,
    document.body
  );
};

// ---------------- categories ----------------
const CategoryForm = ({ initial, onClose, onSaved }) => {
  const toast = useToast();
  const [f, setF] = useState({ name: '', unit: 'nos', areaBased: false, defaultWastagePct: 0, color: COLORS[0], active: true, ...(initial || {}) });
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);
  const set = (k, v) => setF((p) => ({ ...p, [k]: v }));
  const save = async () => {
    setBusy(true); setErr(null);
    try {
      const body = { name: f.name, unit: f.unit, areaBased: f.areaBased, defaultWastagePct: Number(f.defaultWastagePct) || 0, color: f.color, active: f.active };
      if (initial?._id) await api.updateCatalogCategory(initial._id, body); else await api.createCatalogCategory(body);
      toast.success(`${f.name} saved.`, 'Catalog');
      onSaved();
    } catch (e) { setErr(e); } finally { setBusy(false); }
  };
  return (
    <Modal title={initial?._id ? 'Edit category' : 'New category'} onClose={onClose} footer={<>
      <button type="button" className="cs-secondary" onClick={onClose}>Cancel</button>
      <button type="button" className="cs-primary" onClick={save} disabled={busy || !f.name.trim()}><Save size={15} /> {busy ? 'Saving…' : 'Save category'}</button>
    </>}>
      <div className="cs-form">
        <label className="cs-field wide">Category name<input value={f.name} onChange={(e) => set('name', e.target.value)} placeholder="e.g. Tiles, Paint, Furniture, Electrical" autoFocus /></label>
        <label className="cs-field">Selling unit<input list="cs-units" value={f.unit} onChange={(e) => set('unit', e.target.value)} /><small>How this group is counted on a quotation.</small></label>
        <datalist id="cs-units">{UNITS.map((u) => <option key={u} value={u} />)}</datalist>
        <label className="cs-field">Default wastage %<input type="number" min="0" max="100" value={f.defaultWastagePct} onChange={(e) => set('defaultWastagePct', e.target.value)} disabled={!f.areaBased} /><small>Extra material added when working from an area.</small></label>
        <label className="cs-check wide cs-field"><input type="checkbox" checked={f.areaBased} onChange={(e) => set('areaBased', e.target.checked)} /> Work out quantity from an area (floor, wall, paint coverage)</label>
        <div className="cs-field wide">Colour
          <div className="cs-colors">{COLORS.map((c) => <button type="button" key={c} className={`cs-swatch ${f.color === c ? 'is-on' : ''}`} style={{ background: c }} onClick={() => set('color', c)} aria-label={c} />)}</div>
        </div>
        <label className="cs-check wide cs-field"><input type="checkbox" checked={f.active} onChange={(e) => set('active', e.target.checked)} /> Show this category when making quotations</label>
      </div>
      {!f.name.trim() && <p className="cs-hint">Enter a category name.</p>}
      <QuoteError error={err} action="save the category" onDismiss={() => setErr(null)} />
    </Modal>
  );
};

const CategoriesTab = ({ categories, reload }) => {
  const toast = useToast();
  const [editing, setEditing] = useState(null);
  const [confirmCat, setConfirmCat] = useState(null);
  const [deletingCat, setDeletingCat] = useState(false);
  const move = async (i, dir) => {
    const ids = categories.map((c) => c._id);
    const j = i + dir;
    if (j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    try { await api.reorderCatalogCategories(ids); reload(); } catch (e) { notifyError(toast, e, 'update the catalog'); }
  };
  const toggle = async (c) => { try { await api.updateCatalogCategory(c._id, { active: !c.active }); reload(); } catch (e) { notifyError(toast, e, 'update the catalog'); } };
  const confirmDeleteCategory = async () => {
    if (!confirmCat) return;
    setDeletingCat(true);
    try {
      await api.deleteCatalogCategory(confirmCat._id);
      toast.success(`${confirmCat.name} deleted.`, 'Catalog');
      setConfirmCat(null);
      reload();
    } catch (e) { notifyError(toast, e, 'update the catalog'); } finally { setDeletingCat(false); }
  };
  return (
    <>
      <div className="cs-note">Create the product groups your business sells. They appear in the quotation builder here and on the mobile app, and you can rename, reorder or switch them off at any time. Existing quotations are never changed.</div>
      <div className="cs-grid">
        {categories.map((c, i) => (
          <div key={c._id} className={`cs-cat ${c.active ? '' : 'is-off'}`} style={{ '--cat': c.color }}>
            <div className="cs-cat-top">
              <h4>{c.name}</h4>
              <div className="cs-actions">
                <button type="button" className="cs-icon-btn" title="Move up" onClick={() => move(i, -1)} disabled={i === 0}><ChevronUp size={15} /></button>
                <button type="button" className="cs-icon-btn" title="Move down" onClick={() => move(i, 1)} disabled={i === categories.length - 1}><ChevronDown size={15} /></button>
              </div>
            </div>
            <div className="cs-tags">
              <span className="cs-tag">{c.itemCount} item{c.itemCount === 1 ? '' : 's'}</span>
              <span className="cs-tag">per {c.unit}</span>
              {c.areaBased && <span className="cs-tag area">By area · {c.defaultWastagePct}% wastage</span>}
              {!c.active && <span className="cs-tag">Hidden</span>}
            </div>
            <div className="cs-actions">
              <button type="button" className="cs-icon-btn" title="Edit" onClick={() => setEditing(c)}><Pencil size={14} /></button>
              <button type="button" className="cs-icon-btn" title={c.active ? 'Hide from quotations' : 'Show in quotations'} onClick={() => toggle(c)}>{c.active ? <Eye size={14} /> : <EyeOff size={14} />}</button>
              <button type="button" className="cs-icon-btn del" title="Delete" onClick={() => setConfirmCat(c)}><Trash2 size={14} /></button>
            </div>
          </div>
        ))}
        <button type="button" className="cs-add" onClick={() => setEditing({})}><Plus size={18} /> Add category</button>
      </div>
      {editing && <CategoryForm initial={editing._id ? editing : null} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); reload(); }} />}
      <ConfirmDialog
        isOpen={Boolean(confirmCat)}
        title="Delete Category"
        message={`Delete the category "${confirmCat?.name || ''}"? Old quotations keep their items.`}
        confirmLabel="Delete Category"
        tone="danger"
        loading={deletingCat}
        onCancel={() => !deletingCat && setConfirmCat(null)}
        onConfirm={confirmDeleteCategory}
      />
    </>
  );
};

// ---------------- items ----------------
const ItemForm = ({ initial, categories, defaultCategory, onClose, onSaved }) => {
  const toast = useToast();
  const [f, setF] = useState({ category: defaultCategory || categories[0]?._id || '', name: '', size: '', sku: '', unit: '', price: '', coveragePerUnit: '', active: true, ...(initial || {}), taxPct: initial?.taxPct ?? '' });
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);
  const set = (k, v) => setF((p) => ({ ...p, [k]: v }));
  const cat = categories.find((c) => c._id === f.category);
  const itemProblem = !f.category ? 'Choose a category.' : !f.name.trim() ? 'Enter the item name.' : f.price !== '' && (Number(f.price) < 0 || Number.isNaN(Number(f.price))) ? 'Price must be 0 or more.' : '';
  const save = async () => {
    setBusy(true); setErr(null);
    try {
      const body = { category: f.category, name: f.name, size: f.size, sku: f.sku, unit: f.unit, price: f.price === '' ? 0 : Number(f.price), taxPct: f.taxPct === '' ? null : Number(f.taxPct), coveragePerUnit: Number(f.coveragePerUnit) || 0, active: f.active };
      if (initial?._id) await api.updateCatalogItem(initial._id, body); else await api.createCatalogItem(body);
      toast.success(`${f.name} saved.`, 'Catalog');
      onSaved();
    } catch (e) { setErr(e); } finally { setBusy(false); }
  };
  return (
    <Modal title={initial?._id ? 'Edit item' : 'New item'} onClose={onClose} footer={<>
      <button type="button" className="cs-secondary" onClick={onClose}>Cancel</button>
      <button type="button" className="cs-primary" onClick={save} disabled={busy || Boolean(itemProblem)}><Save size={15} /> {busy ? 'Saving…' : 'Save item'}</button>
    </>}>
      <div className="cs-form">
        <label className="cs-field wide">Category<select value={f.category} onChange={(e) => set('category', e.target.value)}>{categories.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}</select></label>
        <label className="cs-field wide">Item name<input value={f.name} onChange={(e) => set('name', e.target.value)} placeholder="e.g. Glossy Floor Tile, Wash Basin, Emulsion Paint" autoFocus /></label>
        <label className="cs-field">Size / pack<input value={f.size} onChange={(e) => set('size', e.target.value)} placeholder="600x600 mm, 4 L, 20 kg" /></label>
        <label className="cs-field">Code (optional)<input value={f.sku} onChange={(e) => set('sku', e.target.value)} /></label>
        <label className="cs-field">Price (₹, optional)<input type="number" min="0" value={f.price} onChange={(e) => set('price', e.target.value)} placeholder="0 (quote later)" /><small>Leave blank if price varies per customer quote.</small></label>
        <label className="cs-field">Unit<input list="cs-units" value={f.unit} onChange={(e) => set('unit', e.target.value)} placeholder={cat ? `${cat.unit} (category default)` : 'nos'} /></label>
        <label className="cs-field">Tax % (optional)<input type="number" min="0" max="100" value={f.taxPct} onChange={(e) => set('taxPct', e.target.value)} placeholder="Use the default" /></label>
        {cat?.areaBased && <label className="cs-field">One {f.unit || cat.unit} covers<input type="number" min="0" step="0.01" value={f.coveragePerUnit} onChange={(e) => set('coveragePerUnit', e.target.value)} placeholder="e.g. 15.5 sq.ft" /><small>Lets a customer's floor area become the number of {f.unit || cat.unit}.</small></label>}
        <label className="cs-check wide cs-field"><input type="checkbox" checked={f.active} onChange={(e) => set('active', e.target.checked)} /> Available for quotations</label>
      </div>
      {itemProblem && <p className="cs-hint">{itemProblem}</p>}
      <QuoteError error={err} action="save the item" onDismiss={() => setErr(null)} />
    </Modal>
  );
};

// A small CSV reader (handles quoted cells and commas inside quotes)
const parseCsv = (text) => {
  const rows = []; let row = []; let cell = ''; let q = false;
  const src = text.replace(/^﻿/, '');
  for (let i = 0; i < src.length; i += 1) {
    const ch = src[i];
    if (q) { if (ch === '"' && src[i + 1] === '"') { cell += '"'; i += 1; } else if (ch === '"') q = false; else cell += ch; }
    else if (ch === '"') q = true;
    else if (ch === ',') { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && src[i + 1] === '\n') i += 1; row.push(cell); cell = ''; if (row.some((c) => c.trim() !== '')) rows.push(row); row = []; }
    else cell += ch;
  }
  row.push(cell); if (row.some((c) => c.trim() !== '')) rows.push(row);
  return rows;
};
const HEADERS = { category: 'category', group: 'category', name: 'name', item: 'name', product: 'name', size: 'size', unit: 'unit', price: 'price', rate: 'price', sku: 'sku', code: 'sku', tax: 'taxPct', 'tax %': 'taxPct', gst: 'taxPct', coverage: 'coveragePerUnit' };

const ItemsTab = ({ categories, reload }) => {
  const toast = useToast();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadErr, setLoadErr] = useState(null);
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('');
  const [editing, setEditing] = useState(null);
  const [confirmItem, setConfirmItem] = useState(null);
  const [deletingItem, setDeletingItem] = useState(false);
  const [importRows, setImportRows] = useState(null);
  const [importing, setImporting] = useState(false);
  const fileRef = useRef(null);

  const load = useCallback(async () => {
    setLoading(true); setLoadErr(null);
    try { setItems((await api.getCatalogItems()).data || []); } catch (e) { setLoadErr(e); } finally { setLoading(false); }
  }, []);
  useEffect(() => { load(); }, [load]);

  const catById = useMemo(() => new Map(categories.map((c) => [c._id, c])), [categories]);
  const shown = items.filter((it) => (!catFilter || it.category === catFilter) && (!search.trim() || `${it.name} ${it.size} ${it.sku}`.toLowerCase().includes(search.trim().toLowerCase())));

  const confirmDeleteItem = async () => {
    if (!confirmItem) return;
    setDeletingItem(true);
    try {
      await api.deleteCatalogItem(confirmItem._id);
      toast.success(`${confirmItem.name} deleted.`, 'Catalog');
      setConfirmItem(null);
      load(); reload();
    } catch (e) { notifyError(toast, e, 'update the catalog'); } finally { setDeletingItem(false); }
  };

  const downloadTemplate = () => {
    const csv = 'category,name,size,unit,price,sku,tax %,coverage\nTiles,Glossy Floor Tile,600x600 mm,box,540,GFT-60,18,15.5\nSanitary Ware,Wash Basin,Table top,nos,3200,WB-01,18,\n';
    const a = document.createElement('a');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    a.href = url;
    a.download = 'catalog_template.csv';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const onFile = async (e) => {
    const file = e.target.files?.[0]; e.target.value = '';
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) { toast.error('Choose a CSV under 2 MB, or split it into smaller files.', 'File too large'); return; }
    let table;
    try { table = parseCsv(await file.text()); } catch (er) { toast.error('That file could not be read. Save the sheet as CSV and try again.', 'Import'); return; }
    if (table.length < 2) { toast.error('The file is empty. Add a header row and at least one item.', 'Nothing to import'); return; }
    const keys = table[0].map((h) => HEADERS[h.trim().toLowerCase()] || null);
    if (!keys.includes('category') || !keys.includes('name')) { toast.error('The first row must name the columns: category and name. Price, size, unit, sku, tax % and coverage are optional. Use the Template button for an example.', 'Columns missing'); return; }
    setImportRows(table.slice(1).map((r) => Object.fromEntries(keys.map((k, i) => [k, r[i]?.trim()]).filter(([k]) => k))));
  };
  const runImport = async () => {
    setImporting(true);
    try {
      const res = await api.importCatalogItems(importRows.map((r) => ({ ...r, price: r.price ? Number(String(r.price).replace(/[^0-9.]/g, '')) : 0, taxPct: r.taxPct === undefined || r.taxPct === '' ? null : Number(r.taxPct), coveragePerUnit: Number(r.coveragePerUnit) || 0 })));
      const d = res.data;
      toast.success(`${d.created} added, ${d.updated} updated${d.skipped.length ? `, ${d.skipped.length} skipped` : ''}.`, 'Import');
      setImportRows(null); load(); reload();
    } catch (e) { notifyError(toast, e, 'import the items'); } finally { setImporting(false); }
  };

  return (
    <>
      <div className="cs-tools">
        <div className="qb-search" style={{ flex: 1 }}><Search size={15} /><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search items, size or code" /></div>
        <select className="cs-select" value={catFilter} onChange={(e) => setCatFilter(e.target.value)}>
          <option value="">All categories</option>{categories.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
        </select>
        <button type="button" className="cs-secondary" onClick={downloadTemplate}><Download size={15} /> Template</button>
        <button type="button" className="cs-secondary" onClick={() => fileRef.current?.click()}><Upload size={15} /> Import CSV</button>
        <input ref={fileRef} type="file" accept=".csv,text/csv" hidden onChange={onFile} />
        <button type="button" className="cs-primary" onClick={() => setEditing({})} disabled={categories.length === 0}><Plus size={15} /> Add item</button>
      </div>
      <div className="cs-itable-wrap">
        {loadErr ? <QuoteError variant="block" error={loadErr} action="load the items" onRetry={load} /> : loading ? <div className="qp-empty">Loading…</div> : shown.length === 0 ? (
          <div className="qp-empty"><PackageOpen size={22} /><b>{items.length === 0 ? 'No items yet' : 'No items match'}</b>{items.length === 0 && 'Add products one by one, or import a spreadsheet saved as CSV.'}</div>
        ) : (
          <table className="cs-itable">
            <thead><tr><th>Item</th><th>Category</th><th>Size</th><th>Unit</th><th className="num">Price</th><th>Tax</th><th /></tr></thead>
            <tbody>
              {shown.map((it) => {
                const c = catById.get(it.category);
                return (
                  <tr key={it._id} style={{ opacity: it.active ? 1 : 0.55 }}>
                    <td><b>{it.name}</b>{it.sku && <span className="qp-sub">{it.sku}</span>}</td>
                    <td><span className="cs-dot" style={{ background: c?.color || '#94A3B8' }} />{c?.name || '—'}</td>
                    <td>{it.size || '—'}</td>
                    <td>{it.unit || c?.unit || 'nos'}</td>
                    <td className="num">{Number(it.price) > 0 ? inr(it.price) : <span className="qp-sub" style={{ margin: 0 }}>Quote rate</span>}</td>
                    <td>{it.taxPct === null || it.taxPct === undefined ? 'Default' : `${it.taxPct}%`}</td>
                    <td style={{ whiteSpace: 'nowrap', textAlign: 'right' }}>
                      <div className="cs-actions" style={{ justifyContent: 'flex-end' }}>
                        <button type="button" className="cs-icon-btn" title="Edit" onClick={() => setEditing(it)}><Pencil size={14} /></button>
                        <button type="button" className="cs-icon-btn del" title="Delete" onClick={() => setConfirmItem(it)}><Trash2 size={14} /></button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
      {editing && <ItemForm initial={editing._id ? editing : null} categories={categories} defaultCategory={catFilter} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); load(); reload(); }} />}
      <ConfirmDialog
        isOpen={Boolean(confirmItem)}
        title="Delete Catalog Item"
        message={`Delete "${confirmItem?.name || ''}"? Old quotations keep their items.`}
        confirmLabel="Delete Item"
        tone="danger"
        loading={deletingItem}
        onCancel={() => !deletingItem && setConfirmItem(null)}
        onConfirm={confirmDeleteItem}
      />
      {importRows && (
        <Modal title="Import items" onClose={() => setImportRows(null)} footer={<>
          <button type="button" className="cs-secondary" onClick={() => setImportRows(null)}>Cancel</button>
          <button type="button" className="cs-primary" onClick={runImport} disabled={importing}><Upload size={15} /> {importing ? 'Importing…' : `Import ${importRows.length} rows`}</button>
        </>}>
          <p style={{ margin: 0, color: '#475569', fontSize: 13.5, lineHeight: 1.6 }}>
            {importRows.length} rows are ready. New categories are created automatically. An item with the same category, name and size is updated instead of added twice.
          </p>
          <div className="cs-itable-wrap"><table className="cs-itable"><thead><tr><th>Category</th><th>Name</th><th>Size</th><th className="num">Price</th></tr></thead>
            <tbody>{importRows.slice(0, 6).map((r, i) => <tr key={i}><td>{r.category}</td><td>{r.name}</td><td>{r.size}</td><td className="num">{r.price}</td></tr>)}</tbody></table></div>
          {importRows.length > 6 && <p className="qp-sub">…and {importRows.length - 6} more</p>}
        </Modal>
      )}
    </>
  );
};

// ---------------- quotation rules ----------------
const RulesTab = ({ onOpenTemplate }) => {
  const toast = useToast();
  const [s, setS] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const loadRules = useCallback(() => { setErr(null); api.getQuotationSettings().then((r) => setS(r.data)).catch((e) => setErr(e)); }, []);
  useEffect(() => { loadRules(); }, [loadRules]);
  if (!s) return err ? <QuoteError variant="block" error={err} action="load the quotation rules" onRetry={loadRules} /> : <p className="qb-muted">Loading…</p>;
  const set = (k, v) => setS((p) => ({ ...p, [k]: v }));
  const save = async () => {
    setBusy(true); setErr(null);
    try {
      const { template: _t, ...ruleFields } = s;
      const res = await api.updateQuotationSettings({ ...ruleFields, validityDays: Number(s.validityDays), defaultTaxPct: Number(s.defaultTaxPct), approvalThresholdPct: Number(s.approvalThresholdPct), defaultWastagePct: Number(s.defaultWastagePct) });
      setS(res.data); toast.success('Quotation settings saved. The mobile app uses them straight away.', 'Quotations');
    } catch (e) { setErr(e); } finally { setBusy(false); }
  };
  return (
    <>
      <div className="cs-note" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
        <span>Your showroom name, logo, address, phone and tax number on the quotation come from <b>Showroom Branding</b> and <b>Business &amp; WhatsApp</b>.</span>
        {onOpenTemplate && (
          <button type="button" className="cs-secondary" style={{ height: 32, fontSize: 12 }} onClick={onOpenTemplate}>
            Customize Quotation Template →
          </button>
        )}
      </div>
      <div className="cs-form">
        <label className="cs-field">Number prefix<input value={s.prefix} onChange={(e) => set('prefix', e.target.value)} /><small>Quotations are numbered {s.prefix}00001, {s.prefix}00002…</small></label>
        <label className="cs-field">Valid for (days)<input type="number" min="1" max="365" value={s.validityDays} onChange={(e) => set('validityDays', e.target.value)} /></label>
        <label className="cs-field">Currency symbol<input value={s.currencySymbol} onChange={(e) => set('currencySymbol', e.target.value)} /></label>
        <label className="cs-field">Tax name<input value={s.taxLabel} onChange={(e) => set('taxLabel', e.target.value)} placeholder="GST, VAT…" /></label>
        <label className="cs-field">Default tax %<input type="number" min="0" max="100" value={s.defaultTaxPct} onChange={(e) => set('defaultTaxPct', e.target.value)} /><small>0 means prices are quoted as they are. Items can override this.</small></label>
        <label className="cs-field">Default wastage %<input type="number" min="0" max="100" value={s.defaultWastagePct} onChange={(e) => set('defaultWastagePct', e.target.value)} /></label>
        <label className="cs-check cs-field wide"><input type="checkbox" checked={s.requireApproval} onChange={(e) => set('requireApproval', e.target.checked)} /> Staff need the owner's approval for large discounts</label>
        <label className="cs-field">Approval needed above (%)<input type="number" min="0" max="100" value={s.approvalThresholdPct} onChange={(e) => set('approvalThresholdPct', e.target.value)} disabled={!s.requireApproval} /><small>Share of the subtotal given away as discount.</small></label>
        <label className="cs-field wide">Terms &amp; conditions<textarea rows={5} value={s.terms} onChange={(e) => set('terms', e.target.value)} /></label>
        <label className="cs-field wide">Footer line<input value={s.footerNote} onChange={(e) => set('footerNote', e.target.value)} /></label>
      </div>
      {err && <QuoteError error={err} action="save the quotation settings" onDismiss={() => setErr(null)} />}
      <div><button type="button" className="cs-primary" onClick={save} disabled={busy}><Save size={15} /> {busy ? 'Saving…' : 'Save quotation settings'}</button></div>
    </>
  );
};

// ---------------- main ----------------
export const CatalogSettingsView = ({ onOpenTemplate, onOpenQuotations, inSettings = false }) => {
  const { user } = useAuth();
  const isOwner = user?.role === 'owner' || user?.role === 'admin';
  const [tab, setTab] = useState(isOwner ? 'categories' : (inSettings ? 'categories' : 'quotes'));
  const [categories, setCategories] = useState([]);
  const [error, setError] = useState(null);
  const load = useCallback(async () => {
    setError(null);
    try { setCategories((await api.getCatalogCategories(true)).data || []); } catch (e) { setError(e); }
  }, []);
  useEffect(() => { load(); }, [load]);

  const tabs = [
    ...(isOwner ? [{ id: 'categories', label: 'Categories' }, { id: 'items', label: 'Items & prices' }, { id: 'rules', label: 'Quotation rules' }] : []),
    ...(!inSettings ? [{ id: 'quotes', label: 'Quotations' }] : []),
  ];

  return (
    <div className="cs">
      <div className="cs-shell">
        <div className="cs-head">
          <div>
            <h2>{inSettings ? 'Catalog & Quotation Rules' : 'Catalog & Quotations'}</h2>
            <p>Set up what you sell, pricing, and quotation rules. Everything here is shared live with the main Quotations workspace and the mobile app.</p>
          </div>
          {inSettings && (onOpenQuotations || onOpenTemplate) && (
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {onOpenTemplate && (
                <button type="button" className="cs-secondary" onClick={onOpenTemplate}>Customize Template →</button>
              )}
              {onOpenQuotations && (
                <button type="button" className="cs-primary" onClick={onOpenQuotations}>Open Quotations Workspace →</button>
              )}
            </div>
          )}
        </div>
        {tabs.length > 0 && (
          <div className="cs-sub" role="tablist">
            {tabs.map((t) => <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} className={tab === t.id ? 'is-on' : ''} onClick={() => setTab(t.id)}>{t.label}</button>)}
          </div>
        )}
        {error && <QuoteError variant="block" error={error} action="load the catalog" onRetry={load} />}
        {tab === 'categories' && isOwner && <CategoriesTab categories={categories} reload={load} />}
        {tab === 'items' && isOwner && <ItemsTab categories={categories} reload={load} />}
        {tab === 'rules' && isOwner && <RulesTab onOpenTemplate={onOpenTemplate} />}
        {!inSettings && tab === 'quotes' && <QuotationsPanel />}
        {inSettings && !isOwner && (
          <div className="cs-note">Product categories, pricing, and quotation rules are managed by the owner. Use the Quotations workspace in the sidebar to create quotes.</div>
        )}
      </div>
    </div>
  );
};
