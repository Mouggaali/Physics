import { TWO_PI } from './core/math';
import { createSeries, type TimeSeries } from './core/series';
import { info, warn, type Diagnostic } from './core/validation';
import { modalProperties, simulateSDOF, type DampingRegime } from './sdof';

/**
 * Series RC, RL and RLC circuits driven by an ideal voltage source.
 *
 *   RC:  R dq/dt + q/C = V(t)
 *   RL:  L di/dt + R i = V(t)
 *   RLC: L d²q/dt² + R dq/dt + q/C = V(t)
 *
 * First-order circuits are solved in closed form. The RLC circuit is the
 * electrical twin of the mass–spring–damper (L ↔ m, R ↔ c, 1/C ↔ k, q ↔ x,
 * V ↔ F) and reuses the SDOF solver, which integrates with RK4 and checks
 * against the exact solution at every step.
 */
export type CircuitType = 'RC' | 'RL' | 'RLC';
export type SourceMode = 'step' | 'discharge' | 'ac';

export interface CircuitParams {
  circuit: CircuitType;
  source: SourceMode;
  /** resistance [Ω] */
  R: number;
  /** inductance [mH] */
  L: number;
  /** capacitance [µF] */
  C: number;
  /** source voltage (DC level, initial voltage or AC amplitude) [V] */
  V0: number;
  /** AC source frequency [Hz] */
  freq: number;
  /** simulated time [ms] */
  duration: number;
}

export const CIRCUIT_DEFAULTS: CircuitParams = {
  circuit: 'RLC',
  source: 'step',
  R: 10,
  L: 100,
  C: 100,
  V0: 10,
  freq: 50,
  duration: 120,
};

export type CircuitChannel = 'q' | 'i' | 'vS' | 'vR' | 'vL' | 'vC' | 'eC' | 'eL' | 'eR' | 'wS';
const CHANNELS: readonly CircuitChannel[] = ['q', 'i', 'vS', 'vR', 'vL', 'vC', 'eC', 'eL', 'eR', 'wS'];

export interface ACSteadyState {
  omega: number;
  /** reactances and impedance magnitude [Ω] */
  XL: number;
  XC: number;
  Z: number;
  /** current amplitude [A] */
  I: number;
  /** phase of the current relative to the source voltage [rad] (+ = leading) */
  phase: number;
  /** voltage amplitudes across each element [V] */
  VR: number;
  VL: number;
  VC: number;
  /** average power delivered by the source [W] */
  power: number;
  powerFactor: number;
}

export interface CircuitResult {
  series: TimeSeries<CircuitChannel>;
  /** time constant [s] (first-order circuits) */
  tau: number;
  /** natural frequency, damping (RLC) */
  omega0: number;
  f0: number;
  zeta: number;
  Q: number;
  regime: DampingRegime | 'first-order';
  ac?: ACSteadyState;
  /** max |numerical − exact| relative to the peak (RLC), 0 for closed forms */
  maxError: number;
  /** relative closure of the energy balance */
  energyError: number;
  diagnostics: Diagnostic[];
}

const SI = (p: CircuitParams) => ({ R: p.R, L: p.L * 1e-3, C: p.C * 1e-6, T: p.duration * 1e-3 });

/** Steady-state response of the series circuit to V0 sin(ωt). */
export function acSteadyState(p: CircuitParams): ACSteadyState {
  const { R, L, C } = SI(p);
  const w = TWO_PI * p.freq;
  const XL = p.circuit === 'RC' ? 0 : w * L;
  const XC = p.circuit === 'RL' ? 0 : 1 / (w * C);
  const X = XL - XC;
  const Z = Math.hypot(R, X);
  const I = p.V0 / Z;
  const phase = Math.atan2(-X, R); // current leads when the circuit is capacitive
  return { omega: w, XL, XC, Z, I, phase, VR: I * R, VL: I * XL, VC: I * XC, power: 0.5 * I * I * R, powerFactor: R / Z };
}

