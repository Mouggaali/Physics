import { useDeferredValue, useMemo, useState } from 'react';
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
import { fmt } from '@/lib/format';
import { seriesCsv } from '@/lib/export';
import { sampleAt, toChartRows } from '@/physics/core/series';
import { MDOF_DEFAULTS, massesOf, simulateMDOF, type MDOFParams, type MDOFResult } from '@/physics/mdof';
import { C, SERIES } from '@/theme';
import { MDOF_EDU, MDOF_GROUPS } from './content';

function statsOf(r: MDOFResult): Stat[] {
  const s: Stat[] = r.modes.freq.map((f, j) => stat(`Mode ${j + 1} frequency`, f, 4, { symbol: `f_${j + 1}`, unit: 'Hz', method: 'analytical', emphasis: j === 0 }));
  s.push(
    stat('Fundamental period', r.modes.period[0], 4, { symbol: 'T_1', unit: 's', method: 'analytical' }),
    stat('Mode 1 effective mass', r.modes.effRatio[0] * 100, 3, { symbol: 'M_{eff,1}/M', unit: '%', method: 'analytical' }),
    stat('Peak top displacement', r.peak[r.n - 1], 4, { symbol: '|u_n|_{max}', unit: 'm', method: 'analytical' }),
    stat('Modal vs RK4 difference', r.maxError, 2, { symbol: '\\varepsilon', unit: 'm', method: 'numerical', hint: 'max |u_modal − u_RK4| over all floors and times' }),
  );
  return s;
}

/** Draws a shear building with floor displacements u (screen px) at base x0. */
function drawBuilding(ctx: CanvasRenderingContext2D, x0: number, ground: number, width: number, storey: number, offsets: number[], color: string, masses?: number[]) {
  const half = width / 2;
  let prevX = x0;
  let prevY = ground;
  offsets.forEach((dx, i) => {
    const y = ground - (i + 1) * storey;
    const x = x0 + dx;
    ctx.strokeStyle = C.muted;
    ctx.lineWidth = 2;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(prevX + side * half * 0.85, prevY);
      ctx.bezierCurveTo(prevX + side * half * 0.85, prevY - storey / 2, x + side * half * 0.85, y + storey / 2, x + side * half * 0.85, y);
      ctx.stroke();
    }
    ctx.fillStyle = `${color}33`;
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(x - half, y - 7, width, 14, 3);
    ctx.fill();
    ctx.stroke();
    if (masses) text(ctx, `m${i + 1}`, x, y, C.text, 'center', 9.5);
    prevX = x;
    prevY = y;
  });
}

