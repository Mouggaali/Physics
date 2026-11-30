import { useDeferredValue, useMemo, useState } from 'react';
import { TimeChart, XYChart, rowsUpTo, type ChartDef } from '@/components/sim/Charts';
import { arrow, drawGrid, fitView, text } from '@/components/sim/drawing';
import { SimCanvas, type DrawFn } from '@/components/sim/SimCanvas';
import { LegendItem, SimulationLayout, StageToggle } from '@/components/sim/SimulationLayout';
import { stat } from '@/components/sim/stat';
import type { Stat } from '@/components/sim/types';
import { refMeta } from '@/components/sim/types';
import { useParamState } from '@/hooks/useParams';
import { useReference, useRefRuns } from '@/hooks/useReference';
import { useSimClock } from '@/hooks/useSimClock';
import { seriesCsv } from '@/lib/export';
import { fmt } from '@/lib/format';
import { stateAt, toChartRows, type ChartRow } from '@/physics/core/series';
import { ORBIT_DEFAULTS, simulateOrbit, type OrbitParams, type OrbitResult } from '@/physics/orbit';
import { C } from '@/theme';
import { ORBIT_EDU, ORBIT_GROUPS } from './content';

const TYPE_LABEL = { circular: 'circular', elliptic: 'ellipse', parabolic: 'parabola', hyperbolic: 'hyperbola' } as const;

function statsOf(r: OrbitResult): Stat[] {
  const { el, body } = r;
  const s: Stat[] = [
    { label: 'Orbit type', value: TYPE_LABEL[el.type], method: 'analytical', emphasis: true },
    stat('Eccentricity', el.e, 4, { symbol: 'e', method: 'analytical', emphasis: true }),
    stat('Period', el.period / 60, 4, { symbol: 'T', unit: 'min', method: 'analytical', emphasis: true }),
    stat('Semi-major axis', el.a / 1e3, 5, { symbol: 'a', unit: 'km', method: 'analytical' }),
    stat('Periapsis altitude', (el.rPeri - body.R) / 1e3, 5, { symbol: 'h_p', unit: 'km', method: 'analytical' }),
    stat('Apoapsis altitude', (el.rApo - body.R) / 1e3, 5, { symbol: 'h_a', unit: 'km', method: 'analytical' }),
    stat('Circular speed at r₀', el.vCirc / 1e3, 4, { symbol: 'v_c', unit: 'km/s', method: 'analytical' }),
    stat('Escape speed at r₀', el.vEsc / 1e3, 4, { symbol: 'v_{esc}', unit: 'km/s', method: 'analytical' }),
    stat('Specific energy', el.energy / 1e6, 4, { symbol: '\\varepsilon', unit: 'MJ/kg', method: 'analytical' }),
    stat('Angular momentum', el.h / 1e9, 4, { symbol: 'h', unit: 'km²/s', method: 'analytical' }),
    stat('RK4 vs Kepler', r.rk4Error, 2, { symbol: '\\Delta r/r_0', method: 'numerical', hint: 'Independent fixed-step RK4 check' }),
  ];
  if (r.impactTime) s.splice(3, 0, stat('Time to impact', r.impactTime / 60, 4, { unit: 'min', method: 'analytical' }));
  return s;
}

function rowsOf(r: OrbitResult): ChartRow[] {
  return toChartRows(r.series, ['r', 'v', 'ke', 'pe', 'E', 'h', 'x', 'y'], 900).map(
    (row): ChartRow => ({ t: row.t / 60, alt: (row.r - r.body.R) / 1e3, v: row.v / 1e3, ke: row.ke / 1e6, pe: row.pe / 1e6, E: row.E / 1e6, h: row.h / 1e9, x: row.x / 1e3, y: row.y / 1e3 }),
  );
}

