import { useCallback, useDeferredValue, useMemo } from 'react';
import { TimeChart, XYChart, type ChartDef } from '@/components/sim/Charts';
import { arrow, niceStep, text } from '@/components/sim/drawing';
import { HeatmapChart } from '@/components/sim/Heatmap';
import { SimCanvas, type DrawFn } from '@/components/sim/SimCanvas';
import { LegendItem, SimulationLayout } from '@/components/sim/SimulationLayout';
import { stat } from '@/components/sim/stat';
import type { Stat } from '@/components/sim/types';
import { refMeta } from '@/components/sim/types';
import { useParamState } from '@/hooks/useParams';
import { useReference, useRefRuns } from '@/hooks/useReference';
import { useSimClock } from '@/hooks/useSimClock';
import { fmt } from '@/lib/format';
import type { ChartRow } from '@/physics/core/series';
import { WAVE_DEFAULTS, resolveWave, waveDiagnostics, waveDisplacement, waveVelocity, type ResolvedWave, type WaveParams } from '@/physics/waves';
import { C } from '@/theme';
import { PROPAGATION_EDU, PROPAGATION_GROUPS } from './propagationContent';

function statsOf(w: ResolvedWave): Stat[] {
  return [
    stat('Propagation speed', w.v, 4, { symbol: 'v', unit: 'm/s', method: 'analytical', emphasis: true }),
    stat('Wavelength', w.lambda, 4, { symbol: '\\lambda', unit: 'm', method: 'analytical', emphasis: true }),
    stat('Frequency', w.f, 4, { symbol: 'f', unit: 'Hz', method: 'analytical', emphasis: true }),
    stat('Period', w.T, 4, { symbol: 'T', unit: 's', method: 'analytical' }),
    stat('Wave number', w.k, 4, { symbol: 'k', unit: 'rad/m', method: 'analytical' }),
    stat('Angular frequency', w.omega, 4, { symbol: '\\omega', unit: 'rad/s', method: 'analytical' }),
    stat('Max particle speed', w.A * w.omega, 4, { symbol: 'A\\omega', unit: 'm/s', method: 'analytical' }),
    stat('Max particle accel.', w.A * w.omega ** 2, 4, { symbol: 'A\\omega^2', unit: 'm/s²', method: 'analytical' }),
    stat('Slope / strain', w.k * w.A, 3, { symbol: 'kA', method: 'analytical', hint: 'Ratio of particle speed to wave speed' }),
  ];
}

function probeRows(w: ResolvedWave, xp: number, duration: number): ChartRow[] {
  const n = 800;
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = (i / n) * duration;
    return { t, y: waveDisplacement(w, xp, t), v: waveVelocity(w, xp, t) } as ChartRow;
  });
}

