import { info, warn, type Diagnostic } from './core/validation';

/**
 * Steady, incompressible, inviscid flow through a venturi tube.
 *
 *  Continuity:  Q = A(x) v(x)
 *  Bernoulli:   p + ½ρv² + ρgz = constant along the streamline
 *
 * One-dimensional (plug-flow) model: the velocity is uniform over each
 * cross-section. Viscous losses are neglected.
 */
export const GRAVITY = 9.81;
export const P_ATM = 101.325e3;

export type Fluid = 'water' | 'air' | 'oil';

export const FLUIDS: Record<Fluid, { label: string; rho: number; mu: number; pVapour: number; c: number }> = {
  water: { label: 'Water (20 °C)', rho: 998, mu: 1.0e-3, pVapour: 2.34e3, c: 1482 },
  air: { label: 'Air (20 °C)', rho: 1.204, mu: 1.82e-5, pVapour: 0, c: 343 },
  oil: { label: 'Light oil', rho: 870, mu: 0.08, pVapour: 1e2, c: 1400 },
};

export interface VenturiParams {
  fluid: Fluid;
  /** inlet/outlet diameter [cm] */
  D1: number;
  /** throat diameter [cm] */
  D2: number;
  /** inlet velocity [m/s] */
  v1: number;
  /** inlet absolute pressure [kPa] */
  p1: number;
  /** throat elevation above the inlet [m] */
  dz: number;
  duration: number;
}

export const VENTURI_DEFAULTS: VenturiParams = {
  fluid: 'water',
  D1: 10,
  D2: 5,
  v1: 2,
  p1: 200,
  dz: 0,
  duration: 20,
};

/** Model length and shape of the tube (normalised x ∈ [0, 1]). */
export const TUBE_LENGTH = 1.2; // m
const X_CONV0 = 0.2;
const X_CONV1 = 0.4;
const X_DIFF0 = 0.55;
const X_DIFF1 = 0.85;

/** Smoothstep-shaped contraction 0 → 1 → 0 (1 at the throat). */
export function throatShape(xn: number): number {
  const s = (a: number, b: number, x: number) => {
    const u = Math.min(1, Math.max(0, (x - a) / (b - a)));
    return 0.5 - 0.5 * Math.cos(Math.PI * u);
  };
  if (xn <= X_CONV1) return s(X_CONV0, X_CONV1, xn);
  return 1 - s(X_DIFF0, X_DIFF1, xn);
}

export interface VenturiProfile {
  xs: number[];
  D: number[];
  A: number[];
  v: number[];
  p: number[];
  z: number[];
  /** heads [m] */
  pressureHead: number[];
  velocityHead: number[];
  totalHead: number[];
}

export interface VenturiResult {
  rho: number;
  Q: number;
  A1: number;
  A2: number;
  v2: number;
  p2: number;
  dp: number;
  Re1: number;
  Re2: number;
  mach2: number;
  profile: VenturiProfile;
  /** cumulative transit time τ(x) for tracer animation [s] */
  transit: { xs: number[]; tau: number[]; total: number };
  diagnostics: Diagnostic[];
}

/** Flow rate from a measured pressure drop (venturi meter equation). */
export function venturiFlowRate(A1: number, A2: number, dp: number, rho: number): number {
  return A2 * Math.sqrt((2 * dp) / (rho * (1 - (A2 / A1) ** 2)));
}