/** Source voltage at time t. */
export function sourceVoltage(p: CircuitParams, t: number): number {
  if (p.source === 'step') return t >= 0 ? p.V0 : 0;
  if (p.source === 'ac') return p.V0 * Math.sin(TWO_PI * p.freq * t);
  return 0;
}

/**
 * Exact solution of y' + y/τ = k·u(t) with u = 1 (step) or sin(ωt) (ac), y(0) = y0.
 */
function firstOrder(y0: number, tau: number, k: number, mode: SourceMode, w: number, t: number): { y: number; dy: number } {
  const e = Math.exp(-t / tau);
  if (mode === 'discharge') return { y: y0 * e, dy: (-y0 / tau) * e };
  if (mode === 'step') {
    const yInf = k * tau;
    return { y: yInf + (y0 - yInf) * e, dy: (-(y0 - yInf) / tau) * e };
  }
  const d = 1 + w * w * tau * tau;
  const yp = (k * tau * (Math.sin(w * t) - w * tau * Math.cos(w * t))) / d;
  const dyp = (k * tau * w * (Math.cos(w * t) + w * tau * Math.sin(w * t))) / d;
  const yp0 = (-k * w * tau * tau) / d;
  return { y: yp + (y0 - yp0) * e, dy: dyp - ((y0 - yp0) / tau) * e };
}

