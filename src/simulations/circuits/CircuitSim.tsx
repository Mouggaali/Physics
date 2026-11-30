import { useDeferredValue, useMemo, useState } from 'react';
import { TimeChart, XYChart, type ChartDef, type LineSpec } from '@/components/sim/Charts';
import { PhasorDiagram } from '@/components/sim/Heatmap';
import { arrow, spring, text } from '@/components/sim/drawing';
import { SimCanvas, type DrawFn } from '@/components/sim/SimCanvas';
import { LegendItem, SimulationLayout, StageToggle } from '@/components/sim/SimulationLayout';
import { stat } from '@/components/sim/stat';
import { refMeta, type Stat } from '@/components/sim/types';
import { useParamState } from '@/hooks/useParams';
import { useReference, useRefRuns } from '@/hooks/useReference';
import { useSimClock } from '@/hooks/useSimClock';
import { seriesCsv } from '@/lib/export';
import { fmt } from '@/lib/format';
import { TWO_PI } from '@/physics/core/math';
import { sampleAt, toChartRows, type ChartRow } from '@/physics/core/series';
import { CIRCUIT_DEFAULTS, acSteadyState, simulateCircuit, type CircuitParams, type CircuitResult } from '@/physics/circuits';
import { C } from '@/theme';
import { CIRCUIT_EDU, CIRCUIT_GROUPS } from './content';

const REGIME = { undamped: 'undamped', underdamped: 'underdamped', critical: 'critical', overdamped: 'overdamped', 'first-order': 'first-order' } as const;

function statsOf(r: CircuitResult, p: CircuitParams): Stat[] {
  const s: Stat[] = [];
  const last = r.series.length - 1;
  if (p.circuit === 'RLC') {
    s.push(
      stat('Resonance frequency', r.f0, 4, { symbol: 'f_0', unit: 'Hz', method: 'analytical', emphasis: true }),
      stat('Damping ratio', r.zeta, 4, { symbol: '\\zeta', unit: REGIME[r.regime], method: 'analytical', emphasis: true }),
      stat('Quality factor', r.Q, 4, { symbol: 'Q', method: 'analytical' }),
      stat('Characteristic impedance', Math.sqrt((p.L * 1e-3) / (p.C * 1e-6)), 4, { symbol: '\\sqrt{L/C}', unit: 'Ω', method: 'analytical' }),
    );
  } else {
    s.push(stat('Time constant', r.tau * 1e3, 4, { symbol: '\\tau', unit: 'ms', method: 'analytical', emphasis: true }));
    s.push(stat('Cut-off frequency', 1 / (TWO_PI * r.tau), 4, { symbol: 'f_c', unit: 'Hz', method: 'analytical' }));
  }
  if (r.ac) {
    s.push(
      stat('Impedance', r.ac.Z, 4, { symbol: '|Z|', unit: 'Ω', method: 'analytical', emphasis: true }),
      stat('Current amplitude', r.ac.I * 1e3, 4, { symbol: '\\hat I', unit: 'mA', method: 'analytical', emphasis: true }),
      stat('Phase (current vs source)', (r.ac.phase * 180) / Math.PI, 4, { symbol: '\\varphi', unit: '°', method: 'analytical' }),
      stat('Average power', r.ac.power * 1e3, 4, { symbol: '\\bar P', unit: 'mW', method: 'analytical' }),
      stat('Power factor', r.ac.powerFactor, 4, { symbol: '\\cos\\varphi', method: 'analytical' }),
    );
    if (p.circuit !== 'RL') s.push(stat('Capacitor voltage', r.ac.VC, 4, { symbol: '\\hat V_C', unit: 'V', method: 'analytical' }));
    if (p.circuit !== 'RC') s.push(stat('Inductor voltage', r.ac.VL, 4, { symbol: '\\hat V_L', unit: 'V', method: 'analytical' }));
  } else {
    let iPeak = 0;
    for (let k = 0; k < r.series.length; k++) iPeak = Math.max(iPeak, Math.abs(r.series.ch.i[k]));
    s.push(stat('Peak current', iPeak * 1e3, 4, { symbol: '|i|_{max}', unit: 'mA', method: r.regime === 'first-order' ? 'analytical' : 'numerical' }));
    if (p.circuit !== 'RL') {
      let vMax = 0;
      for (let k = 0; k < r.series.length; k++) vMax = Math.max(vMax, Math.abs(r.series.ch.vC[k]));
      s.push(stat('Peak capacitor voltage', vMax, 4, { symbol: '|v_C|_{max}', unit: 'V', method: r.regime === 'first-order' ? 'analytical' : 'numerical' }));
    }
    s.push(stat('Energy dissipated', r.series.ch.eR[last] * 1e3, 4, { symbol: 'E_R', unit: 'mJ', method: r.regime === 'first-order' ? 'analytical' : 'numerical' }));
  }
  if (p.circuit === 'RLC') s.push(stat('RK4 vs exact', r.maxError, 2, { symbol: '\\varepsilon', method: 'numerical' }));
  s.push(stat('Energy balance error', r.energyError * 100, 2, { unit: '%', method: 'numerical' }));
  return s;
}

