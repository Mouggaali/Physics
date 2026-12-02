import { useCallback, useMemo, useState } from 'react';
import { TimeChart, XYChart, type ChartDef, type Curve } from '@/components/sim/Charts';
import { HeatmapChart, paintField } from '@/components/sim/Heatmap';
import { arrow, hatch, text } from '@/components/sim/drawing';
import { SimCanvas, type DrawFn } from '@/components/sim/SimCanvas';
import { LegendItem, SimulationLayout, StageToggle } from '@/components/sim/SimulationLayout';
import { stat } from '@/components/sim/stat';
import { refMeta, type Stat } from '@/components/sim/types';
import { useParamState } from '@/hooks/useParams';
import { useReference, useRefRuns } from '@/hooks/useReference';
import { useSimClock } from '@/hooks/useSimClock';
import { useWorkerCompute } from '@/hooks/useWorkerCompute';
import { seriesCsv } from '@/lib/export';
import { fmt } from '@/lib/format';
import { toChartRows, type ChartRow } from '@/physics/core/series';
import { HEAT_DEFAULTS, MATERIALS, profileAt, simulateHeat, type HeatParams, type HeatResult } from '@/physics/heat';
import { C } from '@/theme';
import { HEAT_EDU, HEAT_GROUPS } from './content';

/** Cold → hot colour map for v ∈ [0, 1]. */
const STOPS: [number, number, number][] = [
  [38, 64, 150],
  [90, 169, 255],
  [169, 147, 255],
  [255, 122, 147],
  [245, 184, 75],
  [255, 236, 190],
];
function heatRGB(v: number): [number, number, number] {
  const a = Math.max(0, Math.min(1, v)) * (STOPS.length - 1);
  const i = Math.min(STOPS.length - 2, Math.floor(a));
  const u = a - i;
  const p = STOPS[i];
  const q = STOPS[i + 1];
  return [p[0] + (q[0] - p[0]) * u, p[1] + (q[1] - p[1]) * u, p[2] + (q[2] - p[2]) * u];
}
const heatCss = (v: number) => {
  const [r, g, b] = heatRGB(v);
  return `rgb(${r | 0},${g | 0},${b | 0})`;
};

const SCHEME = { explicit: 'explicit FTCS', 'crank-nicolson': 'Crank–Nicolson', implicit: 'implicit BTCS' } as const;

function statsOf(r: HeatResult, p: HeatParams): Stat[] {
  const L = p.length / 100;
  const last = r.series.length - 1;
  const s: Stat[] = [
    stat('Thermal diffusivity', r.alpha * 1e6, 4, { symbol: '\\alpha', unit: 'mm²/s', method: 'analytical', emphasis: true }),
    stat('Diffusion time', (L * L) / r.alpha / 60, 4, { symbol: 'L^2/\\alpha', unit: 'min', method: 'analytical' }),
  ];
  if (Number.isFinite(r.tau1)) s.push(stat('Slowest time constant', r.tau1 / 60, 4, { symbol: '\\tau_1', unit: 'min', method: 'analytical', emphasis: true }));
  if (p.right === 'convection') s.push(stat('Biot number', r.Bi, 4, { symbol: '\\mathrm{Bi}', method: 'analytical' }));
  if (p.left === 'fixed') s.push(stat('Steady heat flux', r.qSteady, 4, { symbol: 'q_s', unit: 'W/m²', method: 'analytical' }));
  s.push(
    stat('Mid-point temperature (end)', r.series.ch.Tmid[last], 4, { symbol: 'T(L/2)', unit: '°C', method: 'numerical', emphasis: true }),
    stat('Heat in through left end', r.series.ch.QL[last] / 1e3, 4, { symbol: 'Q_L', unit: 'kJ/m²', method: 'numerical' }),
    stat('Heat out through right end', r.series.ch.QR[last] / 1e3, 4, { symbol: 'Q_R', unit: 'kJ/m²', method: 'numerical' }),
    stat('Grid spacing', r.dx * 1e3, 4, { symbol: '\\Delta x', unit: 'mm', method: 'numerical' }),
    stat('Time step', r.dt, 4, { symbol: '\\Delta t', unit: 's', method: 'numerical' }),
    stat('Mesh Fourier number', r.r, 4, { symbol: 'r', unit: p.scheme === 'explicit' ? `limit ${fmt(r.rMax, 3)}` : undefined, method: 'numerical' }),
    stat('Max deviation from exact', r.maxError * 100, 3, { unit: '% of span', method: 'numerical' }),
    stat('Heat balance error', r.energyError, 2, { method: 'numerical' }),
  );
  return s;
}

