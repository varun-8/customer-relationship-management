import React, { useEffect, useMemo, useState, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  Target,
  TrendingUp,
  Users,
  PhoneCall,
  Flame,
  IndianRupee,
  CalendarClock,
  AlertTriangle,
  Award,
  Layers,
  Lightbulb,
  ArrowUpRight,
  Phone,
  MessageSquare,
  Receipt,
  Clock,
  Percent,
  PieChart,
  BarChart3,
} from 'lucide-react';
import { getWhatsAppUrl } from '../../utils/whatsappHelper';
import {
  safeNum,
  inrCompact,
  inrFull,
  shortDay,
  weekday,
  pctOf,
  Delta,
  Panel,
  Empty,
  Tile,
  Ring,
  LineChart,
  Columns,
  Donut,
  HBars,
  StackedRows,
  Funnel,
  PALETTE,
} from './dashCharts';
import './dashboardDetail.css';

export const DETAIL_SECTIONS = [
  { id: 'revenue', label: 'Revenue Goal', icon: Target, accent: '#2563EB' },
  { id: 'funnel', label: 'Conversion Funnel', icon: Users, accent: '#7C3AED' },
  { id: 'followups', label: 'Follow-up Velocity', icon: PhoneCall, accent: '#DB2777' },
  { id: 'pipeline', label: 'Open Pipeline', icon: Flame, accent: '#EA580C' },
];

const monthLabel = (m) => {
  const x = /^(\d{4})-(\d{2})$/.exec(m || '');
  if (!x) return m || '';
  return new Date(Number(x[1]), Number(x[2]) - 1, 1).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
};

const cleanName = (n) => String(n || '').replace(/\s*\(.*?\)\s*/g, ' ').trim() || 'Unassigned';

const STAGE_COLORS = {
  'New Lead': '#94A3B8',
  'Newly Contacted': '#0EA5E9',
  'Follow-up': '#7C3AED',
  Quotation: '#2563EB',
  Negotiation: '#EA580C',
  'Future Requirement': '#CA8A04',
  'Order Confirmed': '#059669',
  Lost: '#DC2626',
};
const stageColor = (s, i = 0) => STAGE_COLORS[s] || PALETTE[i % PALETTE.length];

/* ------------------------------------------------------------------ */
/* Takeaways: short, plain-language reads of the numbers               */
/* ------------------------------------------------------------------ */
const Takeaways = ({ items }) => {
  const list = items.filter(Boolean);
  if (list.length === 0) return null;
  return (
    <div className="dd-takeaways">
      <div className="dd-takeaways-title"><Lightbulb size={15} /> What the numbers say</div>
      <ul>
        {list.map((t, i) => (<li key={i}>{t}</li>))}
      </ul>
    </div>
  );
};

