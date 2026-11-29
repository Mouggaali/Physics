import { integrateRK4 } from './core/integrators';
import { DEG, TWO_PI, clamp, ellipticK } from './core/math';
import { createSeries, type TimeSeries } from './core/series';
import { info, warn, type Diagnostic } from './core/validation';

/**
 * Simple (mathematical) pendulum with linear viscous damping on the bob:
 *
 *   m L² θ̈ = −m g L sin θ − c L² θ̇     ⇒     θ̈ = −(g/L) sin θ − (c/m) θ̇
 *
 * The full non-linear equation is integrated (no small-angle approximation).
 * Assumptions: point mass, massless rigid rod, fixed pivot without friction,
 * damping force proportional to the bob velocity (c in kg/s).
 */
export interface PendulumParams {
  /** rod length [m] */
  length: number;
  /** bob mass [kg] */
  mass: number;
  /** initial angle [deg] */
  theta0Deg: number;
  /** initial angular velocity [rad/s] */
  omega0: number;
  /** gravitational acceleration [m/s²] */
  g: number;
  /** viscous damping coefficient [kg/s] */
  damping: number;
  /** simulated time span [s] */
  duration: number;
}

export const PENDULUM_DEFAULTS: PendulumParams = {
  length: 1.5,
  mass: 1,
  theta0Deg: 40,
  omega0: 0,
  g: 9.81,
  damping: 0.05,
  duration: 30,
};

export type PendulumChannel = 'theta' | 'omega' | 'alpha' | 'kinetic' | 'potential' | 'total' | 'dissipated';
const CHANNELS: readonly PendulumChannel[] = ['theta', 'omega', 'alpha', 'kinetic', 'potential', 'total', 'dissipated'];

export interface PendulumResult {
  series: TimeSeries<PendulumChannel>;
  /** small-angle natural angular frequency √(g/L) [rad/s] */
  omegaSmall: number;
  /** small-angle period 2π√(L/g) [s] */
  periodSmall: number;
  /** exact undamped period for the initial amplitude [s] (NaN if the pendulum rotates over the top) */
  periodExact: number;
  /** period of the first full cycle of the numerical solution (upward zero crossings) [s] */
  periodMeasured: number;
  /** equivalent damping ratio (linearised) ζ = c / (2 m ω₀) */
  zeta: number;
  qualityFactor: number;
  initialEnergy: number;
  /** max |E + E_diss − E₀| / E₀ — a measure of the integration error */
  energyError: number;
  /** true if the initial energy exceeds 2mgL (the bob goes over the top) */
  rotates: boolean;
  timeStep: number;
  diagnostics: Diagnostic[];
}

/** Exact period of the undamped pendulum released from rest at amplitude θ₀. */
export function exactPeriod(lengthM: number, g: number, amplitudeRad: number): number {
  const k = Math.sin(Math.abs(amplitudeRad) / 2);
  return 4 * Math.sqrt(lengthM / g) * ellipticK(k);
}

export function simulatePendulum(p: PendulumParams): PendulumResult {
  const diagnostics: Diagnostic[] = [];
  const w0 = Math.sqrt(p.g / p.length);
  const T0 = TWO_PI / w0;
  const cm = p.damping / p.mass;
  const theta0 = p.theta0Deg * DEG;

  // Step size: ≥ 1000 steps per small-angle period, bounded by damping rate.
  const h = Math.min(T0 / 1000, 2e-3, cm > 0 ? 0.05 / cm : Infinity);
  const steps = clamp(Math.ceil(p.duration / h), 10, 400_000);
  const dt = p.duration / steps;

  // store at most ~6000 samples, integrate on the fine grid
  const stride = Math.max(1, Math.ceil(steps / 6000));
  const nOut = Math.floor(steps / stride) + 1;
  const s = createSeries(CHANNELS, nOut, dt * stride);

  const mL2 = p.mass * p.length * p.length;
  const mgL = p.mass * p.g * p.length;
  const E0 = 0.5 * mL2 * p.omega0 * p.omega0 + mgL * (1 - Math.cos(theta0));
  let dissipated = 0;
  let prevOmega = p.omega0;
  let energyError = 0;
  const crossings: number[] = [];
  let prevTheta = theta0;

  integrateRK4(
    (_t, y, out) => {
      out[0] = y[1];
      out[1] = -(w0 * w0) * Math.sin(y[0]) - cm * y[1];
    },
    [theta0, p.omega0],
    0,
    dt,
    steps,
    (i, t, y) => {
      const th = y[0];
      const om = y[1];
      if (i > 0) {
        // P_diss = c L² ω²  (trapezoidal rule)
        dissipated += 0.5 * dt * p.damping * p.length * p.length * (om * om + prevOmega * prevOmega);
        // upward zero crossing of θ (−→+), linear interpolation
        if (prevTheta < 0 && th >= 0) crossings.push(t - dt + (dt * -prevTheta) / (th - prevTheta));
      }
      prevOmega = om;
      prevTheta = th;
      const ke = 0.5 * mL2 * om * om;
      const pe = mgL * (1 - Math.cos(th));
      if (E0 > 0) energyError = Math.max(energyError, Math.abs(ke + pe + dissipated - E0) / E0);
      if (i % stride === 0) {
        const j = i / stride;
        s.ch.theta[j] = th;
        s.ch.omega[j] = om;
        s.ch.alpha[j] = -(w0 * w0) * Math.sin(th) - cm * om;
        s.ch.kinetic[j] = ke;
        s.ch.potential[j] = pe;
        s.ch.total[j] = ke + pe;
        s.ch.dissipated[j] = dissipated;
      }
    },
  );

  let periodMeasured = NaN;
  if (crossings.length >= 2) {
    // first cycle: comparable with the exact period for the initial amplitude
    periodMeasured = crossings[1] - crossings[0];
  }

  const rotates = E0 >= 2 * mgL;
  const periodExact = p.omega0 === 0 && !rotates ? exactPeriod(p.length, p.g, theta0) : NaN;
  const zeta = cm / (2 * w0);

  const amp = Math.abs(p.theta0Deg);
  if (amp > 15) {
    const dev = ((exactPeriod(p.length, p.g, theta0) / T0 - 1) * 100).toFixed(1);
    diagnostics.push(info('Beyond the small-angle regime', `At θ₀ = ${amp.toFixed(0)}° the period is ${dev} % longer than 2π√(L/g). The simulation solves the full non-linear equation, so this is captured exactly.`));
  }
  if (rotates) {
    diagnostics.push(warn('Pendulum goes over the top', 'The initial energy exceeds 2mgL: the motion is a rotation, not an oscillation. The period formulas do not apply.'));
  }
  if (zeta >= 1) {
    diagnostics.push(info('Overdamped', `ζ ≈ ${zeta.toFixed(2)} ≥ 1 — the pendulum creeps back to equilibrium without oscillating.`));
  }
  if (energyError > 1e-4) {
    diagnostics.push(warn('Numerical energy error', `The energy balance closes only to ${(energyError * 100).toExponential(1)} %. Reduce the duration or extreme parameters.`));
  }

  return {
    series: s,
    omegaSmall: w0,
    periodSmall: T0,
    periodExact,
    periodMeasured,
    zeta,
    qualityFactor: zeta > 0 ? 1 / (2 * zeta) : Infinity,
    initialEnergy: E0,
    energyError,
    rotates,
    timeStep: dt,
    diagnostics,
  };
}