export default function WavePropagationSim() {
  const ps = useParamState(WAVE_DEFAULTS);
  const p = useDeferredValue(ps.params);
  const reference = useReference<WaveParams>();
  const w = useMemo(() => resolveWave(p), [p]);
  const refRuns = useRefRuns(reference, resolveWave);
  const clock = useSimClock(p.duration);
  const diagnostics = useMemo(() => waveDiagnostics(p, w), [p, w]);
  const xp = Math.min(p.probe, p.window);
  const rows = useMemo(() => probeRows(w, xp, p.duration), [w, xp, p.duration]);
  const refRows = useMemo(() => refRuns.map((r) => ({ ...refMeta(r), rows: probeRows(r.res, Math.min(r.params.probe, r.params.window), p.duration) })), [refRuns, p.duration]);
  const longitudinal = p.kind === 'longitudinal';

  const draw: DrawFn = (ctx, cw, ch, t) => {
    const L = p.window;
    const padL = 36;
    const padR = 20;
    const xs = (cw - padL - padR) / L;
    const sx = (x: number) => padL + x * xs;
    const cy = ch * 0.5;
    const yScale = (ch * 0.26) / Math.max(w.A, 1e-6);

    // axis + ticks
    const step = niceStep(L, 8);
    ctx.font = '10px "JetBrains Mono", monospace';
    ctx.fillStyle = C.dim;
    ctx.textAlign = 'center';
    for (let x = 0; x <= L + 1e-9; x += step) {
      ctx.strokeStyle = C.grid;
      ctx.beginPath();
      ctx.moveTo(sx(x), 30);
      ctx.lineTo(sx(x), ch - 26);
      ctx.stroke();
      ctx.fillText(`${Number(x.toPrecision(3))}`, sx(x), ch - 12);
    }
    ctx.fillText('x [m]', cw - 30, ch - 12);
    ctx.strokeStyle = C.gridStrong;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(padL, cy);
    ctx.lineTo(cw - padR, cy);
    ctx.stroke();
    ctx.setLineDash([]);

    // crests (constant phase π/2) travelling with v
    const crests: number[] = [];
    const base = (Math.PI / 2 + w.dir * w.omega * t - w.phi) / w.k;
    const m0 = Math.ceil((0 - base) / w.lambda);
    for (let m = m0; base + m * w.lambda <= L; m++) crests.push(base + m * w.lambda);

    if (longitudinal) {
      // density shading: ρ/ρ₀ ≈ 1 − ∂ξ/∂x
      const strips = 160;
      for (let i = 0; i < strips; i++) {
        const x = ((i + 0.5) / strips) * L;
        const strain = w.A * w.k * Math.cos(w.k * x - w.dir * w.omega * t + w.phi);
        const a = Math.min(0.5, Math.abs(strain) * 0.9);
        ctx.fillStyle = strain < 0 ? `rgba(245,184,75,${a})` : `rgba(90,169,255,${a * 0.7})`;
        ctx.fillRect(sx((i / strips) * L), cy - ch * 0.25, xs * (L / strips) + 0.5, ch * 0.5);
      }
      const nRows = 7;
      const N = Math.max(24, Math.min(90, Math.round((L / w.lambda) * 16)));
      for (let r = 0; r < nRows; r++) {
        const yy = cy - ch * 0.21 + (r / (nRows - 1)) * ch * 0.42;
        for (let i = 0; i < N; i++) {
          const x0 = ((i + 0.5) / N) * L;
          const xi = waveDisplacement(w, x0, t);
          ctx.fillStyle = C.accent;
          ctx.beginPath();
          ctx.arc(sx(x0 + xi), yy, 2.4, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      const xi = waveDisplacement(w, xp, t);
      ctx.fillStyle = C.amber;
      ctx.beginPath();
      ctx.arc(sx(xp + xi), cy, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = `${C.amber}88`;
      ctx.setLineDash([2, 3]);
      ctx.beginPath();
      ctx.moveTo(sx(xp), cy - ch * 0.27);
      ctx.lineTo(sx(xp), cy + ch * 0.27);
      ctx.stroke();
      ctx.setLineDash([]);
      text(ctx, 'compression', 12, 22, C.amber, 'left', 10);
      text(ctx, 'rarefaction', 100, 22, C.blue, 'left', 10);
    } else {
      // continuous string and beads
      ctx.strokeStyle = C.accent;
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = 0; i <= 400; i++) {
        const x = (i / 400) * L;
        const y = cy - waveDisplacement(w, x, t) * yScale;
        if (i === 0) ctx.moveTo(sx(x), y);
        else ctx.lineTo(sx(x), y);
      }
      ctx.stroke();
      const N = Math.max(20, Math.min(80, Math.round((L / w.lambda) * 12)));
      ctx.fillStyle = `${C.accent}cc`;
      for (let i = 0; i < N; i++) {
        const x = ((i + 0.5) / N) * L;
        ctx.beginPath();
        ctx.arc(sx(x), cy - waveDisplacement(w, x, t) * yScale, 2.6, 0, Math.PI * 2);
        ctx.fill();
      }
      const y = waveDisplacement(w, xp, t);
      const vy = waveVelocity(w, xp, t);
      ctx.strokeStyle = `${C.amber}66`;
      ctx.setLineDash([2, 3]);
      ctx.beginPath();
      ctx.moveTo(sx(xp), cy - w.A * yScale - 6);
      ctx.lineTo(sx(xp), cy + w.A * yScale + 6);
      ctx.stroke();
      ctx.setLineDash([]);
      arrow(ctx, sx(xp), cy - y * yScale, sx(xp), cy - y * yScale - (vy / (w.A * w.omega || 1)) * 34, C.amber, 2, 7);
      ctx.fillStyle = C.amber;
      ctx.beginPath();
      ctx.arc(sx(xp), cy - y * yScale, 6, 0, Math.PI * 2);
      ctx.fill();
      for (const c of crests) {
        const px = sx(c);
        const py = cy - w.A * yScale - 12;
        ctx.fillStyle = C.violet;
        ctx.beginPath();
        ctx.moveTo(px, py + 6);
        ctx.lineTo(px - 5, py - 2);
        ctx.lineTo(px + 5, py - 2);
        ctx.closePath();
        ctx.fill();
      }
      const exag = yScale / xs;
      if (Math.abs(exag - 1) > 0.05) text(ctx, `vertical scale ×${fmt(exag, 2)}`, cw - padR, 22, C.dim, 'right', 10);
    }

    // wavelength bracket between two crests
    if (crests.length >= 2) {
      const a = sx(crests[0]);
      const b = sx(crests[1]);
      const by = ch - 36;
      ctx.strokeStyle = C.violet;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(a, by - 5);
      ctx.lineTo(a, by);
      ctx.lineTo(b, by);
      ctx.lineTo(b, by - 5);
      ctx.stroke();
      text(ctx, `λ = ${fmt(w.lambda, 3)} m`, (a + b) / 2, by - 10, C.violet, 'center', 10);
    }
    // propagation arrow
    const ax = cw / 2;
    arrow(ctx, ax - w.dir * 40, 22, ax + w.dir * 40, 22, C.text, 1.6, 7);
    text(ctx, `v = ${fmt(w.v, 3)} m/s`, ax + (w.dir > 0 ? 50 : -50), 22, C.text, w.dir > 0 ? 'left' : 'right', 10.5);
    text(ctx, `t  ${fmt(t, 3)} s`, 12, ch - 12, C.muted, 'left', 10.5);
  };

  const heat = useCallback((x: number, tt: number) => waveDisplacement(w, x, tt) / Math.max(w.A, 1e-9), [w]);
  const tSpan = Math.min(p.duration, 5 * w.T);
  const stats = statsOf(w);
  const refStats = refRuns.map((r) => ({ ...refMeta(r), stats: statsOf(r.res) }));

  const charts: ChartDef[] = [
    {
      id: 'profile',
      title: 'Wave profile',
      subtitle: `${longitudinal ? 'ξ' : 'y'}(x) at the current time [m]`,
      deps: [w, clock.t, p.window, xp],
      render: (big) => (
        <XYChart
          height={big ? 280 : 170}
          xLabel="x"
          xUnit="m"
          yUnit="m"
          xDomain={[0, p.window]}
          yDomain={[-w.A * 1.15, w.A * 1.15]}
          curves={[{ id: 'y', label: 'displacement', data: Array.from({ length: 241 }, (_, i) => { const x = (i / 240) * p.window; return { x, y: waveDisplacement(w, x, clock.t) }; }), color: C.accent, width: 2 }]}
          markers={[{ x: xp, y: waveDisplacement(w, xp, clock.t), color: C.amber }]}
        />
      ),
    },
    {
      id: 'probe',
      title: 'Tracked particle vs time',
      subtitle: `displacement and velocity at x = ${fmt(xp, 3)} m`,
      deps: [rows, refRows, clock.t, p.duration],
      render: (big) => (
        <TimeChart
          rows={rows}
          refRows={refRows}
          t={clock.t}
          duration={p.duration}
          unit=""
          symmetric
          height={big ? 280 : 170}
          lines={[
            { key: 'y', label: 'y [m]', color: C.amber },
            { key: 'v', label: 'ẏ [m/s]', color: C.violet, dashed: true, width: 1.2 },
          ]}
        />
      ),
    },
    {
      id: 'spacetime',
      title: 'Space–time diagram',
      subtitle: 'y(x, t) / A — stripes are lines of constant phase',
      deps: [w, p.window, tSpan, clock.t],
      render: (big) => <HeatmapChart value={heat} version={w} xRange={[0, p.window]} yRange={[0, tSpan]} xLabel="x [m]" yLabel="t [s]" cursorY={clock.t} height={big ? 320 : 210} />,
    },
    {
      id: 'dispersion',
      title: 'Frequency – wavelength relation',
      subtitle: `λ = v / f at v = ${fmt(w.v, 3)} m/s`,
      deps: [w],
      render: (big) => (
        <XYChart
          height={big ? 280 : 170}
          xLabel="f"
          xUnit="Hz"
          yUnit="m"
          xDomain={[0, 5]}
          yDomain={[0, Math.max(20, w.lambda * 1.2)]}
          curves={[{ id: 'l', label: 'λ(f)', data: Array.from({ length: 200 }, (_, i) => { const f = 0.05 + (i / 199) * 4.95; return { x: f, y: w.v / f }; }), color: C.lime, width: 2 }]}
          markers={[{ x: w.f, y: w.lambda, color: C.amber }]}
        />
      ),
    },
  ];

  return (
    <SimulationLayout
      simId="wave-propagation"
      paramState={ps}
      groups={PROPAGATION_GROUPS}
      clock={clock}
      method="analytical"
      diagnostics={diagnostics}
      stats={stats}
      refStats={refStats}
      reference={reference}
      charts={charts}
      initialCharts={['profile', 'probe', 'spacetime']}
      edu={PROPAGATION_EDU}
      exportCsv={() => ({ columns: [{ key: 't', label: 't [s]' }, { key: 'y', label: `displacement at x=${xp} m [m]` }, { key: 'v', label: 'particle velocity [m/s]' }], rows })}
      stage={<SimCanvas draw={draw} tRef={clock.tRef} className="h-full w-full" label="Travelling wave animation" />}
      stageLegend={
        <>
          <LegendItem color={C.accent}>Medium</LegendItem>
          <LegendItem color={C.amber}>Tracked particle</LegendItem>
          <LegendItem color={C.violet}>Crests (constant phase)</LegendItem>
          {longitudinal && <LegendItem color={C.amber}>Compression</LegendItem>}
          {longitudinal && <LegendItem color={C.blue}>Rarefaction</LegendItem>}
        </>
      }
    />
  );
}
