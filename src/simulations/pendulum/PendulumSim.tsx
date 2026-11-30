import { useDeferredValue, useMemo, useState } from 'react';
import { rowsUpTo, TimeChart, XYChart, type ChartDef } from '@/components/sim/Charts';
import { arrow, hatch, stackedBar, text } from '@/components/sim/drawing';
import { SimCanvas, type DrawFn } from '@/components/sim/SimCanvas';
import { LegendItem, SimulationLayout, StageToggle } from '@/components/sim/SimulationLayout';
import type { Stat } from '@/components/sim/types';
import { refMeta } from '@/components/sim/types';
import { useParamState } from '@/hooks/useParams';
import { useReference, useRefRuns } from '@/hooks/useReference';
import { seriesCsv } from '@/lib/export';
import { useSimClock } from '@/hooks/useSimClock';
import { fmt } from '@/lib/format';
import { DEG, wrapAngle } from '@/physics/core/math';
import { sampleAt, stateAt, toChartRows, type ChartRow } from '@/physics/core/series';
import { PENDULUM_DEFAULTS, simulatePendulum, type PendulumParams, type PendulumResult } from '@/physics/pendulum';
import { freeResponse, modalProperties } from '@/physics/sdof';
import { C } from '@/theme';
import { PENDULUM_EDU, PENDULUM_GROUPS } from './content';

