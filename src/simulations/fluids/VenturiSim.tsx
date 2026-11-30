import { useDeferredValue, useMemo, useState } from 'react';
import { XYChart, type ChartDef } from '@/components/sim/Charts';
import { divergingRGB } from '@/components/sim/Heatmap';
import { arrow, text } from '@/components/sim/drawing';
import { SimCanvas, type DrawFn } from '@/components/sim/SimCanvas';
import { LegendItem, SimulationLayout, StageToggle } from '@/components/sim/SimulationLayout';
import { stat } from '@/components/sim/stat';
import type { Stat } from '@/components/sim/types';
import { useParamState } from '@/hooks/useParams';
import { useReference } from '@/hooks/useReference';
import { useSimClock } from '@/hooks/useSimClock';
import { fmt } from '@/lib/format';
import { FLUIDS, P_ATM, TUBE_LENGTH, VENTURI_DEFAULTS, simulateVenturi, tracerPosition, venturiFlowRate, type VenturiParams, type VenturiResult } from '@/physics/fluids';
import { C } from '@/theme';
import { VENTURI_EDU, VENTURI_GROUPS } from './content';

function statsOf(r: VenturiResult, p: VenturiParams): Stat[] {
  const f = FLUIDS[p.fluid];
  const s: Stat[] = [
    stat('Flow rate', r.Q * 1000, 4, { symbol: 'Q', unit: 'L/s', method: 'analytical', emphasis: true }),
    stat('Throat velocity', r.v2, 4, { symbol: 'v_2', unit: 'm/s', method: 'analytical', emphasis: true }),
    stat('Pressure drop', r.dp / 1e3, 4, { symbol: '\\Delta p', unit: 'kPa', method: 'analytical', emphasis: true }),
    stat('Throat pressure', r.p2 / 1e3, 4, { symbol: 'p_2', unit: 'kPa', method: 'analytical' }),
    stat('Velocity ratio', r.v2 / p.v1, 4, { symbol: 'v_2/v_1', method: 'analytical' }),
    stat('Reynolds, inlet', r.Re1, 3, { symbol: 'Re_1', method: 'analytical' }),
    stat('Reynolds, throat', r.Re2, 3, { symbol: 'Re_2', method: 'analytical' }),
  ];
  if (p.fluid === 'air') s.push(stat('Mach at throat', r.mach2, 3, { symbol: 'Ma_2', method: 'analytical' }));
  else s.push(stat('Margin to vapour pressure', (r.p2 - f.pVapour) / 1e3, 4, { symbol: 'p_2 - p_v', unit: 'kPa', method: 'analytical' }));
  return s;
}

