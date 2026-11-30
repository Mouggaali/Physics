import { useDeferredValue, useMemo, useState } from 'react';
import { rowsUpTo, TimeChart, XYChart, type ChartDef } from '@/components/sim/Charts';
import { arrow, drawGrid, fitView, hatch, text, type View } from '@/components/sim/drawing';
import { SimCanvas, type DrawFn } from '@/components/sim/SimCanvas';
import { LegendItem, SimulationLayout, StageToggle } from '@/components/sim/SimulationLayout';
import type { Stat } from '@/components/sim/types';
import { refMeta } from '@/components/sim/types';
import { useParamState } from '@/hooks/useParams';
import { useReference, useRefRuns } from '@/hooks/useReference';
import { seriesCsv } from '@/lib/export';
import { useSimClock } from '@/hooks/useSimClock';
import { fmt } from '@/lib/format';
import { stateAt, toChartRows, type TimeSeries } from '@/physics/core/series';
import { PROJECTILE_DEFAULTS, rangeVsAngle, simulateProjectile, type ProjectileChannel, type ProjectileParams, type ProjectileResult } from '@/physics/projectile';
import { C } from '@/theme';
import { PROJECTILE_EDU, PROJECTILE_GROUPS } from './content';

function tracePath(ctx: CanvasRenderingContext2D, v: View, s: TimeSeries<ProjectileChannel>, upTo = Infinity) {
  ctx.beginPath();
  const n = Math.min(s.length - 1, Math.floor(upTo / s.dt));
  const stride = Math.max(1, Math.floor(s.length / 800));
  ctx.moveTo(v.sx(s.ch.x[0]), v.sy(s.ch.y[0]));
  for (let i = stride; i <= n; i += stride) ctx.lineTo(v.sx(s.ch.x[i]), v.sy(s.ch.y[i]));
  if (upTo !== Infinity) {
    const st = stateAt(s, upTo);
    ctx.lineTo(v.sx(st.x), v.sy(st.y));
  } else {
    ctx.lineTo(v.sx(s.ch.x[s.length - 1]), v.sy(s.ch.y[s.length - 1]));
  }
  ctx.stroke();
}