/** Probe rows with time in minutes and heat in kJ/m². */
function rowsOf(r: HeatResult): ChartRow[] {
  return toChartRows(r.series, ['Tq1', 'Tmid', 'Tq3', 'Tend', 'qL', 'qR', 'QL', 'QR', 'E', 'err'], 600).map(
    (row): ChartRow => ({ ...row, t: row.t / 60, QL: row.QL / 1e3, QR: row.QR / 1e3, E: row.E / 1e3 }),
  );
}

export default function HeatSim() {
  const ps = useParamState(HEAT_DEFAULTS);
  const reference = useReference<HeatParams>();
  const { result: res, params: p, pending } = useWorkerCompute('heat', ps.params);
  const refRuns = useRefRuns(reference, simulateHeat);
  const clock = useSimClock(p.duration, true, 2);
  const [show, setShow] = useState({ exact: true, steady: true, flux: true });
  const rows = useMemo(() => rowsOf(res), [res]);
  const refRows = useMemo(() => refRuns.map((r) => ({ ...refMeta(r), rows: rowsOf(r.res) })), [refRuns]);
  const L = p.length / 100;
  const [lo, hi] = res.temperatureSpan;
  const norm = useCallback((T: number) => (T - lo) / Math.max(hi - lo, 1e-9), [lo, hi]);
  const qMax = useMemo(() => {
    let m = 1e-12;
    for (let k = 0; k < res.series.length; k++) m = Math.max(m, Math.abs(res.series.ch.qL[k]), Math.abs(res.series.ch.qR[k]));
    return m;
  }, [res]);

  const draw: DrawFn = (ctx, w, h, tMin) => {
    const t = tMin * 60;
    const u = profileAt(res.frames, res.series.dt, t);
    const n = u.length;
    const x0 = Math.max(70, w * 0.13);
    const x1 = w - Math.max(70, w * 0.13);
    const X = (xm: number) => x0 + (xm / L) * (x1 - x0);

    // ── temperature profile plot ──
    const py0 = h * 0.1;
    const py1 = h * 0.44;
    const pad = (hi - lo) * 0.08 || 1;
    const Y = (T: number) => py1 - ((T - (lo - pad)) / (hi - lo + 2 * pad)) * (py1 - py0);
    ctx.strokeStyle = C.grid;
    ctx.lineWidth = 1;
    for (let k = 0; k <= 4; k++) {
      const Tv = lo + (k / 4) * (hi - lo);
      ctx.beginPath();
      ctx.moveTo(x0, Y(Tv));
      ctx.lineTo(x1, Y(Tv));
      ctx.stroke();
      text(ctx, `${fmt(Tv, 3)}°`, x0 - 6, Y(Tv), C.dim, 'right', 9.5);
    }
    // curves are clipped to the plot box (an unstable explicit run can overshoot wildly)
    ctx.save();
    ctx.beginPath();
    ctx.rect(x0 - 4, py0 - 10, x1 - x0 + 8, py1 - py0 + 20);
    ctx.clip();
    if (show.steady) {
      ctx.strokeStyle = C.dim;
      ctx.setLineDash([2, 4]);
      ctx.beginPath();
      for (let j = 0; j < n; j++) (j ? ctx.lineTo : ctx.moveTo).call(ctx, X(res.x[j]), Y(res.steady[j]));
      ctx.stroke();
      ctx.setLineDash([]);
    }
    if (show.exact) {
      const ex = profileAt(res.exact, res.series.dt, t);
      ctx.strokeStyle = C.text;
      ctx.globalAlpha = 0.7;
      ctx.setLineDash([5, 4]);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      for (let j = 0; j < n; j++) (j ? ctx.lineTo : ctx.moveTo).call(ctx, X(res.x[j]), Y(ex[j]));
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;
    }
    // numerical profile coloured by temperature
    ctx.lineWidth = 2.4;
    for (let j = 1; j < n; j++) {
      ctx.strokeStyle = heatCss(norm(0.5 * (u[j] + u[j - 1])));
      ctx.beginPath();
      ctx.moveTo(X(res.x[j - 1]), Y(u[j - 1]));
      ctx.lineTo(X(res.x[j]), Y(u[j]));
      ctx.stroke();
    }
    if (n <= 61)
      for (let j = 0; j < n; j++) {
        ctx.fillStyle = heatCss(norm(u[j]));
        ctx.beginPath();
        ctx.arc(X(res.x[j]), Y(u[j]), 2, 0, Math.PI * 2);
        ctx.fill();
      }
    ctx.restore();

    // ── rod ──
    const ry = h * 0.66;
    const rh = Math.min(38, h * 0.09);
    paintField(ctx, x0, ry - rh / 2, x1 - x0, rh, [Math.max(2, n * 2), 1], (s) => {
      const xi = s * (n - 1);
      const j = Math.min(n - 2, Math.floor(xi));
      const a = xi - j;
      return norm(u[j] * (1 - a) + u[j + 1] * a);
    }, heatRGB);
    ctx.strokeStyle = C.line;
    ctx.lineWidth = 1;
    ctx.strokeRect(x0 + 0.5, ry - rh / 2 + 0.5, x1 - x0 - 1, rh - 1);
    // grid ticks
    ctx.strokeStyle = 'rgba(7,9,13,0.5)';
    if (n <= 81)
      for (let j = 1; j < n - 1; j++) {
        ctx.beginPath();
        ctx.moveTo(X(res.x[j]), ry + rh / 2 - 4);
        ctx.lineTo(X(res.x[j]), ry + rh / 2);
        ctx.stroke();
      }

    // ── ends ──
    const bw = 34;
    const end = (side: 'left' | 'right') => {
      const bx = side === 'left' ? x0 - bw - 4 : x1 + 4;
      const bc = side === 'left' ? p.left : p.right;
      if (bc === 'fixed') {
        const T = side === 'left' ? p.TL : p.TR;
        ctx.fillStyle = heatCss(norm(T));
        ctx.globalAlpha = 0.85;
        ctx.fillRect(bx, ry - rh, bw, rh * 2);
        ctx.globalAlpha = 1;
        ctx.strokeStyle = C.line;
        ctx.strokeRect(bx + 0.5, ry - rh + 0.5, bw - 1, rh * 2 - 1);
        text(ctx, `${fmt(T, 3)} °C`, bx + bw / 2, ry + rh + 12, C.muted, 'center', 10);
        text(ctx, side === 'left' ? 'T_L' : 'T_R', bx + bw / 2, ry, C.bg, 'center', 10);
      } else if (bc === 'insulated') {
        hatch(ctx, side === 'left' ? bx + bw - 14 : bx, ry - rh, 14, rh * 2, 'left');
        text(ctx, 'insulated', side === 'left' ? bx + bw - 7 : bx + 7, ry + rh + 12, C.dim, 'center', 10);
      } else {
        ctx.strokeStyle = heatCss(norm(p.Tinf));
        ctx.lineWidth = 1.5;
        for (let k = -1; k <= 1; k++) {
          ctx.beginPath();
          for (let m = 0; m <= 20; m++) {
            const yy = ry + k * rh * 0.6 + 3 * Math.sin(m / 3 + tMin * 4);
            const xx = bx + 4 + (m / 20) * (bw + 10);
            if (m === 0) ctx.moveTo(xx, yy);
            else ctx.lineTo(xx, yy);
          }
          ctx.stroke();
        }
        text(ctx, `T∞ ${fmt(p.Tinf, 3)} °C`, bx + bw / 2 + 6, ry + rh + 12, C.muted, 'center', 10);
        text(ctx, `h ${fmt(p.h, 3)}`, bx + bw / 2 + 6, ry + rh + 25, C.dim, 'center', 9.5);
      }
    };
    end('left');
    end('right');

    // ── heat flux arrows ──
    if (show.flux) {
      const fl = (q: number, xa: number, label: string) => {
        if (Math.abs(q) < 1e-3 * qMax) return;
        const len = 10 + 40 * Math.min(1, Math.abs(q) / qMax);
        const dir = q > 0 ? 1 : -1;
        arrow(ctx, xa - (dir * len) / 2, ry - rh / 2 - 10, xa + (dir * len) / 2, ry - rh / 2 - 10, C.amber, 2.2, 7);
        text(ctx, `${label} ${fmt(q, 3)} W/m²`, xa, ry - rh / 2 - 22, C.amber, 'center', 9.5);
      };
      const qL = p.left === 'fixed' ? (res.k * (u[0] - u[1])) / res.dx : 0;
      const qR = p.right === 'fixed' ? (res.k * (u[n - 2] - u[n - 1])) / res.dx : p.right === 'convection' ? p.h * (u[n - 1] - p.Tinf) : 0;
      fl(qL, x0 + 50, 'q_in');
      fl(qR, x1 - 50, 'q_out');
    }

    // ── probes ──
    const probes: [number, string][] = [
      [0.25, C.violet],
      [0.5, C.accent],
      [0.75, C.lime],
    ];
    for (const [f, col] of probes) {
      const j = Math.round(f * (n - 1));
      const px = X(res.x[j]);
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(px, ry + rh / 2 + 2);
      ctx.lineTo(px - 5, ry + rh / 2 + 10);
      ctx.lineTo(px + 5, ry + rh / 2 + 10);
      ctx.fill();
      text(ctx, `${fmt(u[j], 4)}°`, px, ry + rh / 2 + 20, col, 'center', 10);
    }
    // axis
    text(ctx, '0', x0, h - 12, C.dim, 'center', 9.5);
    text(ctx, `${fmt(p.length, 3)} cm`, x1, h - 12, C.dim, 'center', 9.5);
    text(ctx, `t  ${fmt(tMin, 4)} min   ·   ${MATERIALS[p.material]?.label ?? ''}   ·   ${SCHEME[p.scheme]}`, 12, 14, C.muted, 'left', 10.5);
    if (res.divergedAt !== undefined && t >= res.divergedAt) text(ctx, 'diverged — frames held', w - 12, 14, C.rose, 'right', 10.5);
  };

  // ── charts ──
  const fi = Math.max(0, Math.min(res.frames.length - 1, Math.round((clock.t * 60) / res.series.dt)));
  const profileCurves = useMemo<Curve[]>(() => {
    const xs = Array.from(res.x, (v) => v * 100);
    const toData = (arr: ArrayLike<number>, xv: number[]) => xv.map((x, j) => ({ x, y: arr[j] }));
    const c: Curve[] = [];
    if (show.steady) c.push({ id: 'steady', label: 'steady state', data: toData(res.steady, xs), color: C.dim, width: 1.2, dashed: true });
    if (show.exact) c.push({ id: 'exact', label: 'exact', data: toData(res.exact[fi], xs), color: C.text, width: 1.2, dashed: true, opacity: 0.7 });
    c.push({ id: 'num', label: 'numerical', data: toData(res.frames[fi], xs), color: C.amber, width: 2 });
    for (const rr of refRuns) {
      const rf = Math.max(0, Math.min(rr.res.frames.length - 1, Math.round((clock.t * 60) / rr.res.series.dt)));
      c.push({ id: `ref-${rr.id}`, label: rr.name, data: toData(rr.res.frames[rf], Array.from(rr.res.x, (v) => v * 100)), color: rr.color, width: 1.5, dashed: true });
    }
    return c;
  }, [res, fi, show.steady, show.exact, refRuns, clock.t]);

  const heat = useCallback(
    (xcm: number, tMin: number) => {
      const f = Math.max(0, Math.min(res.frames.length - 1, (tMin * 60) / res.series.dt));
      const i = Math.round(f);
      const xi = Math.max(0, Math.min(res.x.length - 1, (xcm / 100 / L) * (res.x.length - 1)));
      const j = Math.min(res.x.length - 2, Math.floor(xi));
      const a = xi - j;
      const fr = res.frames[i];
      return 2 * norm(fr[j] * (1 - a) + fr[j + 1] * a) - 1;
    },
    [res, L, norm],
  );

  const tempLines = [
    { key: 'Tq1', label: 'x = L/4', color: C.violet },
    { key: 'Tmid', label: 'x = L/2', color: C.accent },
    { key: 'Tq3', label: 'x = 3L/4', color: C.lime },
    { key: 'Tend', label: 'x = L', color: C.amber, width: 1.2 },
  ];
  const charts: ChartDef[] = [
    {
      id: 'profile',
      title: 'Temperature profile',
      subtitle: 'T(x) at the playhead [°C]: numerical, exact series and steady state',
      deps: [profileCurves, lo, hi],
      render: (big) => <XYChart height={big ? 300 : 200} xLabel="x" xUnit="cm" yUnit="°C" xDomain={[0, p.length]} yDomain={[lo - (hi - lo) * 0.06 - 0.5, hi + (hi - lo) * 0.06 + 0.5]} curves={profileCurves} legend={refRuns.length > 0} />,
    },
    {
      id: 'probes',
      title: 'Probe temperatures',
      subtitle: 'T(t) at four points along the rod [°C]',
      deps: [rows, refRows, clock.t, p.duration],
      render: (big) => <TimeChart rows={rows} refRows={refRows} t={clock.t} duration={p.duration} timeUnit="min" unit="°C" height={big ? 300 : 190} lines={tempLines} />,
    },
    {
      id: 'spacetime',
      title: 'Space–time diagram',
      subtitle: 'T(x, t): blue cold, amber hot',
      deps: [heat, clock.t, p.length, p.duration],
      render: (big) => <HeatmapChart value={heat} version={res} xRange={[0, p.length]} yRange={[0, p.duration]} xLabel="x [cm]" yLabel="t [min]" cursorY={clock.t} height={big ? 320 : 210} />,
    },
    {
      id: 'heat',
      title: 'Heat balance',
      subtitle: 'stored = in − out, per unit cross-section [kJ/m²]',
      deps: [rows, clock.t, p.duration],
      render: (big) => (
        <TimeChart
          rows={rows}
          t={clock.t}
          duration={p.duration}
          timeUnit="min"
          unit="kJ/m²"
          height={big ? 280 : 180}
          lines={[
            { key: 'QL', label: 'in (left)', color: C.amber },
            { key: 'QR', label: 'out (right)', color: C.blue },
            { key: 'E', label: 'stored', color: C.accent, dashed: true },
          ]}
        />
      ),
    },
    {
      id: 'flux',
      title: 'Heat flux',
      subtitle: 'into the left end and out of the right end [W/m²]',
      deps: [rows, refRows, clock.t, p.duration],
      render: (big) => (
        <TimeChart
          rows={rows}
          refRows={refRows}
          t={clock.t}
          duration={p.duration}
          timeUnit="min"
          unit="W/m²"
          height={big ? 280 : 180}
          lines={[
            { key: 'qL', label: 'q in (left)', color: C.amber },
            { key: 'qR', label: 'q out (right)', color: C.blue },
          ]}
        />
      ),
    },
    {
      id: 'error',
      title: 'Numerical error',
      subtitle: 'max |T − T_exact| over the rod [K]',
      deps: [rows, refRows, clock.t, p.duration],
      render: (big) => <TimeChart rows={rows} refRows={refRows} t={clock.t} duration={p.duration} timeUnit="min" unit="K" height={big ? 280 : 170} lines={[{ key: 'err', label: '‖T − T_exact‖∞', color: C.rose }]} />,
    },
  ];

  return (
    <SimulationLayout
      simId="heat-conduction"
      paramState={ps}
      groups={HEAT_GROUPS}
      clock={clock}
      timeUnit="min"
      computing={pending}
      method="numerical"
      diagnostics={res.diagnostics}
      stats={statsOf(res, p)}
      refStats={refRuns.map((r) => ({ ...refMeta(r), stats: statsOf(r.res, r.params) }))}
      reference={reference}
      charts={charts}
      initialCharts={['profile', 'probes', 'spacetime']}
      edu={HEAT_EDU}
      exportCsv={() =>
        seriesCsv(res.series, [
          { key: 'Tq1', label: 'T(L/4) [°C]' },
          { key: 'Tmid', label: 'T(L/2) [°C]' },
          { key: 'Tq3', label: 'T(3L/4) [°C]' },
          { key: 'Tend', label: 'T(L) [°C]' },
          { key: 'qL', label: 'q_in [W/m2]' },
          { key: 'qR', label: 'q_out [W/m2]' },
          { key: 'QL', label: 'Q_in [J/m2]' },
          { key: 'QR', label: 'Q_out [J/m2]' },
          { key: 'E', label: 'stored [J/m2]' },
          { key: 'err', label: 'max error [K]' },
        ])
      }
      stage={<SimCanvas draw={draw} tRef={clock.tRef} className="h-full w-full" label="Heat conduction in a rod" />}
      stageControls={
        <>
          <StageToggle active={show.exact} color={C.text} onClick={() => setShow((s) => ({ ...s, exact: !s.exact }))}>Exact solution</StageToggle>
          <StageToggle active={show.steady} color={C.dim} onClick={() => setShow((s) => ({ ...s, steady: !s.steady }))}>Steady state</StageToggle>
          <StageToggle active={show.flux} color={C.amber} onClick={() => setShow((s) => ({ ...s, flux: !s.flux }))}>Heat flux</StageToggle>
        </>
      }
      stageLegend={
        <>
          <LegendItem color={C.blue}>Cold</LegendItem>
          <LegendItem color={C.amber}>Hot</LegendItem>
          <LegendItem color={C.text}>Exact (dashed)</LegendItem>
          <LegendItem color={C.dim}>Steady state (dotted)</LegendItem>
        </>
      }
    />
  );
}
