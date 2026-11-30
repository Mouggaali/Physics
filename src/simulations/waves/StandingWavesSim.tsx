import { useCallback, useDeferredValue, useMemo, useState } from 'react';
import { TimeChart, XYChart, type ChartDef } from '@/components/sim/Charts';
import { hatch, text } from '@/components/sim/drawing';
import { HeatmapChart } from '@/components/sim/Heatmap';
import { SimCanvas, type DrawFn } from '@/components/sim/SimCanvas';
import { LegendItem, SimulationLayout, StageToggle } from '@/components/sim/SimulationLayout';
import { stat } from '@/components/sim/stat';
import type { Stat } from '@/components/sim/types';
import { refMeta } from '@/components/sim/types';
import { useParamState } from '@/hooks/useParams';
import { useReference, useRefRuns } from '@/hooks/useReference';
import { useSimClock } from '@/hooks/useSimClock';
import { fmt } from '@/lib/format';
import type { ChartRow } from '@/physics/core/series';
import { STANDING_DEFAULTS, standingDisplacement, standingMode, type StandingMode, type StandingParams } from '@/physics/waves';
import { C } from '@/theme';
import { STANDING_EDU, STANDING_GROUPS } from './standingContent';

function statsOf(m: StandingMode, p: StandingParams): Stat[] {
  return [
    stat('Mode frequency', m.f, 4, { symbol: `f_${Math.round(p.mode)}`, unit: 'Hz', method: 'analytical', emphasis: true }),
    stat('Wave speed', m.v, 4, { symbol: 'v', unit: 'm/s', method: 'analytical', emphasis: true }),
    stat('Wavelength', m.lambda, 4, { symbol: '\\lambda', unit: 'm', method: 'analytical', emphasis: true }),
    stat('Fundamental', m.f1, 4, { symbol: 'f_1', unit: 'Hz', method: 'analytical' }),
    stat('Ratio to fundamental', m.f / m.f1, 4, { symbol: 'f_n/f_1', method: 'analytical' }),
    stat('Period', 1 / m.f, 4, { symbol: 'T', unit: 's', method: 'analytical' }),
    stat('Nodes', m.nodes.length, 3, { method: 'analytical' }),
    stat('Antinodes', m.antinodes.length, 3, { method: 'analytical' }),
    stat('Node spacing', m.lambda / 2, 4, { symbol: '\\lambda/2', unit: 'm', method: 'analytical' }),
    stat('Max particle speed', p.amplitude * m.omega, 4, { symbol: 'A\\omega', unit: 'm/s', method: 'analytical' }),
  ];
}

function antinodeRows(m: StandingMode, p: StandingParams): ChartRow[] {
  const xa = m.antinodes[0] ?? p.length / 2;
  const n = 900;
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = (i / n) * p.duration;
    return { t, y: standingDisplacement(m, p.amplitude, xa, t) } as ChartRow;
  });
}