export default function ProjectileSim() {
  const ps = useParamState(PROJECTILE_DEFAULTS);
  const p = useDeferredValue(ps.params);
  const res = useMemo(() => simulateProjectile(p), [p]);
  const vac = useMemo(() => (p.drag ? simulateProjectile({ ...p, drag: false }) : null), [p]);
  const reference = useReference<ProjectileParams>();
  const refRuns = useRefRuns(reference, (q: ProjectileParams) => ({ run: simulateProjectile(q), vac: q.drag ? simulateProjectile({ ...q, drag: false }) : null }));
  const refRows = useMemo(() => refRuns.map((r) => ({ ...refMeta(r), rows: toChartRows(r.res.run.series, ['y', 'vx', 'vy', 'speed'], 500) })), [refRuns]);
  const sweep = useMemo(() => rangeVsAngle(p, 1), [p]);
  const clock = useSimClock(res.flightTime);
  const [show, setShow] = useState({ velocity: true, components: false, accel: true, ghost: true });
  const rows = useMemo(() => toChartRows(res.series, ['x', 'y', 'vx', 'vy', 'ax', 'ay', 'speed'], 500), [res]);

  const draw: DrawFn = (ctx, w, h, t) => {
    const s = res.series;
    const xMax = Math.max(res.range, vac && show.ghost ? vac.range : 0, 1) * 1.06;
    const yMax = Math.max(res.maxHeight, vac && show.ghost ? vac.maxHeight : 0, p.h0, xMax * 0.08) * 1.15;
    const v = fitView(w, h, { x0: -xMax * 0.03, x1: xMax, y0: 0, y1: yMax }, { l: 28, r: 20, t: 40, b: 34 }, 'bottom-left');
    drawGrid(ctx, v, w, h, 'm');

    // ground & launch tower
    const gy = v.sy(0);
    hatch(ctx, 0, gy, w, h - gy);
    if (p.h0 > 0) {
      const tw = 12;
      ctx.fillStyle = C.raised;
      ctx.fillRect(v.sx(0) - tw, v.sy(p.h0), tw, gy - v.sy(p.h0));
      ctx.strokeStyle = C.line;
      ctx.strokeRect(v.sx(0) - tw + 0.5, v.sy(p.h0) + 0.5, tw, gy - v.sy(p.h0));
    }

    // vacuum reference
    if (vac && show.ghost) {
      ctx.save();
      ctx.strokeStyle = C.dim;
      ctx.setLineDash([3, 5]);
      ctx.lineWidth = 1.2;
      tracePath(ctx, v, vac.series);
      ctx.restore();
    }
    // predicted path + travelled trail
    ctx.save();
    ctx.strokeStyle = `${C.accent}40`;
    ctx.setLineDash([2, 4]);
    tracePath(ctx, v, s);
    ctx.setLineDash([]);
    ctx.strokeStyle = C.accent;
    ctx.lineWidth = 2;
    tracePath(ctx, v, s, t);
    ctx.restore();

    // apex & impact markers
    const apexReached = t >= res.apexTime;
    if (apexReached && res.apexTime > 0) {
      const a = stateAt(s, res.apexTime);
      ctx.fillStyle = C.violet;
      ctx.beginPath();
      ctx.arc(v.sx(a.x), v.sy(a.y), 3, 0, Math.PI * 2);
      ctx.fill();
      text(ctx, `H = ${fmt(res.maxHeight)} m`, v.sx(a.x), v.sy(a.y) - 12, C.violet, 'center', 10);
    }
    if (t >= res.flightTime - 1e-9) {
      text(ctx, `R = ${fmt(res.range)} m`, v.sx(res.range), gy + 14, C.accent, 'center', 10);
    }

    // body & vectors
    const st = stateAt(s, t);
    const bx = v.sx(st.x);
    const by = v.sy(st.y);
    const vScale = (0.16 * Math.min(w, h)) / Math.max(p.v0, 1);
    const aScale = (0.1 * Math.min(w, h)) / Math.max(p.g, 0.1);
    if (show.components) {
      arrow(ctx, bx, by, bx + st.vx * vScale, by, `${C.amber}90`, 1.5, 6);
      arrow(ctx, bx, by, bx, by - st.vy * vScale, `${C.amber}90`, 1.5, 6);
    }
    if (show.velocity) arrow(ctx, bx, by, bx + st.vx * vScale, by - st.vy * vScale, C.amber, 2.2, 9);
    if (show.accel) arrow(ctx, bx, by, bx + st.ax * aScale, by - st.ay * aScale, C.rose, 2.2, 9);
    ctx.save();
    ctx.shadowColor = C.accent;
    ctx.shadowBlur = 14;
    ctx.fillStyle = C.text;
    ctx.beginPath();
    ctx.arc(bx, by, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // HUD
    const hud = `x  ${fmt(st.x, 4)} m   y  ${fmt(st.y, 4)} m   |v|  ${fmt(st.speed, 4)} m/s`;
    text(ctx, `t  ${fmt(t, 3)} s`, 14, 16, C.muted);
    if (w > 520) text(ctx, hud, 110, 16, C.muted);
    else text(ctx, hud, 14, 32, C.muted, 'left', 10);
  };

  const buildStats = (res: ProjectileResult, p: ProjectileParams, vac: ProjectileResult | null): Stat[] => {
    const pct = vac ? (1 - res.range / vac.range) * 100 : 0;
    const m = res.method;
    const stats: Stat[] = [
      { label: 'Range', symbol: 'R', num: res.range, value: fmt(res.range, 4), unit: 'm', method: m, emphasis: true },
      { label: 'Max height', symbol: 'H', num: res.maxHeight, value: fmt(res.maxHeight, 4), unit: 'm', method: m, emphasis: true },
      { label: 'Flight time', symbol: 'T', num: res.flightTime, value: fmt(res.flightTime, 4), unit: 's', method: m, emphasis: true },
      { label: 'Time to apex', symbol: 't_H', num: res.apexTime, value: fmt(res.apexTime, 4), unit: 's', method: m },
      { label: 'Impact speed', symbol: 'v_T', num: res.impactSpeed, value: fmt(res.impactSpeed, 4), unit: 'm/s', method: m },
      { label: 'Impact angle', num: res.impactAngleDeg, value: fmt(res.impactAngleDeg, 3), unit: '° below hor.', method: m },
    ];
    if (p.drag) {
      stats.push(
        { label: 'Terminal speed', symbol: 'v_t', num: res.terminalSpeed ?? NaN, value: fmt(res.terminalSpeed ?? NaN, 4), unit: 'm/s', method: 'analytical' },
        { label: 'Range lost to drag', num: pct, value: fmt(pct, 3), unit: '%', method: 'numerical', hint: 'Compared with the vacuum solution' },
        { label: 'Drag constant', symbol: 'k', num: res.dragConstant, value: fmt(res.dragConstant, 3), unit: 'kg/m', method: 'analytical' },
        { label: 'Reynolds (launch)', symbol: 'Re', num: res.reynolds ?? NaN, value: fmt(res.reynolds ?? NaN, 3), method: 'analytical' },
      );
    }
    return stats;
  };
  const stats = buildStats(res, p, vac);

  const refStats = refRuns.map((r) => ({ ...refMeta(r), stats: buildStats(r.res.run, r.params, r.res.vac) }));

  const bestAngle = sweep.reduce((a, b) => (b.range > a.range ? b : a));
  const charts: ChartDef[] = [
    {
      id: 'height',
      title: 'Height vs time',
      subtitle: 'y(t) [m]',
      deps: [rows, refRows, clock.t, res.flightTime],
      render: (big) => <TimeChart rows={rows} refRows={refRows} t={clock.t} duration={res.flightTime} unit="m" height={big ? 300 : 160} lines={[{ key: 'y', label: 'y', color: C.accent }]} />,
    },
    {
      id: 'velocity',
      title: 'Velocity vs time',
      subtitle: '|v|, vₓ, v_y [m/s]',
      deps: [rows, refRows, clock.t, res.flightTime],
      render: (big) => (
        <TimeChart
          rows={rows}
          refRows={refRows}
          t={clock.t}
          duration={res.flightTime}
          unit="m/s"
          height={big ? 300 : 170}
          lines={[
            { key: 'speed', label: '|v|', color: C.amber },
            { key: 'vx', label: 'vₓ', color: C.blue, dashed: true },
            { key: 'vy', label: 'v_y', color: C.violet, dashed: true },
          ]}
        />
      ),
    },
    {
      id: 'accel',
      title: 'Acceleration vs time',
      subtitle: 'aₓ, a_y [m/s²]',
      deps: [rows, clock.t, res.flightTime],
      render: (big) => (
        <TimeChart
          rows={rows}
          t={clock.t}
          duration={res.flightTime}
          unit="m/s²"
          height={big ? 300 : 160}
          lines={[
            { key: 'ax', label: 'aₓ', color: C.rose, dashed: true },
            { key: 'ay', label: 'a_y', color: C.rose },
          ]}
        />
      ),
    },
    {
      id: 'trajectory',
      title: 'Trajectory',
      subtitle: 'y(x) [m] — dashed: vacuum',
      deps: [rows, clock.t, vac, res],
      render: (big) => (
        <XYChart
          height={big ? 300 : 170}
          xUnit="m"
          yUnit="m"
          xLabel="x"
          curves={[
            ...(vac ? [{ id: 'vac', label: 'vacuum', data: toChartRows(vac.series, ['x', 'y'], 300).map((r) => ({ x: r.x, y: r.y })), color: C.dim, dashed: true }] : []),
            { id: 'traj', label: 'trajectory', data: rowsUpTo(rows, clock.t).map((r) => ({ x: r.x, y: r.y })), color: C.accent },
          ]}
          xDomain={[0, Math.max(res.range, vac?.range ?? 0) * 1.05 || 1]}
          yDomain={[0, Math.max(res.maxHeight, vac?.maxHeight ?? 0) * 1.1 || 1]}
        />
      ),
    },
    {
      id: 'sweep',
      title: 'Range vs launch angle',
      subtitle: `optimum ≈ ${bestAngle.angle}° · marker: current angle`,
      deps: [sweep, p.drag, p.angleDeg, res.range, bestAngle.angle],
      render: (big) => (
        <XYChart
          height={big ? 300 : 170}
          xUnit="°"
          yUnit="m"
          xLabel="θ"
          xDomain={[0, 90]}
          curves={[
            ...(p.drag ? [{ id: 'vac', label: 'vacuum', data: sweep.map((d) => ({ x: d.angle, y: d.vacuum })), color: C.dim, dashed: true }] : []),
            { id: 'r', label: p.drag ? 'with drag' : 'vacuum', data: sweep.map((d) => ({ x: d.angle, y: d.range })), color: C.lime },
          ]}
          vlines={[{ x: bestAngle.angle, color: C.lime }]}
          markers={[{ x: p.angleDeg, y: res.range, color: C.accent }]}
        />
      ),
    },
  ];

  return (
    <SimulationLayout
      simId="projectile-motion"
      paramState={ps}
      groups={PROJECTILE_GROUPS}
      clock={clock}
      method={res.method}
      diagnostics={res.diagnostics}
      stats={stats}
      refStats={refStats}
      reference={reference}
      exportCsv={() => seriesCsv(res.series, [{ key: 'x', label: 'x [m]' }, { key: 'y', label: 'y [m]' }, { key: 'vx', label: 'vx [m/s]' }, { key: 'vy', label: 'vy [m/s]' }, { key: 'ax', label: 'ax [m/s²]' }, { key: 'ay', label: 'ay [m/s²]' }, { key: 'speed', label: '|v| [m/s]' }])}
      charts={charts}
      initialCharts={['height', 'velocity', 'sweep']}
      edu={PROJECTILE_EDU}
      stage={<SimCanvas draw={draw} tRef={clock.tRef} className="h-full w-full" label="Projectile trajectory animation" />}
      stageControls={
        <>
          <StageToggle active={show.velocity} color={C.amber} onClick={() => setShow((s) => ({ ...s, velocity: !s.velocity }))}>Velocity</StageToggle>
          <StageToggle active={show.components} color={C.amber} onClick={() => setShow((s) => ({ ...s, components: !s.components }))}>Components</StageToggle>
          <StageToggle active={show.accel} color={C.rose} onClick={() => setShow((s) => ({ ...s, accel: !s.accel }))}>Acceleration</StageToggle>
          {p.drag && <StageToggle active={show.ghost} color={C.dim} onClick={() => setShow((s) => ({ ...s, ghost: !s.ghost }))}>Vacuum path</StageToggle>}
        </>
      }
      stageLegend={
        <>
          <LegendItem color={C.accent}>Trajectory</LegendItem>
          <LegendItem color={C.amber}>Velocity v</LegendItem>
          <LegendItem color={C.rose}>Acceleration a</LegendItem>
          {p.drag && <LegendItem color={C.dim} dashed>Vacuum reference</LegendItem>}
        </>
      }
    />
  );
}
