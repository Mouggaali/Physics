import { integrateRK4 } from './core/integrators';
import { DEG, TWO_PI, clamp } from './core/math';
import { createSeries, type TimeSeries } from './core/series';
import { info, warn, type Diagnostic } from './core/validation';

/**
 * Two-body problem: a satellite of negligible mass around a spherical body.
 *
 *     r̈ = −μ r / |r|³,   μ = G M
 *
 * The orbit is propagated exactly with Kepler's equation (elliptic,
 * parabolic via Barker's equation, hyperbolic) and cross-checked with RK4.
 */
export const G = 6.6743e-11;

export type CentralBody = 'earth' | 'moon' | 'mars' | 'jupiter';

export const BODIES: Record<CentralBody, { label: string; M: number; R: number; atmosphere: number; color: string }> = {
  earth: { label: 'Earth', M: 5.972e24, R: 6371e3, atmosphere: 100e3, color: '#5aa9ff' },
  moon: { label: 'Moon', M: 7.342e22, R: 1737.4e3, atmosphere: 0, color: '#b8c0cc' },
  mars: { label: 'Mars', M: 6.417e23, R: 3389.5e3, atmosphere: 80e3, color: '#ff8a5c' },
  jupiter: { label: 'Jupiter', M: 1.898e27, R: 69911e3, atmosphere: 1000e3, color: '#f5b84b' },
};

export interface OrbitParams {
  body: CentralBody;
  /** initial altitude above the surface [km] */
  altitude: number;
  /** initial speed [km/s] */
  speed: number;
  /** flight-path angle above the local horizontal [deg] */
  flightAngle: number;
  /** simulated time [h] */
  duration: number;
}

export const ORBIT_DEFAULTS: OrbitParams = {
  body: 'earth',
  altitude: 400,
  speed: 8.4,
  flightAngle: 0,
  duration: 4,
};

export type OrbitType = 'circular' | 'elliptic' | 'parabolic' | 'hyperbolic';

export interface OrbitalElements {
  mu: number;
  /** specific orbital energy [J/kg] */
  energy: number;
  /** specific angular momentum [m²/s] */
  h: number;
  e: number;
  /** semi-major axis [m] (negative for hyperbolae, ∞ for parabolae) */
  a: number;
  /** semi-latus rectum [m] */
  p: number;
  /** argument of periapsis (angle of the eccentricity vector) [rad] */
  omega: number;
  rPeri: number;
  rApo: number;
  period: number;
  type: OrbitType;
  /** circular and escape speed at the initial radius [m/s] */
  vCirc: number;
  vEsc: number;
}

export function initialState(p: OrbitParams): { r: [number, number]; v: [number, number] } {
  const b = BODIES[p.body];
  const r0 = b.R + p.altitude * 1e3;
  const v = p.speed * 1e3;
  const g = p.flightAngle * DEG;
  return { r: [r0, 0], v: [v * Math.sin(g), v * Math.cos(g)] };
}

export function elements(mu: number, r: [number, number], v: [number, number]): OrbitalElements {
  const rn = Math.hypot(r[0], r[1]);
  const v2 = v[0] ** 2 + v[1] ** 2;
  const energy = v2 / 2 - mu / rn;
  const h = r[0] * v[1] - r[1] * v[0];
  const rv = r[0] * v[0] + r[1] * v[1];
  const ex = ((v2 - mu / rn) * r[0] - rv * v[0]) / mu;
  const ey = ((v2 - mu / rn) * r[1] - rv * v[1]) / mu;
  const e = Math.hypot(ex, ey);
  const pSemi = (h * h) / mu;
  const a = Math.abs(energy) < 1e-12 * (mu / rn) ? Infinity : -mu / (2 * energy);
  const type: OrbitType = e < 1e-9 ? 'circular' : e < 1 - 1e-9 ? 'elliptic' : e <= 1 + 1e-9 ? 'parabolic' : 'hyperbolic';
  return {
    mu,
    energy,
    h,
    e,
    a,
    p: pSemi,
    omega: e < 1e-12 ? Math.atan2(r[1], r[0]) : Math.atan2(ey, ex),
    rPeri: pSemi / (1 + e),
    rApo: e < 1 ? pSemi / (1 - e) : Infinity,
    period: e < 1 ? TWO_PI * Math.sqrt(a ** 3 / mu) : Infinity,
    type,
    vCirc: Math.sqrt(mu / rn),
    vEsc: Math.sqrt((2 * mu) / rn),
  };
}

/** Solves Kepler's equation E − e sin E = M (elliptic). */
export function solveKepler(M: number, e: number): number {
  let E = e < 0.8 ? M : Math.PI * Math.sign(Math.sin(M) || 1);
  for (let i = 0; i < 60; i++) {
    const f = E - e * Math.sin(E) - M;
    const d = f / (1 - e * Math.cos(E));
    E -= d;
    if (Math.abs(d) < 1e-15) break;
  }
  return E;
}

