import { DEG, TWO_PI, clamp } from './core/math';
import { createSeries, type TimeSeries } from './core/series';
import { info, warn, type Diagnostic } from './core/validation';

/**
 * Non-relativistic charged particle in uniform, static fields:
 *
 *     m dv/dt = q (E + v × B),   B = B ẑ,  E = (Eₓ, E_y, 0)
 *
 * Motion stays in the x–y plane. Exact solution: uniform E×B drift
 * v_d = E×B/B² plus circular gyration at ω_c = qB/m in the drift frame
 * (uniform acceleration when B = 0). Cross-checked with the Boris pusher.
 */
export const E_CHARGE = 1.602176634e-19;
export const AMU = 1.66053906660e-27;
export const M_ELECTRON = 9.1093837015e-31;
export const C_LIGHT = 299792458;

export type Particle = 'electron' | 'positron' | 'proton' | 'alpha';

export const PARTICLES: Record<Particle, { label: string; q: number; m: number }> = {
  electron: { label: 'Electron', q: -E_CHARGE, m: M_ELECTRON },
  positron: { label: 'Positron', q: E_CHARGE, m: M_ELECTRON },
  proton: { label: 'Proton', q: E_CHARGE, m: 1.67262192e-27 },
  alpha: { label: 'Alpha particle', q: 2 * E_CHARGE, m: 4.001506 * AMU },
};

export interface FieldParams {
  particle: Particle;
  /** initial speed [km/s] */
  speed: number;
  /** direction of the initial velocity [deg from +x] */
  angle: number;
  /** magnetic flux density along +z (out of the screen) [mT] */
  Bz: number;
  /** electric field components [V/m] */
  Ex: number;
  Ey: number;
  /** simulated time in characteristic times (cyclotron periods when B ≠ 0) */
  periods: number;
}

export const FIELD_DEFAULTS: FieldParams = {
  particle: 'electron',
  speed: 2000,
  angle: 0,
  Bz: 1,
  Ex: 0,
  Ey: 500,
  periods: 4,
};

export interface FieldAnalysis {
  q: number;
  m: number;
  /** signed cyclotron angular frequency qB/m [rad/s] */
  omegaC: number;
  /** cyclotron frequency and period (∞ when B = 0) */
  fC: number;
  periodC: number;
  /** E×B drift velocity [m/s] */
  drift: [number, number];
  /** gyration speed in the drift frame [m/s] and Larmor radius [m] */
  uPerp: number;
  larmor: number;
  /** characteristic time used to scale the duration [s] */
  tau: number;
  duration: number;
}

export function analyseFields(p: FieldParams): FieldAnalysis {
  const { q, m } = PARTICLES[p.particle];
  const B = p.Bz * 1e-3;
  const v0 = p.speed * 1e3;
  const vx = v0 * Math.cos(p.angle * DEG);
  const vy = v0 * Math.sin(p.angle * DEG);
  const omegaC = (q * B) / m;
  const drift: [number, number] = B !== 0 ? [p.Ey / B, -p.Ex / B] : [0, 0];
  const uPerp = Math.hypot(vx - drift[0], vy - drift[1]);
  const periodC = B !== 0 ? TWO_PI / Math.abs(omegaC) : Infinity;
  const accel = (Math.abs(q) * Math.hypot(p.Ex, p.Ey)) / m;
  const tau = B !== 0 ? periodC : accel > 0 ? Math.max(v0, 1e3) / accel : 1e-6;
  return {
    q,
    m,
    omegaC,
    fC: B !== 0 ? Math.abs(omegaC) / TWO_PI : 0,
    periodC,
    drift,
    uPerp,
    larmor: B !== 0 ? uPerp / Math.abs(omegaC) : Infinity,
    tau,
    duration: p.periods * tau,
  };
}

/** Exact state at time t. */
export function exactState(p: FieldParams, a: FieldAnalysis, t: number): { x: number; y: number; vx: number; vy: number } {
  const v0 = p.speed * 1e3;
  const vx0 = v0 * Math.cos(p.angle * DEG);
  const vy0 = v0 * Math.sin(p.angle * DEG);
  const w = a.omegaC;
  if (w === 0) {
    const ax = (a.q * p.Ex) / a.m;
    const ay = (a.q * p.Ey) / a.m;
    return { x: vx0 * t + 0.5 * ax * t * t, y: vy0 * t + 0.5 * ay * t * t, vx: vx0 + ax * t, vy: vy0 + ay * t };
  }
  const [dx, dy] = a.drift;
  const ux = vx0 - dx;
  const uy = vy0 - dy;
  const c = Math.cos(w * t);
  const s = Math.sin(w * t);
  return {
    x: dx * t + (ux * s - uy * c + uy) / w,
    y: dy * t + (ux * c - ux + uy * s) / w,
    vx: dx + ux * c + uy * s,
    vy: dy - ux * s + uy * c,
  };
}

