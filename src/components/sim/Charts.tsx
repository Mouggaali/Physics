import clsx from 'clsx';
import { Download, Maximize2, Minimize2 } from 'lucide-react';
import { memo, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceDot,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { ChartRow } from '@/physics/core/series';
import type { RefSeries } from './types';
import { exportChart, slug } from '@/lib/export';
import { fmt, fmtTick } from '@/lib/format';
import { C } from '@/theme';

export interface LineSpec {
  key: string;
  label: string;
  color: string;
  dashed?: boolean;
  width?: number;
}

const axisProps = {
  stroke: C.line,
  tick: { fill: C.dim, fontSize: 10 },
  tickLine: false,
} as const;

const tooltipStyle = {
  contentStyle: { background: C.raised, border: `1px solid ${C.line}`, borderRadius: 8, fontSize: 11, padding: '6px 8px' },
  labelStyle: { color: C.muted, marginBottom: 2 },
  itemStyle: { padding: 0 },
};

function domainOf(rows: Record<string, number>[], keys: string[], symmetric = false): [number, number] {
  let lo = Infinity;
  let hi = -Infinity;
  for (const r of rows)
    for (const k of keys) {
      const v = r[k];
      if (Number.isFinite(v)) {
        lo = Math.min(lo, v);
        hi = Math.max(hi, v);
      }
    }
  if (!Number.isFinite(lo)) return [0, 1];
  if (symmetric) {
    const m = Math.max(Math.abs(lo), Math.abs(hi)) || 1;
    return [-m * 1.08, m * 1.08];
  }
  if (hi - lo < 1e-12) return [lo - 1, hi + 1];
  const pad = (hi - lo) * 0.08;
  return [lo - pad, hi + pad];
}

/** Rows with row.t ≤ t (binary search; rows sorted by t). */
export function rowsUpTo<R extends { t: number }>(rows: R[], t: number): R[] {
  return rows.length ? rows.slice(0, cutIndex(rows, t) + 1) : rows;
}

/** Index of the last row with t ≤ t. */
function cutIndex(rows: { t: number }[], t: number) {
  let lo = 0;
  let hi = rows.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (rows[mid].t <= t) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

/**
 * Time-history chart with progressive reveal up to the playhead `t`.
 * Axis ranges are fixed from the complete solution so they do not jump.
 */
export function TimeChart({
  rows,
  lines,
  t,
  duration,
  unit,
  height = 170,
  symmetric = false,
  reveal = true,
  extra,
  refRows,
  timeUnit = 's',
}: {
  rows: ChartRow[];
  /** label of the time axis unit */
  timeUnit?: string;
  /** comparison runs, drawn as dashed lines in their own colour */
  refRows?: RefSeries[] | null;
  lines: LineSpec[];
  t: number;
  duration: number;
  unit: string;
  height?: number;
  symmetric?: boolean;
  reveal?: boolean;
  extra?: ReactNode;
}) {
  const keys = lines.map((l) => l.key);
  const yDomain = useMemo(
    () => domainOf(refRows?.length ? [...rows, ...refRows.flatMap((r) => r.rows)] : rows, keys, symmetric),
    [rows, refRows, keys.join(), symmetric, duration], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const shown = useMemo(() => (reveal ? rows.slice(0, cutIndex(rows, t) + 1) : rows), [rows, t, reveal]);
  // with a reference run the time axis spans both solutions
  const xMax = refRows?.length ? Math.max(duration, ...refRows.map((r) => (r.rows.length ? r.rows[r.rows.length - 1].t : 0))) : duration;
  return (
    <ResponsiveContainer width="100%" height={height}>
      <LineChart data={shown} margin={{ top: 6, right: 10, bottom: 0, left: 0 }}>
        <CartesianGrid stroke={C.grid} />
        <XAxis dataKey="t" type="number" domain={[0, xMax]} {...axisProps} tickFormatter={fmtTick} unit={` ${timeUnit}`} allowDataOverflow />
        <YAxis {...axisProps} width={52} domain={yDomain} tickFormatter={fmtTick} allowDataOverflow />
        <Tooltip
          {...tooltipStyle}
          labelFormatter={(v: number) => `t = ${fmt(v, 4)} ${timeUnit}`}
          formatter={(v: number, name: string) => [`${fmt(v, 4)} ${unit}`, name]}
        />
        {lines.length > 1 && <Legend iconType="plainline" wrapperStyle={{ fontSize: 10.5, color: C.muted }} height={20} />}
        <ReferenceLine y={0} stroke={C.gridStrong} />
        {refRows?.flatMap((ref) =>
          lines.map((l, li) => (
            <Line
              key={`${ref.id}-${l.key}`}
              data={ref.rows}
              dataKey={l.key}
              name={`${l.label} · ${ref.name}`}
              stroke={ref.color}
              strokeOpacity={0.8}
              strokeWidth={1.3}
              strokeDasharray={li === 0 ? '5 3' : '2 3'}
              dot={false}
              isAnimationActive={false}
              legendType="none"
            />
          )),
        )}
        {lines.map((l) => (
          <Line
            key={l.key}
            dataKey={l.key}
            name={l.label}
            stroke={l.color}
            strokeWidth={l.width ?? 1.6}
            strokeDasharray={l.dashed ? '4 3' : undefined}
            dot={false}
            isAnimationActive={false}
          />
        ))}
        <ReferenceLine x={t} stroke={C.accent} strokeOpacity={0.5} strokeDasharray="2 3" />
        {extra}
      </LineChart>
    </ResponsiveContainer>
  );
}

export interface Curve {
  id: string;
  label: string;
  data: { x: number; y: number }[];
  color: string;
  width?: number;
  dashed?: boolean;
  opacity?: number;
}

/** General x–y chart (phase portraits, trajectories, frequency response). */
export function XYChart({
  curves,
  xLabel,
  yUnit,
  xUnit,
  xDomain,
  yDomain,
  markers = [],
  vlines = [],
  height = 190,
  legend = false,
  yScale = 'linear',
}: {
  curves: Curve[];
  xLabel?: string;
  xUnit?: string;
  yUnit?: string;
  xDomain?: [number, number];
  yDomain?: [number, number];
  markers?: { x: number; y: number; color: string }[];
  vlines?: { x: number; color: string; label?: string }[];
  height?: number;
  legend?: boolean;
  yScale?: 'linear' | 'log';
}) {
  const xd = useMemo<[number, number]>(() => {
    if (xDomain) return xDomain;
    const all = curves.flatMap((c) => c.data.map((d) => ({ v: d.x })));
    return domainOf(all, ['v']);
  }, [curves, xDomain]);
  const yd = useMemo<[number, number]>(() => {
    if (yDomain) return yDomain;
    const all = curves.flatMap((c) => c.data.map((d) => ({ v: d.y })));
    return domainOf(all, ['v']);
  }, [curves, yDomain]);
  return (
    <ResponsiveContainer width="100%" height={height}>
      <LineChart margin={{ top: 6, right: 10, bottom: 0, left: 0 }}>
        <CartesianGrid stroke={C.grid} />
        <XAxis dataKey="x" type="number" domain={xd} {...axisProps} tickFormatter={fmtTick} allowDataOverflow unit={xUnit ? ` ${xUnit}` : undefined} name={xLabel} />
        <YAxis dataKey="y" type="number" domain={yd} {...axisProps} width={52} tickFormatter={fmtTick} allowDataOverflow scale={yScale} />
        <Tooltip
          {...tooltipStyle}
          labelFormatter={(v: number) => `${xLabel ?? 'x'} = ${fmt(v, 4)} ${xUnit ?? ''}`}
          formatter={(v: number, name: string) => [`${fmt(v, 4)} ${yUnit ?? ''}`, name]}
        />
        {legend && <Legend iconType="plainline" wrapperStyle={{ fontSize: 10.5, color: C.muted }} height={20} />}
        {vlines.map((v, i) => (
          <ReferenceLine key={`v${i}`} x={v.x} stroke={v.color} strokeDasharray="3 3" label={v.label ? { value: v.label, fill: v.color, fontSize: 10, position: 'insideTopRight' } : undefined} />
        ))}
        {curves.map((c) => (
          <Line
            key={c.id}
            data={c.data}
            dataKey="y"
            name={c.label}
            stroke={c.color}
            strokeWidth={c.width ?? 1.6}
            strokeOpacity={c.opacity ?? 1}
            strokeDasharray={c.dashed ? '4 3' : undefined}
            dot={false}
            isAnimationActive={false}
            type="linear"
          />
        ))}
        {markers.map((m, i) => (
          <ReferenceDot key={`m${i}`} x={m.x} y={m.y} r={4.5} fill={m.color} stroke={C.bg} strokeWidth={2} ifOverflow="hidden" />
        ))}
      </LineChart>
    </ResponsiveContainer>
  );
}

export interface ChartDef {
  id: string;
  title: string;
  /** short subtitle, e.g. axes and unit */
  subtitle?: string;
  render: (expanded: boolean) => ReactNode;
  /**
   * Values the chart depends on. When given, the chart only re-renders when one
   * of them changes (shallow comparison) — essential for smooth playback.
   */
  deps?: unknown[];
}

const sameDeps = (a?: unknown[], b?: unknown[]) =>
  !!a && !!b && a.length === b.length && a.every((v, i) => Object.is(v, b[i]));

const ChartBody = memo(
  function ChartBody({ render, expanded }: { render: ChartDef['render']; expanded: boolean; deps?: unknown[] }) {
    return <>{render(expanded)}</>;
  },
  (prev, next) => prev.expanded === next.expanded && sameDeps(prev.deps, next.deps),
);

/**
 * Selectable set of charts. Several charts can be visible at the same time;
 * each can be expanded to double height.
 */
export function ChartDeck({ charts, initial, columns = 1 }: { charts: ChartDef[]; initial?: string[]; columns?: 1 | 2 }) {
  const [visible, setVisible] = useState<string[]>(initial ?? charts.slice(0, 3).map((c) => c.id));
  const [expanded, setExpanded] = useState<string | null>(null);
  const toggle = (id: string) => setVisible((v) => (v.includes(id) ? v.filter((x) => x !== id) : [...v, id]));
  const shown = charts.filter((c) => visible.includes(c.id));
  return (
    <div>
      <div className="flex flex-wrap gap-1.5">
        {charts.map((c) => (
          <button
            key={c.id}
            onClick={() => toggle(c.id)}
            aria-pressed={visible.includes(c.id)}
            className={clsx(
              'rounded-full border px-2.5 py-1 text-[11px] transition-colors',
              visible.includes(c.id) ? 'border-accent/40 bg-accent-soft text-accent' : 'border-lab-border text-lab-muted hover:text-lab-text',
            )}
          >
            {c.title}
          </button>
        ))}
      </div>
      <div className={clsx('mt-3 grid gap-3', columns === 2 && 'md:grid-cols-2')}>
        {shown.map((c) => (
          <ChartCard key={c.id} chart={c} expanded={expanded === c.id} wide={expanded === c.id && columns === 2} onToggle={() => setExpanded((e) => (e === c.id ? null : c.id))} />
        ))}
        {shown.length === 0 && <p className="text-xs text-lab-dim">Select one or more charts above.</p>}
      </div>
    </div>
  );
}

function ChartCard({ chart: c, expanded, wide, onToggle }: { chart: ChartDef; expanded: boolean; wide: boolean; onToggle: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [menu, setMenu] = useState(false);
  const save = (format: 'png' | 'svg') => {
    setMenu(false);
    if (ref.current) void exportChart(ref.current, slug(c.title), format);
  };
  return (
    <div className={clsx('rounded-lg border border-lab-border bg-lab-bg/50 p-3', wide && 'md:col-span-2')}>
      <div className="mb-1 flex items-start justify-between gap-2">
        <div>
          <div className="text-[12px] font-medium text-lab-text">{c.title}</div>
          {c.subtitle && <div className="text-[10.5px] text-lab-dim">{c.subtitle}</div>}
        </div>
        <div className="relative flex shrink-0 items-center">
          <button aria-label="Download chart" aria-expanded={menu} className="grid h-6 w-6 place-items-center rounded text-lab-dim hover:bg-lab-hover hover:text-lab-text" onClick={() => setMenu((m) => !m)}>
            <Download size={12} />
          </button>
          {menu && (
            <div className="absolute right-0 top-7 z-20 flex flex-col overflow-hidden rounded-md border border-lab-line bg-lab-raised text-[11px] shadow-panel">
              <button className="px-3 py-1.5 text-left text-lab-muted hover:bg-lab-hover hover:text-lab-text" onClick={() => save('png')}>PNG</button>
              <button className="px-3 py-1.5 text-left text-lab-muted hover:bg-lab-hover hover:text-lab-text" onClick={() => save('svg')}>SVG</button>
            </div>
          )}
          <button aria-label={expanded ? 'Collapse chart' : 'Expand chart'} className="grid h-6 w-6 place-items-center rounded text-lab-dim hover:bg-lab-hover hover:text-lab-text" onClick={onToggle}>
            {expanded ? <Minimize2 size={12} /> : <Maximize2 size={12} />}
          </button>
        </div>
      </div>
      <div ref={ref}>
        <ChartBody render={c.render} expanded={expanded} deps={c.deps} />
      </div>
    </div>
  );
}