export default function VenturiSim() {
  const ps = useParamState(VENTURI_DEFAULTS);
  const p = useDeferredValue(ps.params);
  const reference = useReference<VenturiParams>();
  const res = useMemo(() => simulateVenturi(p), [p]);
  const resRef = useMemo(() => (reference.ref ? simulateVenturi(reference.ref.params) : null), [reference.ref]);
  const clock = useSimClock(p.duration, true, 0.25);
  const [show, setShow] = useState({ pressure: true, manometers: true, tracers: true });
  const prof = res.profile;

  const draw: DrawFn = (ctx, w, h, t) => {
    const padX = 40;
    const X = (x: number) => padX + (x / TUBE_LENGTH) * (w - 2 * padX);
    const baseY = h * 0.68;
    const dScale = (h * 0.24) / (p.D1 / 100);
    const zMax = Math.max(Math.abs(p.dz), 1e-9);
    const zScale = p.dz === 0 ? 0 : (h * 0.16) / zMax;
    const cyAt = (i: number) => baseY - prof.z[i] * zScale;
    const pMin = Math.min(...prof.p);
    const pMax = Math.max(...prof.p);
    const N = prof.xs.length;

    // pressure-coloured fluid
    for (let i = 0; i < N - 1; i++) {
      const x0 = X(prof.xs[i]);
      const x1 = X(prof.xs[i + 1]) + 0.6;
      const half = (prof.D[i] / 2) * dScale;
      const cy = cyAt(i);
      if (show.pressure && pMax > pMin) {
        const u = ((prof.p[i] - pMin) / (pMax - pMin)) * 2 - 1;
        const [r, g, b] = divergingRGB(u * 0.85);
        ctx.fillStyle = `rgb(${r},${g},${b})`;
      } else ctx.fillStyle = `${C.blue}33`;
      ctx.fillRect(x0, cy - half, x1 - x0, 2 * half);
    }
    // walls
    ctx.strokeStyle = C.text;
    ctx.lineWidth = 2;
    for (const sgn of [-1, 1]) {
      ctx.beginPath();
      for (let i = 0; i < N; i++) {
        const y = cyAt(i) + sgn * (prof.D[i] / 2) * dScale;
        if (i === 0) ctx.moveTo(X(prof.xs[i]), y);
        else ctx.lineTo(X(prof.xs[i]), y);
      }
      ctx.stroke();
    }

    // tracers (plug flow): lanes across the section, moving with v(x)
    if (show.tracers) {
      const lanes = [-0.7, -0.35, 0, 0.35, 0.7];
      const perLane = 9;
      lanes.forEach((lane, li) => {
        for (let k = 0; k < perLane; k++) {
          const x = tracerPosition(res.transit, t + ((k + li * 0.37) / perLane) * res.transit.total);
          const i = Math.min(N - 1, Math.round((x / TUBE_LENGTH) * (N - 1)));
          const y = cyAt(i) + lane * (prof.D[i] / 2) * dScale;
          ctx.fillStyle = C.text;
          ctx.beginPath();
          ctx.arc(X(x), y, 2.4, 0, Math.PI * 2);
          ctx.fill();
        }
      });
    }

    // manometers at inlet, throat and outlet
    if (show.manometers) {
      const iThroat = prof.D.indexOf(Math.min(...prof.D));
      const taps = [Math.round(N * 0.06), iThroat, Math.round(N * 0.96)];
      const gauges = taps.map((i) => prof.p[i] - P_ATM);
      const gmax = Math.max(...gauges.map(Math.abs), 1);
      const colMax = h * 0.3;
      taps.forEach((i, k) => {
        const x = X(prof.xs[i]);
        const top = cyAt(i) - (prof.D[i] / 2) * dScale;
        const len = Math.max(0, (gauges[k] / gmax) * colMax);
        ctx.strokeStyle = C.muted;
        ctx.lineWidth = 1.2;
        ctx.strokeRect(x - 5, top - colMax - 6, 10, colMax + 6);
        ctx.fillStyle = `${C.accent}aa`;
        ctx.fillRect(x - 4, top - len, 8, len);
        text(ctx, `${fmt(prof.p[i] / 1e3, 4)} kPa`, x, top - colMax - 16, C.text, 'center', 10);
      });
    }

    // velocity labels
    const iThroat = prof.D.indexOf(Math.min(...prof.D));
    const lab = (i: number, label: string) => {
      const x = X(prof.xs[i]);
      const y = cyAt(i) + (prof.D[i] / 2) * dScale + 18;
      arrow(ctx, x - 16, y, x + 16, y, C.amber, 1.6, 6);
      text(ctx, `${label} = ${fmt(prof.v[i], 3)} m/s`, x, y + 14, C.amber, 'center', 10);
    };
    lab(Math.round(N * 0.06), 'v₁');
    lab(iThroat, 'v₂');
    text(ctx, `Q = ${fmt(res.Q * 1000, 4)} L/s   ·   ${FLUIDS[p.fluid].label}`, 14, 16, C.muted, 'left', 10.5);
    if (show.pressure) text(ctx, 'high p', w - 14, 16, C.amber, 'right', 10);
    if (show.pressure) text(ctx, 'low p', w - 60, 16, C.blue, 'right', 10);
  };

  const xy = (ys: number[], k = 1) => prof.xs.map((x, i) => ({ x, y: ys[i] * k }));
  const refXY = (r: VenturiResult | null, key: 'v' | 'p', k = 1) => (r ? r.profile.xs.map((x, i) => ({ x, y: r.profile[key][i] * k })) : null);
  const meter = useMemo(() => Array.from({ length: 120 }, (_, i) => {
    const dp = (i / 119) * Math.max(res.dp * 2, 1);
    return { x: dp / 1e3, y: venturiFlowRate(res.A1, res.A2, dp, res.rho) * 1000 };
  }), [res]);

  const charts: ChartDef[] = [
    {
      id: 'velocity',
      title: 'Velocity along the tube',
      subtitle: 'v(x) [m/s]',
      deps: [res, resRef],
      render: (big) => {
        const r = refXY(resRef, 'v');
        return <XYChart height={big ? 280 : 170} xLabel="x" xUnit="m" yUnit="m/s" curves={[...(r ? [{ id: 'ref', label: 'reference', data: r, color: C.amber, dashed: true, opacity: 0.5, width: 1.2 }] : []), { id: 'v', label: 'v', data: xy(prof.v), color: C.amber, width: 2 }]} />;
      },
    },
    {
      id: 'pressure',
      title: 'Pressure along the tube',
      subtitle: 'p(x) [kPa, absolute]',
      deps: [res, resRef],
      render: (big) => {
        const r = refXY(resRef, 'p', 1e-3);
        return <XYChart height={big ? 280 : 170} xLabel="x" xUnit="m" yUnit="kPa" curves={[...(r ? [{ id: 'ref', label: 'reference', data: r, color: C.blue, dashed: true, opacity: 0.5, width: 1.2 }] : []), { id: 'p', label: 'p', data: xy(prof.p, 1e-3), color: C.blue, width: 2 }]} />;
      },
    },
    {
      id: 'heads',
      title: 'Energy heads',
      subtitle: 'pressure + velocity + elevation = constant [m]',
      deps: [res],
      render: (big) => (
        <XYChart
          height={big ? 300 : 200}
          xLabel="x"
          xUnit="m"
          yUnit="m"
          legend
          curves={[
            { id: 'ph', label: 'p/ρg', data: xy(prof.pressureHead), color: C.blue, width: 1.6 },
            { id: 'vh', label: 'v²/2g', data: xy(prof.velocityHead), color: C.amber, width: 1.6 },
            { id: 'z', label: 'z', data: xy(prof.z), color: C.lime, width: 1.6 },
            { id: 'H', label: 'total', data: xy(prof.totalHead), color: C.text, width: 2.2, dashed: true },
          ]}
        />
      ),
    },
    {
      id: 'meter',
      title: 'Venturi meter',
      subtitle: 'flow rate Q [L/s] vs measured Δp [kPa]',
      deps: [meter, res],
      render: (big) => <XYChart height={big ? 280 : 170} xLabel="Δp" xUnit="kPa" yUnit="L/s" curves={[{ id: 'q', label: 'Q(Δp)', data: meter, color: C.violet, width: 2 }]} markers={[{ x: res.dp / 1e3, y: res.Q * 1000, color: C.amber }]} />,
    },
  ];

  return (
    <SimulationLayout
      simId="bernoulli-flow"
      paramState={ps}
      groups={VENTURI_GROUPS}
      clock={clock}
      method="analytical"
      diagnostics={res.diagnostics}
      stats={statsOf(res, p)}
      refStats={resRef && reference.ref ? statsOf(resRef, reference.ref.params) : null}
      reference={reference}
      charts={charts}
      initialCharts={['velocity', 'pressure', 'heads']}
      edu={VENTURI_EDU}
      exportCsv={() => ({
        columns: [{ key: 'x', label: 'x [m]' }, { key: 'D', label: 'D [m]' }, { key: 'v', label: 'v [m/s]' }, { key: 'p', label: 'p [Pa]' }, { key: 'z', label: 'z [m]' }, { key: 'H', label: 'total head [m]' }],
        rows: prof.xs.map((x, i) => ({ x, D: prof.D[i], v: prof.v[i], p: prof.p[i], z: prof.z[i], H: prof.totalHead[i] })),
      })}
      stage={<SimCanvas draw={draw} tRef={clock.tRef} className="h-full w-full" label="Venturi flow animation" />}
      stageControls={
        <>
          <StageToggle active={show.pressure} color={C.blue} onClick={() => setShow((s) => ({ ...s, pressure: !s.pressure }))}>Pressure colours</StageToggle>
          <StageToggle active={show.manometers} color={C.accent} onClick={() => setShow((s) => ({ ...s, manometers: !s.manometers }))}>Manometers</StageToggle>
          <StageToggle active={show.tracers} onClick={() => setShow((s) => ({ ...s, tracers: !s.tracers }))}>Tracers</StageToggle>
        </>
      }
      stageLegend={
        <>
          <LegendItem color={C.text}>Tracer particles</LegendItem>
          <LegendItem color={C.accent}>Gauge pressure column</LegendItem>
          <LegendItem color={C.amber}>High pressure</LegendItem>
          <LegendItem color={C.blue}>Low pressure</LegendItem>
        </>
      }
    />
  );
}
