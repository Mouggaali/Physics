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
import { fmt, fmtSI } from '@/lib/format';
import { stateAt, toChartRows, type ChartRow } from '@/physics/core/series';
import { FIELD_DEFAULTS, PARTICLES, exactState, simulateFields, type FieldParams, type FieldResult } from '@/physics/fields';
import { C } from '@/theme';
import { FIELD_EDU, FIELD_GROUPS } from './content';

/** Chooses a length unit so that the path scale reads comfortably. */
function lengthUnit(scale: number): { f: number; unit: string } {
  if (scale >= 1e3) return { f: 1e-3, unit: 'km' };
  if (scale >= 1) return { f: 1, unit: 'm' };
  if (scale >= 1e-3) return { f: 1e3, unit: 'mm' };
  return { f: 1e6, unit: 'µm' };
}

function statsOf(r: FieldResult, p: FieldParams): Stat[] {
  const a = r.a;
  const s: Stat[] = [];
  if (p.Bz !== 0) {
    s.push(
      { label: 'Larmor radius', value: fmtSI(a.larmor, 'm'), num: a.larmor, method: 'analytical', emphasis: true, symbol: 'r_L' },
      { label: 'Cyclotron period', value: fmtSI(a.periodC, 's'), num: a.periodC, method: 'analytical', emphasis: true, symbol: 'T_c' },
      { label: 'Cyclotron frequency', value: fmtSI(a.fC, 'Hz'), num: a.fC, method: 'analytical', symbol: 'f_c' },
      { label: 'E×B drift speed', value: fmtSI(Math.hypot(...a.drift), 'm/s'), num: Math.hypot(...a.drift), method: 'analytical', emphasis: true, symbol: 'v_d' },
      { label: 'Sense of gyration', value: a.omegaC > 0 ? 'clockwise' : 'counter-clockwise', method: 'analytical' },
    );
  } else s.push({ label: 'Acceleration', value: fmtSI((Math.abs(a.q) * Math.hypot(p.Ex, p.Ey)) / a.m, 'm/s²'), method: 'analytical', emphasis: true, symbol: 'a' });
  s.push(
    { label: 'Charge-to-mass ratio', value: `${fmt(a.q / a.m, 4)}`, num: a.q / a.m, unit: 'C/kg', method: 'analytical', symbol: 'q/m' },
    stat('Initial kinetic energy', r.keInitialEV, 4, { symbol: 'E_{k,0}', unit: 'eV', method: 'analytical' }),
    stat('Final kinetic energy', r.series.ch.ke[r.series.length - 1], 4, { symbol: 'E_{k}', unit: 'eV', method: 'analytical' }),
    stat('Boris vs exact', r.borisError, 2, { symbol: '\\Delta r', method: 'numerical', hint: 'Max position difference relative to the path size' }),
  );
  return s;
}