export default function OrbitSim() {
  const ps = useParamState(ORBIT_DEFAULTS);
  const p = useDeferredValue(ps.params);
  const reference = useReference<OrbitParams>();
  const res = useMemo(() => simulateOrbit(p), [p]);
  const refRuns = useRefRuns(reference, simulateOrbit);
  const durMin = res.series.duration / 60;
  const clock = useSimClock(durMin, true, 10);
  const [show, setShow] = useState({ areas: false, vectors: true, apsides: true });
  const rows = useMemo(() => rowsOf(res), [res]);
  const refRows = useMemo(() => refRuns.map((r) => ({ ...refMeta(r), rows: rowsOf(r.res) })), [refRuns]);

  const draw: DrawFn = (ctx, w, h, tMin) => {
    const t = tMin * 60;
    const s = res.series;
    const R = res.body.R;
    let x0 = -R, x1 = R, y0 = -R, y1 = R;
    for (let i = 0; i < s.length; i++) {
      x0 = Math.min(x0, s.ch.x[i]);
      x1 = Math.max(x1, s.ch.x[i]);
      y0 = Math.min(y0, s.ch.y[i]);
      y1 = Math.max(y1, s.ch.y[i]);
    }
    if (res.el.type === 'elliptic' || res.el.type === 'circular') {
      // whole ellipse visible even if not completed yet
      const { a, e, omega } = res.el;
      const b = a * Math.sqrt(1 - e * e);
      const cx = -a * e * Math.cos(omega);
      const cy = -a * e * Math.sin(omega);
      const ext = Math.max(a, b);
      x0 = Math.min(x0, cx - ext);
      x1 = Math.max(x1, cx + ext);
      y0 = Math.min(y0, cy - ext);
      y1 = Math.max(y1, cy + ext);
    }
    const pad = 0.08 * Math.max(x1 - x0, y1 - y0);
    const v = fitView(w, h, { x0: x0 - pad, x1: x1 + pad, y0: y0 - pad, y1: y1 + pad }, { l: 20, r: 20, t: 30, b: 24 });
    // scale bar in km
    drawGrid(ctx, { sx: (xk) => v.sx(xk * 1000), sy: (yk) => v.sy(yk * 1000), scale: v.scale * 1000, x0: v.x0 / 1000, x1: v.x1 / 1000, y0: v.y0 / 1000, y1: v.y1 / 1000 }, w, h, 'km', 8);

    // planet
    const pr = R * v.scale;
    if (res.body.R > 0) {
      if (p.body !== 'moon') {
        ctx.fillStyle = `${res.body.color}18`;
        ctx.beginPath();
        ctx.arc(v.sx(0), v.sy(0), (R + res.body.atmosphere) * v.scale, 0, Math.PI * 2);
        ctx.fill();
      }
      const g = ctx.createRadialGradient(v.sx(0) - pr / 3, v.sy(0) - pr / 3, pr * 0.1, v.sx(0), v.sy(0), pr);
      g.addColorStop(0, `${res.body.color}`);
      g.addColorStop(1, `${res.body.color}55`);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(v.sx(0), v.sy(0), pr, 0, Math.PI * 2);
      ctx.fill();
    }

    // equal-area wedges (Kepler's 2nd law)
    if (show.areas && (res.el.type === 'elliptic' || res.el.type === 'circular')) {
      const dtw = res.el.period / 16;
      for (let k = 0; (k + 1) * dtw <= t; k++) {
        ctx.fillStyle = k % 2 ? `${C.violet}30` : `${C.accent}26`;
        ctx.beginPath();
        ctx.moveTo(v.sx(0), v.sy(0));
        for (let j = 0; j <= 12; j++) {
          const st = stateAt(s, k * dtw + (j / 12) * dtw);
          ctx.lineTo(v.sx(st.x), v.sy(st.y));
        }
        ctx.closePath();
        ctx.fill();
      }
    }

    // predicted path and travelled trail
    const path = (upTo: number, color: string, width: number, dash: number[]) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.setLineDash(dash);
      ctx.beginPath();
      const last = Math.min(s.length - 1, Math.floor(upTo / s.dt));
      for (let i = 0; i <= last; i++) (i === 0 ? ctx.moveTo : ctx.lineTo).call(ctx, v.sx(s.ch.x[i]), v.sy(s.ch.y[i]));
      const st = stateAt(s, Math.min(upTo, s.duration));
      ctx.lineTo(v.sx(st.x), v.sy(st.y));
      ctx.stroke();
      ctx.setLineDash([]);
    };
    path(s.duration, `${C.accent}55`, 1.2, [3, 4]);
    path(t, C.accent, 2, []);

    // apsides
    if (show.apsides && res.el.e > 1e-4) {
      const { omega, rPeri, rApo } = res.el;
      const mark = (r: number, ang: number, label: string) => {
        const px = v.sx(r * Math.cos(ang));
        const py = v.sy(r * Math.sin(ang));
        ctx.fillStyle = C.amber;
        ctx.beginPath();
        ctx.arc(px, py, 3.5, 0, Math.PI * 2);
        ctx.fill();
        text(ctx, label, px + 8, py - 8, C.amber, 'left', 10);
      };
      mark(rPeri, omega, 'periapsis');
      if (Number.isFinite(rApo)) mark(rApo, omega + Math.PI, 'apoapsis');
    }

    // satellite & vectors
    const st = stateAt(s, Math.min(t, s.duration));
    const sx = v.sx(st.x);
    const sy = v.sy(st.y);
    if (show.vectors) {
      ctx.strokeStyle = `${C.text}44`;
      ctx.beginPath();
      ctx.moveTo(v.sx(0), v.sy(0));
      ctx.lineTo(sx, sy);
      ctx.stroke();
      const vmax = Math.max(...Array.from(s.ch.v));
      const k = 70 / vmax;
      arrow(ctx, sx, sy, sx + st.vx * k, sy - st.vy * k, C.amber, 2.2, 8);
      const rr = Math.hypot(st.x, st.y);
      const g = res.el.mu / (rr * rr);
      const gmax = res.el.mu / (res.el.rPeri * res.el.rPeri);
      arrow(ctx, sx, sy, sx - (st.x / rr) * 50 * (g / gmax), sy + (st.y / rr) * 50 * (g / gmax), C.rose, 2, 7);
    }
    ctx.fillStyle = C.text;
    ctx.beginPath();
    ctx.arc(sx, sy, 5, 0, Math.PI * 2);
    ctx.fill();

    const alt = (Math.hypot(st.x, st.y) - R) / 1e3;
    text(ctx, `t  ${fmt(tMin, 4)} min   altitude ${fmt(alt, 4)} km   v ${fmt(Math.hypot(st.vx, st.vy) / 1e3, 4)} km/s`, 12, 14, C.muted, 'left', 10.5);
    text(ctx, res.body.label, v.sx(0), v.sy(0), C.bg, 'center', 11);
  };

  const charts: ChartDef[] = [
    {
      id: 'alt',
      title: 'Altitude',
      subtitle: 'h(t) above the surface [km]',
      deps: [rows, refRows, clock.t, durMin],
      render: (big) => <TimeChart rows={rows} refRows={refRows} t={clock.t} duration={durMin} timeUnit="min" unit="km" height={big ? 280 : 170} lines={[{ key: 'alt', label: 'h', color: C.accent }]} />,
    },
    {
      id: 'speed',
      title: 'Speed',
      subtitle: 'v(t) [km/s] — fastest at periapsis',
      deps: [rows, refRows, clock.t, durMin],
      render: (big) => <TimeChart rows={rows} refRows={refRows} t={clock.t} duration={durMin} timeUnit="min" unit="km/s" height={big ? 280 : 160} lines={[{ key: 'v', label: 'v', color: C.amber }]} />,
    },
    {
      id: 'energy',
      title: 'Specific energy',
      subtitle: 'kinetic, potential and total [MJ/kg]',
      deps: [rows, clock.t, durMin],
      render: (big) => (
        <TimeChart
          rows={rows}
          t={clock.t}
          duration={durMin}
          timeUnit="min"
          unit="MJ/kg"
          height={big ? 280 : 180}
          lines={[
            { key: 'ke', label: 'v²/2', color: C.amber },
            { key: 'pe', label: '−μ/r', color: C.blue },
            { key: 'E', label: 'ε', color: C.text, width: 2 },
          ]}
        />
      ),
    },
    {
      id: 'path',
      title: 'Trajectory',
      subtitle: 'y vs x [km]',
      deps: [rows, clock.t],
      render: (big) => (
        <XYChart
          height={big ? 320 : 220}
          xLabel="x"
          xUnit="km"
          yUnit="km"
          curves={[
            { id: 'all', label: 'orbit', data: rows.map((r) => ({ x: r.x, y: r.y })), color: C.accent, opacity: 0.3, width: 1 },
            { id: 'now', label: 'flown', data: rowsUpTo(rows, clock.t).map((r) => ({ x: r.x, y: r.y })), color: C.accent, width: 2 },
          ]}
        />
      ),
    },
  ];

  return (
    <SimulationLayout
      simId="orbital-mechanics"
      paramState={ps}
      groups={ORBIT_GROUPS}
      clock={clock}
      timeUnit="min"
      method="analytical"
      diagnostics={res.diagnostics}
      stats={statsOf(res)}
      refStats={refRuns.map((r) => ({ ...refMeta(r), stats: statsOf(r.res) }))}
      reference={reference}
      charts={charts}
      initialCharts={['alt', 'speed', 'energy']}
      edu={ORBIT_EDU}
      exportCsv={() => seriesCsv(res.series, [{ key: 'x', label: 'x [m]' }, { key: 'y', label: 'y [m]' }, { key: 'vx', label: 'vx [m/s]' }, { key: 'vy', label: 'vy [m/s]' }, { key: 'r', label: 'r [m]' }, { key: 'E', label: 'specific energy [J/kg]' }])}
      stage={<SimCanvas draw={draw} tRef={clock.tRef} className="h-full w-full" label="Orbit animation" />}
      stageControls={
        <>
          <StageToggle active={show.vectors} color={C.amber} onClick={() => setShow((s) => ({ ...s, vectors: !s.vectors }))}>Vectors</StageToggle>
          <StageToggle active={show.apsides} color={C.amber} onClick={() => setShow((s) => ({ ...s, apsides: !s.apsides }))}>Apsides</StageToggle>
          <StageToggle active={show.areas} color={C.violet} onClick={() => setShow((s) => ({ ...s, areas: !s.areas }))}>Equal areas</StageToggle>
        </>
      }
      stageLegend={
        <>
          <LegendItem color={C.accent}>Trajectory</LegendItem>
          <LegendItem color={C.amber}>Velocity</LegendItem>
          <LegendItem color={C.rose}>Gravity</LegendItem>
          {show.areas && <LegendItem color={C.violet}>Area swept in T/16</LegendItem>}
        </>
      }
    />
  );
}
