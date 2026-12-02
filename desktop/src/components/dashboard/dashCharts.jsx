import React, { useRef, useState } from 'react';

/* Small dependency-free SVG/CSS chart kit used by the dashboard detail views. */

export const safeNum = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

export const inrCompact = (v) => {
  const n = safeNum(v);
  const a = Math.abs(n);
  const sign = n < 0 ? '-' : '';
  if (a >= 1e7) return `${sign}₹${(a / 1e7).toFixed(2).replace(/\.?0+$/, '')}Cr`;
  if (a >= 1e5) return `${sign}₹${(a / 1e5).toFixed(2).replace(/\.?0+$/, '')}L`;
  if (a >= 1e3) return `${sign}₹${(a / 1e3).toFixed(a >= 1e4 ? 0 : 1).replace(/\.?0+$/, '')}K`;
  return `${sign}₹${Math.round(a)}`;
};

export const inrFull = (v) => `₹${safeNum(v).toLocaleString('en-IN')}`;

export const shortDay = (iso) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));
  if (!m) return String(iso || '');
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
};

export const weekday = (iso) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));
  if (!m) return '';
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])).toLocaleDateString('en-IN', { weekday: 'short' });
};

export const pctOf = (a, b) => (safeNum(b) > 0 ? Math.round((safeNum(a) / safeNum(b)) * 100) : 0);

const niceMax = (v) => {
  if (v <= 0) return 1;
  const pow = 10 ** Math.floor(Math.log10(v));
  const n = v / pow;
  const step = n <= 1 ? 1 : n <= 2 ? 2 : n <= 4 ? 4 : n <= 5 ? 5 : 10;
  return step * pow;
};

export const PALETTE = ['#2563EB', '#7C3AED', '#059669', '#EA580C', '#0EA5E9', '#DB2777', '#CA8A04', '#64748B'];

/* ---------- Delta pill: change versus a previous value ---------- */
export const Delta = ({ now, before, invert = false, suffix = '' }) => {
  const a = safeNum(now);
  const b = safeNum(before);
  if (b === 0 && a === 0) return <span className="dd-delta dd-delta-flat">no change</span>;
  if (b === 0) return <span className="dd-delta dd-delta-up">new{suffix}</span>;
  const change = ((a - b) / Math.abs(b)) * 100;
  if (Math.abs(change) < 0.5) return <span className="dd-delta dd-delta-flat">flat</span>;
  const good = invert ? change < 0 : change > 0;
  return (
    <span className={`dd-delta ${good ? 'dd-delta-up' : 'dd-delta-down'}`}>
      {change > 0 ? '▲' : '▼'} {Math.abs(Math.round(change))}%{suffix}
    </span>
  );
};

/* ---------- Card wrapper ---------- */
export const Panel = ({ title, hint, icon: Icon, accent = '#2563EB', right, children, className = '' }) => (
  <section className={`dd-panel ${className}`}>
    <header className="dd-panel-head">
      <div className="dd-panel-title">
        {Icon ? (
          <span className="dd-panel-icon" style={{ backgroundColor: `${accent}18`, color: accent }}>
            <Icon size={15} />
          </span>
        ) : null}
        <div>
          <h4>{title}</h4>
          {hint ? <p>{hint}</p> : null}
        </div>
      </div>
      {right}
    </header>
    <div className="dd-panel-body">{children}</div>
  </section>
);

export const Empty = ({ children }) => <div className="dd-empty">{children}</div>;

/* ---------- KPI tile ---------- */
export const Tile = ({ label, value, sub, tone, icon: Icon, delta }) => (
  <div className={`dd-tile ${tone ? `dd-tile-${tone}` : ''}`}>
    <div className="dd-tile-top">
      <span className="dd-tile-label">{label}</span>
      {Icon ? <Icon size={15} className="dd-tile-icon" /> : null}
    </div>
    <div className="dd-tile-value">{value}</div>
    <div className="dd-tile-sub">
      {delta}
      {sub ? <span>{sub}</span> : null}
    </div>
  </div>
);