export default function StandingWavesSim() {
  const ps = useParamState(STANDING_DEFAULTS);
  const p = useDeferredValue(ps.params);
  const reference = useReference<StandingParams>();
  const m = useMemo(() => standingMode(p), [p]);
  const refRuns = useRefRuns(reference, standingMode);
  const clock = useSimClock(p.duration, true, m.f > 8 ? 0.01 : m.f > 2 ? 0.1 : 1);
  const [show, setShow] = useState({ envelope: true, travelling: false, labels: true });
  const rows = useMemo(() => antinodeRows(m, p), [m, p]);
  const refRows = useMemo(() => refRuns.map((r) => ({ ...refMeta(r), rows: antinodeRows(r.res, r.params) })), [refRuns]);

  const draw: DrawFn = (ctx, w, h, t) => {
    const L = p.length;
    const padX = 46;
    const sx = (x: number) => padX + (x / L) * (w - 2 * padX);
    const cy = h * 0.5;
    const ys = (h * 0.3) / Math.max(p.amplitude, 1e-9);
    const exag = ys / ((w - 2 * padX) / L);

    // ends
    const drawEnd = (x: number, fixed: boolean, side: -1 | 1) => {
      const px = sx(x);
      if (fixed) {
        hatch(ctx, side < 0 ? px - 16 : px, cy - 50, 16, 100, 'left');
        if (side > 0) {
          ctx.strokeStyle = C.muted;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(px, cy - 50);
          ctx.lineTo(px, cy + 50);
          ctx.stroke();
        }
      } else {
        ctx.strokeStyle = C.muted;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(px + side * 10, cy - p.amplitude * ys - 20);
        ctx.lineTo(px + side * 10, cy + p.amplitude * ys + 20);
        ctx.stroke();
      }
    };
    drawEnd(0, p.boundary !== 'free-free', -1);
    drawEnd(L, p.boundary === 'fixed-fixed', 1);

    ctx.strokeStyle = C.gridStrong;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(sx(0), cy);
    ctx.lineTo(sx(L), cy);
    ctx.stroke();
    ctx.setLineDash([]);

    const curve = (f: (x: number) => number, color: string, width: number, dash?: number[]) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.setLineDash(dash ?? []);
      ctx.beginPath();
      for (let i = 0; i <= 400; i++) {
        const x = (i / 400) * L;
        const y = cy - f(x) * ys;
        if (i === 0) ctx.moveTo(sx(x), y);
        else ctx.lineTo(sx(x), y);
      }
      ctx.stroke();
      ctx.setLineDash([]);
    };
    if (show.envelope) {
      curve((x) => p.amplitude * m.shape(x), `${C.violet}88`, 1, [3, 4]);
      curve((x) => -p.amplitude * m.shape(x), `${C.violet}88`, 1, [3, 4]);
    }
    if (show.travelling) {
      // y = A·shape·cos ωt = ½A[s(kx−ωt) + s(kx+ωt)], s = sin or cos
      const s = p.boundary === 'free-free' ? Math.cos : Math.sin;
      curve((x) => 0.5 * p.amplitude * s(m.k * x - m.omega * t), C.amber, 1.3, [5, 3]);
      curve((x) => 0.5 * p.amplitude * s(m.k * x + m.omega * t), C.blue, 1.3, [5, 3]);
    }
    curve((x) => standingDisplacement(m, p.amplitude, x, t), C.accent, 2.6);

    if (show.labels) {
      for (const xn of m.nodes) {
        ctx.fillStyle = C.rose;
        ctx.beginPath();
        ctx.arc(sx(xn), cy, 4.5, 0, Math.PI * 2);
        ctx.fill();
        text(ctx, 'N', sx(xn), cy + 16, C.rose, 'center', 10);
      }
      for (const xa of m.antinodes) text(ctx, 'A', sx(xa), cy - p.amplitude * ys - 14, C.lime, 'center', 10);
    }
    text(ctx, `n = ${Math.round(p.mode)}   f = ${fmt(m.f, 4)} Hz   λ = ${fmt(m.lambda, 3)} m`, 12, 16, C.muted, 'left', 10.5);
    text(ctx, `t  ${fmt(t, 3)} s`, w - 12, 16, C.muted, 'right', 10.5);
    if (Math.abs(exag - 1) > 0.05) text(ctx, `vertical scale ×${fmt(exag, 2)}`, w - 12, h - 12, C.dim, 'right', 10);
  };

  const harmonics = useMemo(() => Array.from({ length: 10 }, (_, i) => ({ x: i + 1, y: m.freqOf(i + 1) })), [m]);
  const heat = useCallback((x: number, tt: number) => standingDisplacement(m, 1, x, tt), [m]);
  const tSpan = Math.min(p.duration, 3 / m.f);

  const charts: ChartDef[] = [
    {
      id: 'harmonics',
      title: 'Harmonic series',
      subtitle: 'natural frequencies fₙ [Hz] vs mode number',
      deps: [harmonics, p.mode],
      render: (big) => (
        <XYChart
          height={big ? 280 : 180}
          xLabel="n"
          yUnit="Hz"
          xDomain={[0.5, 10.5]}
          curves={[{ id: 'h', label: 'fₙ', data: harmonics, color: C.violet, width: 1.2, dashed: true }]}
          markers={[...harmonics.map((d) => ({ x: d.x, y: d.y, color: d.x === Math.round(p.mode) ? C.accent : C.dim }))]}
        />
      ),
    },
    {
      id: 'antinode',
      title: 'Motion of an antinode',
      subtitle: 'y(t) at the first antinode [m]',
      deps: [rows, refRows, clock.t, p.duration],
      render: (big) => <TimeChart rows={rows} refRows={refRows} t={clock.t} duration={p.duration} unit="m" symmetric height={big ? 280 : 160} lines={[{ key: 'y', label: 'y', color: C.accent }]} />,
    },
    {
      id: 'profile',
      title: 'Mode shape',
      subtitle: 'y(x) now (solid) and envelope (dashed) [m]',
      deps: [m, p.amplitude, p.length, clock.t],
      render: (big) => {
        const xs = Array.from({ length: 241 }, (_, i) => (i / 240) * p.length);
        return (
          <XYChart
            height={big ? 280 : 170}
            xLabel="x"
            xUnit="m"
            yUnit="m"
            xDomain={[0, p.length]}
            yDomain={[-p.amplitude * 1.15, p.amplitude * 1.15]}
            curves={[
              { id: 'env', label: 'envelope', data: xs.map((x) => ({ x, y: p.amplitude * m.shape(x) })), color: C.violet, dashed: true, width: 1 },
              { id: 'now', label: 'y(x)', data: xs.map((x) => ({ x, y: standingDisplacement(m, p.amplitude, x, clock.t) })), color: C.accent, width: 2 },
            ]}
            markers={m.nodes.map((x) => ({ x, y: 0, color: C.rose }))}
          />
        );
      },
    },
    {
      id: 'spacetime',
      title: 'Space–time diagram',
      subtitle: 'y(x, t) / A — nodes are vertical lines that never change colour',
      deps: [m, p.length, tSpan, clock.t],
      render: (big) => <HeatmapChart value={heat} version={m} xRange={[0, p.length]} yRange={[0, tSpan]} xLabel="x [m]" yLabel="t [s]" cursorY={clock.t} height={big ? 320 : 210} />,
    },
  ];

  return (
    <SimulationLayout
      simId="standing-waves"
      paramState={ps}
      groups={STANDING_GROUPS}
      clock={clock}
      method="analytical"
      diagnostics={m.diagnostics}
      stats={statsOf(m, p)}
      refStats={refRuns.map((r) => ({ ...refMeta(r), stats: statsOf(r.res, r.params) }))}
      reference={reference}
      charts={charts}
      initialCharts={['harmonics', 'antinode', 'spacetime']}
      edu={STANDING_EDU}
      exportCsv={() => ({ columns: [{ key: 't', label: 't [s]' }, { key: 'y', label: 'antinode displacement [m]' }], rows })}
      stage={<SimCanvas draw={draw} tRef={clock.tRef} className="h-full w-full" label="Standing wave animation" />}
      stageControls={
        <>
          <StageToggle active={show.envelope} color={C.violet} onClick={() => setShow((s) => ({ ...s, envelope: !s.envelope }))}>Envelope</StageToggle>
          <StageToggle active={show.travelling} color={C.amber} onClick={() => setShow((s) => ({ ...s, travelling: !s.travelling }))}>Travelling waves</StageToggle>
          <StageToggle active={show.labels} color={C.rose} onClick={() => setShow((s) => ({ ...s, labels: !s.labels }))}>Nodes</StageToggle>
        </>
      }
      stageLegend={
        <>
          <LegendItem color={C.accent}>String</LegendItem>
          <LegendItem color={C.rose}>Nodes (N)</LegendItem>
          <LegendItem color={C.lime}>Antinodes (A)</LegendItem>
          {show.travelling && <LegendItem color={C.amber} dashed>Wave → +x</LegendItem>}
          {show.travelling && <LegendItem color={C.blue} dashed>Wave → −x</LegendItem>}
        </>
      }
    />
  );
}
