import React, { useState, useEffect, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  ChevronLeft,
  ChevronRight,
  Settings,
  IndianRupee,
  Receipt,
  Users,
  Percent,
  ShieldAlert,
  Target,
  TrendingUp,
  BarChart3,
  Layers,
  Award,
  X,
  RefreshCw,
} from 'lucide-react';
import { api } from '../../services/api';
import { useEscapeKey } from '../../hooks/useEscapeKey';
import { WinBackCard } from './WinBackCard';
import { Panel, Tile, Ring, HBars, Columns, Delta, Empty, inrCompact, inrFull, safeNum } from './dashCharts';
import './dashboardDetail.css';
import '../lost-sales/aiReport.css';

const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const monthName = (key) => {
  const idx = Number(String(key).substring(5, 7)) - 1;
  return MONTH_SHORT[idx] || key;
};

const btnStyle = {
  backgroundColor: '#F8FAFC',
  border: '1px solid #CBD5E1',
  borderRadius: '6px',
  padding: '5px 12px',
  fontSize: '12px',
  fontWeight: '700',
  cursor: 'pointer',
  color: '#0F172A',
  display: 'flex',
  alignItems: 'center',
  gap: '5px',
};

/** Month | Year switch shown in the toolbar of both dashboard views. */
export const ViewModeToggle = ({ mode, onChange }) => (
  <div className="yd-toggle" role="tablist" aria-label="Dashboard period">
    {[
      { id: 'month', label: 'Monthly' },
      { id: 'year', label: 'Yearly' },
    ].map((o) => (
      <button
        key={o.id}
        type="button"
        role="tab"
        aria-selected={mode === o.id}
        className={mode === o.id ? 'is-active' : ''}
        onClick={() => mode !== o.id && onChange(o.id)}
      >
        {o.label}
      </button>
    ))}
  </div>
);