export function simulateVenturi(p: VenturiParams): VenturiResult {
  const f = FLUIDS[p.fluid];
  const rho = f.rho;
  const D1 = p.D1 / 100;
  const D2 = Math.min(p.D2, p.D1) / 100;
  const A1 = (Math.PI * D1 * D1) / 4;
  const A2 = (Math.PI * D2 * D2) / 4;
  const Q = A1 * p.v1;
  const p1 = p.p1 * 1e3;
  const N = 241;
  const xs: number[] = [];
  const D: number[] = [];
  const A: number[] = [];
  const v: number[] = [];
  const pr: number[] = [];
  const z: number[] = [];
  const ph: number[] = [];
  const vh: number[] = [];
  const th: number[] = [];
  for (let i = 0; i < N; i++) {
    const xn = i / (N - 1);
    const sh = throatShape(xn);
    const d = D1 + (D2 - D1) * sh;
    const a = (Math.PI * d * d) / 4;
    const vel = Q / a;
    const zz = p.dz * sh;
    const pp = p1 + 0.5 * rho * (p.v1 * p.v1 - vel * vel) - rho * GRAVITY * zz;
    xs.push(xn * TUBE_LENGTH);
    D.push(d);
    A.push(a);
    v.push(vel);
    z.push(zz);
    pr.push(pp);
    ph.push(pp / (rho * GRAVITY));
    vh.push((vel * vel) / (2 * GRAVITY));
    th.push(pp / (rho * GRAVITY) + (vel * vel) / (2 * GRAVITY) + zz);
  }
  // transit time τ(x) = ∫ dx / v (trapezoid)
  const tau = [0];
  for (let i = 1; i < N; i++) tau.push(tau[i - 1] + (0.5 * (xs[i] - xs[i - 1]) * (1 / v[i] + 1 / v[i - 1])));

  const v2 = Q / A2;
  const p2 = p1 + 0.5 * rho * (p.v1 * p.v1 - v2 * v2) - rho * GRAVITY * p.dz;
  const Re1 = (rho * p.v1 * D1) / f.mu;
  const Re2 = (rho * v2 * D2) / f.mu;
  const d: Diagnostic[] = [];
  if (p2 <= 0) d.push(warn('Negative absolute pressure', `Bernoulli predicts p₂ = ${(p2 / 1e3).toFixed(1)} kPa. A liquid cannot sustain tension: the flow would cavitate or separate long before.`));
  else if (p2 < f.pVapour) d.push(warn('Cavitation', `The throat pressure ${(p2 / 1e3).toFixed(2)} kPa is below the vapour pressure (${(f.pVapour / 1e3).toFixed(2)} kPa): vapour bubbles form and collapse, damaging the pipe.`));
  if (p.fluid === 'air' && v2 / f.c > 0.3) d.push(warn('Compressibility', `Mach ${(v2 / f.c).toFixed(2)} at the throat. Above Ma ≈ 0.3 the density change is no longer negligible; Bernoulli’s incompressible form is inaccurate.`));
  if (Re2 > 4000) d.push(info('Turbulent flow', `Re ≈ ${Re2.toExponential(1)} at the throat. The real profile is turbulent and losses (mainly in the diffuser) lower the outlet pressure; the inviscid model predicts full recovery.`));
  else if (Re2 < 2300) d.push(info('Laminar flow', `Re ≈ ${Re2.toFixed(0)}. Viscous effects are significant; the plug-flow approximation is rough.`));
  if (p.D2 >= p.D1) d.push(info('No contraction', 'With equal diameters the velocity and pressure stay constant.'));

  return {
    rho,
    Q,
    A1,
    A2,
    v2,
    p2,
    dp: p1 - p2,
    Re1,
    Re2,
    mach2: v2 / f.c,
    profile: { xs, D, A, v, p: pr, z, pressureHead: ph, velocityHead: vh, totalHead: th },
    transit: { xs, tau, total: tau[N - 1] },
    diagnostics: d,
  };
}

/** Position x [m] of a tracer that entered at time t0 (periodic). */
export function tracerPosition(tr: VenturiResult['transit'], t: number): number {
  const T = tr.total;
  const tt = ((t % T) + T) % T;
  let lo = 0;
  let hi = tr.tau.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (tr.tau[mid] <= tt) lo = mid;
    else hi = mid;
  }
  const w = (tt - tr.tau[lo]) / (tr.tau[hi] - tr.tau[lo] || 1);
  return tr.xs[lo] + w * (tr.xs[hi] - tr.xs[lo]);
}
