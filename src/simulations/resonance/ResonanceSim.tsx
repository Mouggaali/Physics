import { Crosshair } from 'lucide-react';
import { useDeferredValue, useMemo, useState } from 'react';
import { TimeChart, XYChart, type ChartDef, type Curve } from '@/components/sim/Charts';
import { drawOscillator } from '@/components/sim/oscillator';
import { SimCanvas, type DrawFn } from '@/components/sim/SimCanvas';
import { LegendItem, SimulationLayout, StageToggle } from '@/components/sim/SimulationLayout';
import type { Stat } from '@/components/sim/types';
import { refMeta } from '@/components/sim/types';
import { useParamState } from '@/hooks/useParams';
import { useReference, useRefRuns } from '@/hooks/useReference';
import { seriesCsv } from '@/lib/export';
import { useSimClock } from '@/hooks/useSimClock';
import { fmt } from '@/lib/format';
import { maxAbs, sampleAt, toChartRows, type ChartRow } from '@/physics/core/series';
import { RESONANCE_DEFAULTS, responseCurve, simulateResonance, type ResonanceParams, type ResonanceResult } from '@/physics/resonance';
import { C } from '@/theme';
import { RESONANCE_EDU, RESONANCE_GROUPS } from './content';

const FAMILY = [0.02, 0.05, 0.1, 0.2, 0.5, 1];