/** Solves e sinh F − F = M (hyperbolic). */
export function solveKeplerHyperbolic(M: number, e: number): number {
  let F = Math.asinh(M / e);
  for (let i = 0; i < 80; i++) {
    const f = e * Math.sinh(F) - F - M;
    const d = f / (e * Math.cosh(F) - 1);
    F -= d;
    if (Math.abs(d) < 1e-15 * Math.max(1, Math.abs(F))) break;
  }
  return F;
}

/**
 * Exact Keplerian propagator. Returns a function t ↦ (position, velocity).
 * Orbits are prograde (h > 0) by construction of the initial state.
 */
export function keplerPropagator(el: OrbitalElements, r0: [number, number]): (t: number) => { x: number; y: number; vx: number; vy: number } {
  const { mu, e, h, omega, p } = el;
  const nu0 = Math.atan2(r0[1], r0[0]) - omega;
  const state = (nu: number) => {
    const r = p / (1 + e * Math.cos(nu));
    const th = omega + nu;
    const vr = (mu / h) * e * Math.sin(nu);
    const vt = (mu / h) * (1 + e * Math.cos(nu));
    return { x: r * Math.cos(th), y: r * Math.sin(th), vx: vr * Math.cos(th) - vt * Math.sin(th), vy: vr * Math.sin(th) + vt * Math.cos(th) };
  };
  if (el.type === 'circular' || el.type === 'elliptic') {
    const a = el.a;
    const n = Math.sqrt(mu / a ** 3);
    const E0 = 2 * Math.atan(Math.sqrt((1 - e) / (1 + e)) * Math.tan(nu0 / 2));
    const M0 = E0 - e * Math.sin(E0);
    return (t) => {
      const E = solveKepler(M0 + n * t, e);
      const nu = 2 * Math.atan2(Math.sqrt(1 + e) * Math.sin(E / 2), Math.sqrt(1 - e) * Math.cos(E / 2));
      return state(nu);
    };
  }
  if (el.type === 'hyperbolic') {
    const a = el.a; // negative
    const n = Math.sqrt(mu / (-a) ** 3);
    const F0 = 2 * Math.atanh(Math.sqrt((e - 1) / (e + 1)) * Math.tan(nu0 / 2));
    const M0 = e * Math.sinh(F0) - F0;
    return (t) => {
      const F = solveKeplerHyperbolic(M0 + n * t, e);
      const nu = 2 * Math.atan(Math.sqrt((e + 1) / (e - 1)) * Math.tanh(F / 2));
      return state(nu);
    };
  }
  // parabolic: Barker's equation D + D³/3 = B, D = tan(ν/2)
  const D0 = Math.tan(nu0 / 2);
  const B0 = D0 + D0 ** 3 / 3;
  const k = 2 * Math.sqrt(mu / p ** 3);
  return (t) => {
    const B = B0 + k * t;
    const s = Math.sqrt(2.25 * B * B + 1);
    const D = Math.cbrt(1.5 * B + s) + Math.cbrt(1.5 * B - s);
    return state(2 * Math.atan(D));
  };
}

export type OrbitChannel = 'x' | 'y' | 'vx' | 'vy' | 'r' | 'v' | 'ke' | 'pe' | 'E' | 'h';

export interface OrbitResult {
  el: OrbitalElements;
  series: TimeSeries<OrbitChannel>;
  body: (typeof BODIES)[CentralBody];
  /** time of surface impact [s], if any */
  impactTime: number | null;
  /** max |r_Kepler − r_RK4| / r₀ */
  rk4Error: number;
  /** relative drift of energy in the RK4 solution */
  rk4EnergyDrift: number;
  diagnostics: Diagnostic[];
}

