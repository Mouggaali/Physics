import { useDeferredValue, useMemo, useState } from 'react';
import { TimeChart, type ChartDef } from '@/components/sim/Charts';
import { arrow, drawGrid, fitView, hatch, text } from '@/components/sim/drawing';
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
import { toChartRows } from '@/physics/core/series';
import { COLLISION_DEFAULTS, simulateCollisions, stateAtTime, type BodyState, type CollisionParams, type CollisionResult } from '@/physics/collisions';
import { C, SERIES } from '@/theme';
import { COLLISION_EDU, COLLISION_GROUPS } from './content';

const BODY = [C.amber, C.accent, C.violet, C.rose];

function statsOf(r: CollisionResult, p: CollisionParams): Stat[] {
  // round-off below 1e-12 of the initial energy is reported as exactly zero
  const lost = Math.abs(r.ke0 - r.keEnd) < 1e-12 * Math.max(r.ke0, 1e-30) ? 0 : r.ke0 - r.keEnd;
  const s: Stat[] = [
    stat('Momentum before', r.momentum0[0], 4, { symbol: 'p_x', unit: 'kg·m/s', method: 'analytical', emphasis: true }),
    stat('Momentum after', r.momentumEnd[0], 4, { symbol: "p_x'", unit: 'kg·m/s', method: 'analytical', emphasis: true }),
    stat('Kinetic energy before', r.ke0, 4, { symbol: 'E_k', unit: 'J', method: 'analytical' }),
    stat('Kinetic energy after', r.keEnd, 4, { symbol: "E_k'", unit: 'J', method: 'analytical' }),
    stat('Energy lost', r.ke0 > 0 ? (lost / r.ke0) * 100 : 0, 3, { symbol: '\\Delta E_k/E_k', unit: '%', method: 'analytical', emphasis: true }),
    stat('Number of impacts', r.impacts.length, 3, { method: 'analytical' }),
    stat('Centre-of-mass velocity', Math.hypot(...r.vcm), 4, { symbol: 'v_{cm}', unit: 'm/s', method: 'analytical' }),
  ];
  if (p.mode === '2d') {
    s.splice(2, 0, stat('y-momentum before', r.momentum0[1], 4, { symbol: 'p_y', unit: 'kg·m/s', method: 'analytical' }), stat('y-momentum after', r.momentumEnd[1], 4, { symbol: "p_y'", unit: 'kg·m/s', method: 'analytical' }));
    const last = r.events[r.events.length - 1].s;
    if (r.impacts.length) {
      const a1 = Math.atan2(last.vy[0], last.vx[0]);
      const a2 = Math.atan2(last.vy[1], last.vx[1]);
      let d = Math.abs(((a2 - a1) * 180) / Math.PI);
      if (d > 180) d = 360 - d;
      if (Math.hypot(last.vx[0], last.vy[0]) > 1e-9) s.push(stat('Separation angle', d, 4, { unit: '°', method: 'analytical' }));
    }
  }
  const final = r.events[r.events.length - 1].s;
  final.vx.forEach((v, i) => s.push(stat(`Final velocity ${i + 1}`, p.mode === '1d' ? v : Math.hypot(v, final.vy[i]), 4, { symbol: `v_${i + 1}`, unit: 'm/s', method: 'analytical' })));
  return s;
}

