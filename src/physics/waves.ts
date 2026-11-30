import { DEG, TWO_PI } from './core/math';
import { error, info, warn, type Diagnostic } from './core/validation';

/* ═════════════════════════════════════════════════════════════════════════
 * Harmonic travelling waves in a linear, non-dispersive, lossless 1-D medium.
 *   y(x, t) = A sin(k x ∓ ω t + φ),   k = 2π/λ,  ω = 2πf,  v = ω/k = f λ
 * ═════════════════════════════════════════════════════════════════════════ */

export type WaveKind = 'transverse' | 'longitudinal';
export type DerivedQuantity = 'speed' | 'wavelength' | 'frequency';
export type Direction = 'right' | 'left';

export interface WaveParams {
  kind: WaveKind;
  /** which of v, λ, f follows from the other two (v = f·λ) */
  derive: DerivedQuantity;
  /** amplitude [m] */
  amplitude: number;
  /** frequency [Hz] */
  frequency: number;
  /** wavelength [m] */
  wavelength: number;
  /** propagation speed [m/s] */
  speed: number;
  /** phase constant [deg] */
  phaseDeg: number;
  direction: Direction;
  /** visible length of the medium [m] */
  window: number;
  /** rest position of the tracked particle [m] */
  probe: number;
  /** simulated time span [s] */
  duration: number;
}

export const WAVE_DEFAULTS: WaveParams = {
  kind: 'transverse',
  derive: 'speed',
  amplitude: 0.15,
  frequency: 0.5,
  wavelength: 4,
  speed: 2,
  phaseDeg: 0,
  direction: 'right',
  window: 12,
  probe: 3,
  duration: 30,
};

export interface ResolvedWave {
  A: number;
  f: number;
  lambda: number;
  v: number;
  k: number;
  omega: number;
  T: number;
  phi: number;
  /** +1 → travelling towards +x, −1 → towards −x */
  dir: 1 | -1;
}

/** Applies v = f·λ to obtain the derived quantity. */
export function resolveWave(p: WaveParams): ResolvedWave {
  let { frequency: f, wavelength: lambda, speed: v } = p;
  if (p.derive === 'speed') v = f * lambda;
  else if (p.derive === 'wavelength') lambda = v / f;
  else f = v / lambda;
  return { A: p.amplitude, f, lambda, v, k: TWO_PI / lambda, omega: TWO_PI * f, T: 1 / f, phi: p.phaseDeg * DEG, dir: p.direction === 'right' ? 1 : -1 };
}

/** Displacement of the particle with rest position x at time t. */
export function waveDisplacement(w: ResolvedWave, x: number, t: number): number {
  return w.A * Math.sin(w.k * x - w.dir * w.omega * t + w.phi);
}

/** Particle velocity ∂y/∂t. */
export function waveVelocity(w: ResolvedWave, x: number, t: number): number {
  return -w.dir * w.omega * w.A * Math.cos(w.k * x - w.dir * w.omega * t + w.phi);
}

export function waveDiagnostics(p: WaveParams, w: ResolvedWave): Diagnostic[] {
  const d: Diagnostic[] = [];
  const kA = w.k * w.A;
  if (p.kind === 'longitudinal') {
    if (kA >= 1) d.push(error('Particles overtake each other', `kA = ${kA.toFixed(2)} ≥ 1: the strain ∂ξ/∂x would exceed 100 %, which is unphysical. Reduce the amplitude or increase the wavelength.`));
    else if (kA > 0.3) d.push(warn('Large strain', `kA = ${kA.toFixed(2)}. Linear acoustics assumes small strains (kA ≪ 1).`));
  } else if (kA > 0.3) {
    d.push(warn('Large slope', `Maximum slope kA = ${kA.toFixed(2)}. The linear wave equation assumes small slopes (kA ≪ 1).`));
  }
  if (w.f > 8) d.push(info('Fast oscillation', `f = ${w.f.toFixed(1)} Hz. Lower the playback speed to see the motion without aliasing.`));
  if (w.lambda > 4 * p.window) d.push(info('Wavelength much longer than the window', 'Increase the window length to see a full wavelength.'));
  if (w.lambda < p.window / 60) d.push(warn('Wavelength very short', 'The wave is under-resolved by the drawing. Reduce the window length.'));
  return d;
}

/* ═════════════════════════════════════════════════════════════════════════
 * Superposition / interference of several harmonic waves
 * ═════════════════════════════════════════════════════════════════════════ */

export interface WaveComponent {
  A: number;
  f: number;
  phi: number;
  dir: 1 | -1;
}

export interface InterferenceParams {
  mode: '1d' | '2d';
  count: '2' | '3';
  /** propagation speed of the medium [m/s] */
  speed: number;
  A1: number;
  f1: number;
  phi1Deg: number;
  dir1: Direction;
  A2: number;
  f2: number;
  phi2Deg: number;
  dir2: Direction;
  A3: number;
  f3: number;
  phi3Deg: number;
  dir3: Direction;
  /** source separation for the 2-D view [m] */
  separation: number;
  window: number;
  duration: number;
}