export type FieldChannel = 'x' | 'y' | 'vx' | 'vy' | 'v' | 'ke';

export interface FieldResult {
  a: FieldAnalysis;
  series: TimeSeries<FieldChannel>;
  /** max |r_exact − r_Boris| relative to the path scale */
  borisError: number;
  keInitialEV: number;
  diagnostics: Diagnostic[];
}

export function simulateFields(p: FieldParams): FieldResult {
  const a = analyseFields(p);
  const d: Diagnostic[] = [];
  const n = 2000;
  const dt = a.duration / (n - 1);
  const s = createSeries(['x', 'y', 'vx', 'vy', 'v', 'ke'] as const, n, dt);
  let scale = 0;
  for (let i = 0; i < n; i++) {
    const st = exactState(p, a, i * dt);
    s.ch.x[i] = st.x;
    s.ch.y[i] = st.y;
    s.ch.vx[i] = st.vx;
    s.ch.vy[i] = st.vy;
    const v = Math.hypot(st.vx, st.vy);
    s.ch.v[i] = v;
    s.ch.ke[i] = (0.5 * a.m * v * v) / E_CHARGE;
    scale = Math.max(scale, Math.hypot(st.x, st.y));
  }

  // Boris pusher (second order, volume-preserving): the standard plasma integrator
  const steps = clamp(Math.ceil(a.duration / (Math.min(a.periodC, a.tau) / 400)), 400, 200_000);
  const h = a.duration / steps;
  const B = p.Bz * 1e-3;
  const qm = a.q / a.m;
  let x = 0;
  let y = 0;
  let vx = p.speed * 1e3 * Math.cos(p.angle * DEG);
  let vy = p.speed * 1e3 * Math.sin(p.angle * DEG);
  // shift velocity back half a step (leap-frog start) using the exact solution
  const half = exactState(p, a, -h / 2);
  vx = half.vx;
  vy = half.vy;
  let borisError = 0;
  for (let i = 1; i <= steps; i++) {
    const vmx = vx + 0.5 * h * qm * p.Ex;
    const vmy = vy + 0.5 * h * qm * p.Ey;
    const tz = 0.5 * h * qm * B;
    const sz = (2 * tz) / (1 + tz * tz);
    const vpx = vmx + vmy * tz;
    const vpy = vmy - vmx * tz;
    const vplx = vmx + vpy * sz;
    const vply = vmy - vpx * sz;
    vx = vplx + 0.5 * h * qm * p.Ex;
    vy = vply + 0.5 * h * qm * p.Ey;
    x += h * vx;
    y += h * vy;
    if (i % 10 === 0 || i === steps) {
      const st = exactState(p, a, i * h);
      borisError = Math.max(borisError, Math.hypot(x - st.x, y - st.y));
    }
  }
  borisError /= Math.max(scale, 1e-30);

  const vmax = Math.max(...s.ch.v);
  if (vmax > 0.1 * C_LIGHT) d.push(warn('Relativistic speed', `The particle reaches ${(vmax / C_LIGHT).toFixed(2)} c. The non-relativistic model underestimates the momentum (γ = ${(1 / Math.sqrt(Math.max(1e-9, 1 - (vmax / C_LIGHT) ** 2))).toFixed(3)}).`));
  if (B !== 0 && Math.hypot(...a.drift) > 0.1 * C_LIGHT) d.push(warn('E/B too large', 'The E×B drift speed E/B exceeds 0.1 c; in reality the particle would be accelerated without bound once E > cB.'));
  if (B === 0 && (p.Ex !== 0 || p.Ey !== 0)) d.push(info('No magnetic field', 'With only an electric field the particle moves on a parabola, like a projectile in gravity.'));
  if (B !== 0 && p.Ex === 0 && p.Ey === 0) d.push(info('Pure gyration', 'In a uniform magnetic field the force is always perpendicular to v: the speed and kinetic energy stay constant.'));

  const v0 = p.speed * 1e3;
  return { a, series: s, borisError, keInitialEV: (0.5 * a.m * v0 * v0) / E_CHARGE, diagnostics: d };
}
