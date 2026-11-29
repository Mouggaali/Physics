import { integrateRK4 } from './core/integrators';
import { TWO_PI, clamp } from './core/math';
import { createSeries, type TimeSeries } from './core/series';
import { info, warn, type Diagnostic } from './core/validation';

/**
 * Linear single-degree-of-freedom oscillator
 *
 *     m ẍ + c ẋ + k x = F(t)
 *
 * Assumptions: lumped rigid mass, linear-elastic massless spring, linear viscous
 * damper, small displacements, motion along one axis only.
 *
 * The response is integrated numerically with RK4 and, because the system is
 * linear and all supported loads have closed-form solutions, compared against
 * the exact analytical solution at every sample.
 */
export type LoadType = 'free' | 'harmonic' | 'impulse' | 'step';

export interface SDOFParams {
  /** mass [kg] */
  mass: number;
  /** stiffness [N/m] */
  stiffness: number;
  /** viscous damping coefficient [N·s/m] */
  damping: number;
  /** initial displacement [m] */
  x0: number;
  /** initial velocity [m/s] */
  v0: number;
  load: LoadType;
  /** load amplitude [N] */
  F0: number;
  /** excitation frequency for harmonic load [Hz] */
  forcingFreq: number;
  /** start time of step / impulse load [s] */
  loadStart: number;
  /** duration of the rectangular impulse [s] */
  pulseDuration: number;
  /** simulated time span [s] */
  duration: number;
}

export const SDOF_DEFAULTS: SDOFParams = {
  mass: 2,
  stiffness: 200,
  damping: 2,
  x0: 0.1,
  v0: 0,
  load: 'free',
  F0: 20,
  forcingFreq: 1.2,
  loadStart: 1,
  pulseDuration: 0.05,
  duration: 12,
};

export type DampingRegime = 'undamped' | 'underdamped' | 'critical' | 'overdamped';

export interface ModalProperties {
  /** natural circular frequency ωₙ = √(k/m) [rad/s] */
  omegaN: number;
  /** natural frequency fₙ [Hz] */
  fN: number;
  /** natural period Tₙ [s] */
  periodN: number;
  /** damping ratio ζ = c / (2√(km)) [–] */
  zeta: number;
  /** critical damping c_cr = 2√(km) [N·s/m] */
  cCritical: number;
  /** damped circular frequency ω_d = ωₙ√(1−ζ²) [rad/s] (NaN if ζ ≥ 1) */
  omegaD: number;
  fD: number;
  regime: DampingRegime;
}

const CRITICAL_TOL = 1e-6;

export function modalProperties(m: number, k: number, c: number): ModalProperties {
  const omegaN = Math.sqrt(k / m);
  const cCritical = 2 * Math.sqrt(k * m);
  const zeta = c / cCritical;
  const omegaD = zeta < 1 ? omegaN * Math.sqrt(1 - zeta * zeta) : NaN;
  let regime: DampingRegime = 'underdamped';
  if (zeta === 0) regime = 'undamped';
  else if (Math.abs(zeta - 1) < CRITICAL_TOL) regime = 'critical';
  else if (zeta > 1) regime = 'overdamped';
  return { omegaN, fN: omegaN / TWO_PI, periodN: TWO_PI / omegaN, zeta, cCritical, omegaD, fD: omegaD / TWO_PI, regime };
}

/** Exact free response x(t) for initial conditions (x0, v0), any damping regime. */
export function freeResponse(mp: ModalProperties, x0: number, v0: number, t: number): number {
  const { omegaN: wn, zeta: z } = mp;
  if (t < 0) return x0;
  if (Math.abs(z - 1) < CRITICAL_TOL) {
    return (x0 + (v0 + wn * x0) * t) * Math.exp(-wn * t);
  }
  if (z < 1) {
    const wd = wn * Math.sqrt(1 - z * z);
    return Math.exp(-z * wn * t) * (x0 * Math.cos(wd * t) + ((v0 + z * wn * x0) / wd) * Math.sin(wd * t));
  }
  const r = Math.sqrt(z * z - 1);
  const s1 = -wn * (z - r);
  const s2 = -wn * (z + r);
  const A = (v0 - s2 * x0) / (s1 - s2);
  const B = x0 - A;
  return A * Math.exp(s1 * t) + B * Math.exp(s2 * t);
}

export interface HarmonicSteadyState {
  /** frequency ratio r = Ω/ωₙ */
  r: number;
  /** dynamic amplification factor X / (F₀/k) */
  daf: number;
  /** steady-state amplitude [m] */
  amplitude: number;
  /** phase lag of x behind F [rad], 0..π */
  phase: number;
}