export default function ResonanceSim() {
  const ps = useParamState(RESONANCE_DEFAULTS);
  const p = useDeferredValue(ps.params);
  const res = useMemo(() => simulateResonance(p), [p]);
  const clock = useSimClock(p.duration);
  const reference = useReference<ResonanceParams>();
  const refRuns = useRefRuns(reference, simulateResonance);
  const refRows = useMemo(() => refRuns.map((r) => ({ ...refMeta(r), rows: toChartRows(r.res.sdof.series, ['x'], 900) })), [refRuns]);
  const [show, setShow] = useState({ family: true, trace: true, envelope: true });
  const mp = res.modal;
  const fMax = Math.max(3 * mp.fN, p.forcingFreq * 1.15);

  const curves = useMemo(() => {
    const current = responseCurve(mp, p.stiffness, p.F0, p.zeta, fMax, 500);
    const family = FAMILY.map((z) => ({ z, pts: responseCurve(mp, p.stiffness, p.F0, z, fMax, 300) }));
    return { current, family };
  }, [mp, p.stiffness, p.F0, p.zeta, fMax]);

  const rows = useMemo(
    () => toChartRows(res.sdof.series, ['x', 'F'], 900).map((r): ChartRow => ({ ...r, Fk: r.F / p.stiffness })),
    [res, p.stiffness],
  );
  const xMax = useMemo(() => Math.max(maxAbs(res.sdof.series.ch.x), res.amplitude, 1e-9), [res]);

  // amplitude measured over the last forcing period up to the playhead
  const measured = useMemo(() => {
    const T = 1 / p.forcingFreq;
    const s = res.sdof.series;
    const i1 = Math.min(s.length - 1, Math.floor(clock.t / s.dt));
    const i0 = Math.max(0, Math.floor((clock.t - T) / s.dt));
    return clock.t < T ? NaN : maxAbs(s.ch.x, i0, i1 + 1);
  }, [res, clock.t, p.forcingFreq]);

  const draw: DrawFn = (ctx, w, h, t) => {
    drawOscillator(ctx, w, h, {
      t,
      x: sampleAt(res.sdof.series, 'x', t),
      xMax,
      F: sampleAt(res.sdof.series, 'F', t),
      Fmax: p.F0,
      history: (tt) => sampleAt(res.sdof.series, 'x', tt),
      window: Math.min(p.duration, Math.max(2, Math.min(8, 6 / p.forcingFreq))),
      showForce: true,
      showTrace: show.trace,
      showDamper: true,
      envelope: show.envelope ? res.amplitude : undefined,
    });
  };

  const snap = () => ps.set('forcingFreq', Math.round((res.peakFreq || mp.fN) * 100) / 100);

  const buildStats = (res: ResonanceResult, measured: number): Stat[] => {
    const mp = res.modal;
    const stats: Stat[] = [
      { label: 'Natural frequency', symbol: 'f_n', num: mp.fN, value: fmt(mp.fN, 4), unit: 'Hz', method: 'analytical' },
      { label: 'Frequency ratio', symbol: 'r', num: res.r, value: fmt(res.r, 4), method: 'analytical', emphasis: true },
      { label: 'Amplification', symbol: 'DAF', num: res.daf, value: fmt(res.daf, 4), method: 'analytical', emphasis: true },
      { label: 'Phase lag', symbol: '\\varphi', num: res.phaseDeg, value: fmt(res.phaseDeg, 4), unit: '°', method: 'analytical', emphasis: true },
      { label: 'Steady-state amplitude', symbol: 'X', num: res.amplitude, value: fmt(res.amplitude, 4), unit: 'm', method: 'analytical' },
      { label: 'Amplitude, last cycle', symbol: 'X_{num}', num: measured, value: Number.isNaN(measured) ? '—' : fmt(measured, 4), unit: 'm', method: 'numerical', hint: 'Max |x| over the last forcing period up to the playhead' },
      { label: 'Peak frequency', symbol: 'f_{peak}', num: res.peakFreq, value: res.peakFreq > 0 ? fmt(res.peakFreq, 4) : 'none', unit: res.peakFreq > 0 ? 'Hz' : '', method: 'analytical' },
      { label: 'Peak amplification', symbol: 'DAF_{max}', num: res.peakDaf, value: fmt(res.peakDaf, 4), method: 'analytical' },
      { label: 'Quality factor', symbol: 'Q', num: res.quality, value: fmt(res.quality, 4), method: 'analytical' },
      { label: 'Bandwidth (−3 dB)', symbol: '\\Delta f', num: res.bandwidth, value: fmt(res.bandwidth, 3), unit: 'Hz', method: 'analytical' },
      { label: 'Damping coefficient', symbol: 'c', num: res.damping, value: fmt(res.damping, 4), unit: 'N·s/m', method: 'analytical' },
      { label: 'Transient time const.', symbol: '\\tau', num: res.decayTime, value: fmt(res.decayTime, 3), unit: 's', method: 'analytical' },
    ];
    return stats;
  };
  const stats = buildStats(res, measured);

  const refStats = refRuns.map((r) => ({ ...refMeta(r), stats: buildStats(r.res, NaN) }));

  const familyCurves = (key: 'daf' | 'phaseDeg'): Curve[] =>
    show.family
      ? curves.family.map(({ z, pts }) => ({ id: `z${z}`, label: `ζ=${z}`, data: pts.map((d) => ({ x: d.f, y: d[key] })), color: C.muted, opacity: 0.28, width: 1 }))
      : [];
  const dafTop = Math.min(Math.max(res.peakDaf, show.family ? 10 : 2) * 1.12, 80);

  const charts: ChartDef[] = [
    {
      id: 'frf',
      title: 'Frequency response',
      subtitle: 'DAF = X/(F₀/k) vs f — grey: ζ family',
      deps: [curves, show.family, p.forcingFreq, res, dafTop],
      render: (big) => (
        <XYChart
          height={big ? 320 : 200}
          xLabel="f"
          xUnit="Hz"
          xDomain={[0, fMax]}
          yDomain={[0, dafTop]}
          curves={[...familyCurves('daf'), { id: 'cur', label: `ζ=${p.zeta}`, data: curves.current.map((d) => ({ x: d.f, y: d.daf })), color: C.accent, width: 2.2 }]}
          vlines={[{ x: mp.fN, color: C.dim, label: 'fₙ' }, { x: p.forcingFreq, color: C.amber }]}
          markers={[{ x: p.forcingFreq, y: Math.min(res.daf, dafTop), color: C.amber }]}
        />
      ),
    },
    {
      id: 'amp',
      title: 'Amplitude vs frequency',
      subtitle: 'X [m] for the current F₀, k, ζ',
      deps: [curves, p.forcingFreq, res],
      render: (big) => (
        <XYChart
          height={big ? 320 : 180}
          xLabel="f"
          xUnit="Hz"
          yUnit="m"
          xDomain={[0, fMax]}
          curves={[{ id: 'a', label: 'X', data: curves.current.map((d) => ({ x: d.f, y: d.amplitude })), color: C.lime, width: 2 }]}
          vlines={[{ x: p.forcingFreq, color: C.amber }]}
          markers={[{ x: p.forcingFreq, y: res.amplitude, color: C.amber }]}
        />
      ),
    },
    {
      id: 'phase',
      title: 'Phase vs frequency',
      subtitle: 'φ [°] — displacement lag behind force',
      deps: [curves, show.family, p.forcingFreq, res],
      render: (big) => (
        <XYChart
          height={big ? 320 : 180}
          xLabel="f"
          xUnit="Hz"
          yUnit="°"
          xDomain={[0, fMax]}
          yDomain={[0, 180]}
          curves={[...familyCurves('phaseDeg'), { id: 'cur', label: `ζ=${p.zeta}`, data: curves.current.map((d) => ({ x: d.f, y: d.phaseDeg })), color: C.violet, width: 2.2 }]}
          vlines={[{ x: mp.fN, color: C.dim, label: 'fₙ' }, { x: p.forcingFreq, color: C.amber }]}
          markers={[{ x: p.forcingFreq, y: res.phaseDeg, color: C.amber }]}
        />
      ),
    },
    {
      id: 'time',
      title: 'Time response',
      subtitle: 'x(t) and F(t)/k [m] — build-up from rest',
      deps: [rows, refRows, clock.t, p.duration],
      render: (big) => (
        <TimeChart
          rows={rows}
          refRows={refRows}
          t={clock.t}
          duration={p.duration}
          unit="m"
          symmetric
          height={big ? 300 : 180}
          lines={[
            { key: 'x', label: 'x', color: C.amber },
            { key: 'Fk', label: 'F/k', color: C.rose, dashed: true, width: 1.1 },
          ]}
        />
      ),
    },
  ];

  return (
    <SimulationLayout
      simId="resonance-explorer"
      paramState={ps}
      groups={RESONANCE_GROUPS}
      clock={clock}
      method="analytical"
      diagnostics={res.diagnostics}
      stats={stats}
      refStats={refStats}
      reference={reference}
      exportCsv={() => seriesCsv(res.sdof.series, [{ key: 'x', label: 'x [m]' }, { key: 'v', label: 'v [m/s]' }, { key: 'a', label: 'a [m/s²]' }, { key: 'F', label: 'F [N]' }])}
      charts={charts}
      initialCharts={['frf', 'phase', 'time']}
      edu={RESONANCE_EDU}
      stage={<SimCanvas draw={draw} tRef={clock.tRef} className="h-full w-full" label="Forced oscillator animation" />}
      stageControls={
        <>
          <button
            onClick={snap}
            className="inline-flex items-center gap-1.5 rounded-md border border-accent/30 bg-accent-soft px-2 py-1 text-[11px] text-accent hover:bg-accent/20"
            title="Set the excitation frequency to the amplitude peak"
          >
            <Crosshair size={12} /> Tune to resonance
          </button>
          <StageToggle active={show.family} onClick={() => setShow((s) => ({ ...s, family: !s.family }))}>ζ family</StageToggle>
          <StageToggle active={show.envelope} color={C.lime} onClick={() => setShow((s) => ({ ...s, envelope: !s.envelope }))}>Steady state</StageToggle>
          <StageToggle active={show.trace} color={C.amber} onClick={() => setShow((s) => ({ ...s, trace: !s.trace }))}>Time trace</StageToggle>
        </>
      }
      stageLegend={
        <>
          <LegendItem color={C.amber}>x(t), numerical (RK4)</LegendItem>
          <LegendItem color={C.lime} dashed>± X steady state, analytical</LegendItem>
          <LegendItem color={C.rose}>F(t) = F₀ sin Ωt</LegendItem>
        </>
      }
    />
  );
}