function BeforeAfter({ r }: { r: CollisionResult }) {
  const first = r.events[0].s;
  const last = r.events[r.events.length - 1].s;
  const items = r.masses.map((m, i) => ({
    i,
    pb: m * first.vx[i],
    pa: m * last.vx[i],
    eb: 0.5 * m * (first.vx[i] ** 2 + first.vy[i] ** 2),
    ea: 0.5 * m * (last.vx[i] ** 2 + last.vy[i] ** 2),
  }));
  const pMax = Math.max(...items.flatMap((x) => [Math.abs(x.pb), Math.abs(x.pa)]), Math.abs(r.momentum0[0]), 1e-9);
  const eMax = Math.max(r.ke0, 1e-9);
  const Bar = ({ v, max, color, signed }: { v: number; max: number; color: string; signed?: boolean }) => (
    <div className="relative h-2.5 flex-1 rounded-sm bg-lab-raised">
      {signed && <div className="absolute left-1/2 top-0 h-full w-px bg-lab-line" />}
      <div
        className="absolute top-0 h-full rounded-sm"
        style={
          signed
            ? { backgroundColor: color, left: v >= 0 ? '50%' : `${50 - (Math.abs(v) / max) * 50}%`, width: `${(Math.abs(v) / max) * 50}%` }
            : { backgroundColor: color, left: 0, width: `${(v / max) * 100}%` }
        }
      />
    </div>
  );
  const Row = ({ label, b, a, max, color, signed }: { label: string; b: number; a: number; max: number; color: string; signed?: boolean }) => (
    <div className="grid grid-cols-[64px_1fr_1fr] items-center gap-2 text-[10.5px]">
      <span className="text-lab-muted">{label}</span>
      <div className="flex items-center gap-1.5">
        <Bar v={b} max={max} color={`${color}99`} signed={signed} />
        <span className="num w-12 text-right text-lab-dim">{fmt(b, 3)}</span>
      </div>
      <div className="flex items-center gap-1.5">
        <Bar v={a} max={max} color={color} signed={signed} />
        <span className="num w-12 text-right text-lab-text">{fmt(a, 3)}</span>
      </div>
    </div>
  );
  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-[64px_1fr_1fr] gap-2 text-[10px] uppercase tracking-wider text-lab-dim">
        <span />
        <span>before</span>
        <span>after</span>
      </div>
      <div className="flex flex-col gap-1.5">
        <div className="text-[11px] text-lab-text">Momentum pₓ [kg·m/s]</div>
        {items.map((x) => (
          <Row key={x.i} label={`body ${x.i + 1}`} b={x.pb} a={x.pa} max={pMax} color={BODY[x.i]} signed />
        ))}
        <Row label="total" b={r.momentum0[0]} a={r.momentumEnd[0]} max={pMax} color={C.text} signed />
      </div>
      <div className="flex flex-col gap-1.5">
        <div className="text-[11px] text-lab-text">Kinetic energy [J]</div>
        {items.map((x) => (
          <Row key={x.i} label={`body ${x.i + 1}`} b={x.eb} a={x.ea} max={eMax} color={BODY[x.i]} />
        ))}
        <Row label="total" b={r.ke0} a={r.keEnd} max={eMax} color={C.text} />
      </div>
    </div>
  );
}

