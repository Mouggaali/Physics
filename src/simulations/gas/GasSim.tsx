import { useMemo, useState } from 'react';
import { ReferenceLine } from 'recharts';
import { TimeChart, XYChart, type ChartDef } from '@/components/sim/Charts';
import { text } from '@/components/sim/drawing';
import { SimCanvas, type DrawFn } from '@/components/sim/SimCanvas';
import { LegendItem, SimulationLayout, StageToggle } from '@/components/sim/SimulationLayout';
import { stat } from '@/components/sim/stat';
import type { Stat } from '@/components/sim/types';
import { refMeta } from '@/components/sim/types';
import { useParamState } from '@/hooks/useParams';
import { useReference, useRefRuns } from '@/hooks/useReference';
import { useSimClock } from '@/hooks/useSimClock';
import { useWorkerCompute } from '@/hooks/useWorkerCompute';
import { seriesCsv } from '@/lib/export';
import { fmt } from '@/lib/format';
import { toChartRows } from '@/physics/core/series';
import { GAS_DEFAULTS, maxwell2D, simulateGas, type GasParams, type GasResult } from '@/physics/gas';
import { C } from '@/theme';
import { GAS_EDU, GAS_GROUPS } from './content';

function statsOf(r: GasResult): Stat[] {
  return [
    stat('Measured pressure', r.Pmeasured, 4, { symbol: 'P', unit: 'mN/m', method: 'numerical', emphasis: true, hint: 'Time-averaged wall impulse per unit length' }),
    stat('Ideal-gas pressure', r.Pideal, 4, { symbol: 'NkT/A', unit: 'mN/m', method: 'analytical', emphasis: true }),
    stat('Hard-disc pressure', r.Phenderson, 4, { symbol: 'P_{HD}', unit: 'mN/m', method: 'analytical' }),
    stat('Compressibility', r.Pmeasured / r.Pideal, 4, { symbol: 'Z', method: 'numerical' }),
    stat('Temperature', r.Tkin, 4, { symbol: 'T', unit: 'K', method: 'analytical' }),
    stat('Packing fraction', r.packing, 3, { symbol: '\\eta', method: 'analytical' }),
    stat('Most probable speed', r.vMostProbable, 4, { symbol: 'v_p', unit: 'm/s', method: 'analytical' }),
    stat('RMS speed', r.vRms, 4, { symbol: 'v_{rms}', unit: 'm/s', method: 'analytical' }),
    stat('Mean free path', r.meanFreePath, 3, { symbol: '\\lambda', unit: 'nm', method: 'analytical' }),
    stat('Collisions per atom', (2 * r.pairCollisions) / r.N, 3, { method: 'numerical' }),
    stat('Energy drift', r.energyDrift, 2, { symbol: '\\Delta E/E', method: 'numerical' }),
  ];
}

