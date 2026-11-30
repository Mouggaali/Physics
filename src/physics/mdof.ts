import { integrateRK4 } from './core/integrators';
import { jacobiEigen, solve, zeros, type Matrix } from './core/linalg';
import { TWO_PI, clamp } from './core/math';
import { createSeries, type TimeSeries } from './core/series';
import { info, warn, type Diagnostic } from './core/validation';
import { exactResponse, modalProperties, type SDOFParams } from './sdof';

/**
 * Multi-degree-of-freedom shear building / spring–mass chain fixed at the base:
 *
 *     M ü + C u̇ + K u = −M ι a_g(t)          (u relative to the ground)
 *
 * Masses m₁…mₙ (from the base up), storey stiffnesses k₁…kₙ (k₁ connects m₁ to
 * the ground). Classical (modal) damping with the same ratio ζ in every mode.
 * The response is obtained by exact modal superposition and cross-checked
 * against direct RK4 integration of the coupled equations.
 */
export type MDOFExcitation = 'mode' | 'release' | 'ground';

export interface MDOFParams {
  n: number;
  m1: number; m2: number; m3: number; m4: number; m5: number; m6: number;
  k1: number; k2: number; k3: number; k4: number; k5: number; k6: number;
  /** modal damping ratio [–] */
  zeta: number;
  excitation: MDOFExcitation;
  /** mode excited by the 'mode' initial condition */
  modeNo: number;
  /** initial top displacement [m] */
  x0: number;
  /** ground acceleration amplitude [m/s²] */
  groundAcc: number;
  /** ground excitation frequency [Hz] */
  groundFreq: number;
  duration: number;
}

export const MDOF_DEFAULTS: MDOFParams = {
  n: 3,
  m1: 1000, m2: 1000, m3: 1000, m4: 1000, m5: 1000, m6: 1000,
  k1: 4e5, k2: 4e5, k3: 4e5, k4: 4e5, k5: 4e5, k6: 4e5,
  zeta: 0.02,
  excitation: 'mode',
  modeNo: 1,
  x0: 0.05,
  groundAcc: 1,
  groundFreq: 1.5,
  duration: 12,
};

export const MAX_DOF = 6;

export function massesOf(p: MDOFParams): number[] {
  return [p.m1, p.m2, p.m3, p.m4, p.m5, p.m6].slice(0, p.n);
}
export function stiffnessesOf(p: MDOFParams): number[] {
  return [p.k1, p.k2, p.k3, p.k4, p.k5, p.k6].slice(0, p.n);
}

export function stiffnessMatrix(k: number[]): Matrix {
  const n = k.length;
  const K = zeros(n);
  for (let i = 0; i < n; i++) {
    K[i][i] = k[i] + (i + 1 < n ? k[i + 1] : 0);
    if (i + 1 < n) K[i][i + 1] = K[i + 1][i] = -k[i + 1];
  }
  return K;
}

export interface Modes {
  /** circular frequencies ω_j [rad/s], ascending */
  omega: number[];
  freq: number[];
  period: number[];
  /** mass-normalised mode shapes: phi[j][i] = component i of mode j, φⱼᵀMφⱼ = 1 */
  phi: number[][];
  /** participation factors Γⱼ = φⱼᵀ M ι */
  gamma: number[];
  /** effective modal mass Γⱼ² [kg] and its ratio to the total mass */
  effMass: number[];
  effRatio: number[];
}

/** Solves K φ = ω² M φ for diagonal M via the symmetric form M^{-½} K M^{-½}. */
export function computeModes(m: number[], k: number[]): Modes {
  const n = m.length;
  const K = stiffnessMatrix(k);
  const s = m.map((mi) => 1 / Math.sqrt(mi));
  const A = K.map((row, i) => row.map((v, j) => s[i] * v * s[j]));
  const { values, vectors } = jacobiEigen(A);
  const total = m.reduce((a, b) => a + b, 0);
  const omega: number[] = [];
  const phi: number[][] = [];
  for (let j = 0; j < n; j++) {
    omega.push(Math.sqrt(Math.max(values[j], 0)));
    const v = vectors.map((row, i) => row[j] * s[i]);
    // sign convention: top component positive
    const sign = v[n - 1] < 0 ? -1 : 1;
    phi.push(v.map((x) => x * sign));
  }
  const gamma = phi.map((f) => f.reduce((acc, fi, i) => acc + fi * m[i], 0));
  const effMass = gamma.map((g) => g * g);
  return {
    omega,
    freq: omega.map((w) => w / TWO_PI),
    period: omega.map((w) => TWO_PI / w),
    phi,
    gamma,
    effMass,
    effRatio: effMass.map((e) => e / total),
  };
}

export interface MDOFResult {
  modes: Modes;
  /** u0…u(n−1): floor displacements, q0…: modal coordinates, ag: ground acceleration */
  series: TimeSeries<string>;
  n: number;
  /** max |u_modal − u_RK4| over all floors and times [m] */
  maxError: number;
  peak: number[];
  diagnostics: Diagnostic[];
}

