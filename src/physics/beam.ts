import { TWO_PI, clamp } from './core/math';
import { createSeries, type TimeSeries } from './core/series';
import { info, warn, type Diagnostic } from './core/validation';
import { exactResponse, modalProperties, type LoadType, type SDOFParams } from './sdof';

/**
 * Euler–Bernoulli beam, uniform cross-section:
 *
 *     EI ∂⁴w/∂x⁴ + μ ∂²w/∂t² = f(x, t)
 *
 * Solved by modal superposition with the exact analytical mode shapes:
 *   w(x,t) = Σ φₙ(x) qₙ(t),   q̈ₙ + 2ζωₙq̇ₙ + ωₙ²qₙ = φₙ(a)·F(t)
 * with mass-normalised φₙ (∫μφₙ² dx = 1) and a point load F at x = a.
 * Each modal equation is solved exactly; the only approximation is the
 * truncation to a finite number of modes, which is quantified.
 */
export type Support = 'ss' | 'cc' | 'cf' | 'cp';
export type BeamLoad = 'release' | 'step' | 'harmonic' | 'impulse';

export interface BeamParams {
  /** span [m] */
  length: number;
  /** Young's modulus [GPa] */
  E: number;
  /** second moment of area [cm⁴] */
  I: number;
  /** mass per unit length [kg/m] */
  mu: number;
  support: Support;
  load: BeamLoad;
  /** point-load magnitude [kN] */
  F0: number;
  /** load position as a fraction of the span [–] */
  loadPos: number;
  /** excitation frequency for harmonic loading [Hz] */
  forcingFreq: number;
  /** duration of the rectangular impulse [ms] */
  pulseMs: number;
  /** modal damping ratio [–] */
  zeta: number;
  /** number of modes in the superposition */
  modes: number;
  /** response probe position as a fraction of the span [–] */
  probePos: number;
  duration: number;
}

export const BEAM_DEFAULTS: BeamParams = {
  length: 8,
  E: 210,
  I: 8356,
  mu: 42.2,
  support: 'ss',
  load: 'release',
  F0: 10,
  loadPos: 0.5,
  forcingFreq: 15,
  pulseMs: 2,
  zeta: 0.02,
  modes: 6,
  probePos: 0.5,
  duration: 1,
};

export const SUPPORT_LABEL: Record<Support, string> = {
  ss: 'Simply supported',
  cc: 'Clamped–clamped',
  cf: 'Cantilever',
  cp: 'Clamped–pinned',
};

/** Characteristic functions divided by cosh(βL) so they stay bounded. */
function charFn(support: Support, b: number): number {
  switch (support) {
    case 'ss':
      return Math.sin(b);
    case 'cc':
      return Math.cos(b) - 1 / Math.cosh(b);
    case 'cf':
      return Math.cos(b) + 1 / Math.cosh(b);
    case 'cp':
      return Math.sin(b) - Math.cos(b) * Math.tanh(b);
  }
}

/** First `count` roots βₙL of the frequency equation. */
export function betaL(support: Support, count: number): number[] {
  if (support === 'ss') return Array.from({ length: count }, (_, i) => (i + 1) * Math.PI);
  const roots: number[] = [];
  const step = 0.01;
  let a = 0.5;
  let fa = charFn(support, a);
  while (roots.length < count && a < 200) {
    const b = a + step;
    const fb = charFn(support, b);
    if (fa === 0 || fa * fb < 0) {
      let lo = a;
      let hi = b;
      let flo = fa;
      for (let i = 0; i < 80; i++) {
        const mid = 0.5 * (lo + hi);
        const fm = charFn(support, mid);
        if (flo * fm <= 0) hi = mid;
        else {
          lo = mid;
          flo = fm;
        }
      }
      roots.push(0.5 * (lo + hi));
    }
    a = b;
    fa = fb;
  }
  return roots;
}

/**
 * Un-normalised mode shape. For clamped (x = 0) cases:
 *   φ = cosh βx − cos βx − σ (sinh βx − sin βx)
 * evaluated in a cancellation-free form using 1 − σ computed analytically.
 */
function rawShape(support: Support, bL: number, L: number): (x: number) => number {
  const beta = bL / L;
  if (support === 'ss') return (x) => Math.sin(beta * x);
  const s = Math.sin(bL);
  const c = Math.cos(bL);
  const sh = Math.sinh(bL);
  const em = Math.exp(-bL);
  let sigma: number;
  let oneMinusSigma: number;
  if (support === 'cf') {
    sigma = (Math.cosh(bL) + c) / (sh + s);
    oneMinusSigma = (-em + s - c) / (sh + s);
  } else {
    sigma = (Math.cosh(bL) - c) / (sh - s);
    oneMinusSigma = (-em - s + c) / (sh - s);
  }
  return (x) => {
    const bx = beta * x;
    // cosh βx − σ sinh βx = ½(1−σ)e^{βx} + ½(1+σ)e^{−βx}
    return 0.5 * oneMinusSigma * Math.exp(bx) + 0.5 * (1 + sigma) * Math.exp(-bx) - Math.cos(bx) + sigma * Math.sin(bx);
  };
}