/* ---------- Ring gauge ---------- */
export const Ring = ({ pct, color = '#2563EB', size = 132, stroke = 13, label, sub, marker }) => {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const clamped = Math.max(0, Math.min(100, pct));
  return (
    <div className="dd-ring" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#E8EDF4" strokeWidth={stroke} />
        {clamped > 0 ? <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${(clamped / 100) * c} ${c}`}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
          style={{ transition: 'stroke-dasharray .6s ease' }}
        /> : null}
        {marker != null && marker > 0 && marker < 100 ? (
          <line
            x1={size / 2}
            y1={stroke / 2 - 2}
            x2={size / 2}
            y2={stroke + 2}
            stroke="#0F172A"
            strokeWidth="2.5"
            strokeLinecap="round"
            transform={`rotate(${(marker / 100) * 360} ${size / 2} ${size / 2})`}
          />
        ) : null}
      </svg>
      <div className="dd-ring-center">
        <strong style={{ color }}>{label}</strong>
        {sub ? <span>{sub}</span> : null}
      </div>
    </div>
  );
};

/* ---------- Multi-series line / area chart with hover read-out ---------- */
export const LineChart = ({ series, labels, height = 250, format = inrCompact, fullFormat = inrFull, tickEvery = 5 }) => {
  const ref = useRef(null);
  const [hover, setHover] = useState(null);
  const W = 820;
  const H = height;
  const pad = { l: 54, r: 16, t: 14, b: 28 };
  const n = Math.max(1, ...series.map((s) => s.data.length));
  const maxVal = niceMax(Math.max(1, ...series.flatMap((s) => s.data.filter((v) => v != null).map(safeNum))) * 1.05);
  const x = (i) => pad.l + (n === 1 ? 0 : (i / (n - 1)) * (W - pad.l - pad.r));
  const y = (v) => pad.t + (1 - v / maxVal) * (H - pad.t - pad.b);
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => t * maxVal);

  const pathFor = (data) => {
    let d = '';
    data.forEach((v, i) => {
      if (v == null) return;
      d += `${d ? 'L' : 'M'}${x(i).toFixed(1)},${y(safeNum(v)).toFixed(1)} `;
    });
    return d.trim();
  };

  const onMove = (e) => {
    const box = ref.current?.getBoundingClientRect();
    if (!box) return;
    const rel = ((e.clientX - box.left) / box.width) * W;
    const idx = Math.round(((rel - pad.l) / (W - pad.l - pad.r)) * (n - 1));
    setHover(Math.max(0, Math.min(n - 1, idx)));
  };

  return (
    <div className="dd-line" ref={ref} onMouseMove={onMove} onMouseLeave={() => setHover(null)}>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="dd-line-svg" role="img" aria-label="Trend chart">
        <defs>
          {series.map((s, i) => (
            <linearGradient key={i} id={`dd-grad-${i}-${s.color.replace('#', '')}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={s.color} stopOpacity="0.22" />
              <stop offset="100%" stopColor={s.color} stopOpacity="0" />
            </linearGradient>
          ))}
        </defs>
        {ticks.map((t, i) => (
          <g key={i}>
            <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} stroke="#E8EDF4" strokeDasharray={i === 0 ? '' : '3 4'} />
            <text x={pad.l - 8} y={y(t) + 4} textAnchor="end" className="dd-axis">{format(t)}</text>
          </g>
        ))}
        {labels.map((l, i) => (i % tickEvery === 0 || i === n - 1 ? (
          <text key={i} x={x(i)} y={H - 8} textAnchor="middle" className="dd-axis">{l}</text>
        ) : null))}
        {series.map((s, i) => (
          <g key={s.name}>
            {s.area ? (
              <path
                d={`${pathFor(s.data)} L${x(s.data.filter((v) => v != null).length - 1).toFixed(1)},${y(0)} L${x(0)},${y(0)} Z`}
                fill={`url(#dd-grad-${i}-${s.color.replace('#', '')})`}
              />
            ) : null}
            <path d={pathFor(s.data)} fill="none" stroke={s.color} strokeWidth={s.width || 2.5} strokeDasharray={s.dashed ? '6 5' : ''} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
          </g>
        ))}
        {hover != null ? (
          <g>
            <line x1={x(hover)} x2={x(hover)} y1={pad.t} y2={H - pad.b} stroke="#94A3B8" strokeDasharray="3 3" />
            {series.map((s) => (s.data[hover] != null ? <circle key={s.name} cx={x(hover)} cy={y(safeNum(s.data[hover]))} r="4.5" fill="#fff" stroke={s.color} strokeWidth="2.5" /> : null))}
          </g>
        ) : null}
      </svg>
      {hover != null ? (
        <div className="dd-tooltip" style={{ left: `${(x(hover) / W) * 100}%` }}>
          <strong>{labels[hover]}</strong>
          {series.map((s) => (s.data[hover] != null ? (
            <div key={s.name}>
              <i style={{ backgroundColor: s.color }} />
              <span>{s.name}</span>
              <b>{fullFormat(s.data[hover])}</b>
            </div>
          ) : null))}
        </div>
      ) : null}
      <div className="dd-legend">
        {series.map((s) => (
          <span key={s.name}><i style={{ backgroundColor: s.color, opacity: s.dashed ? 0.6 : 1 }} />{s.name}</span>
        ))}
      </div>
    </div>
  );
};