export default function MDOFSim() {
  const ps = useParamState(MDOF_DEFAULTS);
  const p = useDeferredValue(ps.params);
  const reference = useReference<MDOFParams>();
  const res = useMemo(() => simulateMDOF(p), [p]);
  const refRuns = useRefRuns(reference, simulateMDOF);
  const clock = useSimClock(p.duration);
  const [view, setView] = useState<'response' | 'modes'>('response');
  const n = res.n;
  const floorKeys = Array.from({ length: n }, (_, i) => `u${i}`);
  const modalKeys = Array.from({ length: n }, (_, j) => `q${j}`);
  const rows = useMemo(() => toChartRows(res.series, [...floorKeys, ...modalKeys, 'ag'], 700), [res]); // eslint-disable-line react-hooks/exhaustive-deps
  const refRows = useMemo(() => refRuns.map((r) => ({ ...refMeta(r), rows: toChartRows(r.res.series, Array.from({ length: r.res.n }, (_, i) => `u${i}`), 700) })), [refRuns]);
  const uMax = Math.max(...res.peak, 1e-9);

  const draw: DrawFn = (ctx, w, h, t) => {
    const ground = h - 34;
    hatch(ctx, 20, ground, w - 40, 14, 'down');
    if (view === 'modes') {
      const cols = n;
      const colW = (w - 40) / cols;
      const storey = Math.min(64, (ground - 50) / n);
      const bw = Math.min(70, colW * 0.45);
      res.modes.phi.forEach((phi, j) => {
        const peak = Math.max(...phi.map(Math.abs)) || 1;
        // show all modes slowed so that mode 1 cycles at 0.5 Hz; ratios preserved
        const c = Math.cos(2 * Math.PI * 0.5 * t * (res.modes.freq[j] / res.modes.freq[0]));
        const amp = Math.min(colW * 0.3, 46);
        const cx = 20 + colW * (j + 0.5);
        drawBuilding(ctx, cx, ground, bw, storey, phi.map((v) => (v / peak) * amp * c), SERIES[j % SERIES.length]);
        text(ctx, `Mode ${j + 1}`, cx, ground - n * storey - 30, SERIES[j % SERIES.length], 'center', 11);
        text(ctx, `${fmt(res.modes.freq[j], 3)} Hz`, cx, ground - n * storey - 16, C.muted, 'center', 10);
        text(ctx, `Mₑff ${fmt(res.modes.effRatio[j] * 100, 3)} %`, cx, ground + 22, C.dim, 'center', 9.5);
      });
      text(ctx, 'Animated in slow motion: mode 1 at 0.5 Hz, frequency ratios preserved', 14, 16, C.muted, 'left', 10.5);
      return;
    }
    const storey = Math.min(90, (ground - 60) / n);
    const bw = Math.min(170, w * 0.28);
    const cx = w * 0.45;
    const scale = (w * 0.22) / uMax;
    const u = floorKeys.map((k) => sampleAt(res.series, k, t));
    // undeformed reference
    ctx.save();
    ctx.globalAlpha = 0.25;
    drawBuilding(ctx, cx, ground, bw, storey, u.map(() => 0), C.dim);
    ctx.restore();
    drawBuilding(ctx, cx, ground, bw, storey, u.map((v) => v * scale), C.amber, massesOf(p));
    u.forEach((v, i) => text(ctx, `u${i + 1} = ${fmt(v * 1000, 3)} mm`, cx + bw / 2 + uMax * scale + 18, ground - (i + 1) * storey, C.muted, 'left', 10));
    if (p.excitation === 'ground') {
      const ag = sampleAt(res.series, 'ag', t);
      arrow(ctx, cx, ground + 8, cx + (ag / p.groundAcc) * 50, ground + 8, C.rose, 2.4, 8);
      text(ctx, `a_g = ${fmt(ag, 3)} m/s²`, cx + 60, ground + 22, C.rose, 'left', 10);
    }
    text(ctx, `t  ${fmt(t, 3)} s   ·   displacements relative to the ground (exaggerated)`, 14, 16, C.muted, 'left', 10.5);
  };

  const shapes = res.modes.phi.map((phi, j) => {
    const peak = Math.max(...phi.map(Math.abs)) || 1;
    return { id: `m${j}`, label: `mode ${j + 1}`, data: [{ x: 0, y: 0 }, ...phi.map((v, i) => ({ x: v / peak, y: i + 1 }))], color: SERIES[j % SERIES.length], width: 2 };
  });

  const charts: ChartDef[] = [
    {
      id: 'floors',
      title: 'Floor displacements',
      subtitle: 'uᵢ(t) relative to the ground [m]',
      deps: [rows, refRows, clock.t, p.duration],
      render: (big) => (
        <TimeChart rows={rows} refRows={refRows} t={clock.t} duration={p.duration} unit="m" symmetric height={big ? 300 : 190} lines={floorKeys.map((k, i) => ({ key: k, label: `u${i + 1}`, color: SERIES[i % SERIES.length] }))} />
      ),
    },
    {
      id: 'modal',
      title: 'Modal coordinates',
      subtitle: 'qⱼ(t) [√kg·m]',
      deps: [rows, clock.t, p.duration],
      render: (big) => <TimeChart rows={rows} t={clock.t} duration={p.duration} unit="√kg·m" symmetric height={big ? 300 : 180} lines={modalKeys.map((k, j) => ({ key: k, label: `q${j + 1}`, color: SERIES[j % SERIES.length] }))} />,
    },
    {
      id: 'shapes',
      title: 'Mode shapes',
      subtitle: 'normalised φⱼ vs floor level',
      deps: [res],
      render: (big) => <XYChart height={big ? 320 : 220} xLabel="φ" yUnit="floor" xDomain={[-1.1, 1.1]} yDomain={[0, n]} curves={shapes} legend />,
    },
    {
      id: 'freqs',
      title: 'Natural frequencies',
      subtitle: 'fⱼ [Hz] (markers) and effective mass [%] (dashed)',
      deps: [res],
      render: (big) => (
        <XYChart
          height={big ? 280 : 180}
          xLabel="mode"
          xDomain={[0.5, n + 0.5]}
          curves={[
            { id: 'f', label: 'f [Hz]', data: res.modes.freq.map((f, j) => ({ x: j + 1, y: f })), color: C.accent, width: 1.2 },
            { id: 'm', label: 'Mₑff [%]/10', data: res.modes.effRatio.map((r, j) => ({ x: j + 1, y: r * 10 })), color: C.violet, dashed: true },
          ]}
          markers={res.modes.freq.map((f, j) => ({ x: j + 1, y: f, color: SERIES[j % SERIES.length] }))}
          legend
        />
      ),
    },
  ];

  return (
    <SimulationLayout
      simId="mdof-system"
      paramState={ps}
      groups={MDOF_GROUPS}
      clock={clock}
      method="analytical"
      diagnostics={res.diagnostics}
      stats={statsOf(res)}
      refStats={refRuns.map((r) => ({ ...refMeta(r), stats: statsOf(r.res) }))}
      reference={reference}
      charts={charts}
      initialCharts={['floors', 'shapes', 'freqs']}
      edu={MDOF_EDU}
      exportCsv={() => seriesCsv(res.series, [...floorKeys.map((k, i) => ({ key: k, label: `u${i + 1} [m]` })), ...modalKeys.map((k, j) => ({ key: k, label: `q${j + 1} [sqrt(kg)·m]` })), { key: 'ag', label: 'a_g [m/s²]' }])}
      stage={<SimCanvas draw={draw} tRef={clock.tRef} className="h-full w-full" label="Shear building animation" />}
      stageControls={
        <>
          <StageToggle active={view === 'response'} color={C.amber} onClick={() => setView('response')}>Response</StageToggle>
          <StageToggle active={view === 'modes'} color={C.violet} onClick={() => setView('modes')}>Mode shapes</StageToggle>
        </>
      }
      stageLegend={
        view === 'response' ? (
          <>
            <LegendItem color={C.amber}>Deformed</LegendItem>
            <LegendItem color={C.dim}>Undeformed</LegendItem>
            {p.excitation === 'ground' && <LegendItem color={C.rose}>Ground acceleration</LegendItem>}
          </>
        ) : (
          <>
            {res.modes.freq.map((_, j) => (
              <LegendItem key={j} color={SERIES[j % SERIES.length]}>
                Mode {j + 1}
              </LegendItem>
            ))}
          </>
        )
      }
    />
  );
}