export default function GasSim() {
  const ps = useParamState(GAS_DEFAULTS);
  const reference = useReference<GasParams>();
  const { result: res, pending } = useWorkerCompute('gas', ps.params);
  const refRuns = useRefRuns(reference, simulateGas);
  const clock = useSimClock(res.effectiveDuration, true, 50);
  const [show, setShow] = useState({ colour: true, tracer: true });
  const rows = useMemo(() => toChartRows(res.series, ['P', 'kurt', 'coll'], 480), [res]);
  const refRows = useMemo(() => refRuns.map((r) => ({ ...refMeta(r), rows: toChartRows(r.res.series, ['P', 'kurt', 'coll'], 480) })), [refRuns]);
  const { N, L } = res;

  const frameAt = (t: number) => Math.min(res.frames - 1, Math.max(0, t / res.frameDt));

  const draw: DrawFn = (ctx, w, h, t) => {
    const size = Math.min(w - 40, h - 50);
    const ox = (w - size) / 2;
    const oy = (h - size) / 2 + 8;
    const sc = size / L;
    ctx.fillStyle = `${C.raised}`;
    ctx.fillRect(ox, oy, size, size);
    ctx.strokeStyle = C.muted;
    ctx.lineWidth = 2;
    ctx.strokeRect(ox, oy, size, size);
    const fr = frameAt(t);
    const k0 = Math.floor(fr);
    const k1 = Math.min(res.frames - 1, k0 + 1);
    const a = fr - k0;
    const P = res.positions;
    const vref = res.vMostProbable * 2.5;
    const rad = Math.max(1.5, res.r * sc);
    for (let i = 0; i < N; i++) {
      const i0 = 2 * (k0 * N + i);
      const i1 = 2 * (k1 * N + i);
      let x = P[i0];
      let y = P[i0 + 1];
      // interpolate unless a bounce happened in between (large jump)
      const dx = P[i1] - x;
      const dy = P[i1 + 1] - y;
      if (Math.abs(dx) < L / 4 && Math.abs(dy) < L / 4) {
        x += a * dx;
        y += a * dy;
      }
      const sp = res.speeds[k0 * N + i];
      if (show.colour) {
        const u = Math.min(1, sp / vref);
        ctx.fillStyle = `rgb(${Math.round(90 + 155 * u)},${Math.round(169 + 15 * u)},${Math.round(255 - 180 * u)})`;
      } else ctx.fillStyle = C.accent;
      ctx.beginPath();
      ctx.arc(ox + x * sc, oy + size - y * sc, rad, 0, Math.PI * 2);
      ctx.fill();
    }
    if (show.tracer) {
      ctx.strokeStyle = C.rose;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      const from = Math.max(0, k0 - 60);
      for (let k = from; k <= k0; k++) {
        const px = ox + P[2 * (k * N)] * sc;
        const py = oy + size - P[2 * (k * N) + 1] * sc;
        if (k === from) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
      ctx.fillStyle = C.rose;
      ctx.beginPath();
      ctx.arc(ox + P[2 * (k0 * N)] * sc, oy + size - P[2 * (k0 * N) + 1] * sc, rad + 2, 0, Math.PI * 2);
      ctx.fill();
    }
    text(ctx, `t  ${fmt(t, 4)} ps   N = ${N}   T = ${fmt(res.Tkin, 4)} K`, 12, 14, C.muted, 'left', 10.5);
    text(ctx, `L = ${fmt(L, 3)} nm`, ox + size, oy + size + 14, C.dim, 'right', 10);
  };

  // speed histogram of the current frame vs Maxwell–Boltzmann
  const k = Math.round(frameAt(clock.t));
  const hist = useMemo(() => {
    const vmax = res.vMostProbable * 3.6;
    const bins = 24;
    const bw = vmax / bins;
    const counts = new Array(bins).fill(0);
    for (let i = 0; i < N; i++) {
      const b = Math.floor(res.speeds[k * N + i] / bw);
      if (b >= 0 && b < bins) counts[b]++;
    }
    const step: { x: number; y: number }[] = [];
    counts.forEach((c, b) => {
      const dens = c / (N * bw);
      step.push({ x: b * bw, y: dens }, { x: (b + 1) * bw, y: dens });
    });
    const mb = Array.from({ length: 120 }, (_, i) => {
      const v = (i / 119) * vmax;
      return { x: v, y: maxwell2D(v, res.massKg, res.Tkin) };
    });
    return { step, mb, vmax };
  }, [res, k, N]);

  const charts: ChartDef[] = [
    {
      id: 'hist',
      title: 'Speed distribution',
      subtitle: 'histogram now vs 2-D Maxwell–Boltzmann [1/(m/s)]',
      deps: [hist],
      render: (big) => (
        <XYChart
          height={big ? 300 : 200}
          xLabel="v"
          xUnit="m/s"
          xDomain={[0, hist.vmax]}
          legend
          curves={[
            { id: 'h', label: 'simulation', data: hist.step, color: C.amber, width: 1.6 },
            { id: 'mb', label: 'Maxwell–Boltzmann', data: hist.mb, color: C.accent, width: 2, dashed: true },
          ]}
        />
      ),
    },
    {
      id: 'kurt',
      title: 'Approach to equilibrium',
      subtitle: '⟨v⁴⟩/⟨v²⟩² — 1 for equal speeds, 2 for Maxwell–Boltzmann',
      deps: [rows, refRows, clock.t, res.effectiveDuration],
      render: (big) => (
        <TimeChart rows={rows} refRows={refRows} t={clock.t} duration={res.effectiveDuration} timeUnit="ps" unit="" height={big ? 280 : 170} lines={[{ key: 'kurt', label: 'kurtosis', color: C.violet }]} extra={<ReferenceLine y={2} stroke={C.accent} strokeDasharray="4 3" />} />
      ),
    },
    {
      id: 'pressure',
      title: 'Pressure',
      subtitle: 'running average [mN/m] — dashed: ideal (lime) and hard-disc (cyan)',
      deps: [rows, refRows, clock.t, res],
      render: (big) => (
        <TimeChart
          rows={rows}
          refRows={refRows}
          t={clock.t}
          duration={res.effectiveDuration}
          timeUnit="ps"
          unit="mN/m"
          height={big ? 280 : 170}
          lines={[{ key: 'P', label: 'P', color: C.amber }]}
          extra={
            <>
              <ReferenceLine y={res.Pideal} stroke={C.lime} strokeDasharray="4 3" />
              <ReferenceLine y={res.Phenderson} stroke={C.accent} strokeDasharray="4 3" />
            </>
          }
        />
      ),
    },
    {
      id: 'coll',
      title: 'Collisions per atom',
      subtitle: 'cumulative atom–atom collisions',
      deps: [rows, clock.t, res.effectiveDuration],
      render: (big) => <TimeChart rows={rows} t={clock.t} duration={res.effectiveDuration} timeUnit="ps" unit="" height={big ? 260 : 150} lines={[{ key: 'coll', label: 'collisions', color: C.rose }]} />,
    },
  ];

  return (
    <SimulationLayout
      simId="ideal-gas"
      paramState={ps}
      groups={GAS_GROUPS}
      clock={clock}
      timeUnit="ps"
      computing={pending}
      method="numerical"
      diagnostics={res.diagnostics}
      stats={statsOf(res)}
      refStats={refRuns.map((r) => ({ ...refMeta(r), stats: statsOf(r.res) }))}
      reference={reference}
      charts={charts}
      initialCharts={['hist', 'kurt', 'pressure']}
      edu={GAS_EDU}
      exportCsv={() => seriesCsv(res.series, [{ key: 'P', label: 'pressure running mean [mN/m]' }, { key: 'kurt', label: 'kurtosis' }, { key: 'coll', label: 'collisions per atom' }])}
      stage={<SimCanvas draw={draw} tRef={clock.tRef} className="h-full w-full" label="Gas particles animation" />}
      stageControls={
        <>
          <StageToggle active={show.colour} color={C.amber} onClick={() => setShow((s) => ({ ...s, colour: !s.colour }))}>Colour by speed</StageToggle>
          <StageToggle active={show.tracer} color={C.rose} onClick={() => setShow((s) => ({ ...s, tracer: !s.tracer }))}>Track one atom</StageToggle>
        </>
      }
      stageLegend={
        <>
          <LegendItem color={C.blue}>Slow</LegendItem>
          <LegendItem color={C.amber}>Fast</LegendItem>
          <LegendItem color={C.rose}>Tracked atom</LegendItem>
        </>
      }
    />
  );
}
