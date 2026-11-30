import { useDeferredValue, useMemo, useState } from 'react';
import { TimeChart, XYChart, type ChartDef, type Curve } from '@/components/sim/Charts';
import { niceStep, text } from '@/components/sim/drawing';
import { PhasorDiagram, paintField, sequentialRGB } from '@/components/sim/Heatmap';
import { SimCanvas, type DrawFn } from '@/components/sim/SimCanvas';
import { LegendItem, SimulationLayout, StageToggle } from '@/components/sim/SimulationLayout';
import { stat } from '@/components/sim/stat';
import type { Stat } from '@/components/sim/types';
import { refMeta } from '@/components/sim/types';
import { useParamState } from '@/hooks/useParams';
import { useReference, useRefRuns } from '@/hooks/useReference';
import { useSimClock } from '@/hooks/useSimClock';
import { fmt } from '@/lib/format';
import { DEG, TWO_PI } from '@/physics/core/math';
import type { ChartRow } from '@/physics/core/series';
import {
  INTERFERENCE_DEFAULTS,
  analyseInterference,
  componentDisplacement,
  interferenceComponents,
  superpose,
  twoSourceField,
  type InterferenceAnalysis,
  type InterferenceParams,
} from '@/physics/waves';
import { C } from '@/theme';
import { INTERFERENCE_EDU, INTERFERENCE_GROUPS } from './interferenceContent';

const WAVE_COLORS = [C.amber, C.violet, C.lime];

function statsOf(a: InterferenceAnalysis, p: InterferenceParams): Stat[] {
  const s: Stat[] = [
    stat('Phase difference', a.dphiDeg, 4, { symbol: '|\\Delta\\varphi|', unit: '°', method: 'analytical', emphasis: true }),
    { label: 'Interference', value: a.standing ? 'standing wave' : a.beatFrequency > 0 ? 'beats' : a.kind, method: 'analytical', emphasis: true },
  ];
  if (a.coherentPair) s.push(stat('Resultant amplitude', a.resultant, 4, { symbol: 'A_R', unit: 'm', method: 'analytical', emphasis: true }));
  if (a.beatFrequency > 0) s.push(stat('Beat frequency', a.beatFrequency, 4, { symbol: 'f_{beat}', unit: 'Hz', method: 'analytical', emphasis: true }), stat('Beat period', 1 / a.beatFrequency, 4, { symbol: 'T_{beat}', unit: 's', method: 'analytical' }));
  s.push(
    stat('Max (constructive)', p.A1 + p.A2, 4, { symbol: 'A_1+A_2', unit: 'm', method: 'analytical' }),
    stat('Min (destructive)', Math.abs(p.A1 - p.A2), 4, { symbol: '|A_1-A_2|', unit: 'm', method: 'analytical' }),
    stat('Wavelength 1', a.lambdas[0], 4, { symbol: '\\lambda_1', unit: 'm', method: 'analytical' }),
  );
  if (p.mode === '1d') s.push(stat('Wavelength 2', a.lambdas[1], 4, { symbol: '\\lambda_2', unit: 'm', method: 'analytical' }));
  if (p.mode === '2d') s.push(stat('Nodal lines', a.nodalLines, 3, { method: 'analytical', hint: 'Lines of destructive interference between the sources' }), stat('d / λ', p.separation / a.lambdas[0], 3, { method: 'analytical' }));
  return s;
}

function probeRows(p: InterferenceParams, x: number): ChartRow[] {
  const cs = interferenceComponents(p);
  const n = 1000;
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = (i / n) * p.duration;
    const r: ChartRow = { t, y: superpose(cs, p.speed, x, t) } as ChartRow;
    cs.forEach((c, j) => (r[`y${j}`] = componentDisplacement(c, p.speed, x, t)));
    return r;
  });
}