export function simulateOrbit(p: OrbitParams): OrbitResult {
  const body = BODIES[p.body];
  const mu = G * body.M;
  const { r, v } = initialState(p);
  const el = elements(mu, r, v);
  const prop = keplerPropagator(el, r);
  const T = p.duration * 3600;
  const d: Diagnostic[] = [];

  const n = 2400;
  const dt = T / (n - 1);
  const keys: OrbitChannel[] = ['x', 'y', 'vx', 'vy', 'r', 'v', 'ke', 'pe', 'E', 'h'];
  let s = createSeries(keys, n, dt);
  let impactIdx = -1;
  for (let i = 0; i < n; i++) {
    const st = prop(i * dt);
    const rr = Math.hypot(st.x, st.y);
    const vv = Math.hypot(st.vx, st.vy);
    s.ch.x[i] = st.x;
    s.ch.y[i] = st.y;
    s.ch.vx[i] = st.vx;
    s.ch.vy[i] = st.vy;
    s.ch.r[i] = rr;
    s.ch.v[i] = vv;
    s.ch.ke[i] = (vv * vv) / 2;
    s.ch.pe[i] = -mu / rr;
    s.ch.E[i] = (vv * vv) / 2 - mu / rr;
    s.ch.h[i] = st.x * st.vy - st.y * st.vx;
    if (impactIdx < 0 && rr < body.R) impactIdx = i;
  }

  // exact impact time by bisection on r(t) = R
  let impactTime: number | null = null;
  if (impactIdx > 0) {
    let lo = (impactIdx - 1) * dt;
    let hi = impactIdx * dt;
    for (let k = 0; k < 60; k++) {
      const mid = 0.5 * (lo + hi);
      const st = prop(mid);
      if (Math.hypot(st.x, st.y) > body.R) lo = mid;
      else hi = mid;
    }
    impactTime = 0.5 * (lo + hi);
    // resample up to the impact
    const n2 = Math.max(50, Math.round((impactTime / T) * n));
    const dt2 = impactTime / (n2 - 1);
    const s2 = createSeries(keys, n2, dt2);
    for (let i = 0; i < n2; i++) {
      const st = prop(i * dt2);
      const rr = Math.hypot(st.x, st.y);
      const vv = Math.hypot(st.vx, st.vy);
      s2.ch.x[i] = st.x;
      s2.ch.y[i] = st.y;
      s2.ch.vx[i] = st.vx;
      s2.ch.vy[i] = st.vy;
      s2.ch.r[i] = rr;
      s2.ch.v[i] = vv;
      s2.ch.ke[i] = (vv * vv) / 2;
      s2.ch.pe[i] = -mu / rr;
      s2.ch.E[i] = (vv * vv) / 2 - mu / rr;
      s2.ch.h[i] = st.x * st.vy - st.y * st.vx;
    }
    s = s2;
    d.push(warn('Surface impact', `The trajectory intersects the surface of ${body.label} after ${(impactTime / 60).toFixed(1)} min (periapsis ${((el.rPeri - body.R) / 1e3).toFixed(0)} km below the surface).`));
  }

  // RK4 cross-check over the simulated span (fixed step, ≥ 2000 steps per orbit)
  const tEnd = impactTime ?? T;
  const tRef = el.type === 'circular' || el.type === 'elliptic' ? el.period : tEnd;
  const steps = clamp(Math.ceil((tEnd / tRef) * 4000), 2000, 200_000);
  const hStep = tEnd / steps;
  let rk4Error = 0;
  let drift = 0;
  const E0 = el.energy;
  const r0 = Math.hypot(r[0], r[1]);
  integrateRK4(
    (_t, y, out) => {
      const rr = Math.hypot(y[0], y[1]);
      const k = -mu / (rr * rr * rr);
      out[0] = y[2];
      out[1] = y[3];
      out[2] = k * y[0];
      out[3] = k * y[1];
    },
    [r[0], r[1], v[0], v[1]],
    0,
    hStep,
    steps,
    (i, t, y) => {
      if (i % 20 !== 0 && i !== steps) return;
      const st = prop(t);
      rk4Error = Math.max(rk4Error, Math.hypot(y[0] - st.x, y[1] - st.y) / r0);
      const E = (y[2] ** 2 + y[3] ** 2) / 2 - mu / Math.hypot(y[0], y[1]);
      drift = Math.max(drift, Math.abs((E - E0) / E0));
    },
  );

  if (el.type === 'hyperbolic' || el.type === 'parabolic') d.push(info('Escape trajectory', `v₀ ≥ v_esc = ${(el.vEsc / 1e3).toFixed(2)} km/s: the satellite leaves ${body.label} on a ${el.type} path and never returns.`));
  if (!impactTime && body.atmosphere > 0 && el.rPeri < body.R + body.atmosphere) d.push(warn('Periapsis inside the atmosphere', `Periapsis altitude ${((el.rPeri - body.R) / 1e3).toFixed(0)} km. Atmospheric drag, ignored here, would make the orbit decay.`));
  if (el.type === 'elliptic' && el.period > T) d.push(info('Less than one orbit simulated', `The period is ${(el.period / 3600).toFixed(2)} h; increase the duration to see a full orbit.`));
  if (rk4Error > 1e-4) d.push(info('RK4 deviation', `The fixed-step RK4 cross-check deviates by ${(rk4Error * 100).toFixed(3)} % of r₀ (highly eccentric orbits need very small steps near periapsis). The displayed orbit uses the exact Kepler solution.`));

  return { el, series: s, body, impactTime, rk4Error, rk4EnergyDrift: drift, diagnostics: d };
}
