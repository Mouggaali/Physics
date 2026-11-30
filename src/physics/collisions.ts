import { DEG } from './core/math';
import { createSeries, type TimeSeries } from './core/series';
import { info, warn, type Diagnostic } from './core/validation';

/**
 * Collisions of rigid discs (2-D) or carts on a frictionless track (1-D).
 *
 * Event-driven, exact: between impacts every body moves uniformly, so the next
 * contact time follows from |Δr + Δv·t| = r₁ + r₂ (a quadratic). At contact an
 * impulse J acts along the line of centres (frictionless surfaces):
 *
 *   J = −(1 + e) (Δv·n) / (1/m₁ + 1/m₂)
 *
 * with restitution coefficient e (1 = elastic, 0 = perfectly inelastic).
 * Momentum is conserved exactly; the kinetic energy loss per impact is
 * ½ μ (1 − e²) (Δv·n)², μ = m₁m₂/(m₁+m₂).
 */
export interface CollisionParams {
  mode: '1d' | '2d';
  /** number of carts in 1-D mode */
  count: '2' | '3' | '4';
  m1: number; m2: number; m3: number; m4: number;
  /** initial velocities (1-D) or speeds (2-D) [m/s] */
  v1: number; v2: number; v3: number; v4: number;
  /** direction of body 2's velocity in 2-D [deg] */
  angle2: number;
  /** impact parameter in 2-D: perpendicular offset of the paths [m] */
  offset: number;
  /** coefficient of restitution [–] */
  e: number;
  duration: number;
}

export const COLLISION_DEFAULTS: CollisionParams = {
  mode: '1d',
  count: '2',
  m1: 2, m2: 1, m3: 1, m4: 1,
  v1: 3, v2: -1, v3: 0, v4: 0,
  angle2: 180,
  offset: 0.3,
  e: 1,
  duration: 6,
};

export interface BodyState {
  x: number[];
  y: number[];
  vx: number[];
  vy: number[];
}

export interface Impact {
  t: number;
  i: number;
  j: number;
  /** impulse magnitude [N·s] */
  J: number;
  /** normal relative velocity before (negative = approaching) [m/s] */
  vnBefore: number;
  keLost: number;
}

export interface CollisionResult {
  n: number;
  masses: number[];
  radii: number[];
  /** state right after each event; events[0] is the initial state at t = 0 */
  events: { t: number; s: BodyState }[];
  impacts: Impact[];
  series: TimeSeries<string>;
  momentum0: [number, number];
  momentumEnd: [number, number];
  ke0: number;
  keEnd: number;
  /** centre-of-mass velocity (constant) */
  vcm: [number, number];
  bounds: { x0: number; x1: number; y0: number; y1: number };
  diagnostics: Diagnostic[];
}

export const radiusOf = (m: number, mode: '1d' | '2d') => (mode === '1d' ? 0.25 : 0.35) * Math.cbrt(m);

function setup(p: CollisionParams): { masses: number[]; radii: number[]; s: BodyState } {
  if (p.mode === '1d') {
    const n = Number(p.count);
    const masses = [p.m1, p.m2, p.m3, p.m4].slice(0, n);
    const v = [p.v1, p.v2, p.v3, p.v4].slice(0, n);
    const radii = masses.map((m) => radiusOf(m, '1d'));
    const spacing = 2.5;
    const x = masses.map((_, i) => (i - (n - 1) / 2) * spacing);
    return { masses, radii, s: { x, y: x.map(() => 0), vx: v, vy: v.map(() => 0) } };
  }
  const masses = [p.m1, p.m2];
  const radii = masses.map((m) => radiusOf(m, '2d'));
  const v1: [number, number] = [p.v1, 0];
  const v2: [number, number] = [p.v2 * Math.cos(p.angle2 * DEG), p.v2 * Math.sin(p.angle2 * DEG)];
  // place the bodies so that, without interaction, their closest approach
  // happens at t_c with perpendicular offset `offset`
  const tc = Math.min(2, p.duration * 0.35);
  const rel = [v2[0] - v1[0], v2[1] - v1[1]];
  const rl = Math.hypot(rel[0], rel[1]) || 1;
  const perp = [-rel[1] / rl, rel[0] / rl];
  const p2c = [perp[0] * p.offset, perp[1] * p.offset];
  return {
    masses,
    radii,
    s: {
      x: [-v1[0] * tc, p2c[0] - v2[0] * tc],
      y: [-v1[1] * tc, p2c[1] - v2[1] * tc],
      vx: [v1[0], v2[0]],
      vy: [v1[1], v2[1]],
    },
  };
}