/* ---------- Column chart ---------- */
export const Columns = ({ data, height = 190, format = inrCompact, fullFormat, highlight, labelEvery = 1, minMax = 1 }) => {
  const max = niceMax(Math.max(minMax, ...data.map((d) => safeNum(d.value))));
  return (
    <div className="dd-cols" style={{ height }}>
      <div className="dd-cols-axis"><span>{format(max)}</span><span>{format(max / 2)}</span><span>0</span></div>
      <div className="dd-cols-plot">
        {data.map((d, i) => {
          const h = (safeNum(d.value) / max) * 100;
          const color = d.color || (highlight ? highlight(d, i) : '#2563EB');
          return (
            <div key={`${d.label}-${i}`} className="dd-col" title={`${d.label}: ${(fullFormat || format)(d.value)}`}>
              <div className="dd-col-track">
                <div className="dd-col-bar" style={{ height: `${Math.max(safeNum(d.value) > 0 ? 3 : 0, h)}%`, backgroundColor: color }} />
              </div>
              <span className="dd-col-label">{i % labelEvery === 0 ? d.label : ''}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
};

/* ---------- Donut with legend ---------- */
export const Donut = ({ slices, center, centerSub, format = (v) => v, size = 150 }) => {
  const total = slices.reduce((a, s) => a + safeNum(s.value), 0);
  const r = 54;
  const c = 2 * Math.PI * r;
  let acc = 0;
  return (
    <div className="dd-donut">
      <div className="dd-donut-chart" style={{ width: size, height: size }}>
        <svg viewBox="0 0 140 140" width={size} height={size}>
          <circle cx="70" cy="70" r={r} fill="none" stroke="#EEF2F7" strokeWidth="18" />
          {total > 0 ? slices.map((s, i) => {
            const len = (safeNum(s.value) / total) * c;
            const el = (
              <circle
                key={s.label}
                cx="70"
                cy="70"
                r={r}
                fill="none"
                stroke={s.color || PALETTE[i % PALETTE.length]}
                strokeWidth="18"
                strokeDasharray={`${Math.max(0, len - 1.5)} ${c}`}
                strokeDashoffset={-acc}
                transform="rotate(-90 70 70)"
              />
            );
            acc += len;
            return el;
          }) : null}
        </svg>
        <div className="dd-donut-center">
          <strong>{center}</strong>
          {centerSub ? <span>{centerSub}</span> : null}
        </div>
      </div>
      <ul className="dd-donut-legend">
        {slices.map((s, i) => (
          <li key={s.label}>
            <i style={{ backgroundColor: s.color || PALETTE[i % PALETTE.length] }} />
            <span className="dd-ellipsis" title={s.label}>{s.label}</span>
            <b>{format(s.value)}</b>
            <em>{pctOf(s.value, total)}%</em>
          </li>
        ))}
      </ul>
    </div>
  );
};

/* ---------- Horizontal bars ---------- */
export const HBars = ({ rows, format = inrCompact, color = '#2563EB', showShare = false }) => {
  const max = Math.max(1, ...rows.map((r) => safeNum(r.value)));
  const total = rows.reduce((a, r) => a + safeNum(r.value), 0);
  return (
    <ul className="dd-hbars">
      {rows.map((r, i) => (
        <li key={`${r.label}-${i}`}>
          <div className="dd-hbar-top">
            <span className="dd-ellipsis" title={r.label}>{r.label}</span>
            <b>{format(r.value)}{showShare && total > 0 ? <em>{pctOf(r.value, total)}%</em> : null}</b>
          </div>
          <div className="dd-hbar-track">
            <div className="dd-hbar-fill" style={{ width: `${Math.max(safeNum(r.value) > 0 ? 3 : 0, (safeNum(r.value) / max) * 100)}%`, backgroundColor: r.color || color }} />
          </div>
          {r.sub ? <div className="dd-hbar-sub">{r.sub}</div> : null}
        </li>
      ))}
    </ul>
  );
};

/* ---------- Stacked horizontal bars (one row per person / group) ---------- */
export const StackedRows = ({ rows, parts, format = (v) => v }) => {
  const max = Math.max(1, ...rows.map((r) => parts.reduce((a, p) => a + safeNum(r[p.key]), 0)));
  return (
    <div className="dd-stacked">
      <div className="dd-legend dd-legend-top">
        {parts.map((p) => (<span key={p.key}><i style={{ backgroundColor: p.color }} />{p.label}</span>))}
      </div>
      <ul>
        {rows.map((r) => {
          const total = parts.reduce((a, p) => a + safeNum(r[p.key]), 0);
          return (
            <li key={r.label}>
              <span className="dd-stacked-name dd-ellipsis" title={r.label}>{r.label}</span>
              <div className="dd-stacked-track">
                <div className="dd-stacked-bar" style={{ width: `${(total / max) * 100}%` }}>
                  {parts.map((p) => (safeNum(r[p.key]) > 0 ? (
                    <div key={p.key} style={{ flex: safeNum(r[p.key]), backgroundColor: p.color }} title={`${p.label}: ${format(r[p.key])}`} />
                  ) : null))}
                </div>
              </div>
              <b>{format(total)}</b>
            </li>
          );
        })}
      </ul>
    </div>
  );
};

/* ---------- Funnel ---------- */
export const Funnel = ({ stages }) => {
  const top = Math.max(1, ...stages.map((s) => safeNum(s.value)));
  return (
    <div className="dd-funnel">
      {stages.map((s, i) => {
        const prev = i > 0 ? stages[i - 1] : null;
        const rate = prev ? pctOf(s.value, prev.value) : null;
        const w = Math.max(14, (safeNum(s.value) / top) * 100);
        return (
          <React.Fragment key={s.label}>
            {prev ? (
              <div className="dd-funnel-link">
                <span>↓ {rate}% continue</span>
                <em>{Math.max(0, safeNum(prev.value) - safeNum(s.value))} drop off</em>
              </div>
            ) : null}
            <div className="dd-funnel-row">
              <div className="dd-funnel-bar" style={{ width: `${w}%`, background: `linear-gradient(90deg, ${s.color}, ${s.color}CC)` }}>
                <span>{s.label}</span>
                <strong>{s.value}</strong>
              </div>
              {s.note ? <span className="dd-funnel-note">{s.note}</span> : null}
            </div>
          </React.Fragment>
        );
      })}
    </div>
  );
};