function rowsOf(r: CircuitResult): ChartRow[] {
  return toChartRows(r.series, ['i', 'vS', 'vR', 'vL', 'vC', 'eC', 'eL', 'eR', 'wS'], 1200).map(
    (row): ChartRow => ({ t: row.t * 1e3, i: row.i * 1e3, vS: row.vS, vR: row.vR, vL: row.vL, vC: row.vC, eC: row.eC * 1e3, eL: row.eL * 1e3, eR: row.eR * 1e3, wS: row.wS * 1e3 }),
  );
}

export default function CircuitSim() {
  const ps = useParamState(CIRCUIT_DEFAULTS);
  const p = useDeferredValue(ps.params);
  const reference = useReference<CircuitParams>();
  const res = useMemo(() => simulateCircuit(p), [p]);
  const refRuns = useRefRuns(reference, simulateCircuit);
  const clock = useSimClock(p.duration, true, 10);
  const [show, setShow] = useState({ flow: true, meters: true });
  const rows = useMemo(() => rowsOf(res), [res]);
  const refRows = useMemo(() => refRuns.map((r) => ({ ...refMeta(r), rows: rowsOf(r.res) })), [refRuns]);
  const hasC = p.circuit !== 'RL';
  const hasL = p.circuit !== 'RC';

  // cumulative charge that has flowed (drives the moving dots)
  const flow = useMemo(() => {
    const s = res.series;
    const out = new Float64Array(s.length);
    for (let k = 1; k < s.length; k++) out[k] = out[k - 1] + 0.5 * s.dt * (s.ch.i[k] + s.ch.i[k - 1]);
    let span = 0;
    for (let k = 0; k < s.length; k++) span = Math.max(span, Math.abs(out[k]));
    let iMax = 0;
    for (let k = 0; k < s.length; k++) iMax = Math.max(iMax, Math.abs(s.ch.i[k]));
    let vMax = p.V0;
    for (const key of ['vR', 'vL', 'vC'] as const) for (let k = 0; k < s.length; k++) vMax = Math.max(vMax, Math.abs(s.ch[key][k]));
    let qMax = 0;
    if (hasC) for (let k = 0; k < s.length; k++) qMax = Math.max(qMax, Math.abs(s.ch.q[k]));
    return { out, span: span || 1e-12, iMax: iMax || 1e-12, vMax, qMax: qMax || 1e-12 };
  }, [res, p.V0, hasC]);

  const draw: DrawFn = (ctx, w, h, tMs) => {
    const t = tMs * 1e-3;
    const s = res.series;
    const x0 = w * 0.16;
    const x1 = w * 0.84;
    const y0 = h * 0.24;
    const y1 = h * 0.8;
    const per = 2 * (x1 - x0 + y1 - y0);
    const i = sampleAt(s, 'i', t);
    const vS = sampleAt(s, 'vS', t);

    // wires
    ctx.strokeStyle = C.muted;
    ctx.lineWidth = 2;
    ctx.strokeRect(x0, y0, x1 - x0, y1 - y0);

    // component backgrounds to "cut" the wire
    const cut = (x: number, y: number, ww: number, hh: number) => {
      ctx.fillStyle = C.panel;
      ctx.fillRect(x - ww / 2, y - hh / 2, ww, hh);
    };
    // source (left edge)
    const sx = x0;
    const sy = (y0 + y1) / 2;
    cut(sx, sy, 40, 56);
    if (p.source === 'ac') {
      ctx.strokeStyle = C.amber;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(sx, sy, 20, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      for (let k = 0; k <= 20; k++) {
        const u = k / 20;
        const xx = sx - 12 + 24 * u;
        const yy = sy - 7 * Math.sin(u * TWO_PI);
        if (k === 0) ctx.moveTo(xx, yy);
        else ctx.lineTo(xx, yy);
      }
      ctx.stroke();
    } else if (p.source === 'step') {
      ctx.strokeStyle = C.amber;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(sx - 16, sy - 6);
      ctx.lineTo(sx + 16, sy - 6);
      ctx.stroke();
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(sx - 8, sy + 6);
      ctx.lineTo(sx + 8, sy + 6);
      ctx.stroke();
      text(ctx, '+', sx + 22, sy - 8, C.amber, 'left', 12);
    } else {
      ctx.strokeStyle = C.muted;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(sx, sy - 28);
      ctx.lineTo(sx, sy + 28);
      ctx.stroke();
      text(ctx, 'short', sx - 8, sy, C.dim, 'right', 10);
    }
    // source wire continuation
    ctx.strokeStyle = C.muted;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(sx, y0);
    ctx.lineTo(sx, sy - (p.source === 'ac' ? 20 : 6));
    ctx.moveTo(sx, sy + (p.source === 'ac' ? 20 : 6));
    ctx.lineTo(sx, y1);
    ctx.stroke();

    // resistor (top edge, left half)
    const rx = x0 + (x1 - x0) * (hasL && hasC ? 0.3 : 0.45);
    cut(rx, y0, 80, 24);
    spring(ctx, rx - 40, rx + 40, y0, 4, 8, C.rose);
    // inductor (top edge, right part)
    if (hasL) {
      const lx = x0 + (x1 - x0) * (hasC ? 0.68 : 0.75);
      cut(lx, y0, 90, 26);
      ctx.strokeStyle = C.violet;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(lx - 45, y0);
      for (let k = 0; k < 5; k++) ctx.arc(lx - 36 + k * 18, y0, 9, Math.PI, 0, false);
      ctx.lineTo(lx + 45, y0);
      ctx.stroke();
    }
    // capacitor (right edge)
    if (hasC) {
      const cy = (y0 + y1) / 2;
      cut(x1, cy, 60, 30);
      const q = sampleAt(s, 'q', t);
      const frac = Math.min(1, Math.abs(q) / flow.qMax);
      ctx.strokeStyle = C.accent;
      ctx.lineWidth = 3;
      for (const dy of [-7, 7]) {
        ctx.beginPath();
        ctx.moveTo(x1 - 22, cy + dy);
        ctx.lineTo(x1 + 22, cy + dy);
        ctx.stroke();
      }
      ctx.strokeStyle = C.muted;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x1, y0);
      ctx.lineTo(x1, cy - 7);
      ctx.moveTo(x1, cy + 7);
      ctx.lineTo(x1, y1);
      ctx.stroke();
      const nSigns = Math.round(frac * 5);
      for (let k = 0; k < nSigns; k++) {
        const xx = x1 - 16 + k * 8;
        text(ctx, q >= 0 ? '+' : '−', xx, cy - 15, C.amber, 'center', 11);
        text(ctx, q >= 0 ? '−' : '+', xx, cy + 15, C.blue, 'center', 11);
      }
    }

    // moving charge carriers along the loop (conventional current, clockwise for i > 0)
    if (show.flow) {
      // linear interpolation of the cumulative charge at time t
      const fi = Math.min(s.length - 1, Math.max(0, t / s.dt));
      const k0 = Math.floor(fi);
      const k1 = Math.min(s.length - 1, k0 + 1);
      const moved = flow.out[k0] + (fi - k0) * (flow.out[k1] - flow.out[k0]);
      const offset = (moved / flow.span) * per * 0.6;
      const n = 26;
      const pointAt = (d: number): [number, number] => {
        let u = ((d % per) + per) % per;
        const W = x1 - x0;
        const H = y1 - y0;
        if (u < W) return [x0 + u, y0];
        u -= W;
        if (u < H) return [x1, y0 + u];
        u -= H;
        if (u < W) return [x1 - u, y1];
        u -= W;
        return [x0, y1 - u];
      };
      const a = Math.min(1, 0.25 + Math.abs(i) / flow.iMax);
      ctx.fillStyle = `rgba(245,184,75,${a})`;
      for (let m = 0; m < n; m++) {
        const [px, py] = pointAt((m / n) * per + offset);
        ctx.beginPath();
        ctx.arc(px, py, 2.6, 0, Math.PI * 2);
        ctx.fill();
      }
      if (Math.abs(i) > 1e-6 * flow.iMax) {
        const dir = i > 0 ? 1 : -1;
        arrow(ctx, (x0 + x1) / 2 - dir * 24, y1 + 20, (x0 + x1) / 2 + dir * 24, y1 + 20, C.amber, 2, 7);
      }
      text(ctx, `i = ${fmt(i * 1e3, 4)} mA`, (x0 + x1) / 2, y1 + 36, C.amber, 'center', 11);
    }

    // voltage meters
    if (show.meters) {
      const meter = (label: string, v: number, color: string, x: number, y: number) => {
        const bw = 70;
        const frac = Math.max(-1, Math.min(1, v / flow.vMax));
        ctx.fillStyle = C.raised;
        ctx.fillRect(x - bw / 2, y, bw, 6);
        ctx.fillStyle = color;
        if (frac >= 0) ctx.fillRect(x, y, (frac * bw) / 2, 6);
        else ctx.fillRect(x + (frac * bw) / 2, y, (-frac * bw) / 2, 6);
        ctx.fillStyle = C.line;
        ctx.fillRect(x - 0.5, y - 2, 1, 10);
        text(ctx, `${label} ${fmt(v, 3)} V`, x, y - 9, color, 'center', 10);
      };
      meter('v_S', vS, C.amber, x0, (y0 + y1) / 2 + 40);
      meter('v_R', sampleAt(s, 'vR', t), C.rose, x0 + (x1 - x0) * (hasL && hasC ? 0.3 : 0.45), y0 - 34);
      if (hasL) meter('v_L', sampleAt(s, 'vL', t), C.violet, x0 + (x1 - x0) * (hasC ? 0.68 : 0.75), y0 - 34);
      if (hasC) meter('v_C', sampleAt(s, 'vC', t), C.accent, x1, (y0 + y1) / 2 + 40);
    }
    text(ctx, `t  ${fmt(tMs, 4)} ms   ·   ${p.circuit} circuit`, 12, 14, C.muted, 'left', 10.5);
  };

  const vLines: LineSpec[] = [
    { key: 'vS', label: 'v_S', color: C.amber },
    { key: 'vR', label: 'v_R', color: C.rose, width: 1.2 },
    ...(hasL ? [{ key: 'vL', label: 'v_L', color: C.violet, width: 1.2 }] : []),
    ...(hasC ? [{ key: 'vC', label: 'v_C', color: C.accent }] : []),
  ];
  const eLines: LineSpec[] = [
    ...(hasC ? [{ key: 'eC', label: 'E_C', color: C.accent }] : []),
    ...(hasL ? [{ key: 'eL', label: 'E_L', color: C.violet }] : []),
    { key: 'eR', label: 'E_R (heat)', color: C.rose, dashed: true },
    { key: 'wS', label: 'W_source', color: C.amber, dashed: true },
  ];

  // frequency response |I|(f) for the AC case
  const fMaxResp = Math.max(3 * (Number.isFinite(res.f0) ? res.f0 : 1 / (TWO_PI * res.tau)), p.freq * 1.3);
  const response = useMemo(
    () => Array.from({ length: 300 }, (_, k) => {
      const f = 0.5 + (k / 299) * fMaxResp;
      return { x: f, y: acSteadyState({ ...p, freq: f }).I * 1e3 };
    }),
    [p, fMaxResp],
  );

  const theta = res.ac ? res.ac.omega * clock.t * 1e-3 + res.ac.phase : 0;
  const charts: ChartDef[] = [
    {
      id: 'voltages',
      title: 'Voltages',
      subtitle: 'v_S = v_R + v_L + v_C [V]',
      deps: [rows, refRows, clock.t, p.duration, p.circuit],
      render: (big) => <TimeChart rows={rows} refRows={refRows} t={clock.t} duration={p.duration} timeUnit="ms" unit="V" height={big ? 300 : 190} lines={vLines} />,
    },
    {
      id: 'current',
      title: 'Current',
      subtitle: 'i(t) [mA]',
      deps: [rows, refRows, clock.t, p.duration],
      render: (big) => <TimeChart rows={rows} refRows={refRows} t={clock.t} duration={p.duration} timeUnit="ms" unit="mA" height={big ? 280 : 160} lines={[{ key: 'i', label: 'i', color: C.amber }]} />,
    },
    {
      id: 'energy',
      title: 'Energy',
      subtitle: 'stored, dissipated and delivered [mJ]',
      deps: [rows, clock.t, p.duration, p.circuit],
      render: (big) => <TimeChart rows={rows} t={clock.t} duration={p.duration} timeUnit="ms" unit="mJ" height={big ? 280 : 180} lines={eLines} />,
    },
    ...(res.ac
      ? [
          {
            id: 'phasor',
            title: 'Phasor diagram',
            subtitle: 'V_R ∥ i, V_L leads by 90°, V_C lags by 90°; their sum is V_S',
            deps: [res, clock.t],
            render: (big: boolean) => (
              <PhasorDiagram
                height={big ? 280 : 200}
                phasors={[
                  { amp: res.ac!.VR, angle: theta, color: C.rose, label: 'V_R' },
                  ...(hasL ? [{ amp: res.ac!.VL, angle: theta + Math.PI / 2, color: C.violet, label: 'V_L' }] : []),
                  ...(hasC ? [{ amp: res.ac!.VC, angle: theta - Math.PI / 2, color: C.accent, label: 'V_C' }] : []),
                ]}
              />
            ),
          } as ChartDef,
          {
            id: 'response',
            title: 'Frequency response',
            subtitle: 'current amplitude Î(f) [mA]',
            deps: [response, p.freq, res],
            render: (big: boolean) => (
              <XYChart
                height={big ? 280 : 180}
                xLabel="f"
                xUnit="Hz"
                yUnit="mA"
                xDomain={[0, fMaxResp]}
                curves={[{ id: 'I', label: 'Î', data: response, color: C.lime, width: 2 }]}
                vlines={Number.isFinite(res.f0) ? [{ x: res.f0, color: C.dim, label: 'f₀' }] : []}
                markers={[{ x: p.freq, y: res.ac!.I * 1e3, color: C.amber }]}
              />
            ),
          } as ChartDef,
        ]
      : []),
  ];

  return (
    <SimulationLayout
      simId="rlc-circuit"
      paramState={ps}
      groups={CIRCUIT_GROUPS}
      clock={clock}
      timeUnit="ms"
      method={p.circuit === 'RLC' ? 'numerical' : 'analytical'}
      diagnostics={res.diagnostics}
      stats={statsOf(res, p)}
      refStats={refRuns.map((r) => ({ ...refMeta(r), stats: statsOf(r.res, r.params) }))}
      reference={reference}
      charts={charts}
      initialCharts={res.ac ? ['voltages', 'phasor', 'response'] : ['voltages', 'current', 'energy']}
      edu={CIRCUIT_EDU}
      exportCsv={() => seriesCsv(res.series, [{ key: 'q', label: 'q [C]' }, { key: 'i', label: 'i [A]' }, { key: 'vS', label: 'v_S [V]' }, { key: 'vR', label: 'v_R [V]' }, { key: 'vL', label: 'v_L [V]' }, { key: 'vC', label: 'v_C [V]' }, { key: 'eC', label: 'E_C [J]' }, { key: 'eL', label: 'E_L [J]' }, { key: 'eR', label: 'E_R [J]' }])}
      stage={<SimCanvas draw={draw} tRef={clock.tRef} className="h-full w-full" label="Circuit animation" />}
      stageControls={
        <>
          <StageToggle active={show.flow} color={C.amber} onClick={() => setShow((s) => ({ ...s, flow: !s.flow }))}>Current flow</StageToggle>
          <StageToggle active={show.meters} color={C.accent} onClick={() => setShow((s) => ({ ...s, meters: !s.meters }))}>Voltmeters</StageToggle>
        </>
      }
      stageLegend={
        <>
          <LegendItem color={C.amber}>Source · charge carriers</LegendItem>
          <LegendItem color={C.rose}>Resistor</LegendItem>
          {hasL && <LegendItem color={C.violet}>Inductor</LegendItem>}
          {hasC && <LegendItem color={C.accent}>Capacitor</LegendItem>}
        </>
      }
    />
  );
}
