import { useDeferredValue, useMemo, useState } from 'react';
import { ReferenceLine } from 'recharts';
import { TimeChart, XYChart, type ChartDef } from '@/components/sim/Charts';
import { arrow, hatch, text } from '@/components/sim/drawing';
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
import { maxAbs, sampleAt, toChartRows, type ChartRow } from '@/physics/core/series';
import { BEAM_DEFAULTS, SUPPORT_LABEL, deflectionAt, simulateBeam, type BeamParams, type BeamResult } from '@/physics/beam';
import { C, SERIES } from '@/theme';
import { BEAM_EDU, BEAM_GROUPS } from './content';

function statsOf(r: BeamResult, p: BeamParams): Stat[] {
  const s: Stat[] = r.modes.slice(0, 4).map((m, j) => stat(`Mode ${j + 1} frequency`, m.freq, 4, { symbol: `f_${j + 1}`, unit: 'Hz', method: 'analytical', emphasis: j === 0 }));
  s.push(stat('Bending stiffness', r.EI / 1e6, 4, { symbol: 'EI', unit: 'MN·m²', method: 'analytical' }));
  s.push(stat('Static deflection (modal)', r.staticProbeModal * 1000, 4, { symbol: 'w_{st,N}', unit: 'mm', method: 'analytical', hint: `Sum of ${r.modes.length} modes at the probe` }));
  if (r.staticProbeExact !== null) {
    s.push(stat('Static deflection (exact)', r.staticProbeExact * 1000, 4, { symbol: 'w_{st}', unit: 'mm', method: 'analytical' }));
    s.push(stat('Truncation error', Math.abs(r.staticProbeModal / r.staticProbeExact - 1) * 100, 3, { unit: '%', method: 'analytical' }));
  }
  const peak = maxAbs(r.series.ch.w);
  s.push(stat('Peak probe deflection', peak * 1000, 4, { symbol: '|w_p|_{max}', unit: 'mm', method: 'analytical' }));
  if (p.load !== 'release' && Math.abs(r.staticProbeModal) > 0) s.push(stat('Dynamic / static', peak / Math.abs(r.staticProbeModal), 4, { symbol: 'DAF', method: 'analytical' }));
  return s;
}