/* ------------------------------------------------------------------ */
/* 1. Revenue goal                                                      */
/* ------------------------------------------------------------------ */
const RevenueDetail = ({ m }) => {
  const kpi = m.kpi || {};
  const fc = m.forecast || {};
  const prev = m.previous || {};
  const ins = m.insights?.revenue || {};
  const days = safeNum(fc.daysInMonth) || (m.dailyTrend || []).length || 30;
  const target = safeNum(kpi.salesTarget);
  const actual = safeNum(kpi.actualSales);
  const achievement = safeNum(kpi.achievementPercent);
  const elapsed = fc.isCurrentMonth ? safeNum(fc.daysElapsed) : days;
  const elapsedPct = days > 0 ? (elapsed / days) * 100 : 0;

  const labels = Array.from({ length: days }, (_, i) => String(i + 1));
  const daily = (m.dailyTrend || []).map((d) => safeNum(d.sales));
  let run = 0;
  const cumActual = labels.map((_, i) => {
    run += daily[i] || 0;
    return i < elapsed ? run : null;
  });
  const pace = labels.map((_, i) => Math.round((target * (i + 1)) / days));
  let prevRun = 0;
  const cumPrev = labels.map((_, i) => {
    const row = (ins.previousDaily || [])[i];
    if (!row) return null;
    prevRun += safeNum(row.sales);
    return prevRun;
  });
  const hasPrev = cumPrev.some((v) => v);
  const rate = safeNum(fc.currentDailyRate);
  const projection = fc.isCurrentMonth && elapsed > 0 && elapsed < days
    ? labels.map((_, i) => (i >= elapsed - 1 ? Math.round(safeNum(cumActual[elapsed - 1]) + rate * (i - elapsed + 1)) : null))
    : null;

  const series = [
    { name: 'Target pace', color: '#94A3B8', data: pace, dashed: true, width: 2 },
    ...(hasPrev ? [{ name: `Last month`, color: '#C4B5FD', data: cumPrev, width: 2 }] : []),
    ...(projection ? [{ name: 'Projected', color: '#2563EB', data: projection, dashed: true, width: 2 }] : []),
    { name: 'Revenue so far', color: '#2563EB', data: cumActual, area: true, width: 3 },
  ];

  const remaining = Math.max(0, target - actual);
  const color = achievement >= 100 ? '#059669' : achievement >= elapsedPct * 0.9 ? '#2563EB' : achievement >= elapsedPct * 0.6 ? '#D97706' : '#DC2626';

  const dailyCols = (m.dailyTrend || []).map((d) => ({ label: String(Number(d.date.slice(8))), value: safeNum(d.sales) }));
  const types = (ins.byType || []).map((t, i) => ({ label: t.type, value: t.revenue, color: PALETTE[i % PALETTE.length] }));
  const sources = (m.leadSources || []).filter((s) => s.revenue > 0).map((s) => ({ label: s.source, value: s.revenue, sub: `${s.orders} order${s.orders === 1 ? '' : 's'} from ${s.leads} lead${s.leads === 1 ? '' : 's'}` }));
  const staff = (m.salespersonPerformance || []).filter((s) => s.sales > 0).map((s) => ({
    label: s.staff,
    value: s.sales,
    sub: s.targetDisabled ? `${s.orders} orders` : `${s.achieved}% of ${inrCompact(s.target)} target · ${s.orders} orders`,
    color: s.achieved >= 100 ? '#059669' : '#2563EB',
  }));

  const takeaways = [
    target > 0 && actual >= target ? `Target achieved — ${inrCompact(actual - target)} above goal.` : null,
    fc.isCurrentMonth && target > 0 && actual < target && fc.daysLeft > 0
      ? `You need ${inrCompact(fc.requiredDailyRate)} per day for the last ${fc.daysLeft} day${fc.daysLeft === 1 ? '' : 's'} to reach ${inrCompact(target)} (currently ${inrCompact(rate)}/day).`
      : null,
    fc.isCurrentMonth && fc.daysElapsed >= 3 && actual > 0 && target > 0
      ? `At this pace the month ends around ${inrCompact(fc.projectedSales)} — ${fc.projectedAchievement}% of target.`
      : null,
    safeNum(prev.actualSales) > 0
      ? `Revenue is ${actual >= prev.actualSales ? 'ahead of' : 'behind'} ${monthLabel(prev.month)} (${inrCompact(prev.actualSales)}) by ${inrCompact(Math.abs(actual - prev.actualSales))}.`
      : null,
    ins.bestDay ? `Best day so far: ${shortDay(ins.bestDay.date)} with ${inrCompact(ins.bestDay.sales)}. Sales happened on ${ins.activeDays} of ${elapsed} day${elapsed === 1 ? '' : 's'}.` : null,
    safeNum(m.insights?.pipeline?.byStage?.find((s) => s.status === 'Negotiation')?.value) > 0
      ? `${inrCompact(m.insights.pipeline.byStage.find((s) => s.status === 'Negotiation').value)} is in negotiation — closing it would move revenue to ${inrCompact(actual + m.insights.pipeline.byStage.find((s) => s.status === 'Negotiation').value)}.`
      : null,
  ];

  return (
    <>
      <div className="dd-hero">
        <Ring pct={achievement} color={color} size={150} stroke={15} label={`${achievement}%`} sub="of target" marker={fc.isCurrentMonth ? elapsedPct : null} />
        <div className="dd-hero-text">
          <span className="dd-eyebrow">Revenue so far</span>
          <div className="dd-hero-value">{inrFull(actual)}</div>
          <div className="dd-hero-sub">of {inrFull(target)} monthly target {safeNum(prev.actualSales) > 0 ? <Delta now={actual} before={prev.actualSales} suffix=" vs last month" /> : null}</div>
          {fc.isCurrentMonth ? <div className="dd-hero-note">The black tick on the ring marks where the month should be today ({Math.round(elapsedPct)}% elapsed).</div> : null}
        </div>
        <Takeaways items={takeaways} />
      </div>

      <div className="dd-tiles">
        <Tile label="Remaining to target" value={inrCompact(remaining)} sub={remaining === 0 ? 'target met' : `${100 - Math.min(100, achievement)}% to go`} icon={Target} tone={remaining === 0 ? 'good' : undefined} />
        <Tile label="Projected month-end" value={fc.isCurrentMonth ? inrCompact(fc.projectedSales) : inrCompact(actual)} sub={fc.isCurrentMonth ? `${fc.projectedAchievement}% of target` : 'final'} icon={TrendingUp} tone={fc.projectedAchievement >= 100 ? 'good' : fc.isCurrentMonth ? 'warn' : undefined} />
        <Tile label="Needed per day" value={fc.isCurrentMonth && fc.daysLeft > 0 ? inrCompact(fc.requiredDailyRate) : '—'} sub={fc.isCurrentMonth && fc.daysLeft > 0 ? `${fc.daysLeft} days left` : ''} icon={CalendarClock} />
        <Tile label="Orders closed" value={safeNum(kpi.orders)} delta={<Delta now={kpi.orders} before={prev.orders} />} icon={Receipt} />
        <Tile label="Average bill value" value={inrCompact(kpi.averageBillValue)} sub="per confirmed order" icon={IndianRupee} />
      </div>

      <div className="dd-grid">
        <Panel className="dd-span-2" title="Revenue vs target pace" hint="Cumulative revenue through the month — hover for exact values" icon={TrendingUp} accent="#2563EB">
          {actual === 0 && !hasPrev ? <Empty>No revenue recorded yet for this month.</Empty> : <LineChart series={series} labels={labels} tickEvery={5} />}
        </Panel>

        <Panel title="Daily revenue" hint="What was billed each day" icon={BarChart3} accent="#2563EB">
          {actual === 0 ? <Empty>Nothing billed yet this month.</Empty> : <Columns data={dailyCols} height={200} labelEvery={days > 20 ? 5 : 2} highlight={(d) => (d.value > 0 ? '#2563EB' : '#CBD5E1')} />}
        </Panel>

        <Panel title="Revenue by customer type" hint="Who is buying" icon={PieChart} accent="#7C3AED">
          {types.length === 0 ? <Empty>No confirmed orders yet.</Empty> : <Donut slices={types} center={inrCompact(actual)} centerSub="revenue" format={inrCompact} />}
        </Panel>

        <Panel title="Sales executive contribution" hint="Revenue billed and target achieved" icon={Award} accent="#059669">
          {staff.length === 0 ? <Empty>No sales billed by staff yet.</Empty> : <HBars rows={staff} />}
        </Panel>

        <Panel title="Revenue by lead source" hint="Where winning customers come from" icon={Users} accent="#EA580C">
          {sources.length === 0 ? <Empty>No revenue attributed to a lead source yet.</Empty> : <HBars rows={sources} showShare />}
        </Panel>

        <Panel className="dd-span-2" title="Biggest confirmed orders" hint="Top deals closed this month" icon={Receipt} accent="#059669">
          {(ins.topWins || []).length === 0 ? <Empty>No orders closed yet.</Empty> : (
            <table className="dd-table">
              <thead><tr><th>#</th><th>Customer</th><th>Type</th><th>Billed by</th><th>Date</th><th className="r">Order value</th></tr></thead>
              <tbody>
                {ins.topWins.map((w, i) => (
                  <tr key={`${w.customerId}-${i}`}>
                    <td className="muted">{i + 1}</td>
                    <td><strong>{w.customerName}</strong></td>
                    <td>{w.customerType || '—'}</td>
                    <td>{cleanName(w.salesperson)}</td>
                    <td>{shortDay(w.date)}</td>
                    <td className="r"><strong>{inrFull(w.orderValue)}</strong></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Panel>
      </div>
    </>
  );
};

/* ------------------------------------------------------------------ */
/* 2. Conversion funnel                                                 */
/* ------------------------------------------------------------------ */
const FunnelDetail = ({ m }) => {
  const kpi = m.kpi || {};
  const prev = m.previous || {};
  const ins = m.insights?.funnel || {};
  const w = safeNum(kpi.crmVisits ?? kpi.totalWalkins);
  const q = safeNum(kpi.crmQuotes ?? kpi.quotations);
  const o = safeNum(kpi.convertedVisits ?? kpi.orders);
  const stages = [
    { label: 'Walk-ins / leads', value: w, color: '#2563EB', note: 'everyone who came in or enquired' },
    { label: 'Quotations shared', value: q, color: '#7C3AED', note: w > 0 ? `${pctOf(q, w)}% of leads` : '' },
    { label: 'Orders won', value: o, color: '#059669', note: q > 0 ? `${pctOf(o, q)}% of quotations` : '' },
  ];

  const walkCols = (m.dailyTrend || []).map((d) => ({ label: String(Number(d.date.slice(8))), value: safeNum(d.walkins) }));
  const types = (ins.byType || []).map((t) => ({ ...t, conv: pctOf(t.orders, t.leads), quoteRate: pctOf(t.quotes, t.leads) }));
  const bestType = [...types].filter((t) => t.leads >= 2).sort((a, b) => b.conv - a.conv)[0];
  const sources = (m.leadSources || []).map((s) => ({
    label: s.source,
    value: pctOf(s.orders, s.leads),
    sub: `${s.orders} orders from ${s.leads} lead${s.leads === 1 ? '' : 's'}`,
  }));
  const bestSource = [...(m.leadSources || [])].filter((s) => s.leads >= 2).sort((a, b) => pctOf(b.orders, b.leads) - pctOf(a.orders, a.leads))[0];
  const cohort = (ins.cohortStatus || []).map((c, i) => ({ label: c.status, value: c.count, color: stageColor(c.status, i) }));
  const lost = (m.lostReasons || []).map((l) => ({ label: l.reason, value: l.count, sub: l.value > 0 ? `${inrCompact(l.value)} quoted` : '' }));
  const staff = (m.salespersonPerformance || []).filter((s) => s.quotes > 0 || s.orders > 0).map((s) => ({
    label: s.staff,
    value: s.conversion,
    sub: `${s.orders} order${s.orders === 1 ? '' : 's'} from ${s.quotes} quotation${s.quotes === 1 ? '' : 's'}`,
    color: s.conversion >= 30 ? '#059669' : '#7C3AED',
  }));

  const biggestDrop = w > 0 && q < w * 0.5 ? 'Fewer than half of leads receive a quotation — following up faster on new walk-ins could lift this.' : null;
  const takeaways = [
    w > 0 ? `${pctOf(o, w)}% of ${w} lead${w === 1 ? '' : 's'} became an order${safeNum(prev.conversionRate) > 0 ? ` (last month: ${prev.conversionRate}%)` : ''}.` : null,
    biggestDrop,
    q > 0 && pctOf(o, q) < 25 ? `Only ${pctOf(o, q)}% of quotations convert — review pricing and follow-up discipline on open quotations.` : null,
    bestType && bestType.conv > 0 ? `${bestType.type} converts best (${bestType.conv}% of ${bestType.leads} leads).` : null,
    bestSource && pctOf(bestSource.orders, bestSource.leads) > 0 ? `${bestSource.source} is the strongest lead source at ${pctOf(bestSource.orders, bestSource.leads)}% conversion.` : null,
    (m.lostSalesSummary?.totalLostDeals || 0) > 0 ? `${m.lostSalesSummary.totalLostDeals} deal${m.lostSalesSummary.totalLostDeals === 1 ? '' : 's'} lost this month worth ${inrCompact(m.lostSalesSummary.totalLostValue)}.` : null,
  ];

  return (
    <>
      <div className="dd-hero dd-hero-funnel">
        <Ring pct={safeNum(kpi.conversionRate)} color="#7C3AED" size={150} stroke={15} label={`${safeNum(kpi.conversionRate)}%`} sub="lead → order" />
        <div className="dd-hero-text">
          <span className="dd-eyebrow">Overall conversion</span>
          <div className="dd-hero-value">{o} <small>of {w} leads</small></div>
          <div className="dd-hero-sub">{safeNum(prev.conversionRate) > 0 || safeNum(prev.walkins) > 0 ? <Delta now={kpi.conversionRate} before={prev.conversionRate} suffix=" vs last month" /> : 'First month with data'}</div>
        </div>
        <Takeaways items={takeaways} />
      </div>

      <div className="dd-tiles">
        <Tile label="Walk-ins / leads" value={w} delta={<Delta now={w} before={prev.walkins} />} icon={Users} />
        <Tile label="Quotations" value={q} delta={<Delta now={q} before={prev.quotations} />} sub={w > 0 ? `${pctOf(q, w)}% of leads` : ''} icon={Receipt} />
        <Tile label="Orders won" value={o} delta={<Delta now={o} before={prev.orders} />} sub={q > 0 ? `${pctOf(o, q)}% of quotes` : ''} icon={Award} tone={o > 0 ? 'good' : undefined} />
        <Tile label="Quote rate" value={`${safeNum(kpi.quoteRate)}%`} sub="leads receiving a quote" icon={Percent} />
        <Tile label="Lost deals" value={safeNum(m.lostSalesSummary?.totalLostDeals)} sub={inrCompact(m.lostSalesSummary?.totalLostValue)} icon={AlertTriangle} tone={safeNum(m.lostSalesSummary?.totalLostDeals) > 0 ? 'bad' : undefined} />
      </div>

      <div className="dd-grid">
        <Panel title="Sales funnel" hint="How leads move to orders this month" icon={Layers} accent="#7C3AED">
          {w + q + o === 0 ? <Empty>No funnel activity recorded yet.</Empty> : <Funnel stages={stages} />}
        </Panel>

        <Panel title="Daily lead flow" hint="New walk-ins and enquiries per day" icon={BarChart3} accent="#2563EB">
          <Columns data={walkCols} height={210} format={(v) => String(Math.round(v))} minMax={4} labelEvery={walkCols.length > 20 ? 5 : 2} highlight={(d) => (d.value > 0 ? '#7C3AED' : '#CBD5E1')} />
        </Panel>

        <Panel className="dd-span-2" title="Conversion by customer type" hint="Which kind of customer actually buys" icon={Users} accent="#059669">
          {types.length === 0 ? <Empty>No leads this month.</Empty> : (
            <table className="dd-table">
              <thead><tr><th>Customer type</th><th className="r">Leads</th><th className="r">Quotes</th><th className="r">Orders</th><th>Conversion</th><th className="r">Revenue</th></tr></thead>
              <tbody>
                {types.map((t) => (
                  <tr key={t.type}>
                    <td><strong>{t.type}</strong></td>
                    <td className="r">{t.leads}</td>
                    <td className="r">{t.quotes}</td>
                    <td className="r">{t.orders}</td>
                    <td>
                      <div className="dd-mini-bar"><div style={{ width: `${Math.min(100, t.conv)}%`, backgroundColor: t.conv >= 25 ? '#059669' : '#7C3AED' }} /><b>{t.conv}%</b></div>
                    </td>
                    <td className="r">{t.revenue > 0 ? inrCompact(t.revenue) : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Panel>

        <Panel title="Where this month's leads stand now" hint="Current stage of every lead that arrived this month" icon={PieChart} accent="#7C3AED">
          {cohort.length === 0 ? <Empty>No leads this month.</Empty> : <Donut slices={cohort} center={w} centerSub="leads" />}
        </Panel>

        <Panel title="Conversion by lead source" hint="Share of leads that became orders" icon={Users} accent="#EA580C">
          {sources.length === 0 ? <Empty>No lead-source data yet.</Empty> : <HBars rows={sources} format={(v) => `${v}%`} color="#EA580C" />}
        </Panel>

        <Panel title="Staff conversion" hint="Share of this month’s visits that converted" icon={Award} accent="#059669">
          {staff.length === 0 ? <Empty>No quotations by staff yet.</Empty> : <HBars rows={staff} format={(v) => `${v}%`} />}
        </Panel>

        <Panel title="Why deals were lost" hint="Top reasons logged in Lost Sales Intel" icon={AlertTriangle} accent="#DC2626">
          {lost.length === 0 ? <Empty>No lost deals logged this month.</Empty> : <HBars rows={lost} format={(v) => `${v} deal${v === 1 ? '' : 's'}`} color="#DC2626" />}
        </Panel>
      </div>
    </>
  );
};

/* ------------------------------------------------------------------ */
/* 3. Follow-up velocity                                                */
/* ------------------------------------------------------------------ */
const FollowupDetail = ({ m }) => {
  const kpi = m.kpi || {};
  const ins = m.insights?.followups || {};
  const overdue = safeNum(kpi.overdueFollowups);
  const pending = safeNum(kpi.pendingFollowups);
  const total = overdue + pending;
  const onTrack = total > 0 ? Math.round((pending / total) * 100) : 100;

  const aging = (ins.overdueBuckets || []).map((b, i) => ({ label: b.label, value: b.count, color: ['#FBBF24', '#F59E0B', '#EA580C', '#DC2626'][i] }));
  const upcoming = (ins.upcoming || []).map((d, i) => ({ label: i === 0 ? 'Today' : weekday(d.date), value: d.count, color: i === 0 ? '#DB2777' : '#7C3AED' }));
  const staff = (ins.byStaff || []).map((s) => ({ label: s.staff, overdue: s.overdue, upcoming: s.upcoming, unscheduled: s.unscheduled }));
  const heaviest = (ins.byStaff || [])[0];
  const oldest = (ins.overdueList || [])[0];
  const busiestDay = [...(ins.upcoming || [])].sort((a, b) => b.count - a.count)[0];

  const takeaways = [
    overdue > 0 ? `${overdue} lead${overdue === 1 ? ' is' : 's are'} overdue, holding ${inrCompact(ins.overdueValue)} of quoted value.` : 'Every active follow-up is on schedule. 🎉',
    oldest ? `Oldest overdue: ${oldest.customerName} — ${oldest.daysOverdue} day${oldest.daysOverdue === 1 ? '' : 's'} late (${inrCompact(oldest.quotationValue)}).` : null,
    heaviest && heaviest.overdue > 0 ? `${heaviest.staff} has the most overdue follow-ups (${heaviest.overdue}).` : null,
    safeNum(ins.unscheduled) > 0 ? `${ins.unscheduled} open lead${ins.unscheduled === 1 ? ' has' : 's have'} no follow-up date — they can be forgotten.` : null,
    busiestDay && busiestDay.count > 0 ? `Busiest upcoming day: ${busiestDay.date === m.todayStr ? 'today' : `${weekday(busiestDay.date)} ${shortDay(busiestDay.date)}`} with ${busiestDay.count} call${busiestDay.count === 1 ? '' : 's'} due.` : null,
  ];

  return (
    <>
      <div className="dd-hero dd-hero-follow">
        <Ring pct={onTrack} color={overdue === 0 ? '#059669' : onTrack >= 70 ? '#2563EB' : '#DC2626'} size={150} stroke={15} label={`${onTrack}%`} sub="on schedule" />
        <div className="dd-hero-text">
          <span className="dd-eyebrow">Follow-up health</span>
          <div className="dd-hero-value">{overdue} <small>overdue</small></div>
          <div className="dd-hero-sub">{pending} upcoming or in progress · {safeNum(ins.dueToday)} due today</div>
        </div>
        <Takeaways items={takeaways} />
      </div>

      <div className="dd-tiles">
        <Tile label="Overdue" value={overdue} sub={overdue > 0 ? `${inrCompact(ins.overdueValue)} at stake` : 'all caught up'} icon={AlertTriangle} tone={overdue > 0 ? 'bad' : 'good'} />
        <Tile label="Due today" value={safeNum(ins.dueToday)} sub="calls & visits" icon={Clock} tone={safeNum(ins.dueToday) > 0 ? 'warn' : undefined} />
        <Tile label="Pending / upcoming" value={pending} sub="not yet due" icon={CalendarClock} />
        <Tile label="No follow-up date" value={safeNum(ins.unscheduled)} sub="need scheduling" icon={AlertTriangle} tone={safeNum(ins.unscheduled) > 0 ? 'warn' : undefined} />
        <Tile label="Oldest overdue" value={oldest ? `${oldest.daysOverdue}d` : '—'} sub={oldest ? oldest.customerName : 'none'} icon={Flame} />
      </div>

      <div className="dd-grid">
        <Panel title="How late are overdue follow-ups?" hint="Overdue leads grouped by days past due" icon={AlertTriangle} accent="#DC2626">
          {overdue === 0 ? <Empty>Nothing is overdue.</Empty> : <Columns data={aging} height={200} format={(v) => String(Math.round(v))} minMax={4} />}
        </Panel>

        <Panel title="Next 7 days" hint="Follow-ups scheduled per day — spot overloaded days" icon={CalendarClock} accent="#7C3AED">
          {upcoming.every((u) => u.value === 0) ? <Empty>No follow-ups scheduled in the next 7 days.</Empty> : <Columns data={upcoming} height={200} format={(v) => String(Math.round(v))} minMax={4} />}
        </Panel>

        <Panel className="dd-span-2" title="Follow-up workload by executive" hint="Open leads per person, split by status" icon={Award} accent="#DB2777">
          {staff.length === 0 ? <Empty>No open leads.</Empty> : (
            <StackedRows
              rows={staff}
              parts={[
                { key: 'overdue', label: 'Overdue', color: '#DC2626' },
                { key: 'upcoming', label: 'Scheduled', color: '#7C3AED' },
                { key: 'unscheduled', label: 'No date set', color: '#CBD5E1' },
              ]}
            />
          )}
        </Panel>

        <Panel className="dd-span-2" title="Most overdue leads" hint="Contact these first" icon={PhoneCall} accent="#DC2626">
          {(ins.overdueList || []).length === 0 ? <Empty>No overdue follow-ups.</Empty> : (
            <table className="dd-table">
              <thead><tr><th>Customer</th><th>Stage</th><th>Owner</th><th>Due</th><th>Late by</th><th className="r">Value</th><th className="r">Contact</th></tr></thead>
              <tbody>
                {ins.overdueList.map((l) => (
                  <tr key={l.customerId}>
                    <td><strong>{l.customerName}</strong></td>
                    <td><span className="dd-chip" style={{ color: stageColor(l.status), backgroundColor: `${stageColor(l.status)}18` }}>{l.status}</span></td>
                    <td>{cleanName(l.salesperson)}</td>
                    <td>{shortDay(l.nextFollowUp)}</td>
                    <td><span className="dd-late">{l.daysOverdue}d</span></td>
                    <td className="r">{l.quotationValue > 0 ? inrCompact(l.quotationValue) : '—'}</td>
                    <td className="r">
                      {l.phone ? (
                        <span className="dd-contact">
                          <a href={`tel:${l.phone}`} title={`Call ${l.phone}`} aria-label={`Call ${l.customerName}`}><Phone size={13} /></a>
                          <a href={getWhatsAppUrl(l.phone, l)} target="_blank" rel="noopener noreferrer" title="WhatsApp" aria-label={`WhatsApp ${l.customerName}`}><MessageSquare size={13} /></a>
                        </span>
                      ) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Panel>
      </div>
    </>
  );
};

/* ------------------------------------------------------------------ */
/* 4. Open pipeline                                                     */
/* ------------------------------------------------------------------ */
const PipelineDetail = ({ m }) => {
  const kpi = m.kpi || {};
  const ins = m.insights?.pipeline || {};
  const total = safeNum(kpi.totalPipelineValue);
  const hot = Math.min(safeNum(kpi.hotPipelineValue), total);
  const other = Math.max(0, total - hot);
  const count = safeNum(ins.openDeals);
  const avg = count > 0 ? Math.round(total / count) : 0;
  const quotedCount = Math.max(0, count - safeNum(ins.unquoted));

  const stages = (ins.byStage || []).map((s, i) => ({ label: s.status, value: s.value, count: s.count, color: stageColor(s.status, i) }));
  const staff = (ins.byStaff || []).map((s) => ({ label: s.staff, hot: s.hot, other: Math.max(0, s.value - s.hot) }));
  const types = (ins.byType || []).map((t, i) => ({ label: t.type, value: t.value, color: PALETTE[i % PALETTE.length] }));
  const aging = (ins.aging || []).map((b, i) => ({ label: b.label, value: b.value, color: ['#34D399', '#FBBF24', '#F97316', '#DC2626'][i] }));
  const stale = (ins.aging || []).slice(2).reduce((a, b) => a + safeNum(b.value), 0);
  const biggestStage = [...stages].sort((a, b) => b.value - a.value)[0];

  const takeaways = [
    total > 0 ? `${inrCompact(total)} is open across ${count} deal${count === 1 ? '' : 's'}; ${pctOf(hot, total)}% (${inrCompact(hot)}) is hot (in negotiation or ₹1L+).` : 'No open quoted value right now.',
    biggestStage && biggestStage.value > 0 ? `Most value sits at "${biggestStage.label}" — ${inrCompact(biggestStage.value)} across ${biggestStage.count} deal${biggestStage.count === 1 ? '' : 's'}.` : null,
    safeNum(ins.top5Share) >= 50 ? `Concentration risk: the top 5 deals make up ${ins.top5Share}% of the pipeline.` : null,
    stale > 0 ? `${inrCompact(stale)} has been open for over 30 days — worth a push or a clean-up.` : null,
    safeNum(ins.unquoted) > 0 ? `${ins.unquoted} open lead${ins.unquoted === 1 ? ' has' : 's have'} no quotation value yet.` : null,
    safeNum(kpi.averageBillValue) > 0 && total > 0 ? `At the current average bill (${inrCompact(kpi.averageBillValue)}), this pipeline is about ${Math.round(total / kpi.averageBillValue)} orders' worth.` : null,
  ];

  return (
    <>
      <div className="dd-hero dd-hero-pipeline">
        <Ring pct={pctOf(hot, total)} color="#EA580C" size={150} stroke={15} label={`${pctOf(hot, total)}%`} sub="hot deals" />
        <div className="dd-hero-text">
          <span className="dd-eyebrow">Open pipeline value</span>
          <div className="dd-hero-value">{inrFull(total)}</div>
          <div className="dd-hero-sub">{count} open deal{count === 1 ? '' : 's'} · {quotedCount} quoted</div>
        </div>
        <Takeaways items={takeaways} />
      </div>

      <div className="dd-tiles">
        <Tile label="Hot pipeline" value={inrCompact(hot)} sub="negotiation or ₹1L+" icon={Flame} tone="warn" />
        <Tile label="Other open value" value={inrCompact(other)} sub="earlier stages" icon={Layers} />
        <Tile label="Open deals" value={count} sub={`${safeNum(ins.unquoted)} not yet quoted`} icon={Users} />
        <Tile label="Average deal size" value={inrCompact(avg)} sub="open value ÷ deals" icon={IndianRupee} />
        <Tile label="Top-5 concentration" value={`${safeNum(ins.top5Share)}%`} sub="of pipeline value" icon={PieChart} tone={safeNum(ins.top5Share) >= 60 ? 'warn' : undefined} />
      </div>

      <div className="dd-grid">
        <Panel title="Pipeline by stage" hint="Quoted value waiting at each stage" icon={Layers} accent="#EA580C">
          {stages.length === 0 ? <Empty>No open deals.</Empty> : (
            <HBars rows={stages.map((s) => ({ label: s.label, value: s.value, color: s.color, sub: `${s.count} deal${s.count === 1 ? '' : 's'}` }))} showShare />
          )}
        </Panel>

        <Panel title="Hot vs other" hint="How much is close to closing" icon={Flame} accent="#EA580C">
          {total === 0 ? <Empty>No open value.</Empty> : (
            <Donut slices={[{ label: 'Hot (negotiation / ₹1L+)', value: hot, color: '#EA580C' }, { label: 'Other open', value: other, color: '#FDBA74' }]} center={inrCompact(total)} centerSub="open" format={inrCompact} />
          )}
        </Panel>

        <Panel title="How long deals have been open" hint="Pipeline value by age since the lead arrived" icon={Clock} accent="#CA8A04">
          {total === 0 ? <Empty>No open deals.</Empty> : <Columns data={aging} height={200} />}
        </Panel>

        <Panel title="Pipeline by customer type" hint="Which segment holds the value" icon={PieChart} accent="#7C3AED">
          {types.length === 0 ? <Empty>No open deals.</Empty> : <Donut slices={types} center={count} centerSub="deals" format={inrCompact} />}
        </Panel>

        <Panel className="dd-span-2" title="Pipeline by executive" hint="Hot and other open value per person" icon={Award} accent="#2563EB">
          {staff.length === 0 ? <Empty>No open deals.</Empty> : (
            <StackedRows
              rows={staff}
              parts={[{ key: 'hot', label: 'Hot', color: '#EA580C' }, { key: 'other', label: 'Other', color: '#FED7AA' }]}
              format={inrCompact}
            />
          )}
        </Panel>

        <Panel className="dd-span-2" title="Biggest open deals" hint="The ten deals worth the most — close these first" icon={Flame} accent="#EA580C">
          {(ins.topDeals || []).length === 0 ? <Empty>No open deals with a quotation value.</Empty> : (
            <table className="dd-table">
              <thead><tr><th>#</th><th>Customer</th><th>Stage</th><th>Owner</th><th>Next follow-up</th><th className="r">Value</th></tr></thead>
              <tbody>
                {ins.topDeals.map((d, i) => (
                  <tr key={`${d.customerId}-${i}`}>
                    <td className="muted">{i + 1}</td>
                    <td><strong>{d.customerName}</strong>{d.hot ? <span className="dd-hot">HOT</span> : null}</td>
                    <td><span className="dd-chip" style={{ color: stageColor(d.status), backgroundColor: `${stageColor(d.status)}18` }}>{d.status}</span></td>
                    <td>{cleanName(d.salesperson)}</td>
                    <td>{d.nextFollowUp ? shortDay(d.nextFollowUp) : <span className="muted">not set</span>}</td>
                    <td className="r"><strong>{inrFull(d.quotationValue)}</strong></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Panel>
      </div>
    </>
  );
};

/* ------------------------------------------------------------------ */

const ACTIONS = {
  revenue: { view: 'wins', label: 'View confirmed orders' },
  funnel: { view: 'deals', label: 'Open customer list' },
  followups: { view: 'overdue', label: 'Open follow-up sheet' },
  pipeline: { view: 'deals', label: 'View open deals' },
};

export const DashboardDetailModal = ({ kind, onKindChange, metrics, onClose: onCloseNow, onViewAll }) => {
  // Play the exit animation before the parent unmounts the dialog
  const [closing, setClosing] = useState(false);
  const closeTimer = useRef(null);
  const onClose = useCallback(() => {
    if (closeTimer.current) return;
    setClosing(true);
    closeTimer.current = setTimeout(onCloseNow, 180);
  }, [onCloseNow]);
  useEffect(() => () => clearTimeout(closeTimer.current), []);

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [onClose]);

  const section = DETAIL_SECTIONS.find((s) => s.id === kind) || DETAIL_SECTIONS[0];
  const SectionIcon = section.icon;
  const action = ACTIONS[section.id];

  const body = useMemo(() => {
    if (!metrics) return null;
    switch (section.id) {
      case 'funnel': return <FunnelDetail m={metrics} />;
      case 'followups': return <FollowupDetail m={metrics} />;
      case 'pipeline': return <PipelineDetail m={metrics} />;
      default: return <RevenueDetail m={metrics} />;
    }
  }, [metrics, section.id]);

  return createPortal(
    <div className={`dd-backdrop${closing ? ' is-closing' : ''}`} onClick={onClose} role="presentation">
      <div className="dd-modal" role="dialog" aria-modal="true" aria-label={`${section.label} details`} onClick={(e) => e.stopPropagation()}>
        <header className="dd-head" style={{ '--dd-accent': section.accent }}>
          <div className="dd-head-main">
            <span className="dd-head-icon" style={{ backgroundColor: `${section.accent}18`, color: section.accent }}><SectionIcon size={20} /></span>
            <div>
              <h3>{section.label}</h3>
              <p>{monthLabel(metrics?.month)} · detailed breakdown</p>
            </div>
          </div>
          <div className="dd-head-actions">
            {onViewAll && action ? (
              <button type="button" className="dd-btn" onClick={() => { onCloseNow(); onViewAll(action.view); }}>
                {action.label} <ArrowUpRight size={14} />
              </button>
            ) : null}
            <button type="button" className="dd-close" onClick={onClose} aria-label="Close details"><X size={18} /></button>
          </div>
        </header>

        <nav className="dd-tabs" aria-label="Dashboard sections">
          {DETAIL_SECTIONS.map((s) => {
            const Icon = s.icon;
            return (
              <button
                key={s.id}
                type="button"
                className={`dd-tab ${s.id === section.id ? 'is-active' : ''}`}
                style={{ '--dd-accent': s.accent }}
                onClick={() => onKindChange(s.id)}
              >
                <Icon size={15} /> {s.label}
              </button>
            );
          })}
        </nav>

        <div className="dd-body" key={section.id}>{body}</div>
      </div>
    </div>,
    document.body
  );
};