export default function FieldSim() {
  const ps = useParamState(FIELD_DEFAULTS);
  const p = useDeferredValue(ps.params);
  const reference = useReference<FieldParams>();
  const res = useMemo(() => simulateFields(p), [p]);
  const refRuns = useRefRuns(reference, simulateFields);
  const tau = res.a.tau;
  const clock = useSimClock(p.periods, true, 0.5);
  const [show, setShow] = useState({ vectors: true, centre: true, field: true });
  const tUnit = p.Bz !== 0 ? 'T_c' : 'τ';

  const scale = useMemo(() => {
    let m = 0;
    for (let i = 0; i < res.series.length; i++) m = Math.max(m, Math.abs(res.series.ch.x[i]), Math.abs(res.series.ch.y[i]));
    return m;
  }, [res]);
  const lu = lengthUnit(scale);
  const vu = lengthUnit(Math.max(...Array.from(res.series.ch.v)));
  const rowsOf = (r: FieldResult, t0: number): ChartRow[] =>
    toChartRows(r.series, ['x', 'y', 'vx', 'vy', 'v', 'ke'], 900).map((row): ChartRow => ({ t: row.t / t0, x: row.x * lu.f, y: row.y * lu.f, vx: row.vx * vu.f, vy: row.vy * vu.f, v: row.v * vu.f, ke: row.ke }));
  const rows = useMemo(() => rowsOf(res, tau), [res, tau, lu.f, vu.f]); // eslint-disable-line react-hooks/exhaustive-deps
  const refRows = useMemo(() => refRuns.map((r) => ({ ...refMeta(r), rows: rowsOf(r.res, r.res.a.tau) })), [refRuns, lu.f, vu.f]); // eslint-disable-line react-hooks/exhaustive-deps
  const qSign = PARTICLES[p.particle].q > 0;

  const draw: DrawFn = (ctx, w, h, tc) => {
    const t = tc * tau;
    const s = res.series;
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (let i = 0; i < s.length; i++) {
      x0 = Math.min(x0, s.ch.x[i]);
      x1 = Math.max(x1, s.ch.x[i]);
      y0 = Math.min(y0, s.ch.y[i]);
      y1 = Math.max(y1, s.ch.y[i]);
    }
    const span = Math.max(x1 - x0, y1 - y0, 1e-12);
    const pad = 0.12 * span;
    const v = fitView(w, h, { x0: x0 - pad, x1: x1 + pad, y0: y0 - pad, y1: y1 + pad }, { l: 20, r: 20, t: 30, b: 24 });
    drawGrid(ctx, { sx: (xu) => v.sx(xu / lu.f), sy: (yu) => v.sy(yu / lu.f), scale: v.scale / lu.f, x0: v.x0 * lu.f, x1: v.x1 * lu.f, y0: v.y0 * lu.f, y1: v.y1 * lu.f }, w, h, lu.unit, 8);

    // field symbols
    if (show.field) {
      const gap = 46;
      ctx.strokeStyle = `${C.violet}55`;
      ctx.fillStyle = `${C.violet}55`;
      for (let gx = gap / 2; gx < w; gx += gap)
        for (let gy = 40 + gap / 2; gy < h - 20; gy += gap) {
          if (p.Bz > 0) {
            ctx.beginPath();
            ctx.arc(gx, gy, 2, 0, Math.PI * 2);
            ctx.fill();
          } else if (p.Bz < 0) {
            ctx.beginPath();
            ctx.moveTo(gx - 3, gy - 3);
            ctx.lineTo(gx + 3, gy + 3);
            ctx.moveTo(gx + 3, gy - 3);
            ctx.lineTo(gx - 3, gy + 3);
            ctx.stroke();
          }
        }
      const Em = Math.hypot(p.Ex, p.Ey);
      if (Em > 0) {
        for (let gx = gap; gx < w; gx += gap * 2)
          for (let gy = 40 + gap; gy < h - 20; gy += gap * 2) arrow(ctx, gx, gy, gx + (p.Ex / Em) * 16, gy - (p.Ey / Em) * 16, `${C.lime}55`, 1.2, 5);
      }
    }

    // path
    const trace = (upTo: number, color: string, width: number, dash: number[]) => {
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
    trace(s.duration, `${C.accent}40`, 1.2, [3, 4]);
    trace(t, C.accent, 2, []);

    const st = stateAt(s, Math.min(t, s.duration));
    const px = v.sx(st.x);
    const py = v.sy(st.y);
    // guiding centre
    if (show.centre && p.Bz !== 0) {
      const a = res.a;
      const v0 = exactState(p, a, 0);
      const ux = v0.vx - a.drift[0];
      const uy = v0.vy - a.drift[1];
      const gc = (tt: number) => [a.drift[0] * tt + uy / a.omegaC, a.drift[1] * tt - ux / a.omegaC];
      const [g0x, g0y] = gc(0);
      const [gtx, gty] = gc(t);
      ctx.strokeStyle = `${C.amber}88`;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(v.sx(g0x), v.sy(g0y));
      ctx.lineTo(v.sx(gtx), v.sy(gty));
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = `${C.amber}66`;
      ctx.beginPath();
      ctx.arc(v.sx(gtx), v.sy(gty), a.larmor * v.scale, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = C.amber;
      ctx.beginPath();
      ctx.arc(v.sx(gtx), v.sy(gty), 3, 0, Math.PI * 2);
      ctx.fill();
    }
    if (show.vectors) {
      const vmax = Math.max(...Array.from(s.ch.v));
      arrow(ctx, px, py, px + (st.vx / vmax) * 60, py - (st.vy / vmax) * 60, C.text, 2, 8);
      const B = p.Bz * 1e-3;
      const fx = res.a.q * (p.Ex + st.vy * B);
      const fy = res.a.q * (p.Ey - st.vx * B);
      const fm = Math.hypot(fx, fy);
      if (fm > 0) arrow(ctx, px, py, px + (fx / fm) * 40, py - (fy / fm) * 40, C.rose, 2, 7);
    }
    ctx.fillStyle = qSign ? C.rose : C.blue;
    ctx.beginPath();
    ctx.arc(px, py, 6, 0, Math.PI * 2);
    ctx.fill();
    text(ctx, qSign ? '+' : '−', px, py, C.bg, 'center', 11);
    text(ctx, `t = ${fmt(tc, 3)} ${tUnit} = ${fmtSI(t, 's')}   |v| = ${fmtSI(Math.hypot(st.vx, st.vy), 'm/s')}`, 12, 14, C.muted, 'left', 10.5);
    text(ctx, p.Bz > 0 ? 'B out of screen (•)' : p.Bz < 0 ? 'B into screen (×)' : 'B = 0', w - 12, 14, C.violet, 'right', 10.5);
  };

  const drift = res.a.drift;
  const charts: ChartDef[] = [
    {
      id: 'pos',
      title: 'Position',
      subtitle: `x(t), y(t) [${lu.unit}]`,
      deps: [rows, refRows, clock.t, p.periods],
      render: (big) => (
        <TimeChart rows={rows} refRows={refRows} t={clock.t} duration={p.periods} timeUnit={tUnit} unit={lu.unit} height={big ? 280 : 170} lines={[{ key: 'x', label: 'x', color: C.accent }, { key: 'y', label: 'y', color: C.violet }]} />
      ),
    },
    {
      id: 'hodo',
      title: 'Hodograph',
      subtitle: `v_y vs vₓ [${vu.unit}/s] — circle around the drift velocity`,
      deps: [rows, clock.t],
      render: (big) => {
        const shown = rowsUpTo(rows, clock.t);
        const last = shown[shown.length - 1];
        return (
          <XYChart
            height={big ? 320 : 220}
            xLabel="vₓ"
            xUnit={`${vu.unit}/s`}
            yUnit={`${vu.unit}/s`}
            curves={[
              { id: 'all', label: 'v', data: rows.map((r) => ({ x: r.vx, y: r.vy })), color: C.amber, opacity: 0.25, width: 1 },
              { id: 'now', label: 'v(t)', data: shown.map((r) => ({ x: r.vx, y: r.vy })), color: C.amber, width: 2 },
            ]}
            markers={[...(last ? [{ x: last.vx, y: last.vy, color: C.text }] : []), { x: drift[0] * vu.f, y: drift[1] * vu.f, color: C.lime }]}
          />
        );
      },
    },
    {
      id: 'energy',
      title: 'Kinetic energy',
      subtitle: 'Eₖ(t) [eV] — changes only through E',
      deps: [rows, refRows, clock.t, p.periods],
      render: (big) => <TimeChart rows={rows} refRows={refRows} t={clock.t} duration={p.periods} timeUnit={tUnit} unit="eV" height={big ? 280 : 160} lines={[{ key: 'ke', label: 'Eₖ', color: C.lime }]} />,
    },
    {
      id: 'speed',
      title: 'Velocity components',
      subtitle: `vₓ, v_y [${vu.unit}/s]`,
      deps: [rows, clock.t, p.periods],
      render: (big) => (
        <TimeChart rows={rows} t={clock.t} duration={p.periods} timeUnit={tUnit} unit={`${vu.unit}/s`} symmetric height={big ? 280 : 170} lines={[{ key: 'vx', label: 'vₓ', color: C.accent }, { key: 'vy', label: 'v_y', color: C.violet }, { key: 'v', label: '|v|', color: C.text, width: 1.2 }]} />
      ),
    },
  ];

  return (
    <SimulationLayout
      simId="charged-particle"
      paramState={ps}
      groups={FIELD_GROUPS}
      clock={clock}
      timeUnit={tUnit}
      method="analytical"
      diagnostics={res.diagnostics}
      stats={statsOf(res, p)}
      refStats={refRuns.map((r) => ({ ...refMeta(r), stats: statsOf(r.res, r.params) }))}
      reference={reference}
      charts={charts}
      initialCharts={['pos', 'hodo', 'energy']}
      edu={FIELD_EDU}
      exportCsv={() => seriesCsv(res.series, [{ key: 'x', label: 'x [m]' }, { key: 'y', label: 'y [m]' }, { key: 'vx', label: 'vx [m/s]' }, { key: 'vy', label: 'vy [m/s]' }, { key: 'ke', label: 'Ek [eV]' }])}
      stage={<SimCanvas draw={draw} tRef={clock.tRef} className="h-full w-full" label="Charged particle trajectory" />}
      stageControls={
        <>
          <StageToggle active={show.vectors} onClick={() => setShow((s) => ({ ...s, vectors: !s.vectors }))}>Vectors</StageToggle>
          <StageToggle active={show.centre} color={C.amber} onClick={() => setShow((s) => ({ ...s, centre: !s.centre }))}>Guiding centre</StageToggle>
          <StageToggle active={show.field} color={C.violet} onClick={() => setShow((s) => ({ ...s, field: !s.field }))}>Fields</StageToggle>
        </>
      }
      stageLegend={
        <>
          <LegendItem color={C.accent}>Trajectory</LegendItem>
          <LegendItem color={C.text}>Velocity</LegendItem>
          <LegendItem color={C.rose}>Lorentz force</LegendItem>
          <LegendItem color={C.amber} dashed>Guiding centre</LegendItem>
          <LegendItem color={C.lime}>E field</LegendItem>
        </>
      }
    />
  );
}