export function simulateCircuit(p: CircuitParams): CircuitResult {
  const { R, L, C, T } = SI(p);
  const d: Diagnostic[] = [];
  const w = TWO_PI * p.freq;
  const ac = p.source === 'ac' ? acSteadyState(p) : undefined;
  let tau = NaN;
  let omega0 = NaN;
  let zeta = NaN;
  let regime: CircuitResult['regime'] = 'first-order';
  let maxError = 0;
  let s: TimeSeries<CircuitChannel>;

  if (p.circuit === 'RLC') {
    const mp = modalProperties(L, 1 / C, R);
    omega0 = mp.omegaN;
    zeta = mp.zeta;
    regime = mp.regime;
    const sd = simulateSDOF({
      mass: L,
      stiffness: 1 / C,
      damping: R,
      x0: p.source === 'discharge' ? C * p.V0 : 0,
      v0: 0,
      load: p.source === 'step' ? 'step' : p.source === 'ac' ? 'harmonic' : 'free',
      F0: p.V0,
      forcingFreq: p.freq,
      loadStart: 0,
      pulseDuration: 0,
      duration: T,
    });
    const src = sd.series;
    s = createSeries(CHANNELS, src.length, src.dt);
    for (let k = 0; k < src.length; k++) {
      const q = src.ch.x[k];
      const i = src.ch.v[k];
      const vS = src.ch.F[k];
      s.ch.q[k] = q;
      s.ch.i[k] = i;
      s.ch.vS[k] = vS;
      s.ch.vR[k] = R * i;
      s.ch.vC[k] = q / C;
      s.ch.vL[k] = L * src.ch.a[k];
      s.ch.eC[k] = src.ch.potential[k];
      s.ch.eL[k] = src.ch.kinetic[k];
      s.ch.eR[k] = src.ch.dissipated[k];
      s.ch.wS[k] = src.ch.work[k];
    }
    const peak = Math.max(...Array.from(src.ch.x, Math.abs), 1e-30);
    maxError = sd.maxError / peak;
  } else {
    // first-order: state q (RC) or i (RL)
    tau = p.circuit === 'RC' ? R * C : L / R;
    const k = p.circuit === 'RC' ? p.V0 / R : p.V0 / L;
    const y0 = p.source === 'discharge' ? (p.circuit === 'RC' ? C * p.V0 : p.V0 / R) : 0;
    const resolve = Math.min(tau / 200, p.source === 'ac' ? 1 / (p.freq * 200) : Infinity);
    const n = Math.min(40000, Math.max(800, Math.ceil(T / resolve) + 1));
    const dt = T / (n - 1);
    s = createSeries(CHANNELS, n, dt);
    let eR = 0;
    let wS = 0;
    for (let j = 0; j < n; j++) {
      const t = j * dt;
      const { y, dy } = firstOrder(y0, tau, k, p.source, w, t);
      const vS = sourceVoltage(p, t);
      const i = p.circuit === 'RC' ? dy : y;
      const q = p.circuit === 'RC' ? y : NaN;
      if (j > 0) {
        const iPrev = s.ch.i[j - 1];
        eR += 0.5 * dt * R * (i * i + iPrev * iPrev);
        wS += 0.5 * dt * (vS * i + s.ch.vS[j - 1] * iPrev);
      }
      s.ch.q[j] = q;
      s.ch.i[j] = i;
      s.ch.vS[j] = vS;
      s.ch.vR[j] = R * i;
      s.ch.vC[j] = p.circuit === 'RC' ? y / C : 0;
      s.ch.vL[j] = p.circuit === 'RL' ? L * dy : 0;
      s.ch.eC[j] = p.circuit === 'RC' ? (0.5 * y * y) / C : 0;
      s.ch.eL[j] = p.circuit === 'RL' ? 0.5 * L * y * y : 0;
      s.ch.eR[j] = eR;
      s.ch.wS[j] = wS;
    }
  }

  // energy balance  E_C + E_L + E_R = E_0 + W_S
  const E0 = s.ch.eC[0] + s.ch.eL[0];
  let scale = E0;
  let err = 0;
  for (let k = 0; k < s.length; k++) {
    const lhs = s.ch.eC[k] + s.ch.eL[k] + s.ch.eR[k];
    scale = Math.max(scale, lhs, Math.abs(s.ch.wS[k]));
    err = Math.max(err, Math.abs(lhs - E0 - s.ch.wS[k]));
  }

  const f0 = omega0 / TWO_PI;
  const Q = zeta > 0 ? 1 / (2 * zeta) : Infinity;

  if (p.circuit === 'RLC' && ac && Math.abs(p.freq / f0 - 1) < 0.05 && Q > 2) {
    d.push(warn('Series resonance', `Near f₀ = ${f0.toFixed(1)} Hz the reactances cancel and the current is limited only by R. The capacitor and inductor voltages reach Q·V₀ ≈ ${(Q * p.V0).toFixed(0)} V — far above the source voltage.`));
  }
  if (p.circuit === 'RLC' && regime === 'underdamped' && p.source !== 'ac') {
    d.push(info('Ringing', `ζ = ${zeta.toFixed(3)} < 1: charge sloshes between capacitor and inductor at f_d ≈ ${(f0 * Math.sqrt(1 - zeta * zeta)).toFixed(1)} Hz before settling.`));
  }
  if (p.circuit !== 'RLC' && T < 4 * tau) d.push(info('Not yet settled', `The time constant is ${(tau * 1e3).toFixed(2)} ms; after 5τ the transient has decayed to < 1 %. Increase the duration.`));
  if (ac && 1 / p.freq > T) d.push(info('Less than one AC cycle', 'Increase the duration to see the steady-state oscillation.'));
  if (p.circuit === 'RLC' && maxError > 1e-4) d.push(warn('Numerical deviation', `The RK4 solution deviates by ${(maxError * 100).toFixed(3)} % from the exact solution.`));
  if (p.source === 'discharge' && p.circuit === 'RL') d.push(info('Inductor discharge', 'The source is replaced by a short circuit at t = 0; the current that was flowing (V₀/R) decays through the resistor. Opening the circuit instead would cause a large voltage spike across L.'));

  return {
    series: s,
    tau,
    omega0,
    f0,
    zeta,
    Q,
    regime,
    ac,
    maxError,
    energyError: scale > 0 ? err / scale : 0,
    diagnostics: d,
  };
}