export interface BeamMode {
  bL: number;
  omega: number;
  freq: number;
  /** mass-normalised shape φ(x) [1/√kg] */
  phi: (x: number) => number;
}

export function beamModes(p: Pick<BeamParams, 'length' | 'E' | 'I' | 'mu' | 'support'>, count: number): BeamMode[] {
  const L = p.length;
  const EI = p.E * 1e9 * p.I * 1e-8;
  const roots = betaL(p.support, count);
  return roots.map((bL) => {
    const raw = rawShape(p.support, bL, L);
    // ∫₀ᴸ μ φ² dx by composite Simpson (exact value for 'ss': μL/2)
    let norm: number;
    if (p.support === 'ss') norm = (p.mu * L) / 2;
    else {
      const N = 2000;
      const h = L / N;
      let sum = raw(0) ** 2 + raw(L) ** 2;
      for (let i = 1; i < N; i++) sum += (i % 2 ? 4 : 2) * raw(i * h) ** 2;
      norm = (p.mu * sum * h) / 3;
    }
    const scale = 1 / Math.sqrt(norm);
    const omega = (bL / L) ** 2 * Math.sqrt(EI / p.mu);
    return { bL, omega, freq: omega / TWO_PI, phi: (x: number) => scale * raw(x) };
  });
}

/** Closed-form static deflection under a point load P at x = a (ss and cantilever). */
export function staticDeflectionExact(p: BeamParams, x: number): number | null {
  const L = p.length;
  const EI = p.E * 1e9 * p.I * 1e-8;
  const P = p.F0 * 1e3;
  const a = p.loadPos * L;
  if (p.support === 'ss') {
    const b = L - a;
    if (x <= a) return (P * b * x * (L * L - b * b - x * x)) / (6 * L * EI);
    const xr = L - x;
    return (P * a * xr * (L * L - a * a - xr * xr)) / (6 * L * EI);
  }
  if (p.support === 'cf') {
    return x <= a ? (P * x * x * (3 * a - x)) / (6 * EI) : (P * a * a * (3 * x - a)) / (6 * EI);
  }
  return null;
}

/** Static deflection by modal summation with `count` modes. */
export function staticDeflectionModal(p: BeamParams, x: number, count: number): number {
  const P = p.F0 * 1e3;
  const a = p.loadPos * p.length;
  return beamModes(p, count).reduce((s, m) => s + (m.phi(a) * m.phi(x) * P) / (m.omega * m.omega), 0);
}

export interface BeamResult {
  modes: BeamMode[];
  /** w: probe deflection, q0…: modal coordinates, F: load */
  series: TimeSeries<string>;
  /** precomputed mode shapes on a grid for drawing: shapes[n][i] at xs[i] */
  xs: number[];
  shapes: number[][];
  EI: number;
  staticProbeModal: number;
  staticProbeExact: number | null;
  /** maximum |w| over the beam and time (sampled) [m] */
  maxDeflection: number;
  diagnostics: Diagnostic[];
}

