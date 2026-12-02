import React from 'react';
import {
  Sparkles,
  Printer,
  Target,
  IndianRupee,
  Users,
  Percent,
  ShieldAlert,
  Wallet,
  CheckCircle2,
  Lightbulb,
  Building2,
  ListChecks,
  TrendingDown,
  Filter,
  UserCheck,
  Info,
  FileCheck2,
} from 'lucide-react';
import { Panel, Tile, Ring, HBars, Funnel, Delta, Empty, inrCompact, inrFull, safeNum, pctOf } from '../dashboard/dashCharts';
import '../dashboard/dashboardDetail.css';
import './aiReport.css';

const fmtDate = (d) =>
  d ? new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '';

const periodLabel = (report) => {
  if (!report?.period) return '';
  if (report.reportType === 'yearly') return `Year ${report.period}`;
  const [y, m] = String(report.period).split('-');
  if (!y || !m) return report.period;
  return new Date(Number(y), Number(m) - 1, 1).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
};

const splitLines = (text) =>
  String(text || '')
    .split(/\n+/)
    .map((t) => t.replace(/^[\s•\-*\d.)]+/, '').trim())
    .filter(Boolean);

const pctNum = (v) => safeNum(String(v ?? '').replace('%', ''));

const ACCENTS = ['#2563EB', '#059669', '#D97706', '#DC2626', '#7C3AED'];