/** Steady-state response to F₀ sin(Ωt). */
export function harmonicSteadyState(mp: ModalProperties, k: number, F0: number, Omega: number): HarmonicSteadyState {
  const r = Omega / mp.omegaN;
  const z = mp.zeta;
  const denom = Math.hypot(1 - r * r, 2 * z * r);
  const daf = 1 / denom;
  return { r, daf, amplitude: (F0 / k) * daf, phase: Math.atan2(2 * z * r, 1 - r * r) };
}

/** Exact response x(t) for the given load case (NaN for undamped exact resonance). */
export function exactResponse(p: SDOFParams, mp: ModalProperties, t: number, loadStart: number, pulse: number): number {
  const xFree = freeResponse(mp, p.x0, p.v0, t);
  const xst = p.F0 / p.stiffness;
  // response to a unit step from rest at τ = 0:  xst · (1 − g(τ)), g = free response with x=1, v=0
  const stepFromRest = (tau: number) => (tau <= 0 ? 0 : xst * (1 - freeResponse(mp, 1, 0, tau)));
  switch (p.load) {
    case 'free':
      return xFree;
    case 'step':
      return xFree + stepFromRest(t - loadStart);
    case 'impulse':
      return xFree + stepFromRest(t - loadStart) - stepFromRest(t - loadStart - pulse);
    case 'harmonic': {
      const W = TWO_PI * p.forcingFreq;
      if (mp.zeta === 0 && Math.abs(W - mp.omegaN) < 1e-9 * mp.omegaN) return NaN;
      const ss = harmonicSteadyState(mp, p.stiffness, p.F0, W);
      const xp = (tt: number) => ss.amplitude * Math.sin(W * tt - ss.phase);
      const xp0 = -ss.amplitude * Math.sin(ss.phase);
      const vp0 = ss.amplitude * W * Math.cos(ss.phase);
      return xp(t) + freeResponse(mp, p.x0 - xp0, p.v0 - vp0, t);
    }
  }
}

export type SDOFChannel = 'x' | 'v' | 'a' | 'F' | 'kinetic' | 'potential' | 'dissipated' | 'work' | 'xExact';
const CHANNELS: readonly SDOFChannel[] = ['x', 'v', 'a', 'F', 'kinetic', 'potential', 'dissipated', 'work', 'xExact'];

export interface SDOFResult {
  series: TimeSeries<SDOFChannel>;
  modal: ModalProperties;
  staticDeflection: number;
  harmonic?: HarmonicSteadyState;
  peakDisplacement: number;
  /** max |x_num − x_exact| over the run [m] */
  maxError: number;
  /** relative closure error of the energy balance */
  energyBalanceError: number;
  /** load timing actually used (snapped to the integration grid) */
  effectiveLoadStart: number;
  effectivePulse: number;
  timeStep: number;
  diagnostics: Diagnostic[];
}

/**
 * Load value. Piecewise-constant loads are evaluated on the *step midpoint*
 * `region`, so that discontinuities placed on grid points are resolved exactly
 * by RK4 (all four stages of a step see the same load level).
 */
function makeLoad(p: SDOFParams, loadStart: number, pulse: number) {
  const W = TWO_PI * p.forcingFreq;
  return (t: number, region: number): number => {
    switch (p.load) {
      case 'free':
        return 0;
      case 'harmonic':
        return p.F0 * Math.sin(W * t);
      case 'step':
        return region >= loadStart ? p.F0 : 0;
      case 'impulse':
        return region >= loadStart && region < loadStart + pulse ? p.F0 : 0;
    }
  };
}