export default function PendulumSim() {
  const ps = useParamState(PENDULUM_DEFAULTS);
  const p = useDeferredValue(ps.params);
  const res = useMemo(() => simulatePendulum(p), [p]);
  const clock = useSimClock(p.duration);
  const reference = useReference<PendulumParams>();
  const refRuns = useRefRuns(reference, simulatePendulum);
  const refRows = useMemo(
    () => refRuns.map((run) => ({ ...refMeta(run), rows: toChartRows(run.res.series, ['theta', 'omega', 'kinetic', 'potential', 'total'], 700).map((r): ChartRow => ({ ...r, thetaDeg: r.theta / DEG })) })),
    [refRuns],
  );
  const [show, setShow] = useState({ trail: true, vectors: true, energy: true });

  const rows = useMemo(() => {
    // linearised (small-angle) reference: θ̈ + (c/m)θ̇ + ω₀²θ = 0, solved exactly
    const lin = modalProperties(1, res.omegaSmall ** 2, p.damping / p.mass);
    return toChartRows(res.series, ['theta', 'omega', 'kinetic', 'potential', 'total', 'dissipated'], 700).map((r): ChartRow => ({
      ...r,
      thetaDeg: r.theta / DEG,
      linearDeg: freeResponse(lin, p.theta0Deg * DEG, p.omega0, r.t) / DEG,
    }));
  }, [res, p]);

  const maxAbsTheta = useMemo(() => Math.max(...rows.map((r) => Math.abs(r.thetaDeg))), [rows]);

  const draw: DrawFn = (ctx, w, h, t) => {
    const L = p.length;
    const over = res.rotates || maxAbsTheta > 90;
    const pad = 36;
    const scale = Math.min((w - 2 * pad) / (2.3 * L), (h - 2 * pad) / ((over ? 2.3 : 1.35) * L));
    const px = w / 2;
    const py = over ? h / 2 : pad + 14 + (h - 2 * pad - 1.35 * L * scale) / 2;
    const toScreen = (th: number) => [px + L * scale * Math.sin(th), py + L * scale * Math.cos(th)] as const;

    // ceiling
    hatch(ctx, px - 60, py - 14, 120, 14, 'up');
    // reference vertical and amplitude arc
    ctx.save();
    ctx.strokeStyle = C.grid;
    ctx.setLineDash([3, 4]);
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(px, py + L * scale * 1.12);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle = C.gridStrong;
    ctx.beginPath();
    ctx.arc(px, py, L * scale, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    const st = stateAt(res.series, t);
    const [bx, by] = toScreen(st.theta);

    // trail of the last ~1.2 s
    if (show.trail) {
      const span = Math.min(1.2, res.periodSmall * 0.6);
      const n = 40;
      for (let i = n; i >= 1; i--) {
        const tt = t - (span * i) / n;
        if (tt < 0) continue;
        const [x, y] = toScreen(sampleAt(res.series, 'theta', tt));
        ctx.fillStyle = `rgba(62,224,207,${0.35 * (1 - i / n)})`;
        ctx.beginPath();
        ctx.arc(x, y, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // angle arc (wrapped into (−180°, 180°] for display)
    const thW = wrapAngle(st.theta);
    ctx.save();
    ctx.strokeStyle = C.violet;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    const r0 = Math.min(46, L * scale * 0.3);
    const a0 = Math.PI / 2;
    ctx.arc(px, py, r0, a0, a0 - thW, thW > 0);
    ctx.stroke();
    ctx.restore();
    text(ctx, `θ = ${fmt(thW / DEG, 3)}°`, px + (thW >= 0 ? 10 : -10), py + r0 + 14, C.violet, thW >= 0 ? 'left' : 'right', 10.5);

    // rod
    ctx.save();
    ctx.strokeStyle = C.text;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(bx, by);
    ctx.stroke();
    ctx.fillStyle = C.muted;
    ctx.beginPath();
    ctx.arc(px, py, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // vectors: tangential velocity and gravity (and its tangential component)
    const R = 8 + 6 * Math.cbrt(p.mass);
    if (show.vectors) {
      const v = st.omega * L; // tangential speed
      const vmax = Math.sqrt(2 * p.g * L * 2) + Math.abs(p.omega0) * L + 1e-6;
      const ks = (0.22 * L * scale) / vmax;
      const tx = Math.cos(st.theta);
      const ty = -Math.sin(st.theta); // tangent direction in screen coords for +θ̇
      arrow(ctx, bx, by, bx + tx * v * ks, by + ty * v * ks, C.amber, 2.2, 9);
      const gl = 0.16 * L * scale;
      arrow(ctx, bx, by, bx, by + gl, `${C.rose}aa`, 1.6, 7);
      const ft = -Math.sin(st.theta); // tangential gravity component / mg
      arrow(ctx, bx, by, bx + tx * ft * gl, by + ty * ft * gl, C.rose, 2.2, 8);
    }

    // bob
    ctx.save();
    ctx.shadowColor = C.accent;
    ctx.shadowBlur = 18;
    const grad = ctx.createRadialGradient(bx - R / 3, by - R / 3, 1, bx, by, R);
    grad.addColorStop(0, '#f2fffd');
    grad.addColorStop(1, C.accent);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(bx, by, R, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // energy split
    if (show.energy && res.initialEnergy > 0) {
      const bw = Math.min(220, w * 0.4);
      const ex = 14;
      const ey = h - 30;
      stackedBar(ctx, ex, ey, bw, 10, [
        { value: st.kinetic, color: C.amber },
        { value: st.potential, color: C.blue },
        { value: st.dissipated, color: `${C.rose}88` },
      ], res.initialEnergy);
      text(ctx, 'Energy  Eₖ · Eₚ · E_diss', ex, ey - 9, C.dim, 'left', 10);
    }
    text(ctx, `t  ${fmt(t, 3)} s     θ̇  ${fmt(st.omega, 3)} rad/s`, 14, 16, C.muted);
  };

  const buildStats = (res: PendulumResult): Stat[] => {
    const stats: Stat[] = [
      { label: 'Small-angle period', symbol: 'T_0', num: res.periodSmall, value: fmt(res.periodSmall, 5), unit: 's', method: 'analytical' },
      { label: 'Exact period', symbol: 'T', num: res.periodExact, value: Number.isNaN(res.periodExact) ? '—' : fmt(res.periodExact, 5), unit: 's', method: 'analytical', emphasis: true, hint: 'Elliptic-integral solution for release from rest, no damping' },
      { label: 'Measured, 1st cycle', symbol: 'T_{num}', num: res.periodMeasured, value: Number.isNaN(res.periodMeasured) ? '—' : fmt(res.periodMeasured, 5), unit: 's', method: 'numerical', emphasis: true },
      { label: 'Period ratio', symbol: 'T/T_0', num: res.periodExact / res.periodSmall, value: Number.isNaN(res.periodExact) ? '—' : fmt(res.periodExact / res.periodSmall, 4), method: 'analytical' },
      { label: 'Natural frequency', symbol: '\\omega_0', num: res.omegaSmall, value: fmt(res.omegaSmall, 4), unit: 'rad/s', method: 'analytical' },
      { label: 'Damping ratio', symbol: '\\zeta', num: res.zeta, value: fmt(res.zeta, 3), method: 'analytical' },
      { label: 'Quality factor', symbol: 'Q', num: res.qualityFactor, value: fmt(res.qualityFactor, 3), method: 'analytical' },
      { label: 'Initial energy', symbol: 'E_0', num: res.initialEnergy, value: fmt(res.initialEnergy, 4), unit: 'J', method: 'analytical' },
      { label: 'Energy balance error', num: res.energyError * 100, value: fmt(res.energyError * 100, 2), unit: '%', method: 'numerical', hint: 'max |E + E_diss − E₀| / E₀ — numerical quality indicator' },
      { label: 'Time step', symbol: '\\Delta t', num: res.timeStep * 1000, value: fmt(res.timeStep * 1000, 3), unit: 'ms', method: 'numerical' },
    ];
    return stats;
  };
  const stats = buildStats(res);

  const refStats = refRuns.map((r) => ({ ...refMeta(r), stats: buildStats(r.res) }));
  const dur = p.duration;
  const charts: ChartDef[] = [
    {
      id: 'angle',
      title: 'Angle vs time',
      subtitle: 'θ(t) [°] — dashed: small-angle solution',
      deps: [rows, refRows, clock.t, dur],
      render: (big) => (
        <TimeChart rows={rows} refRows={refRows} t={clock.t} duration={dur} unit="°" symmetric height={big ? 300 : 170} lines={[{ key: 'thetaDeg', label: 'non-linear', color: C.accent }, { key: 'linearDeg', label: 'small-angle', color: C.dim, dashed: true, width: 1.2 }]} />
      ),
    },
    {
      id: 'omega',
      title: 'Angular velocity vs time',
      subtitle: 'θ̇(t) [rad/s]',
      deps: [rows, clock.t, dur],
      render: (big) => <TimeChart rows={rows} t={clock.t} duration={dur} unit="rad/s" symmetric height={big ? 300 : 160} lines={[{ key: 'omega', label: 'θ̇', color: C.amber }]} />,
    },
    {
      id: 'phase',
      title: 'Phase portrait',
      subtitle: 'θ̇ vs θ',
      deps: [rows, clock.t],
      render: (big) => {
        const shown = rowsUpTo(rows, clock.t);
        const last = shown[shown.length - 1];
        return (
          <XYChart
            height={big ? 320 : 200}
            xLabel="θ"
            xUnit="°"
            yUnit="rad/s"
            curves={[
              { id: 'full', label: 'orbit', data: rows.map((r) => ({ x: r.thetaDeg, y: r.omega })), color: C.violet, opacity: 0.22, width: 1 },
              { id: 'now', label: 'trajectory', data: shown.map((r) => ({ x: r.thetaDeg, y: r.omega })), color: C.violet },
            ]}
            markers={last ? [{ x: last.thetaDeg, y: last.omega, color: C.accent }] : []}
          />
        );
      },
    },
    {
      id: 'energy',
      title: 'Energy',
      subtitle: 'Eₖ, Eₚ, E, E_diss [J]',
      deps: [rows, clock.t, dur],
      render: (big) => (
        <TimeChart
          rows={rows}
          t={clock.t}
          duration={dur}
          unit="J"
          height={big ? 300 : 180}
          lines={[
            { key: 'kinetic', label: 'Eₖ', color: C.amber },
            { key: 'potential', label: 'Eₚ', color: C.blue },
            { key: 'total', label: 'E', color: C.text, width: 1.2 },
            { key: 'dissipated', label: 'E_diss', color: C.rose, dashed: true },
          ]}
        />
      ),
    },
  ];

  return (
    <SimulationLayout
      simId="simple-pendulum"
      paramState={ps}
      groups={PENDULUM_GROUPS}
      clock={clock}
      method="numerical"
      diagnostics={res.diagnostics}
      stats={stats}
      refStats={refStats}
      reference={reference}
      exportCsv={() => seriesCsv(res.series, [{ key: 'theta', label: 'theta [rad]' }, { key: 'omega', label: 'omega [rad/s]' }, { key: 'alpha', label: 'alpha [rad/s²]' }, { key: 'kinetic', label: 'Ek [J]' }, { key: 'potential', label: 'Ep [J]' }, { key: 'total', label: 'E [J]' }, { key: 'dissipated', label: 'E_diss [J]' }])}
      charts={charts}
      initialCharts={['angle', 'phase', 'energy']}
      edu={PENDULUM_EDU}
      stage={<SimCanvas draw={draw} tRef={clock.tRef} className="h-full w-full" label="Pendulum animation" />}
      stageControls={
        <>
          <StageToggle active={show.trail} onClick={() => setShow((s) => ({ ...s, trail: !s.trail }))}>Trail</StageToggle>
          <StageToggle active={show.vectors} color={C.amber} onClick={() => setShow((s) => ({ ...s, vectors: !s.vectors }))}>Vectors</StageToggle>
          <StageToggle active={show.energy} color={C.blue} onClick={() => setShow((s) => ({ ...s, energy: !s.energy }))}>Energy bar</StageToggle>
        </>
      }
      stageLegend={
        <>
          <LegendItem color={C.amber}>Velocity (tangential)</LegendItem>
          <LegendItem color={C.rose}>Gravity · tangential component</LegendItem>
          <LegendItem color={C.amber}>Eₖ</LegendItem>
          <LegendItem color={C.blue}>Eₚ</LegendItem>
          <LegendItem color={C.rose}>Dissipated</LegendItem>
        </>
      }
    />
  );
}