export const AiReportViewer = ({ report, onPrint }) => {
  const m = report.metrics || {};
  const snap = report.snapshot || null;
  const c = report.content || {};

  const target = snap?.target?.targetRevenue || 0;
  const achieved = snap?.target?.achievementPct ?? (target > 0 ? pctOf(m.totalRevenue, target) : 0);
  const prev = snap?.previous || null;
  const funnel = snap?.funnel;
  const lost = snap?.lost;

  const overviewLines = splitLines(c.showroomOverview || report.summary);
  const strengths = Array.isArray(c.strengths) ? c.strengths : [];
  const areas = Array.isArray(c.areasToImprove) ? c.areasToImprove : [];
  const causes = Array.isArray(c.rootCauses) ? c.rootCauses : [];
  const competitors = Array.isArray(c.competitorAnalysis) ? c.competitorAnalysis : [];
  const services = Array.isArray(c.serviceImprovements) ? c.serviceImprovements : [];
  const inclusions = Array.isArray(c.proposalInclusions) ? c.proposalInclusions : [];
  const roadmap = Array.isArray(c.actionRoadmap) ? c.actionRoadmap : [];
  const staffNote = typeof c.staffPerformance === 'string' ? c.staffPerformance : '';
  const staffRows = (snap?.staff || []).slice().sort((a, b) => safeNum(b.revenueGenerated) - safeNum(a.revenueGenerated));

  return (
    <div id="printable-ai-report" className="ar-report">
      {/* Header */}
      <header className="ar-head">
        <div className="ar-head-main">
          <div className="ar-badges">
            <span className="ar-badge ar-badge-brand">{report.reportType === 'yearly' ? 'Annual audit' : 'Monthly report'}</span>
            <span className="ar-badge">{periodLabel(report)}</span>
            {report.createdAt && <span className="ar-meta">Generated {fmtDate(report.createdAt)}</span>}
            {report.generatedBy && <span className="ar-meta">· {report.generatedBy}</span>}
          </div>
          <h1>{report.title || 'Showroom Business Report'}</h1>
          {report.summary && <p className="ar-summary">{report.summary}</p>}
        </div>
        <button type="button" className="ar-print" onClick={onPrint}>
          <Printer size={14} /> Print / PDF
        </button>
      </header>

      {/* KPI tiles */}
      <div className="dd-tiles">
        <Tile
          label="Revenue"
          icon={IndianRupee}
          tone={target > 0 ? (achieved >= 100 ? 'good' : achieved >= 60 ? 'warn' : 'bad') : undefined}
          value={inrCompact(m.totalRevenue)}
          sub={target > 0 ? `${achieved}% of ${inrCompact(target)} target` : `${safeNum(m.totalOrders)} orders`}
          delta={prev ? <Delta now={m.totalRevenue} before={prev.prevRevenue} /> : null}
        />
        <Tile
          label="Orders"
          icon={FileCheck2}
          value={safeNum(m.totalOrders)}
          sub={snap?.ops?.avgOrderValue ? `Avg ${inrCompact(snap.ops.avgOrderValue)} per order` : 'Closed orders'}
          delta={prev ? <Delta now={m.totalOrders} before={prev.prevOrders} /> : null}
        />
        <Tile
          label="Walk-ins"
          icon={Users}
          value={safeNum(m.totalWalkins)}
          sub={`${safeNum(m.totalQuotes)} quotations`}
          delta={prev ? <Delta now={m.totalWalkins} before={prev.prevWalkins} /> : null}
        />
        <Tile
          label="Conversion"
          icon={Percent}
          value={m.conversionRate || '0%'}
          sub={prev ? `Was ${prev.prevConversionRate}` : `${safeNum(m.repeatCustomersCount)} repeat clients`}
        />
        <Tile
          label="Lost revenue"
          icon={ShieldAlert}
          tone={safeNum(m.totalLostValue) > 0 ? 'bad' : undefined}
          value={inrCompact(m.totalLostValue)}
          sub={`${safeNum(m.totalLostDeals)} deals dropped`}
          delta={prev ? <Delta now={m.totalLostValue} before={prev.prevLostValue} invert /> : null}
        />
        {snap?.pipeline && (
          <Tile
            label="Open pipeline"
            icon={Wallet}
            value={inrCompact(snap.pipeline.openValue)}
            sub={`${safeNum(snap.pipeline.openCount)} leads · ${safeNum(snap.pipeline.overdueFollowups)} overdue`}
            tone={snap.pipeline.overdueFollowups > 0 ? 'warn' : undefined}
          />
        )}
      </div>

      {/* Overview + target */}
      <div className="ar-split">
        <Panel title="Executive overview" icon={Sparkles} accent="#7C3AED" hint="What the numbers say, in plain words">
          {overviewLines.length ? (
            <ol className="ar-overview">
              {overviewLines.map((line, i) => (
                <li key={i}>
                  <span>{i + 1}</span>
                  <p>{line}</p>
                </li>
              ))}
            </ol>
          ) : (
            <Empty>No overview was generated.</Empty>
          )}
          {strengths.length > 0 && (
            <div className="ar-wins">
              <h5><CheckCircle2 size={14} /> Key wins</h5>
              <ul>
                {strengths.map((s, i) => (
                  <li key={i}>{s}</li>
                ))}
              </ul>
            </div>
          )}
        </Panel>

        {target > 0 && (
          <Panel title="Revenue vs target" icon={Target} accent="#059669" hint={report.reportType === 'yearly' ? 'Annual showroom target' : 'Monthly showroom target'}>
            <div className="ar-target">
              <Ring
                pct={achieved}
                color={achieved >= 100 ? '#059669' : achieved >= 60 ? '#D97706' : '#DC2626'}
                label={`${achieved}%`}
                sub="achieved"
                size={140}
              />
              <dl>
                <div><dt>Achieved</dt><dd>{inrFull(m.totalRevenue)}</dd></div>
                <div><dt>Target</dt><dd>{inrFull(target)}</dd></div>
                <div>
                  <dt>{target > safeNum(m.totalRevenue) ? 'Shortfall' : 'Surplus'}</dt>
                  <dd className={target > safeNum(m.totalRevenue) ? 'ar-neg' : 'ar-pos'}>
                    {inrFull(Math.abs(target - safeNum(m.totalRevenue)))}
                  </dd>
                </div>
                {prev && (
                  <div><dt>Previous ({prev.prevPeriod})</dt><dd>{inrFull(prev.prevRevenue)}</dd></div>
                )}
              </dl>
            </div>
          </Panel>
        )}
      </div>

      {/* Funnel + lost reasons */}
      {(funnel || lost) && (
        <div className="dd-grid">
          {funnel && (
            <Panel title="Sales funnel" icon={Filter} accent="#2563EB" hint={`Walk-in → quote ${funnel.visitToQuote} · quote → order ${funnel.quoteToOrder}`}>
              {funnel.walkins > 0 ? (
                <Funnel
                  stages={[
                    { label: 'Walk-ins', value: funnel.walkins, color: '#2563EB' },
                    { label: 'Quotations', value: funnel.quotes, color: '#7C3AED' },
                    { label: 'Orders', value: funnel.orders, color: '#059669' },
                  ]}
                />
              ) : (
                <Empty>No walk-in data for this period.</Empty>
              )}
            </Panel>
          )}
          {lost && (
            <Panel title="Why deals were lost" icon={TrendingDown} accent="#DC2626" hint="Lost value by reason">
              {lost.reasons?.length ? (
                <HBars
                  color="#DC2626"
                  showShare
                  rows={lost.reasons.map((r) => ({ label: r.reason, value: r.totalLostValue, sub: `${r.count} deal${r.count === 1 ? '' : 's'}` }))}
                />
              ) : (
                <Empty>No lost sales were recorded.</Empty>
              )}
            </Panel>
          )}
          {lost?.competitors?.length > 0 && (
            <Panel title="Competitors winning deals" icon={Building2} accent="#EA580C" hint="Value lost to each dealer">
              <HBars
                color="#EA580C"
                rows={lost.competitors.map((x) => ({
                  label: x.competitor,
                  value: x.totalValue,
                  sub: `${x.count} deal${x.count === 1 ? '' : 's'} · avg price gap ${inrCompact(x.avgPriceDifference)}`,
                }))}
              />
            </Panel>
          )}
          {lost?.products?.length > 0 && (
            <Panel title="Product categories lost" icon={ShieldAlert} accent="#CA8A04" hint="Where the lost revenue sits">
              <HBars
                color="#CA8A04"
                rows={lost.products.map((p) => ({ label: p.product, value: p.totalLostValue, sub: `${p.dealsAffected} deal${p.dealsAffected === 1 ? '' : 's'}` }))}
              />
            </Panel>
          )}
        </div>
      )}

      {/* Staff */}
      {(staffRows.length > 0 || staffNote) && (
        <Panel title="Sales team" icon={UserCheck} accent="#2563EB" hint="Visits, quotations and orders per executive">
          {staffRows.length > 0 && (
            <table className="dd-table">
              <thead>
                <tr>
                  <th>Executive</th>
                  <th className="r">Visits</th>
                  <th className="r">Quotes</th>
                  <th className="r">Orders</th>
                  <th className="r">Revenue</th>
                  <th className="r">Conv.</th>
                  <th className="r">Lost deals</th>
                </tr>
              </thead>
              <tbody>
                {staffRows.map((s) => (
                  <tr key={s.staffName}>
                    <td><strong>{s.staffName}</strong></td>
                    <td className="r">{s.walkinVisits}</td>
                    <td className="r">{s.quotesGiven}</td>
                    <td className="r">{s.ordersClosed}</td>
                    <td className="r">{inrFull(s.revenueGenerated)}{s.targetAchievementPct ? <span className="ar-sub"> · {s.targetAchievementPct}</span> : null}</td>
                    <td className="r">{s.conversionRate}</td>
                    <td className="r">{s.lostDeals}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {staffNote && <p className="ar-note">{staffNote}</p>}
        </Panel>
      )}

      {/* Key signals */}
      {(snap?.signals?.length > 0 || snap?.dataNotes?.length > 0) && (
        <Panel title="Key signals" icon={Info} accent="#0EA5E9" hint="Facts computed from your data that the analysis is built on">
          {snap.signals?.length > 0 && (
            <ul className="ar-signals">
              {snap.signals.map((s, i) => (
                <li key={i}>{s}</li>
              ))}
            </ul>
          )}
          {snap.dataNotes?.length > 0 && (
            <div className="ar-datanotes">
              {snap.dataNotes.map((n, i) => (
                <p key={i}><Info size={13} /> {n}</p>
              ))}
            </div>
          )}
        </Panel>
      )}

      {/* Improvements */}
      {areas.length > 0 && (
        <section className="ar-section">
          <h3><Lightbulb size={16} /> What to fix first</h3>
          <div className="ar-cards">
            {areas.map((a, i) => {
              const color = ACCENTS[i % ACCENTS.length];
              return (
                <article key={i} className="ar-card">
                  <div className="ar-card-top">
                    <span className="ar-rank" style={{ backgroundColor: `${color}14`, color }}>{i + 1}</span>
                    <span className="ar-cat">{a.category || 'Action'}</span>
                    {a.impact && <span className="ar-impact">{a.impact}</span>}
                  </div>
                  <h4>{a.title}</h4>
                  {a.problem && <p><b>Problem</b>{a.problem}</p>}
                  {a.solution && <p className="ar-fix"><b>Fix</b>{a.solution}</p>}
                </article>
              );
            })}
          </div>
        </section>
      )}

      {/* Root causes */}
      {causes.length > 0 && (
        <section className="ar-section">
          <h3><TrendingDown size={16} /> Loss drivers &amp; remedies</h3>
          <div className="ar-cards">
            {causes.map((rc, i) => (
              <article key={i} className="ar-card">
                <div className="ar-card-top">
                  <span className="ar-cat">{rc.reason}</span>
                  {rc.lostValue && <span className="ar-impact ar-impact-red">{rc.lostValue}</span>}
                  {safeNum(rc.percentage) > 0 && <span className="ar-meta">{rc.percentage}% of losses</span>}
                </div>
                {rc.analysis && <p><b>Why</b>{rc.analysis}</p>}
                {rc.commercialRemedy && <p className="ar-fix"><b>Remedy</b>{rc.commercialRemedy}</p>}
              </article>
            ))}
          </div>
        </section>
      )}

      {/* Competitors */}
      {competitors.length > 0 && (
        <section className="ar-section">
          <h3><Building2 size={16} /> Competitor playbook</h3>
          <div className="ar-cards">
            {competitors.map((cp, i) => (
              <article key={i} className="ar-card">
                <div className="ar-card-top">
                  <span className="ar-cat">{cp.competitor}</span>
                </div>
                {cp.observedStrength && <p><b>Why they win</b>{cp.observedStrength}</p>}
                {cp.vulnerability && <p><b>Weakness</b>{cp.vulnerability}</p>}
                {cp.counterStrategy && <p className="ar-fix"><b>Counter</b>{cp.counterStrategy}</p>}
                {cp.floorScript && <blockquote>“{cp.floorScript}”</blockquote>}
              </article>
            ))}
          </div>
        </section>
      )}

      {/* Service standards + quotation inclusions */}
      {(services.length > 0 || inclusions.length > 0) && (
        <div className="dd-grid">
          {services.length > 0 && (
            <Panel title="Sales-floor standards" icon={ListChecks} accent="#7C3AED">
              <ul className="ar-list">
                {services.map((s, i) => (
                  <li key={i}>
                    <strong>{s.area}{s.impact ? <em>{s.impact}</em> : null}</strong>
                    {s.recommendation && <span>{s.recommendation}</span>}
                    {s.implementationSteps && <span className="ar-sub">{s.implementationSteps}</span>}
                  </li>
                ))}
              </ul>
            </Panel>
          )}
          {inclusions.length > 0 && (
            <Panel title="Every quotation should include" icon={FileCheck2} accent="#059669">
              <ul className="ar-checks">
                {inclusions.map((x, i) => (
                  <li key={i}><CheckCircle2 size={14} /> {x}</li>
                ))}
              </ul>
            </Panel>
          )}
        </div>
      )}

      {/* Roadmap */}
      {roadmap.length > 0 && (
        <Panel title="Action roadmap" icon={Target} accent="#7C3AED" hint="Do these in order">
          <ol className="ar-roadmap">
            {roadmap.map((r, i) => (
              <li key={i}>
                <span>{i + 1}</span>
                <p>{r}</p>
              </li>
            ))}
          </ol>
        </Panel>
      )}
    </div>
  );
};
