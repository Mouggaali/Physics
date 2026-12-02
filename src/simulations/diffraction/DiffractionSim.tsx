import { useMemo, useState } from 'react';
import { XYChart, type ChartDef, type Curve } from '@/components/sim/Charts';
import { paintField } from '@/components/sim/Heatmap';
import { text } from '@/components/sim/drawing';
import { SimCanvas, type DrawFn } from '@/components/sim/SimCanvas';
import { LegendItem, SimulationLayout, StageToggle } from '@/components/sim/SimulationLayout';
import { stat } from '@/components/sim/stat';
import { refMeta, type Stat } from '@/components/sim/types';
import { useParamState } from '@/hooks/useParams';
import { useReference, useRefRuns } from '@/hooks/useReference';
import { useSimClock } from '@/hooks/useSimClock';
import { useWorkerCompute } from '@/hooks/useWorkerCompute';
import { fmt } from '@/lib/format';
import {
  DIFFRACTION_DEFAULTS,
  airyPattern,
  simulateDiffraction,
  slitPattern,
  wavelengthRGB,
  type DiffractionParams,
  type DiffractionResult,
} from '@/physics/diffraction';
import { C } from '@/theme';
import { DIFFRACTION_EDU, DIFFRACTION_GROUPS } from './content';

const LOG_FLOOR = 1e-4;
const computeRun = (q: DiffractionParams) => simulateDiffraction(q);
const DEG = 180 / Math.PI;

function statsOf(r: DiffractionResult, p: DiffractionParams): Stat[] {
  const circ = p.aperture === 'circular';
  const N = p.aperture === 'grating' ? p.slits : p.aperture === 'double' ? 2 : 1;
  const s: Stat[] = [
    stat(circ ? 'Airy radius (angle)' : 'Central max half-angle', r.theta1 * DEG, 4, { symbol: '\\theta_1', unit: '°', method: 'analytical', emphasis: true }),
    stat(circ ? 'Airy disc diameter' : 'Central max width', 2 * p.distance * Math.tan(r.theta1) * 1e3, 4, { symbol: circ ? '2r_1' : '2X_1', unit: 'mm', method: 'analytical', emphasis: true }),
  ];
  if (N > 1) {
    s.push(stat('Fringe spacing', r.fringeSpacing * 1e3, 4, { symbol: '\\lambda z/d', unit: 'mm', method: 'analytical', emphasis: true }));
    s.push(stat('Highest order', r.maxOrder, 4, { symbol: 'm_{max}', method: 'analytical' }));
  }
  if (p.aperture === 'grating') {
    s.push(stat('Resolving power (1st order)', N, 4, { symbol: '\\lambda/\\Delta\\lambda', method: 'analytical' }));
    s.push(stat('Smallest Δλ (1st order)', p.wavelength / N, 4, { symbol: '\\Delta\\lambda', unit: 'nm', method: 'analytical' }));
  }
  if (circ) s.push(stat('Rayleigh resolution', r.theta1 * 206265, 4, { symbol: '1.22\\lambda/D', unit: 'arcsec', method: 'analytical' }));
  s.push(
    stat('Fresnel number', r.fresnelNumber, 3, { symbol: 'N_F', method: 'analytical' }),
    stat('Far-field distance', (r.apertureWidth ** 2 / (p.wavelength * 1e-9)), 4, { symbol: 'W^2/\\lambda', unit: 'm', method: 'analytical' }),
    stat('Huygens vs Fraunhofer', r.maxDeviation * 100, 3, { symbol: '\\max|\\Delta I|', unit: '% of I₀', method: 'numerical' }),
    stat('Quadrature points', r.samples, 4, { unit: circ ? 'radial' : 'per slit', method: 'numerical' }),
  );
  return s;
}

/** Intensity at screen coordinate x [m] by linear interpolation of a uniformly sampled profile. */
function sampleI(r: DiffractionResult, I: Float64Array, x: number) {
  const X = r.X;
  const n = X.length;
  const f = ((x - X[0]) / (X[n - 1] - X[0])) * (n - 1);
  if (f <= 0) return I[0];
  if (f >= n - 1) return I[n - 1];
  const i = Math.floor(f);
  const u = f - i;
  return I[i] * (1 - u) + I[i + 1] * u;
}

