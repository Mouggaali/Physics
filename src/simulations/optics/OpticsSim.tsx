import { useDeferredValue, useMemo } from 'react';
import { XYChart, type ChartDef } from '@/components/sim/Charts';
import { arrow, text } from '@/components/sim/drawing';
import { SimCanvas, type DrawFn } from '@/components/sim/SimCanvas';
import { LegendItem, SimulationLayout } from '@/components/sim/SimulationLayout';
import { stat } from '@/components/sim/stat';
import type { Stat } from '@/components/sim/types';
import { refMeta } from '@/components/sim/types';
import { useParamState } from '@/hooks/useParams';
import { useReference } from '@/hooks/useReference';
import { useSimClock } from '@/hooks/useSimClock';
import { fmt } from '@/lib/format';
import { DEG } from '@/physics/core/math';
import { OPTICS_DEFAULTS, analyseInterface, fresnel, snell, thinLens, type OpticsParams } from '@/physics/optics';
import { C } from '@/theme';
import { OPTICS_EDU, OPTICS_GROUPS } from './content';

const clampF = (f: number) => (Math.abs(f) < 1 ? (f < 0 ? -1 : 1) : f);

function statsOf(p: OpticsParams): Stat[] {
  if (p.mode === 'interface') {
    const a = analyseInterface(p);
    return [
      stat('Angle of refraction', a.tir ? NaN : a.theta2 / DEG, 4, { symbol: '\\theta_2', unit: '°', method: 'analytical', emphasis: true }),
      { label: 'Regime', value: a.tir ? 'total internal reflection' : p.n2 > p.n1 ? 'towards normal' : p.n2 < p.n1 ? 'away from normal' : 'no bending', method: 'analytical', emphasis: true },
      stat('Reflectance', a.R * 100, 4, { symbol: 'R', unit: '%', method: 'analytical', emphasis: true }),
      stat('Transmittance', a.T * 100, 4, { symbol: 'T', unit: '%', method: 'analytical' }),
      stat('s-reflectance', a.Rs * 100, 4, { symbol: 'R_s', unit: '%', method: 'analytical' }),
      stat('p-reflectance', a.Rp * 100, 4, { symbol: 'R_p', unit: '%', method: 'analytical' }),
      stat('Critical angle', a.critical / DEG, 4, { symbol: '\\theta_c', unit: '°', method: 'analytical' }),
      stat('Brewster angle', a.brewster / DEG, 4, { symbol: '\\theta_B', unit: '°', method: 'analytical' }),
      stat('Speed in medium 2', a.v2, 4, { symbol: 'v_2/c', method: 'analytical' }),
    ];
  }
  const f = clampF(p.focal);
  const l = thinLens(f, p.objectDist, p.objectHeight);
  return [
    stat('Image distance', l.imageDist, 4, { symbol: 'd_i', unit: 'cm', method: 'analytical', emphasis: true }),
    stat('Magnification', l.magnification, 4, { symbol: 'm', method: 'analytical', emphasis: true }),
    { label: 'Image', value: !Number.isFinite(l.imageDist) ? 'at infinity' : `${l.real ? 'real' : 'virtual'}, ${l.upright ? 'upright' : 'inverted'}`, method: 'analytical', emphasis: true },
    stat('Image height', l.imageHeight, 4, { symbol: 'h_i', unit: 'cm', method: 'analytical' }),
    stat('Optical power', l.power, 4, { symbol: 'P', unit: 'dpt', method: 'analytical' }),
  ];
}