export default function BeamSim() {
  const ps = useParamState(BEAM_DEFAULTS);
  const p = useDeferredValue(ps.params);
  const reference = useReference<BeamParams>();
  const res = useMemo(() => simulateBeam(p), [p]);
  const refRuns = useRefRuns(reference, simulateBeam);
  const clock = useSimClock(p.duration, true, res.modes[0].freq > 20 ? 0.01 : res.modes[0].freq > 4 ? 0.05 : 0.25);
  const [view, setView] = useState<number>(0); // 0 = response, j>0 = mode j
  const N = res.modes.length;
  const toMm = (rows: ChartRow[]) => rows.map((r) => ({ ...r, w: r.w * 1000 }) as ChartRow);
  const rows = useMemo(() => toMm(toChartRows(res.series, ['w', 'F'], 1500)), [res]);
  const refRows = useMemo(() => refRuns.map((r) => ({ ...refMeta(r), rows: toMm(toChartRows(r.res.series, ['w'], 1500)) })), [refRuns]); // eslint-disable-line react-hooks/exhaustive-deps

  const draw: DrawFn = (ctx, w, h, t) => {
    const padX = 60;
    const L = p.length;
    const sx = (x: number) => padX + (x / L) * (w - 2 * padX);
    const cy = h * 0.42;
    const amp = h * 0.24;
    const mode = view > 0 && view <= N ? view - 1 : -1;

    let wv: number[];
    let wMax: number;
    if (mode >= 0) {
      const sh = res.shapes[mode];
      const pk = Math.max(...sh.map(Math.abs)) || 1;
      // ~0.6 Hz in wall-clock time, whatever the playback speed
      const c = Math.cos((2 * Math.PI * 0.6 * t) / Math.max(clock.speed, 1e-3));
      wv = sh.map((v) => (v / pk) * c);
      wMax = 1;
    } else {
      const q = res.modes.map((_, j) => sampleAt(res.series, `q${j}`, t));
      wv = deflectionAt(res, q);
      wMax = Math.max(res.maxDeflection, 1e-12);
    }
    const ys = amp / wMax;

    // undeformed axis
    ctx.strokeStyle = C.gridStrong;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(sx(0), cy);
    ctx.lineTo(sx(L), cy);
    ctx.stroke();
    ctx.setLineDash([]);

    // supports
    const pin = (x: number, roller: boolean) => {
      const px = sx(x);
      ctx.fillStyle = C.raised;
      ctx.strokeStyle = C.muted;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(px, cy + 6);
      ctx.lineTo(px - 11, cy + 24);
      ctx.lineTo(px + 11, cy + 24);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      if (roller) {
        for (const dx of [-6, 6]) {
          ctx.beginPath();
          ctx.arc(px + dx, cy + 28, 3.5, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
      hatch(ctx, px - 18, cy + (roller ? 32 : 24), 36, 8, 'down');
    };
    const clamp = (x: number, side: -1 | 1) => hatch(ctx, side < 0 ? sx(x) - 16 : sx(x), cy - 40, 16, 80, 'left');
    const sup = p.support;
    if (sup === 'ss') {
      pin(0, false);
      pin(L, true);
    } else {
      clamp(0, -1);
      if (sup === 'cc') {
        clamp(L, 1);
        ctx.strokeStyle = C.muted;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(sx(L), cy - 40);
        ctx.lineTo(sx(L), cy + 40);
        ctx.stroke();
      }
      if (sup === 'cp') pin(L, true);
    }

    // deflected beam (w positive downwards)
    ctx.save();
    ctx.shadowColor = C.accent;
    ctx.shadowBlur = 10;
    ctx.strokeStyle = mode >= 0 ? SERIES[mode % SERIES.length] : C.accent;
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    res.xs.forEach((x, i) => (i === 0 ? ctx.moveTo(sx(x), cy + wv[i] * ys) : ctx.lineTo(sx(x), cy + wv[i] * ys)));
    ctx.stroke();
    ctx.restore();

    if (mode < 0) {
      // load arrow
      const a = p.loadPos * L;
      const F = sampleAt(res.series, 'F', t);
      const wa = wv[Math.round(p.loadPos * (res.xs.length - 1))] * ys;
      if (p.load === 'release') text(ctx, t < 1e-9 ? 'held by F₀' : 'released at t = 0', sx(a), cy - 58, C.rose, 'center', 10);
      if (Math.abs(F) > 1e-9) {
        const len = (F / p.F0) * 46;
        arrow(ctx, sx(a), cy + wa - 8 - len, sx(a), cy + wa - 8, C.rose, 2.6, 9);
        text(ctx, `F = ${fmt(F, 3)} kN`, sx(a) + 8, cy + wa - 8 - Math.abs(len) - 4, C.rose, 'left', 10);
      }
      // probe
      const ip = Math.round(p.probePos * (res.xs.length - 1));
      ctx.fillStyle = C.amber;
      ctx.beginPath();
      ctx.arc(sx(res.xs[ip]), cy + wv[ip] * ys, 5, 0, Math.PI * 2);
      ctx.fill();
      const wp = sampleAt(res.series, 'w', t);
      text(ctx, `w_p = ${fmt(wp * 1000, 4)} mm`, sx(res.xs[ip]), cy + wv[ip] * ys + 22, C.amber, 'center', 10.5);
      text(ctx, `t  ${fmt(t * 1000, 4)} ms   ·   ${SUPPORT_LABEL[sup]}   ·   deflection exaggerated`, 14, 16, C.muted, 'left', 10.5);
    } else {
      text(ctx, `Mode ${mode + 1}: f = ${fmt(res.modes[mode].freq, 4)} Hz,  βL = ${fmt(res.modes[mode].bL, 5)}   (shown in slow motion)`, 14, 16, SERIES[mode % SERIES.length], 'left', 11);
    }
    // span dimension
    ctx.strokeStyle = C.dim;
    ctx.lineWidth = 1;
    const dy = h - 22;
    ctx.beginPath();
    ctx.moveTo(sx(0), dy - 4);
    ctx.lineTo(sx(0), dy + 4);
    ctx.moveTo(sx(0), dy);
    ctx.lineTo(sx(L), dy);
    ctx.moveTo(sx(L), dy - 4);
    ctx.lineTo(sx(L), dy + 4);
    ctx.stroke();
    text(ctx, `L = ${fmt(L, 3)} m`, (sx(0) + sx(L)) / 2, dy - 9, C.dim, 'center', 10);
  };

  const shapes = res.shapes.map((sh, j) => {
    const pk = Math.max(...sh.map(Math.abs)) || 1;
    return { id: `m${j}`, label: `mode ${j + 1}`, data: sh.map((v, i) => ({ x: res.xs[i] / p.length, y: v / pk })), color: SERIES[j % SERIES.length], width: 1.6 };
  });
  const contributions = res.modes.map((m, j) => ({ x: j + 1, y: maxAbs(res.series.ch[`q${j}`]) * Math.abs(m.phi(p.probePos * p.length)) * 1000 }));

  const charts: ChartDef[] = [
    {
      id: 'probe',
      title: 'Probe deflection',
      subtitle: `w(t) at x = ${fmt(p.probePos * p.length, 3)} m [mm] — dashed: static`,
      deps: [rows, refRows, clock.t, p.duration, res.staticProbeModal],
      render: (big) => (
        <TimeChart
          rows={rows}
          refRows={refRows}
          t={clock.t}
          duration={p.duration}
          unit="mm"
          height={big ? 300 : 180}
          lines={[{ key: 'w', label: 'w', color: C.amber }]}
          extra={<ReferenceLine y={res.staticProbeModal * 1000} stroke={C.lime} strokeDasharray="4 3" />}
        />
      ),
    },
    {
      id: 'shapes',
      title: 'Mode shapes',
      subtitle: 'normalised φₙ vs x/L',
      deps: [res],
      render: (big) => <XYChart height={big ? 300 : 200} xLabel="x/L" xDomain={[0, 1]} yDomain={[-1.1, 1.1]} curves={shapes} legend />,
    },
    {
      id: 'freqs',
      title: 'Natural frequencies',
      subtitle: 'fₙ [Hz] — grows ≈ n²',
      deps: [res],
      render: (big) => (
        <XYChart
          height={big ? 280 : 170}
          xLabel="n"
          yUnit="Hz"
          xDomain={[0.5, N + 0.5]}
          curves={[{ id: 'f', label: 'fₙ', data: res.modes.map((m, j) => ({ x: j + 1, y: m.freq })), color: C.violet, dashed: true, width: 1 }]}
          markers={res.modes.map((m, j) => ({ x: j + 1, y: m.freq, color: SERIES[j % SERIES.length] }))}
        />
      ),
    },
    {
      id: 'contrib',
      title: 'Modal contributions at the probe',
      subtitle: 'max |φₙ(xₚ)·qₙ| [mm]',
      deps: [contributions],
      render: (big) => (
        <XYChart
          height={big ? 280 : 170}
          xLabel="mode"
          yUnit="mm"
          xDomain={[0.5, N + 0.5]}
          curves={[{ id: 'c', label: 'contribution', data: contributions, color: C.accent, dashed: true, width: 1 }]}
          markers={contributions.map((c, j) => ({ ...c, color: SERIES[j % SERIES.length] }))}
        />
      ),
    },
    {
      id: 'load',
      title: 'Load',
      subtitle: 'F(t) [kN]',
      deps: [rows, clock.t, p.duration],
      render: (big) => <TimeChart rows={rows} t={clock.t} duration={p.duration} unit="kN" height={big ? 260 : 140} lines={[{ key: 'F', label: 'F', color: C.rose }]} />,
    },
  ];

  return (
    <SimulationLayout
      simId="euler-bernoulli-beam"
      paramState={ps}
      groups={BEAM_GROUPS}
      clock={clock}
      method="analytical"
      diagnostics={res.diagnostics}
      stats={statsOf(res, p)}
      refStats={refRuns.map((r) => ({ ...refMeta(r), stats: statsOf(r.res, r.params) }))}
      reference={reference}
      charts={charts}
      initialCharts={['probe', 'shapes', 'contrib']}
      edu={BEAM_EDU}
      exportCsv={() => seriesCsv(res.series, [{ key: 'w', label: 'probe deflection [m]' }, { key: 'F', label: 'load [kN]' }, ...res.modes.map((_, j) => ({ key: `q${j}`, label: `q${j + 1} [sqrt(kg)·m]` }))])}
      stage={<SimCanvas draw={draw} tRef={clock.tRef} className="h-full w-full" label="Beam vibration animation" />}
      stageControls={
        <>
          <StageToggle active={view === 0} color={C.accent} onClick={() => setView(0)}>Response</StageToggle>
          {res.modes.slice(0, 5).map((_, j) => (
            <StageToggle key={j} active={view === j + 1} color={SERIES[j % SERIES.length]} onClick={() => setView(j + 1)}>
              Mode {j + 1}
            </StageToggle>
          ))}
        </>
      }
      stageLegend={
        <>
          <LegendItem color={C.accent}>Deflected beam</LegendItem>
          <LegendItem color={C.rose}>Point load</LegendItem>
          <LegendItem color={C.amber}>Probe</LegendItem>
        </>
      }
    />
  );
}