export function simulateSDOF(p: SDOFParams): SDOFResult {
  const diagnostics: Diagnostic[] = [];
  const { mass: m, stiffness: k, damping: c } = p;
  const mp = modalProperties(m, k, c);
  const xst = p.F0 / k;

  // --- step size selection ---------------------------------------------------
  const lambdaMax = mp.zeta > 1 ? mp.omegaN * (mp.zeta + Math.sqrt(mp.zeta * mp.zeta - 1)) : mp.omegaN;
  let h = Math.min(mp.periodN / 400, 0.25 / lambdaMax);
  if (p.load === 'harmonic' && p.forcingFreq > 0) h = Math.min(h, 1 / (p.forcingFreq * 200));
  if (p.load === 'impulse') h = Math.min(h, p.pulseDuration / 20);
  const steps = clamp(Math.ceil(p.duration / h), 20, 500_000);
  const dt = p.duration / steps;
  if (dt * mp.omegaN > 0.1) {
    diagnostics.push(warn('Coarse time step', `ωₙ·Δt = ${(dt * mp.omegaN).toFixed(2)}. Shorten the duration for higher accuracy.`));
  }

  // snap discontinuities to the grid
  const loadStart = Math.round(p.loadStart / dt) * dt;
  const pulse = Math.max(1, Math.round(p.pulseDuration / dt)) * dt;
  const load = makeLoad(p, loadStart, pulse);

  const stride = Math.max(1, Math.ceil(steps / 8000));
  const nOut = Math.floor(steps / stride) + 1;
  const s = createSeries(CHANNELS, nOut, dt * stride);

  // Augmented state [x, v, E_diss, W_ext]: the energy integrals are integrated
  // with the same RK4 scheme, so the energy balance closes to RK4 accuracy.
  let region = 0.5 * dt;
  const f = (t: number, y: Float64Array, out: Float64Array) => {
    const F = load(t, region);
    out[0] = y[1];
    out[1] = (F - c * y[1] - k * y[0]) / m;
    out[2] = c * y[1] * y[1];
    out[3] = F * y[1];
  };

  const E0 = 0.5 * m * p.v0 * p.v0 + 0.5 * k * p.x0 * p.x0;
  let maxError = 0;
  let peak = 0;
  let balanceAbs = 0;
  let energyScale = E0;

  integrateRK4(f, [p.x0, p.v0, 0, 0], 0, dt, steps, (i, t, y) => {
    const [x, v, dissipated, work] = y;
    region = t + 0.5 * dt; // midpoint of the next step

    const ke = 0.5 * m * v * v;
    const pe = 0.5 * k * x * x;
    energyScale = Math.max(energyScale, Math.abs(work), dissipated, ke + pe);
    balanceAbs = Math.max(balanceAbs, Math.abs(ke + pe + dissipated - E0 - work));
    const xe = exactResponse(p, mp, t, loadStart, pulse);
    if (Number.isFinite(xe)) maxError = Math.max(maxError, Math.abs(x - xe));
    peak = Math.max(peak, Math.abs(x));

    if (i % stride === 0) {
      const j = i / stride;
      const F = load(t, region);
      s.ch.x[j] = x;
      s.ch.v[j] = v;
      s.ch.F[j] = F;
      s.ch.a[j] = (F - c * v - k * x) / m;
      s.ch.kinetic[j] = ke;
      s.ch.potential[j] = pe;
      s.ch.dissipated[j] = dissipated;
      s.ch.work[j] = work;
      s.ch.xExact[j] = xe;
    }
  });
  const balanceErr = energyScale > 0 ? balanceAbs / energyScale : 0;

  const result: SDOFResult = {
    series: s,
    modal: mp,
    staticDeflection: xst,
    peakDisplacement: peak,
    maxError,
    energyBalanceError: balanceErr,
    effectiveLoadStart: loadStart,
    effectivePulse: pulse,
    timeStep: dt,
    diagnostics,
  };

  if (p.load === 'harmonic') {
    result.harmonic = harmonicSteadyState(mp, k, p.F0, TWO_PI * p.forcingFreq);
    if (mp.zeta < 0.02 && Math.abs(result.harmonic.r - 1) < 0.03) {
      diagnostics.push(warn('Near undamped resonance', 'With (almost) no damping the amplitude grows linearly in time. Real structures would yield, crack or behave non-linearly long before.'));
    }
  }
  if (p.load === 'impulse' && pulse / mp.periodN < 0.1) {
    diagnostics.push(info('Short pulse ≈ ideal impulse', `t_d / Tₙ = ${(pulse / mp.periodN).toFixed(3)}. The response approaches I/(m·ω_d)·e^{−ζωₙt}·sin(ω_d t) with I = F₀·t_d.`));
  }
  if ((p.load === 'step' || p.load === 'impulse') && p.loadStart > p.duration) {
    diagnostics.push(warn('Load starts after the end of the simulation', 'Increase the duration or reduce the load start time.'));
  }
  if (mp.fN > 6) {
    diagnostics.push(info('Fast oscillation', `fₙ = ${mp.fN.toFixed(1)} Hz is high relative to the 60 Hz display rate. Lower the playback speed to avoid stroboscopic (aliasing) effects in the animation.`));
  }
  if (maxError > 1e-4 * Math.max(peak, 1e-9) && maxError > 1e-9) {
    diagnostics.push(warn('Numerical deviation', `max |x_num − x_exact| = ${maxError.toExponential(2)} m.`));
  }
  return result;
}