export default function WaveInterferenceSim() {
  const ps = useParamState(INTERFERENCE_DEFAULTS);
  const p = useDeferredValue(ps.params);
  const reference = useReference<InterferenceParams>();
  const a = useMemo(() => analyseInterference(p), [p]);
  const refRuns = useRefRuns(reference, analyseInterference);
  const cs = useMemo(() => interferenceComponents(p), [p]);
  const clock = useSimClock(p.duration);
  const [show, setShow] = useState({ components: true, intensity: false });
  const xProbe = p.window / 2;
  const rows = useMemo(() => probeRows(p, xProbe), [p, xProbe]);
  const refRows = useMemo(() => refRuns.map((r) => ({ ...refMeta(r), rows: probeRows(r.params, r.params.window / 2) })), [refRuns]);
  const is2d = p.mode === '2d';

  const draw: DrawFn = (ctx, w, h, t) => {
    if (is2d) {
      const W = p.window;
      const H = (W * h) / w;
      const amp = p.A1 + p.A2 || 1;
      const k = (TWO_PI * p.f1) / p.speed;
      const field = show.intensity
        ? (u: number, v: number) => {
            const x = (u - 0.5) * W;
            const y = (0.5 - v) * H;
            const r1 = Math.max(Math.hypot(x + p.separation / 2, y), 0.25);
            const r2 = Math.max(Math.hypot(x - p.separation / 2, y), 0.25);
            const re = (p.A1 / Math.sqrt(r1)) * Math.cos(k * r1 + p.phi1Deg * DEG) + (p.A2 / Math.sqrt(r2)) * Math.cos(k * r2 + p.phi2Deg * DEG);
            const im = (p.A1 / Math.sqrt(r1)) * Math.sin(k * r1 + p.phi1Deg * DEG) + (p.A2 / Math.sqrt(r2)) * Math.sin(k * r2 + p.phi2Deg * DEG);
            return Math.min(1, Math.sqrt(re * re + im * im) / amp);
          }
        : (u: number, v: number) => twoSourceField(p, (u - 0.5) * W, (0.5 - v) * H, t) / amp;
      paintField(ctx, 0, 0, w, h, [Math.round(Math.min(220, w / 3)), Math.round(Math.min(150, h / 3))], field, show.intensity ? sequentialRGB : undefined);
      const sx = (x: number) => (x / W + 0.5) * w;
      for (const x of [-p.separation / 2, p.separation / 2]) {
        ctx.fillStyle = C.text;
        ctx.beginPath();
        ctx.arc(sx(x), h / 2, 5, 0, Math.PI * 2);
        ctx.fill();
      }
      text(ctx, show.intensity ? 'time-averaged amplitude' : `t  ${fmt(t, 3)} s`, 12, 16, C.text, 'left', 10.5);
      text(ctx, `λ = ${fmt(a.lambdas[0], 3)} m   d = ${fmt(p.separation, 3)} m`, w - 12, 16, C.text, 'right', 10.5);
      return;
    }
    const L = p.window;
    const padL = 36;
    const padR = 16;
    const xs = (w - padL - padR) / L;
    const sx = (x: number) => padL + x * xs;
    const cy = h * 0.5;
    const ys = (h * 0.38) / Math.max(a.maxPossible, 1e-6);
    const step = niceStep(L, 8);
    ctx.font = '10px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    for (let x = 0; x <= L + 1e-9; x += step) {
      ctx.strokeStyle = C.grid;
      ctx.beginPath();
      ctx.moveTo(sx(x), 24);
      ctx.lineTo(sx(x), h - 24);
      ctx.stroke();
      ctx.fillStyle = C.dim;
      ctx.fillText(`${Number(x.toPrecision(3))}`, sx(x), h - 10);
    }
    ctx.strokeStyle = C.gridStrong;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(padL, cy);
    ctx.lineTo(w - padR, cy);
    ctx.stroke();
    ctx.setLineDash([]);
    // ± constructive limit
    ctx.strokeStyle = `${C.text}22`;
    for (const sgn of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(padL, cy - sgn * a.maxPossible * ys);
      ctx.lineTo(w - padR, cy - sgn * a.maxPossible * ys);
      ctx.stroke();
    }
    const path = (f: (x: number) => number, color: string, width: number, alpha = 1) => {
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.beginPath();
      for (let i = 0; i <= 500; i++) {
        const x = (i / 500) * L;
        const y = cy - f(x) * ys;
        if (i === 0) ctx.moveTo(sx(x), y);
        else ctx.lineTo(sx(x), y);
      }
      ctx.stroke();
      ctx.restore();
    };
    if (show.components) cs.forEach((c, j) => path((x) => componentDisplacement(c, p.speed, x, t), WAVE_COLORS[j], 1.4, 0.8));
    path((x) => superpose(cs, p.speed, x, t), C.accent, 2.6);
    const yp = superpose(cs, p.speed, xProbe, t);
    ctx.fillStyle = C.text;
    ctx.beginPath();
    ctx.arc(sx(xProbe), cy - yp * ys, 5, 0, Math.PI * 2);
    ctx.fill();
    text(ctx, `t  ${fmt(t, 3)} s`, 12, 14, C.muted, 'left', 10.5);
    text(ctx, 'x [m]', w - 30, h - 10, C.dim, 'center', 10);
  };

  // phasors of waves at the probe point (y = A sin θ)
  const phasors = cs.map((c, j) => {
    const k = (TWO_PI * c.f) / p.speed;
    return { amp: c.A, angle: k * xProbe - c.dir * TWO_PI * c.f * clock.t + c.phi, color: WAVE_COLORS[j], label: `wave ${j + 1}` };
  });

  const screenY = p.window * 0.4;
  const screen = useMemo(() => {
    const k = (TWO_PI * p.f1) / p.speed;
    return Array.from({ length: 301 }, (_, i) => {
      const x = (i / 300 - 0.5) * p.window;
      const r1 = Math.hypot(x + p.separation / 2, screenY);
      const r2 = Math.hypot(x - p.separation / 2, screenY);
      const re = (p.A1 / Math.sqrt(r1)) * Math.cos(k * r1 + p.phi1Deg * DEG) + (p.A2 / Math.sqrt(r2)) * Math.cos(k * r2 + p.phi2Deg * DEG);
      const im = (p.A1 / Math.sqrt(r1)) * Math.sin(k * r1 + p.phi1Deg * DEG) + (p.A2 / Math.sqrt(r2)) * Math.sin(k * r2 + p.phi2Deg * DEG);
      return { x, y: re * re + im * im };
    });
  }, [p, screenY]);

  const lines = [{ key: 'y', label: 'sum', color: C.accent, width: 2 }, ...cs.map((_, j) => ({ key: `y${j}`, label: `wave ${j + 1}`, color: WAVE_COLORS[j], width: 1, dashed: true }))];
  const charts: ChartDef[] = is2d
    ? [
        {
          id: 'screen',
          title: 'Intensity on a screen',
          subtitle: `time-averaged |A|² along y = ${fmt(screenY, 3)} m (arb. units)`,
          deps: [screen],
          render: (big) => <XYChart height={big ? 280 : 180} xLabel="x" xUnit="m" curves={[{ id: 'I', label: 'intensity', data: screen, color: C.accent, width: 2 }]} />,
        },
      ]
    : [
        {
          id: 'snapshot',
          title: 'Superposition snapshot',
          subtitle: 'components and resultant y(x) [m]',
          deps: [cs, clock.t, p.window, show.components],
          render: (big) => {
            const xsArr = Array.from({ length: 301 }, (_, i) => (i / 300) * p.window);
            const curves: Curve[] = [
              ...cs.map((c, j) => ({ id: `c${j}`, label: `wave ${j + 1}`, data: xsArr.map((x) => ({ x, y: componentDisplacement(c, p.speed, x, clock.t) })), color: WAVE_COLORS[j], width: 1.1, dashed: true })),
              { id: 'sum', label: 'resultant', data: xsArr.map((x) => ({ x, y: superpose(cs, p.speed, x, clock.t) })), color: C.accent, width: 2.2 },
            ];
            return <XYChart height={big ? 280 : 180} xLabel="x" xUnit="m" yUnit="m" xDomain={[0, p.window]} yDomain={[-a.maxPossible * 1.1, a.maxPossible * 1.1]} curves={curves} legend />;
          },
        },
        {
          id: 'probe',
          title: 'Displacement at the probe',
          subtitle: `y(t) at x = ${fmt(xProbe, 3)} m [m]`,
          deps: [rows, refRows, clock.t, p.duration],
          render: (big) => <TimeChart rows={rows} refRows={refRows} t={clock.t} duration={p.duration} unit="m" symmetric height={big ? 280 : 180} lines={lines} />,
        },
        {
          id: 'phasor',
          title: 'Phasor diagram',
          subtitle: 'at the probe; the vertical projection is the displacement',
          deps: [cs, clock.t, xProbe],
          render: (big) => <PhasorDiagram phasors={phasors} height={big ? 280 : 190} />,
        },
      ];

  return (
    <SimulationLayout
      simId="wave-interference"
      paramState={ps}
      groups={INTERFERENCE_GROUPS}
      clock={clock}
      method="analytical"
      diagnostics={a.diagnostics}
      stats={statsOf(a, p)}
      refStats={refRuns.map((r) => ({ ...refMeta(r), stats: statsOf(r.res, r.params) }))}
      reference={reference}
      charts={charts}
      initialCharts={is2d ? ['screen'] : ['snapshot', 'probe', 'phasor']}
      edu={INTERFERENCE_EDU}
      exportCsv={() => ({ columns: [{ key: 't', label: 't [s]' }, { key: 'y', label: 'resultant [m]' }, ...cs.map((_, j) => ({ key: `y${j}`, label: `wave ${j + 1} [m]` }))], rows })}
      stage={<SimCanvas key={p.mode} draw={draw} tRef={clock.tRef} className="h-full w-full" label="Wave interference animation" />}
      stageControls={
        is2d ? (
          <StageToggle active={show.intensity} onClick={() => setShow((s) => ({ ...s, intensity: !s.intensity }))}>Time-averaged</StageToggle>
        ) : (
          <StageToggle active={show.components} color={C.amber} onClick={() => setShow((s) => ({ ...s, components: !s.components }))}>Components</StageToggle>
        )
      }
      stageLegend={
        is2d ? (
          <>
            <LegendItem color={C.amber}>Crest</LegendItem>
            <LegendItem color={C.blue}>Trough</LegendItem>
            <LegendItem color={C.text}>Sources</LegendItem>
          </>
        ) : (
          <>
            <LegendItem color={C.accent}>Resultant</LegendItem>
            {cs.map((_, j) => (
              <LegendItem key={j} color={WAVE_COLORS[j]} dashed>
                Wave {j + 1}
              </LegendItem>
            ))}
          </>
        )
      }
    />
  );
}