export default function CollisionSim() {
  const ps = useParamState(COLLISION_DEFAULTS);
  const p = useDeferredValue(ps.params);
  const reference = useReference<CollisionParams>();
  const res = useMemo(() => simulateCollisions(p), [p]);
  const refRuns = useRefRuns(reference, simulateCollisions);
  const clock = useSimClock(p.duration);
  const [show, setShow] = useState({ vectors: true, trails: true, cm: true });
  const n = res.n;
  const vKeys = Array.from({ length: n }, (_, i) => (p.mode === '1d' ? `vx${i}` : `v${i}`));
  const keKeys = Array.from({ length: n }, (_, i) => `ke${i}`);
  const rows = useMemo(() => toChartRows(res.series, [...vKeys, ...keKeys, 'px', 'py', 'ke'], 801), [res]); // eslint-disable-line react-hooks/exhaustive-deps
  const refRows = useMemo(() => refRuns.map((r) => ({ ...refMeta(r), rows: toChartRows(r.res.series, ['px', 'py', 'ke'], 801) })), [refRuns]);
  const vMax = useMemo(() => Math.max(...res.series.ch[vKeys[0]].map(Math.abs), ...vKeys.slice(1).flatMap((k) => Array.from(res.series.ch[k], Math.abs)), 0.1), [res]); // eslint-disable-line react-hooks/exhaustive-deps

  const draw: DrawFn = (ctx, w, h, t) => {
    const b = res.bounds;
    const s: BodyState = stateAtTime(res, t);
    const M = res.masses.reduce((a, c) => a + c, 0);
    const cmx = s.x.reduce((a, x, i) => a + res.masses[i] * x, 0) / M;
    const cmy = s.y.reduce((a, y, i) => a + res.masses[i] * y, 0) / M;
    const flash = res.impacts.find((im) => Math.abs(im.t - t) < 0.06);

    if (p.mode === '1d') {
      const pad = 0.6;
      const v = fitView(w, h, { x0: b.x0 - pad, x1: b.x1 + pad, y0: -1.4, y1: 1.4 }, { l: 24, r: 24, t: 30, b: 40 });
      drawGrid(ctx, v, w, h, 'm', 10);
      const track = v.sy(0) + 0;
      hatch(ctx, 0, track + 14, w, 10, 'down');
      res.radii.forEach((r, i) => {
        const x = v.sx(s.x[i]);
        const half = r * v.scale;
        const hh = Math.max(16, half * 0.9);
        ctx.fillStyle = `${BODY[i]}33`;
        ctx.strokeStyle = BODY[i];
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(x - half, track + 10 - hh * 1.4, 2 * half, hh * 1.4, 6);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = C.muted;
        for (const dx of [-half * 0.55, half * 0.55]) {
          ctx.beginPath();
          ctx.arc(x + dx, track + 11, 3.5, 0, Math.PI * 2);
          ctx.fill();
        }
        text(ctx, `${fmt(res.masses[i], 2)} kg`, x, track + 10 - hh * 0.7, C.text, 'center', 10);
        if (show.vectors && Math.abs(s.vx[i]) > 1e-9) {
          const len = (s.vx[i] / vMax) * 70;
          arrow(ctx, x, track - hh * 1.4 - 8, x + len, track - hh * 1.4 - 8, BODY[i], 2.2, 8);
          text(ctx, `${fmt(s.vx[i], 3)} m/s`, x, track - hh * 1.4 - 22, BODY[i], 'center', 10);
        }
      });
      if (show.cm) {
        const x = v.sx(cmx);
        ctx.fillStyle = C.text;
        ctx.beginPath();
        ctx.moveTo(x, track + 26);
        ctx.lineTo(x - 6, track + 36);
        ctx.lineTo(x + 6, track + 36);
        ctx.closePath();
        ctx.fill();
        text(ctx, 'cm', x + 10, track + 32, C.muted, 'left', 9.5);
      }
      if (flash) {
        const im = flash;
        const xc = v.sx((s.x[im.i] + s.x[im.j]) / 2);
        ctx.strokeStyle = `rgba(255,255,255,${0.7 * (1 - Math.abs(im.t - t) / 0.06)})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(xc, track - 10, 18, 0, Math.PI * 2);
        ctx.stroke();
      }
    } else {
      const pad = 0.8;
      const v = fitView(w, h, { x0: b.x0 - pad, x1: b.x1 + pad, y0: b.y0 - pad, y1: b.y1 + pad }, { l: 24, r: 24, t: 30, b: 24 });
      drawGrid(ctx, v, w, h, 'm', 10);
      // trails
      if (show.trails) {
        for (let i = 0; i < n; i++) {
          ctx.strokeStyle = `${BODY[i]}66`;
          ctx.lineWidth = 1.5;
          ctx.setLineDash([3, 4]);
          ctx.beginPath();
          const steps = 120;
          for (let k = 0; k <= steps; k++) {
            const st = stateAtTime(res, (t * k) / steps);
            if (k === 0) ctx.moveTo(v.sx(st.x[i]), v.sy(st.y[i]));
            else ctx.lineTo(v.sx(st.x[i]), v.sy(st.y[i]));
          }
          ctx.stroke();
          ctx.setLineDash([]);
        }
      }
      if (flash) {
        const im = flash;
        ctx.strokeStyle = `${C.text}aa`;
        ctx.setLineDash([2, 3]);
        ctx.beginPath();
        ctx.moveTo(v.sx(s.x[im.i]), v.sy(s.y[im.i]));
        ctx.lineTo(v.sx(s.x[im.j]), v.sy(s.y[im.j]));
        ctx.stroke();
        ctx.setLineDash([]);
        text(ctx, 'line of impact', v.sx((s.x[im.i] + s.x[im.j]) / 2), v.sy((s.y[im.i] + s.y[im.j]) / 2) - 14, C.text, 'center', 10);
      }
      res.radii.forEach((r, i) => {
        const x = v.sx(s.x[i]);
        const y = v.sy(s.y[i]);
        ctx.fillStyle = `${BODY[i]}33`;
        ctx.strokeStyle = BODY[i];
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(x, y, r * v.scale, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        text(ctx, `${fmt(res.masses[i], 2)} kg`, x, y, C.text, 'center', 10);
        if (show.vectors) {
          const k = 60 / vMax;
          arrow(ctx, x, y, x + s.vx[i] * k, y - s.vy[i] * k, BODY[i], 2.2, 8);
        }
      });
      if (show.cm) {
        const x = v.sx(cmx);
        const y = v.sy(cmy);
        ctx.strokeStyle = C.text;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(x - 6, y);
        ctx.lineTo(x + 6, y);
        ctx.moveTo(x, y - 6);
        ctx.lineTo(x, y + 6);
        ctx.stroke();
      }
    }
    text(ctx, `t  ${fmt(t, 3)} s   ·   impacts so far: ${res.impacts.filter((im) => im.t <= t).length}`, 12, 14, C.muted, 'left', 10.5);
  };

  const charts: ChartDef[] = [
    {
      id: 'balance',
      title: 'Before and after',
      subtitle: 'momentum and kinetic energy per body',
      deps: [res],
      render: () => <BeforeAfter r={res} />,
    },
    {
      id: 'velocity',
      title: p.mode === '1d' ? 'Velocities' : 'Speeds',
      subtitle: p.mode === '1d' ? 'vᵢ(t) [m/s]' : '|vᵢ|(t) [m/s]',
      deps: [rows, clock.t, p.duration, p.mode],
      render: (big) => <TimeChart rows={rows} t={clock.t} duration={p.duration} unit="m/s" height={big ? 280 : 170} lines={vKeys.map((k, i) => ({ key: k, label: `body ${i + 1}`, color: BODY[i] }))} />,
    },
    {
      id: 'momentum',
      title: 'Total momentum',
      subtitle: 'pₓ, p_y [kg·m/s] — constant in time',
      deps: [rows, refRows, clock.t, p.duration, p.mode],
      render: (big) => (
        <TimeChart
          rows={rows}
          refRows={refRows}
          t={clock.t}
          duration={p.duration}
          unit="kg·m/s"
          height={big ? 260 : 150}
          lines={[{ key: 'px', label: 'pₓ', color: C.lime }, ...(p.mode === '2d' ? [{ key: 'py', label: 'p_y', color: C.blue }] : [])]}
        />
      ),
    },
    {
      id: 'energy',
      title: 'Kinetic energy',
      subtitle: 'per body and total [J]',
      deps: [rows, refRows, clock.t, p.duration],
      render: (big) => (
        <TimeChart
          rows={rows}
          refRows={refRows}
          t={clock.t}
          duration={p.duration}
          unit="J"
          height={big ? 280 : 170}
          lines={[...keKeys.map((k, i) => ({ key: k, label: `body ${i + 1}`, color: BODY[i], width: 1.2 })), { key: 'ke', label: 'total', color: C.text, width: 2 }]}
        />
      ),
    },
  ];

  return (
    <SimulationLayout
      simId="collisions"
      paramState={ps}
      groups={COLLISION_GROUPS}
      clock={clock}
      method="analytical"
      diagnostics={res.diagnostics}
      stats={statsOf(res, p)}
      refStats={refRuns.map((r) => ({ ...refMeta(r), stats: statsOf(r.res, r.params) }))}
      reference={reference}
      charts={charts}
      initialCharts={['balance', 'velocity', 'energy']}
      edu={COLLISION_EDU}
      exportCsv={() => seriesCsv(res.series, [...Array.from({ length: n }, (_, i) => [{ key: `vx${i}`, label: `vx${i + 1} [m/s]` }, { key: `vy${i}`, label: `vy${i + 1} [m/s]` }, { key: `ke${i}`, label: `Ek${i + 1} [J]` }]).flat(), { key: 'px', label: 'px [kg·m/s]' }, { key: 'py', label: 'py [kg·m/s]' }, { key: 'ke', label: 'Ek total [J]' }])}
      stage={<SimCanvas draw={draw} tRef={clock.tRef} className="h-full w-full" label="Collision animation" />}
      stageControls={
        <>
          <StageToggle active={show.vectors} color={C.amber} onClick={() => setShow((s) => ({ ...s, vectors: !s.vectors }))}>Velocity</StageToggle>
          {p.mode === '2d' && <StageToggle active={show.trails} onClick={() => setShow((s) => ({ ...s, trails: !s.trails }))}>Trails</StageToggle>}
          <StageToggle active={show.cm} color={C.text} onClick={() => setShow((s) => ({ ...s, cm: !s.cm }))}>Centre of mass</StageToggle>
        </>
      }
      stageLegend={
        <>
          {res.masses.map((_, i) => (
            <LegendItem key={i} color={BODY[i] ?? SERIES[i]}>
              Body {i + 1}
            </LegendItem>
          ))}
          <LegendItem color={C.text}>Centre of mass</LegendItem>
        </>
      }
    />
  );
}