/** Initial displacement vector for the free-vibration cases. */
function initialDisplacement(p: MDOFParams, m: number[], k: number[], modes: Modes): number[] {
  const n = m.length;
  if (p.excitation === 'mode') {
    const j = clamp(Math.round(p.modeNo), 1, n) - 1;
    const f = modes.phi[j];
    const top = f[n - 1] || Math.max(...f.map(Math.abs));
    return f.map((x) => (x / top) * p.x0);
  }
  if (p.excitation === 'release') {
    // statically pulled at the top and released: K u = e_top, scaled to x0
    const e = new Array(n).fill(0);
    e[n - 1] = 1;
    const u = solve(stiffnessMatrix(k), e);
    return u.map((x) => (x / u[n - 1]) * p.x0);
  }
  return new Array(n).fill(0);
}

export function simulateMDOF(p: MDOFParams): MDOFResult {
  const m = massesOf(p);
  const k = stiffnessesOf(p);
  const n = m.length;
  const modes = computeModes(m, k);
  const d: Diagnostic[] = [];
  const u0 = initialDisplacement(p, m, k, modes);
  const W = TWO_PI * p.groundFreq;

  // modal initial conditions q_j(0) = φⱼᵀ M u0
  const q0 = modes.phi.map((f) => f.reduce((s, fi, i) => s + fi * m[i] * u0[i], 0));
  const modalSdof = modes.omega.map((w, j) => {
    const sp: SDOFParams = {
      mass: 1,
      stiffness: w * w,
      damping: 2 * p.zeta * w,
      x0: q0[j],
      v0: 0,
      load: p.excitation === 'ground' ? 'harmonic' : 'free',
      F0: -modes.gamma[j] * p.groundAcc,
      forcingFreq: p.groundFreq,
      loadStart: 0,
      pulseDuration: 0,
      duration: p.duration,
    };
    return { sp, mp: modalProperties(1, w * w, 2 * p.zeta * w) };
  });

  // time grid: resolve the highest mode and the excitation
  const wMax = Math.max(...modes.omega, p.excitation === 'ground' ? W : 0);
  const hFine = Math.min(TWO_PI / wMax / 200, 0.01);
  const steps = clamp(Math.ceil(p.duration / hFine), 100, 400_000);
  const h = p.duration / steps;
  const stride = Math.max(1, Math.ceil(steps / 6000));
  const nOut = Math.floor(steps / stride) + 1;
  const keys = [...Array.from({ length: n }, (_, i) => `u${i}`), ...Array.from({ length: n }, (_, j) => `q${j}`), 'ag'];
  const s = createSeries(keys, nOut, h * stride);

  // direct integration for verification: state [u, u̇]; C = M Φ diag(2ζω) Φᵀ M
  const C = zeros(n);
  for (let j = 0; j < n; j++) {
    const c = 2 * p.zeta * modes.omega[j];
    for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) C[a][b] += m[a] * modes.phi[j][a] * c * modes.phi[j][b] * m[b];
  }
  const K = stiffnessMatrix(k);
  const ag = (t: number) => (p.excitation === 'ground' ? p.groundAcc * Math.sin(W * t) : 0);
  let maxError = 0;
  const peak = new Array(n).fill(0);
  integrateRK4(
    (t, y, out) => {
      const a = ag(t);
      for (let i = 0; i < n; i++) {
        out[i] = y[n + i];
        let f = -m[i] * a;
        for (let j = 0; j < n; j++) f -= K[i][j] * y[j] + C[i][j] * y[n + j];
        out[n + i] = f / m[i];
      }
    },
    [...u0, ...new Array(n).fill(0)],
    0,
    h,
    steps,
    (i, t, y) => {
      if (i % stride !== 0) return;
      const jOut = i / stride;
      const q = modalSdof.map(({ sp, mp }) => exactResponse(sp, mp, t, 0, 0));
      for (let fl = 0; fl < n; fl++) {
        let u = 0;
        for (let j = 0; j < n; j++) u += modes.phi[j][fl] * q[j];
        s.ch[`u${fl}`][jOut] = u;
        peak[fl] = Math.max(peak[fl], Math.abs(u));
        maxError = Math.max(maxError, Math.abs(u - y[fl]));
      }
      for (let j = 0; j < n; j++) s.ch[`q${j}`][jOut] = q[j];
      s.ch.ag[jOut] = ag(t);
    },
  );

  if (p.excitation === 'ground') {
    const near = modes.freq.findIndex((f) => Math.abs(p.groundFreq / f - 1) < 0.05);
    if (near >= 0) d.push(warn(`Excitation near mode ${near + 1}`, `f = ${p.groundFreq.toFixed(2)} Hz is within 5 % of f${near + 1} = ${modes.freq[near].toFixed(2)} Hz — resonance; the response is limited only by damping (ζ = ${(p.zeta * 100).toFixed(1)} %).`));
  }
  if (Math.max(...modes.freq) > 8) d.push(info('Fast higher modes', `The highest mode vibrates at ${Math.max(...modes.freq).toFixed(1)} Hz. Lower the playback speed to see it clearly.`));
  if (p.excitation === 'mode' && p.zeta === 0) d.push(info('Pure mode', 'Started exactly in a mode shape, the structure keeps that shape for ever: all floors move in phase at a single frequency.'));
  return { modes, series: s, n, maxError, peak, diagnostics: d };
}
