import { useDeferredValue, useMemo, useState } from 'react';
import { rowsUpTo, TimeChart, XYChart, type ChartDef } from '@/components/sim/Charts';
import { drawOscillator } from '@/components/sim/oscillator';
import { SimCanvas, type DrawFn } from '@/components/sim/SimCanvas';
import { LegendItem, SimulationLayout, StageToggle } from '@/components/sim/SimulationLayout';
import type { Stat } from '@/components/sim/types';
import { useParamState } from '@/hooks/useParams';
import { useSimClock } from '@/hooks/useSimClock';
import { fmt } from '@/lib/format';
import { maxAbs, sampleAt, toChartRows, type ChartRow } from '@/physics/core/series';
import { SDOF_DEFAULTS, simulateSDOF } from '@/physics/sdof';
import { C } from '@/theme';
import { SDOF_EDU, SDOF_GROUPS } from './content';

const REGIME: Record<string, string> = { undamped: 'Undamped', underdamped: 'Underdamped', critical: 'Critical', overdamped: 'Overdamped' };

export default function SDOFSim() {
  const ps = useParamState(SDOF_DEFAULTS);
  const p = useDeferredValue(ps.params);
  const res = useMemo(() => simulateSDOF(p), [p]);
  const clock = useSimClock(p.duration);
  const [show, setShow] = useState({ trace: true, force: true });
  const rows = useMemo(
    () =>
      toChartRows(res.series, ['x', 'v', 'a', 'F', 'kinetic', 'potential', 'dissipated', 'work'], 700).map((r): ChartRow => ({
        ...r,
        mech: r.kinetic + r.potential,
      })),
    [res],
  );
  const xMax = useMemo(() => Math.max(maxAbs(res.series.ch.x), 1e-6), [res]);
  const Fmax = useMemo(() => Math.max(maxAbs(res.series.ch.F), 1e-9), [res]);
  const mp = res.modal;

  const draw: DrawFn = (ctx, w, h, t) => {
    drawOscillator(ctx, w, h, {
      t,
      x: sampleAt(res.series, 'x', t),
      xMax,
      F: sampleAt(res.series, 'F', t),
      Fmax,
      history: (tt) => sampleAt(res.series, 'x', tt),
      window: Math.min(p.duration, Math.max(2, Math.min(10, 4 * mp.periodN))),
      showForce: show.force && p.load !== 'free',
      showTrace: show.trace,
      showDamper: p.damping > 0,
      envelope: res.harmonic?.amplitude,
    });
  };

  const stats: Stat[] = [
    { label: 'Natural frequency', symbol: 'f_n', value: fmt(mp.fN, 4), unit: 'Hz', method: 'analytical', emphasis: true },
    { label: 'Circular frequency', symbol: '\\omega_n', value: fmt(mp.omegaN, 4), unit: 'rad/s', method: 'analytical' },
    { label: 'Damping ratio', symbol: '\\zeta', value: fmt(mp.zeta, 4), unit: REGIME[mp.regime], method: 'analytical', emphasis: true },
    { label: 'Damped frequency', symbol: 'f_d', value: Number.isNaN(mp.fD) ? '—' : fmt(mp.fD, 4), unit: 'Hz', method: 'analytical', emphasis: true },
    { label: 'Natural period', symbol: 'T_n', value: fmt(mp.periodN, 4), unit: 's', method: 'analytical' },
    { label: 'Critical damping', symbol: 'c_{cr}', value: fmt(mp.cCritical, 4), unit: 'N·s/m', method: 'analytical' },
    { label: 'Peak displacement', symbol: '|x|_{max}', value: fmt(res.peakDisplacement, 4), unit: 'm', method: 'numerical' },
  ];
  if (p.load !== 'free') {
    stats.push({ label: 'Static deflection', symbol: 'x_{st}', value: fmt(res.staticDeflection, 4), unit: 'm', method: 'analytical' });
    stats.push({ label: 'Peak / static', symbol: 'x_{max}/x_{st}', value: fmt(res.peakDisplacement / res.staticDeflection, 4), method: 'numerical' });
  }
  if (p.load === 'impulse') stats.push({ label: 'Impulse', symbol: 'I', value: fmt(p.F0 * res.effectivePulse, 4), unit: 'N·s', method: 'analytical' });
  if (res.harmonic) {
    stats.push(
      { label: 'Frequency ratio', symbol: 'r', value: fmt(res.harmonic.r, 4), method: 'analytical' },
      { label: 'Steady-state amplitude', symbol: 'X', value: fmt(res.harmonic.amplitude, 4), unit: 'm', method: 'analytical' },
      { label: 'Amplification', symbol: 'DAF', value: fmt(res.harmonic.daf, 4), method: 'analytical' },
      { label: 'Phase lag', symbol: '\\varphi', value: fmt((res.harmonic.phase * 180) / Math.PI, 4), unit: '°', method: 'analytical' },
    );
  }
  stats.push(
    { label: 'Max error vs exact', symbol: '\\varepsilon', value: fmt(res.maxError, 2), unit: 'm', method: 'numerical', hint: 'max |x_num − x_exact| over the simulation' },
    { label: 'Energy balance error', value: fmt(res.energyBalanceError * 100, 2), unit: '%', method: 'numerical' },
  );

  const dur = p.duration;
  const charts: ChartDef[] = [
    {
      id: 'x',
      title: 'Displacement',
      subtitle: 'x(t) [m]',
      deps: [rows, clock.t, dur, p.load],
      render: (big) => <TimeChart rows={rows} t={clock.t} duration={dur} unit="m" symmetric={p.load === 'free'} height={big ? 300 : 170} lines={[{ key: 'x', label: 'x', color: C.amber }]} />,
    },
    {
      id: 'v',
      title: 'Velocity',
      subtitle: 'ẋ(t) [m/s]',
      deps: [rows, clock.t, dur],
      render: (big) => <TimeChart rows={rows} t={clock.t} duration={dur} unit="m/s" symmetric height={big ? 300 : 160} lines={[{ key: 'v', label: 'ẋ', color: C.accent }]} />,
    },
    {
      id: 'a',
      title: 'Acceleration',
      subtitle: 'ẍ(t) [m/s²]',
      deps: [rows, clock.t, dur],
      render: (big) => <TimeChart rows={rows} t={clock.t} duration={dur} unit="m/s²" symmetric height={big ? 300 : 160} lines={[{ key: 'a', label: 'ẍ', color: C.violet }]} />,
    },
    {
      id: 'phase',
      title: 'Phase portrait',
      subtitle: 'ẋ vs x',
      deps: [rows, clock.t],
      render: (big) => {
        const shown = rowsUpTo(rows, clock.t);
        const last = shown[shown.length - 1];
        return (
          <XYChart
            height={big ? 320 : 200}
            xLabel="x"
            xUnit="m"
            yUnit="m/s"
            curves={[
              { id: 'full', label: 'orbit', data: rows.map((r) => ({ x: r.x, y: r.v })), color: C.violet, opacity: 0.2, width: 1 },
              { id: 'now', label: 'trajectory', data: shown.map((r) => ({ x: r.x, y: r.v })), color: C.violet },
            ]}
            markers={last ? [{ x: last.x, y: last.v, color: C.amber }] : []}
          />
        );
      },
    },
    {
      id: 'energy',
      title: 'Energy',
      subtitle: 'Eₖ, Eₚ, E_diss, W_ext [J]',
      deps: [rows, clock.t, dur, p.load],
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
            { key: 'mech', label: 'Eₖ+Eₚ', color: C.text, width: 1.2 },
            { key: 'dissipated', label: 'E_diss', color: C.rose, dashed: true },
            ...(p.load !== 'free' ? [{ key: 'work', label: 'W_ext', color: C.lime, dashed: true }] : []),
          ]}
        />
      ),
    },
    {
      id: 'F',
      title: 'External load',
      subtitle: 'F(t) [N]',
      deps: [rows, clock.t, dur],
      render: (big) => <TimeChart rows={rows} t={clock.t} duration={dur} unit="N" height={big ? 300 : 140} lines={[{ key: 'F', label: 'F', color: C.rose }]} />,
    },
  ];

  return (
    <SimulationLayout
      simId="sdof-system"
      paramState={ps}
      groups={SDOF_GROUPS}
      clock={clock}
      method="numerical"
      diagnostics={res.diagnostics}
      stats={stats}
      charts={charts}
      initialCharts={['x', 'phase', 'energy']}
      edu={SDOF_EDU}
      stage={<SimCanvas draw={draw} tRef={clock.tRef} className="h-full w-full" label="Mass–spring–damper animation" />}
      stageControls={
        <>
          <StageToggle active={show.trace} color={C.amber} onClick={() => setShow((s) => ({ ...s, trace: !s.trace }))}>Time trace</StageToggle>
          {p.load !== 'free' && (
            <StageToggle active={show.force} color={C.rose} onClick={() => setShow((s) => ({ ...s, force: !s.force }))}>Load</StageToggle>
          )}
        </>
      }
      stageLegend={
        <>
          <LegendItem color={C.accent}>Spring k</LegendItem>
          <LegendItem color={C.violet}>Damper c</LegendItem>
          <LegendItem color={C.amber}>Mass m · x(t) history</LegendItem>
          {p.load !== 'free' && <LegendItem color={C.rose}>Load F(t)</LegendItem>}
          {res.harmonic && <LegendItem color={C.lime} dashed>Steady-state amplitude</LegendItem>}
        </>
      }
    />
  );
}