export default function OpticsSim() {
  const ps = useParamState(OPTICS_DEFAULTS);
  const p = useDeferredValue(ps.params);
  const reference = useReference<OpticsParams>();
  const clock = useSimClock(p.duration);
  const iface = useMemo(() => analyseInterface(p), [p]);
  const f = clampF(p.focal);
  const lens = useMemo(() => thinLens(f, p.objectDist, p.objectHeight), [f, p.objectDist, p.objectHeight]);

  const drawInterface = (ctx: CanvasRenderingContext2D, w: number, h: number, t: number) => {
    const ox = w / 2;
    const oy = h / 2;
    const Lr = Math.min(w, h) * 0.45;
    const tint = (n: number) => `rgba(90,169,255,${Math.min(0.35, (n - 1) * 0.22)})`;
    ctx.fillStyle = tint(p.n1);
    ctx.fillRect(0, 0, w, oy);
    ctx.fillStyle = tint(p.n2);
    ctx.fillRect(0, oy, w, h - oy);
    ctx.strokeStyle = C.muted;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, oy);
    ctx.lineTo(w, oy);
    ctx.stroke();
    ctx.strokeStyle = C.gridStrong;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(ox, oy - Lr);
    ctx.lineTo(ox, oy + Lr);
    ctx.stroke();
    ctx.setLineDash([]);
    text(ctx, `n₁ = ${fmt(p.n1, 4)}`, 14, 18, C.text, 'left', 11);
    text(ctx, `n₂ = ${fmt(p.n2, 4)}`, 14, h - 16, C.text, 'left', 11);

    const th1 = iface.theta1;
    const din = [Math.sin(th1), Math.cos(th1)];
    const dre = [Math.sin(th1), -Math.cos(th1)];
    const S = [ox - Lr * din[0], oy - Lr * din[1]];
    const ray = (x0: number, y0: number, dx: number, dy: number, len: number, color: string, width: number, alpha: number) => {
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x0 + dx * len, y0 + dy * len);
      ctx.stroke();
      ctx.restore();
    };
    ray(S[0], S[1], din[0], din[1], Lr, C.amber, 2.6, 1);
    ray(ox, oy, dre[0], dre[1], Lr, C.amber, 2, Math.max(0.15, iface.R));
    const refr: { color: string; th: number; n: number }[] = p.dispersion ? iface.dispersion.filter((d) => !Number.isNaN(d.theta2)).map((d) => ({ color: d.color, th: d.theta2, n: d.n })) : iface.tir ? [] : [{ color: C.amber, th: iface.theta2, n: p.n2 }];
    for (const r of refr) ray(ox, oy, Math.sin(r.th), Math.cos(r.th), Lr, r.color, 2, Math.max(0.2, iface.T));

    // angle arcs
    ctx.strokeStyle = C.violet;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(ox, oy, 40, -Math.PI / 2 - th1, -Math.PI / 2);
    ctx.stroke();
    text(ctx, `θ₁ = ${fmt(p.incidence, 3)}°`, ox - 12, oy - 54, C.violet, 'right', 10.5);
    if (!iface.tir && !p.dispersion) {
      ctx.beginPath();
      ctx.arc(ox, oy, 40, Math.PI / 2 - iface.theta2, Math.PI / 2);
      ctx.stroke();
      text(ctx, `θ₂ = ${fmt(iface.theta2 / DEG, 3)}°`, ox + 12, oy + 56, C.violet, 'left', 10.5);
    }
    if (iface.tir) text(ctx, 'total internal reflection', ox + 14, oy + 22, C.rose, 'left', 11);
    text(ctx, `R = ${fmt(iface.R * 100, 3)} %`, ox + Lr * dre[0] * 0.7 + 8, oy + Lr * dre[1] * 0.7, C.amber, 'left', 10.5);

    // light pulses: speed c/n (slowed down), emitted every 0.4 s
    const v1 = Lr / 2.2;
    const period = 0.4;
    const tIn = Lr / v1;
    for (let k = 0; k < 40; k++) {
      const te = Math.floor(t / period) * period - k * period;
      if (te < 0) break;
      const age = t - te;
      if (age < tIn) {
        const d = age * v1;
        ctx.fillStyle = C.text;
        ctx.beginPath();
        ctx.arc(S[0] + din[0] * d, S[1] + din[1] * d, 2.4, 0, Math.PI * 2);
        ctx.fill();
      } else {
        const a2 = age - tIn;
        const dR = a2 * v1;
        if (dR < Lr) {
          ctx.globalAlpha = Math.max(0.2, iface.R);
          ctx.fillStyle = C.text;
          ctx.beginPath();
          ctx.arc(ox + dre[0] * dR, oy + dre[1] * dR, 2.4, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = 1;
        }
        for (const r of refr) {
          const dT = a2 * v1 * (p.n1 / r.n);
          if (dT < Lr) {
            ctx.fillStyle = r.color === C.amber ? C.text : r.color;
            ctx.beginPath();
            ctx.arc(ox + Math.sin(r.th) * dT, oy + Math.cos(r.th) * dT, 2.4, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
    }
  };

  const drawLens = (ctx: CanvasRenderingContext2D, w: number, h: number, t: number) => {
    const dO = p.objectDist;
    const ho = p.objectHeight;
    const di = lens.imageDist;
    const hi = lens.imageHeight;
    const finite = Number.isFinite(di) && Math.abs(di) < 6 * Math.max(dO, Math.abs(f));
    const xL = -Math.max(dO, Math.abs(f), finite && di < 0 ? -di : 0) * 1.15;
    const xR = Math.max(Math.abs(f) * 1.6, finite && di > 0 ? di * 1.15 : 0, dO * 0.6);
    const yMax = Math.max(ho, finite ? Math.abs(hi) : 0, 2) * 1.35;
    const sc = Math.min((w - 40) / (xR - xL), (h - 40) / (2 * yMax));
    const cx = 20 + (-xL) * sc + ((w - 40) - (xR - xL) * sc) / 2;
    const cy = h / 2;
    const X = (x: number) => cx + x * sc;
    const Y = (y: number) => cy - y * sc;

    ctx.strokeStyle = C.gridStrong;
    ctx.beginPath();
    ctx.moveTo(0, cy);
    ctx.lineTo(w, cy);
    ctx.stroke();
    // lens symbol
    const lh = Math.min(yMax * 0.95 * sc, h / 2 - 16);
    ctx.strokeStyle = C.blue;
    ctx.fillStyle = `${C.blue}22`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    if (f > 0) ctx.ellipse(X(0), cy, 9, lh, 0, 0, Math.PI * 2);
    else {
      ctx.moveTo(X(0) - 10, cy - lh);
      ctx.quadraticCurveTo(X(0) - 2, cy, X(0) - 10, cy + lh);
      ctx.lineTo(X(0) + 10, cy + lh);
      ctx.quadraticCurveTo(X(0) + 2, cy, X(0) + 10, cy - lh);
      ctx.closePath();
    }
    ctx.fill();
    ctx.stroke();
    for (const [xf, lab] of [[f, "F'"], [-f, 'F']] as [number, string][]) {
      ctx.fillStyle = C.blue;
      ctx.beginPath();
      ctx.arc(X(xf), cy, 3.5, 0, Math.PI * 2);
      ctx.fill();
      text(ctx, lab, X(xf), cy + 14, C.blue, 'center', 10.5);
    }
    // object
    arrow(ctx, X(-dO), cy, X(-dO), Y(ho), C.amber, 3, 10);
    text(ctx, 'object', X(-dO), cy + 16, C.amber, 'center', 10);

    const xEnd = xR;
    const yAt = (y0: number, slope: number, x: number) => y0 + slope * x;
    const rays = [
      { pre: [[-dO, ho], [0, ho]], y0: ho, slope: -ho / f, color: C.accent },
      { pre: [[-dO, ho], [0, 0]], y0: 0, slope: -ho / dO, color: C.violet },
      { pre: [[-dO, ho], [0, (-ho * f) / (dO - f)]], y0: (-ho * f) / (dO - f), slope: 0, color: C.lime },
    ];
    rays.forEach((r, k) => {
      if (k === 2 && Math.abs(dO - f) < 1e-9) return;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(X(r.pre[0][0]), Y(r.pre[0][1]));
      ctx.lineTo(X(0), Y(r.pre[1][1]));
      ctx.lineTo(X(xEnd), Y(yAt(r.y0, r.slope, xEnd)));
      ctx.stroke();
      if (finite && di < 0) {
        ctx.setLineDash([4, 4]);
        ctx.globalAlpha = 0.6;
        ctx.beginPath();
        ctx.moveTo(X(0), Y(r.y0));
        ctx.lineTo(X(di), Y(yAt(r.y0, r.slope, di)));
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.globalAlpha = 1;
      }
      // photon moving along the ray (loops every 3 s)
      const L1 = Math.hypot(r.pre[1][0] - r.pre[0][0], r.pre[1][1] - r.pre[0][1]);
      const L2 = Math.hypot(xEnd, yAt(r.y0, r.slope, xEnd) - r.y0);
      const u = ((t + k * 0.35) % 3) / 3;
      const dist = u * (L1 + L2);
      let px: number, py: number;
      if (dist < L1) {
        const q = dist / L1;
        px = r.pre[0][0] + q * (r.pre[1][0] - r.pre[0][0]);
        py = r.pre[0][1] + q * (r.pre[1][1] - r.pre[0][1]);
      } else {
        const q = (dist - L1) / L2;
        px = q * xEnd;
        py = r.y0 + q * (yAt(r.y0, r.slope, xEnd) - r.y0);
      }
      ctx.fillStyle = C.text;
      ctx.beginPath();
      ctx.arc(X(px), Y(py), 3, 0, Math.PI * 2);
      ctx.fill();
    });
    if (finite) {
      ctx.save();
      if (di < 0) ctx.setLineDash([5, 4]);
      arrow(ctx, X(di), cy, X(di), Y(hi), C.rose, 3, 10);
      ctx.restore();
      text(ctx, lens.real ? 'real image' : 'virtual image', X(di), cy + (hi > 0 ? 16 : -16), C.rose, 'center', 10);
    } else text(ctx, 'image at infinity (rays parallel)', w - 14, 18, C.rose, 'right', 11);
    text(ctx, `f = ${fmt(f, 3)} cm   d_o = ${fmt(dO, 3)} cm   d_i = ${Number.isFinite(di) ? fmt(di, 4) : '∞'} cm   m = ${Number.isFinite(lens.magnification) ? fmt(lens.magnification, 3) : '∞'}`, 14, 18, C.muted, 'left', 10.5);
  };

  const draw: DrawFn = (ctx, w, h, t) => (p.mode === 'interface' ? drawInterface(ctx, w, h, t) : drawLens(ctx, w, h, t));

  const angles = useMemo(() => Array.from({ length: 180 }, (_, i) => (i / 179) * 89.9), []);
  const charts: ChartDef[] =
    p.mode === 'interface'
      ? [
          {
            id: 'snell',
            title: 'Refraction angle',
            subtitle: 'θ₂ vs θ₁ [°] (gap: total internal reflection)',
            deps: [p.n1, p.n2, p.incidence],
            render: (big) => (
              <XYChart
                height={big ? 280 : 180}
                xLabel="θ₁"
                xUnit="°"
                yUnit="°"
                xDomain={[0, 90]}
                yDomain={[0, 90]}
                curves={[
                  { id: 'eq', label: 'θ₂ = θ₁', data: [{ x: 0, y: 0 }, { x: 90, y: 90 }], color: C.dim, dashed: true, width: 1 },
                  { id: 's', label: 'θ₂', data: angles.map((a) => ({ x: a, y: snell(p.n1, p.n2, a * DEG) / DEG })).filter((d) => Number.isFinite(d.y)), color: C.accent, width: 2 },
                ]}
                markers={iface.tir ? [] : [{ x: p.incidence, y: iface.theta2 / DEG, color: C.amber }]}
              />
            ),
          },
          {
            id: 'fresnel',
            title: 'Fresnel reflectance',
            subtitle: 'R_s, R_p vs θ₁ [%]',
            deps: [p.n1, p.n2, p.incidence],
            render: (big) => (
              <XYChart
                height={big ? 280 : 190}
                xLabel="θ₁"
                xUnit="°"
                yUnit="%"
                xDomain={[0, 90]}
                yDomain={[0, 100]}
                legend
                curves={[
                  { id: 'rs', label: 'R_s', data: angles.map((a) => ({ x: a, y: fresnel(p.n1, p.n2, a * DEG).Rs * 100 })), color: C.amber, width: 2 },
                  { id: 'rp', label: 'R_p', data: angles.map((a) => ({ x: a, y: fresnel(p.n1, p.n2, a * DEG).Rp * 100 })), color: C.violet, width: 2 },
                ]}
                vlines={[{ x: iface.brewster / DEG, color: C.violet, label: 'θ_B' }, ...(Number.isFinite(iface.critical) ? [{ x: iface.critical / DEG, color: C.rose, label: 'θ_c' }] : [])]}
                markers={[{ x: p.incidence, y: iface.R * 100, color: C.text }]}
              />
            ),
          },
        ]
      : [
          {
            id: 'lenseq',
            title: 'Image distance',
            subtitle: 'd_i vs d_o [cm] — asymptote at d_o = f',
            deps: [f, p.objectDist, lens.imageDist],
            render: (big) => {
              const pts = Array.from({ length: 400 }, (_, i) => 1 + (i / 399) * 119)
                .filter((d) => Math.abs(d - f) > 0.3)
                .map((d) => ({ x: d, y: (f * d) / (d - f) }))
                .filter((d) => Math.abs(d.y) < 200);
              return (
                <XYChart
                  height={big ? 280 : 190}
                  xLabel="d_o"
                  xUnit="cm"
                  yUnit="cm"
                  xDomain={[0, 120]}
                  yDomain={[-200, 200]}
                  curves={[{ id: 'di', label: 'd_i', data: pts, color: C.accent, width: 2 }]}
                  vlines={f > 0 ? [{ x: f, color: C.blue, label: 'f' }] : []}
                  markers={Number.isFinite(lens.imageDist) && Math.abs(lens.imageDist) < 200 ? [{ x: p.objectDist, y: lens.imageDist, color: C.amber }] : []}
                />
              );
            },
          },
          {
            id: 'mag',
            title: 'Magnification',
            subtitle: 'm vs d_o (negative: inverted image)',
            deps: [f, p.objectDist, lens.magnification],
            render: (big) => {
              const pts = Array.from({ length: 400 }, (_, i) => 1 + (i / 399) * 119)
                .filter((d) => Math.abs(d - f) > 0.3)
                .map((d) => ({ x: d, y: -f / (d - f) }))
                .filter((d) => Math.abs(d.y) < 10);
              return (
                <XYChart
                  height={big ? 280 : 180}
                  xLabel="d_o"
                  xUnit="cm"
                  xDomain={[0, 120]}
                  yDomain={[-10, 10]}
                  curves={[{ id: 'm', label: 'm', data: pts, color: C.violet, width: 2 }]}
                  markers={Number.isFinite(lens.magnification) && Math.abs(lens.magnification) < 10 ? [{ x: p.objectDist, y: lens.magnification, color: C.amber }] : []}
                />
              );
            },
          },
        ];

  const diagnostics = p.mode === 'interface' ? iface.diagnostics : lens.diagnostics;

  return (
    <SimulationLayout
      simId="refraction"
      paramState={ps}
      groups={OPTICS_GROUPS}
      clock={clock}
      method="analytical"
      diagnostics={diagnostics}
      stats={statsOf(p)}
      refStats={reference.refs.map((r) => ({ ...refMeta(r), stats: statsOf(r.params) }))}
      reference={reference}
      charts={charts}
      initialCharts={p.mode === 'interface' ? ['snell', 'fresnel'] : ['lenseq', 'mag']}
      edu={OPTICS_EDU}
      exportCsv={() =>
        p.mode === 'interface'
          ? {
              columns: [{ key: 't1', label: 'theta1 [deg]' }, { key: 't2', label: 'theta2 [deg]' }, { key: 'rs', label: 'Rs' }, { key: 'rp', label: 'Rp' }],
              rows: angles.map((a) => ({ t1: a, t2: snell(p.n1, p.n2, a * DEG) / DEG, rs: fresnel(p.n1, p.n2, a * DEG).Rs, rp: fresnel(p.n1, p.n2, a * DEG).Rp })),
            }
          : {
              columns: [{ key: 'do', label: 'd_o [cm]' }, { key: 'di', label: 'd_i [cm]' }, { key: 'm', label: 'm' }],
              rows: Array.from({ length: 240 }, (_, i) => 1 + i * 0.5).map((d) => ({ do: d, di: (f * d) / (d - f), m: -f / (d - f) })),
            }
      }
      stage={<SimCanvas key={p.mode} draw={draw} tRef={clock.tRef} className="h-full w-full" label="Optics ray diagram" />}
      stageLegend={
        p.mode === 'interface' ? (
          <>
            <LegendItem color={C.amber}>Rays (opacity ∝ intensity)</LegendItem>
            <LegendItem color={C.text}>Light pulses (speed c/n)</LegendItem>
            <LegendItem color={C.dim} dashed>Normal</LegendItem>
          </>
        ) : (
          <>
            <LegendItem color={C.accent}>Parallel ray</LegendItem>
            <LegendItem color={C.violet}>Central ray</LegendItem>
            <LegendItem color={C.lime}>Focal ray</LegendItem>
            <LegendItem color={C.amber}>Object</LegendItem>
            <LegendItem color={C.rose}>Image</LegendItem>
          </>
        )
      }
    />
  );
}