export const INTERFERENCE_DEFAULTS: InterferenceParams = {
  mode: '1d',
  count: '2',
  speed: 3,
  A1: 0.2,
  f1: 0.5,
  phi1Deg: 0,
  dir1: 'right',
  A2: 0.2,
  f2: 0.5,
  phi2Deg: 90,
  dir2: 'right',
  A3: 0.1,
  f3: 1,
  phi3Deg: 0,
  dir3: 'right',
  separation: 3,
  window: 12,
  duration: 40,
};

export function interferenceComponents(p: InterferenceParams): WaveComponent[] {
  const c: WaveComponent[] = [
    { A: p.A1, f: p.f1, phi: p.phi1Deg * DEG, dir: p.dir1 === 'right' ? 1 : -1 },
    { A: p.A2, f: p.f2, phi: p.phi2Deg * DEG, dir: p.dir2 === 'right' ? 1 : -1 },
  ];
  if (p.count === '3') c.push({ A: p.A3, f: p.f3, phi: p.phi3Deg * DEG, dir: p.dir3 === 'right' ? 1 : -1 });
  return c;
}

export function componentDisplacement(c: WaveComponent, v: number, x: number, t: number): number {
  const omega = TWO_PI * c.f;
  return c.A * Math.sin((omega / v) * x - c.dir * omega * t + c.phi);
}

export function superpose(cs: WaveComponent[], v: number, x: number, t: number): number {
  let y = 0;
  for (const c of cs) y += componentDisplacement(c, v, x, t);
  return y;
}

/** Resultant amplitude of two equal-frequency, co-propagating waves with phase difference Δφ. */
export function resultantAmplitude(A1: number, A2: number, dphi: number): number {
  return Math.sqrt(Math.max(0, A1 * A1 + A2 * A2 + 2 * A1 * A2 * Math.cos(dphi)));
}

/** Phase difference wrapped to [0°, 180°] — the quantity that decides the interference type. */
export function phaseDifferenceDeg(phi1: number, phi2: number): number {
  let d = Math.abs(((phi2 - phi1) / DEG) % 360);
  if (d > 180) d = 360 - d;
  return d;
}

export type InterferenceKind = 'constructive' | 'destructive' | 'partial';

export function classify(dphiDeg: number): InterferenceKind {
  if (dphiDeg < 10) return 'constructive';
  if (dphiDeg > 170) return 'destructive';
  return 'partial';
}

/** 2-D field of two coherent point sources at (±d/2, 0) with cylindrical spreading 1/√r. */
export function twoSourceField(p: InterferenceParams, x: number, y: number, t: number): number {
  const k = (TWO_PI * p.f1) / p.speed;
  const w = TWO_PI * p.f1;
  const r1 = Math.hypot(x + p.separation / 2, y);
  const r2 = Math.hypot(x - p.separation / 2, y);
  const r0 = 0.25;
  return (
    (p.A1 / Math.sqrt(Math.max(r1, r0))) * Math.sin(k * r1 - w * t + p.phi1Deg * DEG) +
    (p.A2 / Math.sqrt(Math.max(r2, r0))) * Math.sin(k * r2 - w * t + p.phi2Deg * DEG)
  );
}

export interface InterferenceAnalysis {
  lambdas: number[];
  periods: number[];
  /** same frequency and direction for the first two waves */
  coherentPair: boolean;
  dphiDeg: number;
  kind: InterferenceKind;
  resultant: number;
  /** |f1 − f2| when both travel the same way with different frequencies */
  beatFrequency: number;
  /** waves 1 and 2 have equal f but opposite directions → standing wave */
  standing: boolean;
  /** maximum possible |y| (sum of amplitudes) */
  maxPossible: number;
  /** number of nodal (destructive) lines between two in-phase 2-D sources */
  nodalLines: number;
  diagnostics: Diagnostic[];
}