export default function DiffractionSim() {
  const ps = useParamState(DIFFRACTION_DEFAULTS);
  const reference = useReference<DiffractionParams>();
  const { result: res, params: p, pending } = useWorkerCompute('diffraction', ps.params);
  const refRuns = useRefRuns(reference, computeRun);
  const clock = useSimClock(60, true, 1);
  const [show, setShow] = useState({ fraunhofer: true, waves: true, model: 'numerical' as 'numerical' | 'fraunhofer' });
  const circ = p.aperture === 'circular';
  const rgb = wavelengthRGB(p.wavelength);
  const colour = `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`;
  const I = show.model === 'numerical' ? res.numerical : res.fraunhofer;
  const Imax = useMemo(() => {
    let m = 1e-12;
    for (const v of I) m = Math.max(m, v);
    return m;
  }, [I]);
  // brightness mapping: linear (gamma-corrected) or logarithmic
  const level = (v: number) => {
    const u = Math.max(0, v / Imax);
    if (p.logScale) return Math.max(0, 1 + Math.log10(Math.max(u, LOG_FLOOR)) / 4);
    return Math.sqrt(u);
  };

  const draw: DrawFn = (ctx, w, h, tPeriods) => {
    // ── head-on view of the screen ──
    const sx0 = 16;
    const sx1 = w - 16;
    const sy0 = 30;
    const sy1 = Math.round(h * 0.5);
    const half = p.screen * 1e-3;
    const aspect = (sy1 - sy0) / (sx1 - sx0);
    paintField(
      ctx,
      sx0,
      sy0,
      sx1 - sx0,
      sy1 - sy0,
      [Math.min(600, Math.round(sx1 - sx0)), circ ? Math.min(220, Math.round(sy1 - sy0)) : 1],
      (u, v) => {
        const x = (2 * u - 1) * half;
        if (!circ) return level(sampleI(res, I, x));
        const y = (2 * v - 1) * half * aspect;
        return level(sampleI(res, I, Math.hypot(x, y)));
      },
      (l) => [rgb[0] * l, rgb[1] * l, rgb[2] * l],
    );
    ctx.strokeStyle = C.line;
    ctx.strokeRect(sx0 + 0.5, sy0 + 0.5, sx1 - sx0 - 1, sy1 - sy0 - 1);
    // order labels
    const visible = circ ? [] : res.orders.filter((o) => Math.abs(o.X) <= half);
    if (visible.length && visible.length <= 41) {
      const every = Math.ceil(visible.length / 15);
      for (const o of visible) {
        if (o.m % every !== 0 && !o.missing) continue;
        const px = sx0 + ((o.X + half) / (2 * half)) * (sx1 - sx0);
        text(ctx, o.missing ? `(${o.m})` : `${o.m}`, px, sy1 + 9, o.missing ? C.dim : C.muted, 'center', 9.5);
      }
    }
    text(ctx, `screen at z = ${fmt(p.distance, 3)} m   ·   ±${fmt(p.screen, 3)} mm   ·   ${show.model === 'numerical' ? 'Huygens–Fresnel' : 'Fraunhofer'}${p.logScale ? '   ·   log scale' : ''}`, 16, 14, C.muted, 'left', 10.5);

    // ── side view (not to scale) ──
    const top = sy1 + 26;
    const bot = h - 12;
    const mid = (top + bot) / 2;
    const bx = w * 0.3; // barrier
    const scx = w - 110; // screen
    const openH = Math.min(bot - top - 20, 150);
    // aperture openings in drawing units
    const nOpen = circ ? 1 : res.centres.length;
    const shown = Math.min(nOpen, 9);
    const W = res.apertureWidth;
    const scale = openH / Math.max(W, 1e-12);
    const openings = circ
      ? [{ c: 0, a: W }]
      : (shown < nOpen ? res.centres.filter((_, i) => i % Math.ceil(nOpen / shown) === 0) : res.centres).map((c) => ({ c, a: p.width * 1e-6 }));
    // incoming plane waves
    const lam = 22;
    const phase = (((tPeriods % 1) + 1) % 1) * lam; // in [0, λ) even if t is slightly negative
    if (show.waves) {
      ctx.strokeStyle = colour;
      ctx.lineWidth = 1.5;
      for (let x = 16 + phase; x < bx; x += lam) {
        ctx.globalAlpha = 0.35 + 0.5 * ((x - 16) / (bx - 16));
        ctx.beginPath();
        ctx.moveTo(x, top + 4);
        ctx.lineTo(x, bot - 4);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
    // barrier
    ctx.fillStyle = C.muted;
    const minGap = 1.5;
    const gaps = openings.map((o) => {
      const yc = mid - o.c * scale;
      const gh = Math.max(minGap, o.a * scale);
      return [yc - gh / 2, yc + gh / 2] as const;
    });
    let yPrev = top;
    for (const [g0, g1] of gaps.slice().sort((a, b) => a[0] - b[0])) {
      ctx.fillRect(bx - 2, yPrev, 4, Math.max(0, g0 - yPrev));
      yPrev = g1;
    }
    ctx.fillRect(bx - 2, yPrev, 4, Math.max(0, bot - yPrev));
    // wavelets from each opening
    if (show.waves) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(bx + 2, top, scx - bx - 2, bot - top);
      ctx.clip();
      ctx.strokeStyle = colour;
      ctx.lineWidth = 1;
      const maxR = scx - bx;
      for (const [g0, g1] of gaps) {
        const yc = (g0 + g1) / 2;
        for (let rr = Math.max(phase, 0.5); rr < maxR; rr += lam) {
          ctx.globalAlpha = Math.max(0, 0.55 * (1 - rr / maxR)) / Math.sqrt(Math.max(1, gaps.length / 2));
          ctx.beginPath();
          ctx.arc(bx, yc, rr, -Math.PI / 2, Math.PI / 2);
          ctx.stroke();
        }
      }
      ctx.restore();
      ctx.globalAlpha = 1;
    }
    // screen + intensity profile (vertical)
    ctx.fillStyle = C.raised;
    ctx.fillRect(scx - 3, top, 6, bot - top);
    const ph = bot - top;
    paintField(ctx, scx - 3, top, 6, ph, [1, 200], (_u, v) => level(sampleI(res, I, (1 - 2 * v) * half)), (l) => [rgb[0] * l, rgb[1] * l, rgb[2] * l]);
    ctx.strokeStyle = colour;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (let k = 0; k <= 200; k++) {
      const v = k / 200;
      const val = p.logScale ? level(sampleI(res, I, (1 - 2 * v) * half)) : sampleI(res, I, (1 - 2 * v) * half) / Imax;
      const xx = scx + 6 + val * 90;
      const yy = top + v * ph;
      if (k === 0) ctx.moveTo(xx, yy);
      else ctx.lineTo(xx, yy);
    }
    ctx.stroke();
    text(ctx, circ ? `D = ${fmt(p.width, 3)} µm` : `${nOpen} × ${fmt(p.width, 3)} µm${nOpen > 1 ? `, d = ${fmt(p.spacing, 3)} µm` : ''}`, bx, bot - 2, C.dim, 'center', 9.5);
    text(ctx, `λ = ${fmt(p.wavelength, 3)} nm`, 18, top + 8, colour, 'left', 10);
    text(ctx, 'side view (not to scale)', scx - 12, top + 8, C.dim, 'right', 9.5);
    if (shown < nOpen) text(ctx, `${shown} of ${nOpen} slits drawn`, bx + 8, top + 22, C.dim, 'left', 9);
  };

  // ── charts ──
  const xmm = useMemo(() => Array.from(res.X, (x) => x * 1e3), [res]);
  const curveOf = (arr: Float64Array, xs: number[]) => xs.map((x, i) => ({ x, y: p.logScale ? Math.max(arr[i], LOG_FLOOR) : arr[i] }));
  const intensityCurves = useMemo<Curve[]>(() => {
    const c: Curve[] = [];
    for (const rr of refRuns) c.push({ id: `ref-${rr.id}`, label: rr.name, data: curveOf(rr.res.numerical, Array.from(rr.res.X, (x) => x * 1e3)), color: rr.color, width: 1.3, dashed: true });
    c.push({ id: 'num', label: 'Huygens–Fresnel', data: curveOf(res.numerical, xmm), color: colour, width: 2 });
    if (show.fraunhofer) c.push({ id: 'fr', label: 'Fraunhofer', data: curveOf(res.fraunhofer, xmm), color: C.text, width: 1.2, dashed: true, opacity: 0.8 });
    return c;
  }, [res, refRuns, show.fraunhofer, colour, p.logScale, xmm]); // eslint-disable-line react-hooks/exhaustive-deps

  const envelopeCurves = useMemo<Curve[]>(() => {
    if (circ) return [];
    const lam = p.wavelength * 1e-9;
    const a = p.width * 1e-6;
    return [
      { id: 'pattern', label: 'full pattern', data: curveOf(res.fraunhofer, xmm), color: colour, width: 1.6 },
      {
        id: 'env',
        label: 'single-slit envelope',
        data: xmm.map((x, i) => {
          const r = Math.hypot(res.X[i], p.distance);
          const v = slitPattern(res.X[i] / r, a, a, 1, lam) * (p.distance / r) ** 3;
          return { x, y: p.logScale ? Math.max(v, LOG_FLOOR) : v };
        }),
        color: C.amber,
        width: 1.4,
        dashed: true,
      },
    ];
  }, [res, circ, p.wavelength, p.width, p.distance, p.logScale, colour, xmm]); // eslint-disable-line react-hooks/exhaustive-deps

  const colourCurves = useMemo<Curve[]>(() => {
    const lam0 = [450, 532, 650];
    const a = p.width * 1e-6;
    const d = Math.max(p.spacing, p.width) * 1e-6;
    const N = p.aperture === 'grating' ? p.slits : p.aperture === 'double' ? 2 : 1;
    return lam0.map((nm) => {
      const [r, g, b] = wavelengthRGB(nm);
      const lam = nm * 1e-9;
      return {
        id: `l${nm}`,
        label: `${nm} nm`,
        color: `rgb(${r},${g},${b})`,
        width: 1.5,
        data: Array.from({ length: 600 }, (_, i) => {
          const X = -p.screen * 1e-3 + (2 * p.screen * 1e-3 * i) / 599;
          const s = X / Math.hypot(X, p.distance);
          const v = circ ? airyPattern(s, a, lam) : slitPattern(s, a, d, N, lam);
          return { x: X * 1e3, y: p.logScale ? Math.max(v, LOG_FLOOR) : v };
        }),
      };
    });
  }, [p, circ]);

  const deviation = useMemo(() => [{ id: 'dev', label: 'I_Huygens − I_Fraunhofer', color: C.rose, width: 1.4, data: xmm.map((x, i) => ({ x, y: res.numerical[i] - res.fraunhofer[i] })) }], [res, xmm]);

  const yDom: [number, number] | undefined = p.logScale ? [LOG_FLOOR, Math.max(1.2, Imax * 1.1)] : undefined;
  const vlines = res.envelopeZeros.filter((x) => x <= p.screen * 1e-3).flatMap((x, i) => [
    { x: x * 1e3, color: C.dim, label: i === 0 ? (circ ? '1.22λ/D' : 'λ/a') : undefined },
    { x: -x * 1e3, color: C.dim },
  ]);
  const xDomain: [number, number] = [-p.screen, p.screen];
  const charts: ChartDef[] = [
    {
      id: 'intensity',
      title: 'Intensity on the screen',
      subtitle: circ ? 'I(ρ)/I₀ across the centre: Huygens–Fresnel (solid) vs Airy (dashed)' : 'I(X)/I₀: Huygens–Fresnel (solid) vs Fraunhofer (dashed)',
      deps: [intensityCurves, yDom, vlines.length, p.screen],
      render: (big) => <XYChart height={big ? 300 : 210} xLabel="X" xUnit="mm" xDomain={xDomain} yDomain={yDom} yScale={p.logScale ? 'log' : 'linear'} curves={intensityCurves} vlines={vlines} legend={refRuns.length > 0} />,
    },
    ...(!circ
      ? [
          {
            id: 'envelope',
            title: 'Envelope × interference',
            subtitle: 'Fraunhofer pattern and the single-slit envelope that bounds it',
            deps: [envelopeCurves, yDom, p.screen],
            render: (big: boolean) => <XYChart height={big ? 300 : 190} xLabel="X" xUnit="mm" xDomain={xDomain} yDomain={yDom} yScale={p.logScale ? 'log' : 'linear'} curves={envelopeCurves} legend />,
          } as ChartDef,
        ]
      : []),
    {
      id: 'colour',
      title: 'Colour dependence',
      subtitle: 'Fraunhofer pattern for blue, green and red light — longer waves spread further',
      deps: [colourCurves, p.logScale, p.screen],
      render: (big) => <XYChart height={big ? 300 : 190} xLabel="X" xUnit="mm" xDomain={xDomain} yDomain={p.logScale ? [LOG_FLOOR, 1.2] : undefined} yScale={p.logScale ? 'log' : 'linear'} curves={colourCurves} legend />,
    },
    {
      id: 'deviation',
      title: 'Near-field correction',
      subtitle: 'I_Huygens − I_Fraunhofer: large when the Fresnel number is not small',
      deps: [deviation, p.screen],
      render: (big) => <XYChart height={big ? 280 : 170} xLabel="X" xUnit="mm" xDomain={xDomain} curves={deviation} />,
    },
  ];

  const exportCsv = () => ({
    columns: [
      { key: 'X', label: 'X [m]' },
      { key: 'theta', label: 'theta [rad]' },
      { key: 'Ihf', label: 'I_Huygens-Fresnel / I0' },
      { key: 'If', label: 'I_Fraunhofer / I0' },
    ],
    rows: Array.from(res.X, (x, i) => ({ X: x, theta: Math.atan2(x, p.distance), Ihf: res.numerical[i], If: res.fraunhofer[i] })),
  });

  return (
    <SimulationLayout
      simId="diffraction"
      paramState={ps}
      groups={DIFFRACTION_GROUPS}
      clock={clock}
      timeUnit="T"
      computing={pending}
      method="numerical"
      diagnostics={res.diagnostics}
      stats={statsOf(res, p)}
      refStats={refRuns.map((r) => ({ ...refMeta(r), stats: statsOf(r.res, r.params) }))}
      reference={reference}
      charts={charts}
      initialCharts={circ ? ['intensity', 'colour'] : ['intensity', 'envelope']}
      edu={DIFFRACTION_EDU}
      exportCsv={exportCsv}
      stage={<SimCanvas draw={draw} tRef={clock.tRef} className="h-full w-full" label="Diffraction pattern and side view" />}
      stageControls={
        <>
          <StageToggle active={show.model === 'numerical'} color={colour} onClick={() => setShow((s) => ({ ...s, model: s.model === 'numerical' ? 'fraunhofer' : 'numerical' }))}>
            {show.model === 'numerical' ? 'Huygens–Fresnel' : 'Fraunhofer'}
          </StageToggle>
          <StageToggle active={show.fraunhofer} color={C.text} onClick={() => setShow((s) => ({ ...s, fraunhofer: !s.fraunhofer }))}>Fraunhofer curve</StageToggle>
          <StageToggle active={show.waves} color={C.accent} onClick={() => setShow((s) => ({ ...s, waves: !s.waves }))}>Wavefronts</StageToggle>
        </>
      }
      stageLegend={
        <>
          <LegendItem color={colour}>Light at {fmt(p.wavelength, 3)} nm</LegendItem>
          <LegendItem color={C.muted}>Aperture</LegendItem>
          <LegendItem color={C.dim}>Order numbers (missing in brackets)</LegendItem>
        </>
      }
    />
  );
}