function advance(s: BodyState, dt: number): BodyState {
  return { x: s.x.map((x, i) => x + s.vx[i] * dt), y: s.y.map((y, i) => y + s.vy[i] * dt), vx: [...s.vx], vy: [...s.vy] };
}

export function stateAtTime(r: CollisionResult, t: number): BodyState {
  let k = 0;
  while (k + 1 < r.events.length && r.events[k + 1].t <= t) k++;
  return advance(r.events[k].s, t - r.events[k].t);
}

const MAX_IMPACTS = 2000;

export function simulateCollisions(p: CollisionParams): CollisionResult {
  const { masses, radii, s: s0 } = setup(p);
  const n = masses.length;
  const d: Diagnostic[] = [];
  const events: { t: number; s: BodyState }[] = [{ t: 0, s: s0 }];
  const impacts: Impact[] = [];
  let s = s0;
  let t = 0;
  let lastPair = '';
  while (impacts.length < MAX_IMPACTS) {
    let best = Infinity;
    let bi = -1;
    let bj = -1;
    for (let i = 0; i < n; i++)
      for (let j = i + 1; j < n; j++) {
        const dx = s.x[j] - s.x[i];
        const dy = s.y[j] - s.y[i];
        const dvx = s.vx[j] - s.vx[i];
        const dvy = s.vy[j] - s.vy[i];
        const b = dx * dvx + dy * dvy;
        if (b >= 0) continue; // separating or at rest relative to each other
        const a = dvx * dvx + dvy * dvy;
        const R = radii[i] + radii[j];
        const c = dx * dx + dy * dy - R * R;
        const disc = b * b - a * c;
        if (disc < 0) continue;
        const tc = Math.max(0, (-b - Math.sqrt(disc)) / a);
        if (tc < best && !(tc === 0 && lastPair === `${i}-${j}`)) {
          best = tc;
          bi = i;
          bj = j;
        }
      }
    if (bi < 0 || t + best > p.duration) break;
    t += best;
    s = advance(s, best);
    const nx0 = s.x[bj] - s.x[bi];
    const ny0 = s.y[bj] - s.y[bi];
    const nl = Math.hypot(nx0, ny0) || 1;
    const nx = nx0 / nl;
    const ny = ny0 / nl;
    const vn = (s.vx[bj] - s.vx[bi]) * nx + (s.vy[bj] - s.vy[bi]) * ny;
    const mi = masses[bi];
    const mj = masses[bj];
    const J = (-(1 + p.e) * vn) / (1 / mi + 1 / mj);
    s.vx[bi] -= (J / mi) * nx;
    s.vy[bi] -= (J / mi) * ny;
    s.vx[bj] += (J / mj) * nx;
    s.vy[bj] += (J / mj) * ny;
    const mu = (mi * mj) / (mi + mj);
    impacts.push({ t, i: bi, j: bj, J, vnBefore: vn, keLost: 0.5 * mu * (1 - p.e * p.e) * vn * vn });
    events.push({ t, s: { ...s, x: [...s.x], y: [...s.y], vx: [...s.vx], vy: [...s.vy] } });
    lastPair = `${bi}-${bj}`;
  }
  if (impacts.length >= MAX_IMPACTS) d.push(warn('Inelastic collapse', `More than ${MAX_IMPACTS} impacts: with e < 1 several bodies can approach a state of infinitely many ever-smaller collisions. The simulation was stopped.`));

  const momentum = (st: BodyState): [number, number] => [st.vx.reduce((a, v, i) => a + masses[i] * v, 0), st.vy.reduce((a, v, i) => a + masses[i] * v, 0)];
  const ke = (st: BodyState) => st.vx.reduce((a, v, i) => a + 0.5 * masses[i] * (v * v + st.vy[i] * st.vy[i]), 0);
  const M = masses.reduce((a, b) => a + b, 0);
  const p0 = momentum(s0);
  const partial: CollisionResult = {
    n,
    masses,
    radii,
    events,
    impacts,
    series: createSeries(['_'], 1, 1),
    momentum0: p0,
    momentumEnd: momentum(s),
    ke0: ke(s0),
    keEnd: ke(s),
    vcm: [p0[0] / M, p0[1] / M],
    bounds: { x0: 0, x1: 0, y0: 0, y1: 0 },
    diagnostics: d,
  };

  // uniform sampling for charts and bounds of the motion
  const nOut = 801;
  const dt = p.duration / (nOut - 1);
  const keys = [...masses.flatMap((_, i) => [`vx${i}`, `vy${i}`, `v${i}`, `ke${i}`]), 'px', 'py', 'ke'];
  const ser = createSeries(keys, nOut, dt);
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (let k = 0; k < nOut; k++) {
    const st = stateAtTime(partial, k * dt);
    let ket = 0;
    for (let i = 0; i < n; i++) {
      ser.ch[`vx${i}`][k] = st.vx[i];
      ser.ch[`vy${i}`][k] = st.vy[i];
      ser.ch[`v${i}`][k] = Math.hypot(st.vx[i], st.vy[i]);
      const kei = 0.5 * masses[i] * (st.vx[i] ** 2 + st.vy[i] ** 2);
      ser.ch[`ke${i}`][k] = kei;
      ket += kei;
      x0 = Math.min(x0, st.x[i] - radii[i]);
      x1 = Math.max(x1, st.x[i] + radii[i]);
      y0 = Math.min(y0, st.y[i] - radii[i]);
      y1 = Math.max(y1, st.y[i] + radii[i]);
    }
    const [px, py] = momentum(st);
    ser.ch.px[k] = px;
    ser.ch.py[k] = py;
    ser.ch.ke[k] = ket;
  }
  partial.series = ser;
  partial.bounds = { x0, x1, y0, y1 };

  if (impacts.length === 0) {
    d.push(info('No collision', p.mode === '2d' && Math.abs(p.offset) >= radii[0] + radii[1] ? `The offset |b| = ${Math.abs(p.offset).toFixed(2)} m exceeds r₁ + r₂ = ${(radii[0] + radii[1]).toFixed(2)} m: the discs miss each other.` : 'The bodies never meet within the simulated time (they are not approaching each other).'));
  }
  if (p.e < 1 && impacts.length) {
    const lost = impacts.reduce((a, im) => a + im.keLost, 0);
    d.push(info('Kinetic energy is not conserved', `${((lost / partial.ke0) * 100).toFixed(1)} % of the initial kinetic energy is converted into heat, sound and deformation. Momentum is still conserved.`));
  }
  if (p.mode === '2d' && p.e === 1 && Math.abs(p.m1 - p.m2) < 1e-9 && p.v2 === 0 && impacts.length && Math.abs(p.offset) > 1e-6) {
    d.push(info('90° rule', 'For an elastic oblique collision of equal masses with one at rest, the bodies leave at right angles to each other.'));
  }
  partial.diagnostics = d;
  partial.momentumEnd = momentum(s);
  partial.keEnd = ke(s);
  return partial;
}

/** Final velocities of a 1-D two-body collision (closed form). */
export function twoBody1D(m1: number, m2: number, u1: number, u2: number, e: number): [number, number] {
  const v1 = (m1 * u1 + m2 * u2 + m2 * e * (u2 - u1)) / (m1 + m2);
  const v2 = (m1 * u1 + m2 * u2 + m1 * e * (u1 - u2)) / (m1 + m2);
  return [v1, v2];
}