export function analyseInterference(p: InterferenceParams): InterferenceAnalysis {
  // the 2-D view uses two coherent sources at the frequency of wave 1
  const cs = p.mode === '2d' ? interferenceComponents({ ...p, count: '2', f2: p.f1, dir2: p.dir1 }) : interferenceComponents(p);
  const d: Diagnostic[] = [];
  const [a, b] = cs;
  const sameF = Math.abs(a.f - b.f) < 1e-9;
  const dphiDeg = phaseDifferenceDeg(a.phi, b.phi);
  const coherentPair = sameF && a.dir === b.dir;
  const lambdas = cs.map((c) => p.speed / c.f);
  const lambda1 = lambdas[0];
  // in-phase sources: nodal lines where |Δr| = (m + ½)λ < d
  const effDphi = ((p.phi2Deg - p.phi1Deg) * DEG) / TWO_PI; // shift in units of λ
  let nodal = 0;
  for (let m = -50; m <= 50; m++) if (Math.abs((m + 0.5 - effDphi) * lambda1) < p.separation) nodal++;
  for (const c of p.mode === '1d' ? cs : []) {
    const kA = ((TWO_PI * c.f) / p.speed) * c.A;
    if (kA > 0.3) {
      d.push(warn('Large slope', 'One of the waves has kA > 0.3; linear superposition assumes small amplitudes.'));
      break;
    }
  }
  if (p.mode === '2d') d.push(info('2-D view', 'Both sources use the frequency of wave 1; amplitudes and phases of waves 1 and 2. Amplitude decays as 1/√r (circular waves on a surface).'));
  return {
    lambdas,
    periods: cs.map((c) => 1 / c.f),
    coherentPair,
    dphiDeg,
    kind: classify(dphiDeg),
    resultant: resultantAmplitude(a.A, b.A, (dphiDeg * Math.PI) / 180),
    beatFrequency: !sameF && a.dir === b.dir ? Math.abs(a.f - b.f) : 0,
    standing: sameF && a.dir !== b.dir,
    maxPossible: cs.reduce((s, c) => s + c.A, 0),
    nodalLines: nodal,
    diagnostics: d,
  };
}

/* ═════════════════════════════════════════════════════════════════════════
 * Standing waves on a string
 * ═════════════════════════════════════════════════════════════════════════ */

export type Boundary = 'fixed-fixed' | 'fixed-free' | 'free-free';

export interface StandingParams {
  /** string length [m] */
  length: number;
  /** tension [N] */
  tension: number;
  /** linear mass density [kg/m] */
  mu: number;
  boundary: Boundary;
  /** mode number n ≥ 1 */
  mode: number;
  /** antinode amplitude [m] */
  amplitude: number;
  duration: number;
}

export const STANDING_DEFAULTS: StandingParams = {
  length: 4,
  tension: 20,
  mu: 0.5,
  boundary: 'fixed-fixed',
  mode: 3,
  amplitude: 0.1,
  duration: 30,
};

export interface StandingMode {
  v: number;
  k: number;
  lambda: number;
  f: number;
  omega: number;
  /** fundamental frequency of this boundary type [Hz] */
  f1: number;
  /** positions of nodes and antinodes [m] */
  nodes: number[];
  antinodes: number[];
  /** mode shape (−1…1) */
  shape: (x: number) => number;
  /** frequency of mode m for the current string [Hz] */
  freqOf: (m: number) => number;
  diagnostics: Diagnostic[];
}

/** Wavenumber of mode n for each boundary type. */
export function modeWavenumber(boundary: Boundary, n: number, L: number): number {
  return boundary === 'fixed-free' ? ((2 * n - 1) * Math.PI) / (2 * L) : (n * Math.PI) / L;
}

export function standingMode(p: StandingParams): StandingMode {
  const L = p.length;
  const n = Math.max(1, Math.round(p.mode));
  const v = Math.sqrt(p.tension / p.mu);
  const k = modeWavenumber(p.boundary, n, L);
  const shape = p.boundary === 'free-free' ? (x: number) => Math.cos(k * x) : (x: number) => Math.sin(k * x);
  const nodes: number[] = [];
  const antinodes: number[] = [];
  // sin(kx) = 0 at kx = mπ; cos(kx) = 0 at kx = (m+½)π; extrema shifted by π/2
  const off = p.boundary === 'free-free' ? 0.5 : 0;
  for (let m = 0; m <= 4 * n + 2; m++) {
    const xn = ((m + off) * Math.PI) / k;
    const xa = ((m + 0.5 - off) * Math.PI) / k;
    if (xn <= L * (1 + 1e-9)) nodes.push(Math.min(xn, L));
    if (xa <= L * (1 + 1e-9)) antinodes.push(Math.min(xa, L));
  }
  const freqOf = (m: number) => (v * modeWavenumber(p.boundary, m, L)) / TWO_PI;
  const f = freqOf(n);
  const d: Diagnostic[] = [];
  if (k * p.amplitude > 0.3) d.push(warn('Large slope', `kA = ${(k * p.amplitude).toFixed(2)}. The string equation assumes small slopes; the tension would no longer be constant.`));
  if (f > 8) d.push(info('Fast oscillation', `f = ${f.toFixed(1)} Hz. Use a slower playback speed (e.g. 0.05×) to follow the motion.`));
  if (p.boundary === 'free-free') d.push(info('Free ends', 'A free end of a string is an idealisation (a massless ring sliding on a frictionless rod). The same mode shapes describe sound in an open pipe.'));
  return { v, k, lambda: TWO_PI / k, f, omega: TWO_PI * f, f1: freqOf(1), nodes, antinodes, shape, freqOf, diagnostics: d };
}

export function standingDisplacement(m: StandingMode, A: number, x: number, t: number): number {
  return A * m.shape(x) * Math.cos(m.omega * t);
}