export function simulateBeam(p: BeamParams): BeamResult {
  const N = clamp(Math.round(p.modes), 1, 10);
  const modes = beamModes(p, N);
  const L = p.length;
  const EI = p.E * 1e9 * p.I * 1e-8;
  const P = p.F0 * 1e3;
  const a = p.loadPos * L;
  const xp = p.probePos * L;
  const d: Diagnostic[] = [];

  const load: LoadType = p.load === 'release' ? 'free' : p.load;
  const modal = modes.map((m) => {
    const fa = m.phi(a);
    const sp: SDOFParams = {
      mass: 1,
      stiffness: m.omega ** 2,
      damping: 2 * p.zeta * m.omega,
      x0: p.load === 'release' ? (fa * P) / m.omega ** 2 : 0,
      v0: 0,
      load,
      F0: fa * P,
      forcingFreq: p.forcingFreq,
      loadStart: 0,
      pulseDuration: p.pulseMs / 1000,
      duration: p.duration,
    };
    return { sp, mp: modalProperties(1, m.omega ** 2, 2 * p.zeta * m.omega), probe: m.phi(xp) };
  });

  const wMax = Math.max(modes[N - 1].omega, p.load === 'harmonic' ? TWO_PI * p.forcingFreq : 0);
  const nOut = clamp(Math.ceil((p.duration / (TWO_PI / wMax)) * 24), 600, 30000);
  const dt = p.duration / (nOut - 1);
  const keys = ['w', 'F', ...modes.map((_, j) => `q${j}`)];
  const s = createSeries(keys, nOut, dt);
  const pulse = p.pulseMs / 1000;
  for (let i = 0; i < nOut; i++) {
    const t = i * dt;
    let w = 0;
    for (let j = 0; j < N; j++) {
      const q = exactResponse(modal[j].sp, modal[j].mp, t, 0, pulse);
      s.ch[`q${j}`][i] = q;
      w += modal[j].probe * q;
    }
    s.ch.w[i] = w;
    s.ch.F[i] =
      p.load === 'step' ? p.F0 : p.load === 'harmonic' ? p.F0 * Math.sin(TWO_PI * p.forcingFreq * t) : p.load === 'impulse' ? (t < pulse ? p.F0 : 0) : 0;
  }

  const xs = Array.from({ length: 121 }, (_, i) => (i / 120) * L);
  const shapes = modes.map((m) => xs.map((x) => m.phi(x)));

  // envelope of |w| over the beam (coarse sampling in time)
  let maxDeflection = 0;
  const tStride = Math.max(1, Math.floor(nOut / 400));
  for (let i = 0; i < nOut; i += tStride)
    for (let k = 0; k < xs.length; k += 4) {
      let w = 0;
      for (let j = 0; j < N; j++) w += shapes[j][k] * s.ch[`q${j}`][i];
      maxDeflection = Math.max(maxDeflection, Math.abs(w));
    }

  const staticProbeModal = modes.reduce((acc, m, j) => acc + (modal[j].probe * m.phi(a) * P) / m.omega ** 2, 0);
  const staticProbeExact = staticDeflectionExact(p, xp);

  // validity checks
  const area = p.mu / 7850; // steel assumed for the slenderness estimate
  const r = Math.sqrt((p.I * 1e-8) / area);
  const halfWave = L / modes[N - 1].bL * Math.PI;
  if (halfWave / r < 10) {
    d.push(warn('Higher modes beyond Euler–Bernoulli', `The half-wavelength of mode ${N} (≈ ${halfWave.toFixed(2)} m) is less than 10× the radius of gyration (${(r * 100).toFixed(1)} cm, assuming steel density). Shear deformation and rotary inertia (Timoshenko theory) lower these frequencies.`));
  }
  if (L / r < 20) d.push(warn('Stocky beam', `Slenderness L/r ≈ ${(L / r).toFixed(0)}. Euler–Bernoulli theory overestimates the frequencies of short, deep beams.`));
  if (staticProbeExact !== null && (p.load === 'release' || p.load === 'step')) {
    const err = Math.abs(staticProbeModal / staticProbeExact - 1);
    if (err > 0.005) d.push(info('Modal truncation', `With ${N} modes the static deflection at the probe is ${(err * 100).toFixed(2)} % off the exact value. Add modes to converge.`));
  }
  const nodeModes = modes.map((m, j) => (Math.abs(m.phi(a)) < 1e-6 * Math.max(...shapes[j].map(Math.abs)) ? j + 1 : 0)).filter(Boolean);
  if (nodeModes.length) d.push(info('Load at a node', `The load sits on a node of mode${nodeModes.length > 1 ? 's' : ''} ${nodeModes.join(', ')}, so ${nodeModes.length > 1 ? 'these modes are' : 'this mode is'} not excited at all.`));
  if (modes[0].freq > 6) d.push(info('Real-time is too fast to see', `f₁ = ${modes[0].freq.toFixed(1)} Hz. The animation starts in slow motion; adjust the speed in the playback bar.`));
  if (p.load === 'harmonic') {
    const near = modes.findIndex((m) => Math.abs(p.forcingFreq / m.freq - 1) < 0.05);
    if (near >= 0) d.push(warn(`Resonance with mode ${near + 1}`, `The excitation is within 5 % of f${near + 1} = ${modes[near].freq.toFixed(2)} Hz.`));
  }

  return { modes, series: s, xs, shapes, EI, staticProbeModal, staticProbeExact, maxDeflection, diagnostics: d };
}

/** Deflection w(x_i, t) on the drawing grid from interpolated modal coordinates. */
export function deflectionAt(r: BeamResult, q: number[]): number[] {
  return r.xs.map((_, i) => r.shapes.reduce((s, sh, j) => s + sh[i] * q[j], 0));
}