const YearlyTargetModal = ({ data, onClose, onSaved }) => {
  useEscapeKey(true, onClose);
  const k = data.kpi;
  const [value, setValue] = useState(String(k.target || ''));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  const save = async (e) => {
    e.preventDefault();
    const n = Number(value);
    if (!Number.isFinite(n) || n <= 0) {
      setError('Enter an annual target greater than zero.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const res = await api.updateYearlyTarget({ year: data.year, target: n });
      if (res && res.success === false) throw new Error(res.message);
      onSaved();
      onClose();
    } catch (err) {
      setError(err.message || 'Could not save the target.');
    } finally {
      setSaving(false);
    }
  };

  const reset = async () => {
    setSaving(true);
    setError(null);
    try {
      const res = await api.updateYearlyTarget({ year: data.year, reset: true });
      if (res && res.success === false) throw new Error(res.message);
      onSaved();
      onClose();
    } catch (err) {
      setError(err.message || 'Could not reset the target.');
    } finally {
      setSaving(false);
    }
  };

  return createPortal(
    <div className="ar-prompt-backdrop" onClick={onClose} role="dialog" aria-modal="true" aria-label="Annual target">
      <form className="ar-prompt" onClick={(e) => e.stopPropagation()} onSubmit={save}>
        <div className="ar-modal-head">
          <div className="ar-modal-title">
            <span className="ar-modal-icon"><Target size={20} /></span>
            <div>
              <div className="ar-modal-title-row"><h2>Annual target · {data.year}</h2></div>
              <p>Set the revenue the showroom should reach this year.</p>
            </div>
          </div>
          <button type="button" className="ar-modal-close" onClick={onClose} aria-label="Close"><X size={18} /></button>
        </div>

        <div className="ar-prompt-body">
          {error && <div className="yd-error">{error}</div>}
          <div>
            <label className="form-label" htmlFor="yearly-target-input">Annual showroom target (₹)</label>
            <div className="yd-money">
              <span>₹</span>
              <input
                id="yearly-target-input"
                type="number"
                min="0"
                autoFocus
                value={value}
                onChange={(e) => setValue(e.target.value)}
                placeholder="e.g. 30000000"
              />
            </div>
            {safeNum(value) > 0 && <p className="yd-hint">That is about {inrCompact(safeNum(value) / 12)} a month.</p>}
          </div>
          <div className="yd-info">
            <div><span>Your monthly targets add up to</span><b>{inrFull(k.monthlyTargetSum)}</b></div>
            <div><span>Currently using</span><b>{k.targetSource === 'custom' ? 'Annual target you set' : 'Sum of monthly targets'}</b></div>
          </div>
        </div>

        <div className="ar-prompt-foot">
          {k.targetSource === 'custom' && (
            <button type="button" className="ar-btn yd-reset" onClick={reset} disabled={saving}>Use monthly sum</button>
          )}
          <button type="button" className="ar-btn" onClick={onClose}>Cancel</button>
          <button type="submit" className="ar-btn ar-btn-primary" disabled={saving}>{saving ? 'Saving…' : 'Save target'}</button>
        </div>
      </form>
    </div>,
    document.body
  );
};

export const YearlyDashboardView = ({ mode, onModeChange }) => {
  const thisYear = new Date().getFullYear();
  const [year, setYear] = useState(thisYear);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [showTarget, setShowTarget] = useState(false);
  const [updated, setUpdated] = useState(null);
  const reqId = useRef(0);

  const load = useCallback(async () => {
    const id = ++reqId.current;
    setLoading(true);
    try {
      const res = await api.getYearlyDashboard({ year: String(year) });
      if (id !== reqId.current) return;
      if (!res || res.success === false || !res.data) throw new Error((res && res.message) || 'Could not load the yearly dashboard.');
      setData(res.data);
      setUpdated(new Date().toLocaleTimeString());
      setError(null);
    } catch (err) {
      if (id !== reqId.current) return;
      setError(err.message || 'Could not load the yearly dashboard.');
    } finally {
      if (id === reqId.current) setLoading(false);
    }
  }, [year]);

  useEffect(() => {
    load();
  }, [load]);

  const d = data && data.year === String(year) ? data : null;
  const k = d?.kpi;
  const achieved = safeNum(k?.achievementPercent);
  const ringColor = achieved >= 100 ? '#059669' : achieved >= 60 ? '#2563EB' : achieved >= 35 ? '#D97706' : '#DC2626';

  const monthRows = (d?.months || []).map((m) => ({
    ...m,
    pct: m.target > 0 ? Math.round((m.sales / m.target) * 100) : 0,
    conv: m.walkins > 0 ? `${((m.orders / m.walkins) * 100).toFixed(1)}%` : '—',
  }));
  const futureCutoff = d?.isCurrentYear ? d.monthNow : d?.isFutureYear ? 0 : 12;
  const columnData = monthRows.map((m, i) => ({
    label: MONTH_SHORT[i],
    value: m.sales,
    color: i + 1 > futureCutoff ? '#E2E8F0' : m.sales >= m.target && m.target > 0 ? '#059669' : '#2563EB',
  }));

  return (
    <div className="executive-dashboard-root" style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <div
        className="dash-toolbar-card"
        style={{ backgroundColor: '#FFFFFF', borderRadius: '20px', border: '1px solid #CBD5E1', padding: '12px 20px', boxShadow: '0 2px 8px rgba(0,0,0,0.02)', display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
          <ViewModeToggle mode={mode} onChange={onModeChange} />
          <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
            <button type="button" onClick={() => setYear((y) => y - 1)} style={{ ...btnStyle, padding: '5px 6px' }} title="Previous year" aria-label="Previous year">
              <ChevronLeft size={14} />
            </button>
            <select
              value={year}
              onChange={(e) => setYear(Number(e.target.value))}
              aria-label="Year"
              style={{ padding: '5px 10px', borderRadius: '6px', border: '1px solid #CBD5E1', fontSize: '12px', fontWeight: 700, color: '#0F172A', backgroundColor: '#FFFFFF' }}
            >
              {Array.from({ length: 8 }, (_, i) => thisYear - 6 + i).map((y) => (
                <option key={y} value={y}>{y}</option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => setYear((y) => y + 1)}
              disabled={year >= thisYear}
              style={{ ...btnStyle, padding: '5px 6px', opacity: year >= thisYear ? 0.4 : 1, cursor: year >= thisYear ? 'not-allowed' : 'pointer' }}
              title="Next year"
              aria-label="Next year"
            >
              <ChevronRight size={14} />
            </button>
            {year !== thisYear && (
              <button type="button" onClick={() => setYear(thisYear)} style={{ ...btnStyle, backgroundColor: '#EFF6FF', borderColor: '#BFDBFE', color: '#2563EB', marginLeft: '4px' }}>
                This year
              </button>
            )}
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <button type="button" onClick={load} style={btnStyle} title="Refresh" aria-label="Refresh">
            <RefreshCw size={13} className={loading ? 'spin-anim' : ''} />
          </button>
          <button type="button" onClick={() => setShowTarget(true)} disabled={!d} style={{ ...btnStyle, opacity: d ? 1 : 0.5 }} title="Set annual target" aria-label="Set annual target">
            <Settings size={13} />
            <span className="dash-btn-label">Set Annual Target</span>
          </button>
        </div>
      </div>

      {d && updated && <small>Last updated {updated}</small>}
      {error && (
        <div className="yd-error" role="alert">
          {error} <button type="button" onClick={load} className="ar-btn" style={{ marginLeft: 10 }}>Retry</button>
        </div>
      )}
      {!d && loading && !error && <div className="dd-empty">Loading {year} dashboard…</div>}

      {d && (
        <>
          <div className="dd-tiles">
            <Tile
              label={`Revenue ${d.year}`}
              icon={IndianRupee}
              tone={achieved >= 100 ? 'good' : undefined}
              value={inrCompact(k.sales)}
              sub={`${achieved}% of ${inrCompact(k.target)} target`}
              delta={d.previous.sales > 0 ? <Delta now={k.sales} before={d.previous.sales} /> : null}
            />
            <Tile
              label="Orders"
              icon={Receipt}
              value={k.orders}
              sub={k.avgOrderValue ? `Avg ${inrCompact(k.avgOrderValue)}` : 'Closed orders'}
              delta={d.previous.orders > 0 ? <Delta now={k.orders} before={d.previous.orders} /> : null}
            />
            <Tile
              label="Walk-ins"
              icon={Users}
              value={k.walkins}
              sub={`${k.quotes} quotations`}
              delta={d.previous.walkins > 0 ? <Delta now={k.walkins} before={d.previous.walkins} /> : null}
            />
            <Tile label="Conversion" icon={Percent} value={`${k.conversionRate}%`} sub={d.previous.walkins > 0 ? `Was ${d.previous.conversionRate}% in ${d.prevYear}` : 'Walk-in to order'} />
            <Tile
              label="Lost revenue"
              icon={ShieldAlert}
              tone={k.lostValue > 0 ? 'bad' : undefined}
              value={inrCompact(k.lostValue)}
              sub={`${k.lostDeals} deals dropped`}
              delta={d.previous.lostValue > 0 ? <Delta now={k.lostValue} before={d.previous.lostValue} invert /> : null}
            />
          </div>

          <div className="dd-grid">
            <Panel
              title="Annual target"
              icon={Target}
              accent="#059669"
              hint={k.targetSource === 'custom' ? 'Annual target you set' : 'Sum of the 12 monthly targets'}
              right={<button type="button" className="ar-btn" onClick={() => setShowTarget(true)}>Change</button>}
            >
              <div className="ar-target">
                <Ring pct={achieved} color={ringColor} label={`${achieved}%`} sub="achieved" size={140} />
                <dl>
                  <div><dt>Achieved</dt><dd>{inrFull(k.sales)}</dd></div>
                  <div><dt>Target</dt><dd>{inrFull(k.target)}</dd></div>
                  <div>
                    <dt>{k.remaining > 0 ? 'Still to go' : 'Surplus'}</dt>
                    <dd className={k.remaining > 0 ? 'ar-neg' : 'ar-pos'}>{inrFull(k.remaining > 0 ? k.remaining : k.sales - k.target)}</dd>
                  </div>
                  {k.bestMonth && <div><dt>Best month</dt><dd>{monthName(k.bestMonth.month)} · {inrCompact(k.bestMonth.sales)}</dd></div>}
                </dl>
              </div>
            </Panel>

            <Panel title="Pace" icon={TrendingUp} accent="#2563EB" hint={d.isCurrentYear ? `${k.monthsLeft} month${k.monthsLeft === 1 ? '' : 's'} left including this one` : d.isPastYear ? 'Final result for the year' : 'This year has not started'}>
              {d.isCurrentYear ? (
                <div className="yd-pace">
                  <div>
                    <span>Projected year-end</span>
                    <strong>{k.projected != null ? inrCompact(k.projected) : '—'}</strong>
                    <em className={k.projected != null && k.projected >= k.target ? 'ar-pos' : 'ar-neg'}>
                      {k.projected != null ? (k.target > 0 ? `${Math.round((k.projected / k.target) * 100)}% of target at this pace` : '') : 'Needs a few more weeks of data'}
                    </em>
                  </div>
                  <div>
                    <span>Needed per month</span>
                    <strong>{k.remaining > 0 ? inrCompact(k.requiredPerMonth) : 'Target met'}</strong>
                    <em>{k.remaining > 0 ? 'to still reach the target' : 'Keep going'}</em>
                  </div>
                </div>
              ) : d.isPastYear ? (
                <div className="yd-pace">
                  <div>
                    <span>{achieved >= 100 ? 'Target achieved' : 'Missed by'}</span>
                    <strong>{achieved >= 100 ? `${achieved}%` : inrCompact(k.remaining)}</strong>
                    <em>{d.previous.sales > 0 ? `${d.prevYear} revenue was ${inrCompact(d.previous.sales)}` : ''}</em>
                  </div>
                </div>
              ) : (
                <Empty>No activity to show for {d.year} yet.</Empty>
              )}
            </Panel>
          </div>

          <Panel title="Revenue by month" icon={BarChart3} accent="#2563EB" hint="Green = month met its target · grey = month yet to come">
            <Columns data={columnData} height={220} />
          </Panel>

          <Panel title="Month by month" icon={Layers} accent="#7C3AED" hint="Revenue against each month's target">
            <table className="dd-table">
              <thead>
                <tr>
                  <th>Month</th>
                  <th className="r">Revenue</th>
                  <th className="r">Target</th>
                  <th className="r">Achieved</th>
                  <th className="r">Orders</th>
                  <th className="r">Walk-ins</th>
                  <th className="r">Conv.</th>
                  <th className="r">Lost</th>
                </tr>
              </thead>
              <tbody>
                {monthRows.map((m, i) => {
                  const upcoming = i + 1 > futureCutoff;
                  const empty = !upcoming && m.sales === 0 && m.orders === 0 && m.walkins === 0;
                  return (
                    <tr key={m.month} style={upcoming || empty ? { opacity: 0.45 } : undefined}>
                      <td><strong>{MONTH_SHORT[i]}</strong></td>
                      <td className="r">{upcoming ? '—' : inrFull(m.sales)}</td>
                      <td className="r">{inrFull(m.target)}{m.targetIsDefault ? <span className="ar-sub"> · default</span> : null}</td>
                      <td className="r">
                        {upcoming || empty ? '—' : <span className={`yd-pct ${m.pct >= 100 ? 'is-good' : m.pct >= 60 ? 'is-mid' : 'is-low'}`}>{m.pct}%</span>}
                      </td>
                      <td className="r">{upcoming ? '—' : m.orders}</td>
                      <td className="r">{upcoming ? '—' : m.walkins}</td>
                      <td className="r">{upcoming ? '—' : m.conv}</td>
                      <td className="r">{upcoming ? '—' : inrFull(m.lostValue)}</td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr>
                  <td><strong>Total</strong></td>
                  <td className="r"><strong>{inrFull(k.sales)}</strong></td>
                  <td className="r"><strong>{inrFull(k.monthlyTargetSum)}</strong></td>
                  <td className="r"><strong>{k.monthlyTargetSum > 0 ? `${Math.round((k.sales / k.monthlyTargetSum) * 100)}%` : '—'}</strong></td>
                  <td className="r"><strong>{k.orders}</strong></td>
                  <td className="r"><strong>{k.walkins}</strong></td>
                  <td className="r"><strong>{k.conversionRate}%</strong></td>
                  <td className="r"><strong>{inrFull(k.lostValue)}</strong></td>
                </tr>
              </tfoot>
            </table>
          </Panel>

          <div className="dd-grid">
            <Panel title="Revenue by customer type" icon={Users} accent="#2563EB">
              {d.byType.some((t) => t.revenue > 0) ? (
                <HBars color="#2563EB" showShare rows={d.byType.filter((t) => t.revenue > 0).slice(0, 6).map((t) => ({ label: t.type, value: t.revenue, sub: `${t.orders} orders from ${t.leads} leads` }))} />
              ) : (
                <Empty>No confirmed orders for {d.year}.</Empty>
              )}
            </Panel>
            <Panel title="Revenue by lead source" icon={Layers} accent="#7C3AED">
              {d.bySource.some((t) => t.revenue > 0) ? (
                <HBars color="#7C3AED" showShare rows={d.bySource.filter((t) => t.revenue > 0).slice(0, 6).map((t) => ({ label: t.source, value: t.revenue, sub: `${t.orders} orders from ${t.leads} leads` }))} />
              ) : (
                <Empty>No confirmed orders for {d.year}.</Empty>
              )}
            </Panel>
            <Panel title="Top sales executives" icon={Award} accent="#059669" hint="Revenue for the year">
              {d.staff.length > 0 ? (
                <HBars color="#059669" rows={d.staff.slice(0, 6).map((s) => ({ label: s.staff, value: s.sales, sub: `${s.orders} orders` }))} />
              ) : (
                <Empty>No sales recorded against staff for {d.year}.</Empty>
              )}
            </Panel>
            <Panel title="Why deals were lost" icon={ShieldAlert} accent="#DC2626" hint="Lost value by reason">
              {d.lostReasons.length > 0 ? (
                <HBars color="#DC2626" showShare rows={d.lostReasons.map((r) => ({ label: r.reason, value: r.value, sub: `${r.count} deal${r.count === 1 ? '' : 's'}` }))} />
              ) : (
                <Empty>No lost sales recorded for {d.year}.</Empty>
              )}
            </Panel>
          </div>

          <WinBackCard data={d.winBack} periodLabel={String(d.year)} />
        </>
      )}

      {showTarget && d && <YearlyTargetModal data={d} onClose={() => setShowTarget(false)} onSaved={load} />}
    </div>
  );
};
