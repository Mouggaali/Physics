import { TWO_PI } from './core/math';
import { info, warn, type Diagnostic } from './core/validation';
import { modalProperties, simulateSDOF, type ModalProperties, type SDOFResult } from './sdof';

/**
 * Resonance of a harmonically excited linear SDOF system, F(t) = F₀ sin(Ωt).
 *
 * Steady state (analytical):
 *   X / x_st = 1 / √((1 − r²)² + (2ζr)²),   tan φ = 2ζr / (1 − r²),   r = Ω/ωₙ
 * The transient build-up from rest is integrated numerically (RK4).
 */
export interface ResonanceParams {
  /** mass [kg] */
  mass: number;
  /** stiffness [N/m] */
  stiffness: number;
  /** damping ratio ζ [–] */
  zeta: number;
  /** excitation frequency [Hz] */
  forcingFreq: number;
  /** excitation amplitude [N] */
  F0: number;
  /** simulated time span [s] */
  duration: number;
}

export const RESONANCE_DEFAULTS: ResonanceParams = {
  mass: 1,
  stiffness: 400,
  zeta: 0.05,
  forcingFreq: 2.8,
  F0: 10,
  duration: 25,
};

/** Dynamic amplification factor. */
export function daf(r: number, zeta: number): number {
  return 1 / Math.hypot(1 - r * r, 2 * zeta * r);
}

/** Phase lag of displacement behind force [rad], in [0, π]. */
export function phaseLag(r: number, zeta: number): number {
  return Math.atan2(2 * zeta * r, 1 - r * r);
}

/** Frequency ratio of the displacement-amplitude peak: √(1 − 2ζ²), or 0 when ζ ≥ 1/√2 (no peak). */
export function peakRatio(zeta: number): number {
  return zeta < Math.SQRT1_2 ? Math.sqrt(1 - 2 * zeta * zeta) : 0;
}

/** Maximum DAF: 1 / (2ζ√(1 − ζ²)) for ζ < 1/√2, otherwise 1 (at r = 0). */
export function peakDAF(zeta: number): number {
  return zeta < Math.SQRT1_2 ? 1 / (2 * zeta * Math.sqrt(1 - zeta * zeta)) : 1;
}

export interface ResponsePoint {
  f: number;
  r: number;
  daf: number;
  amplitude: number;
  phaseDeg: number;
}

export function responseCurve(mp: ModalProperties, k: number, F0: number, zeta: number, fMax: number, n = 400): ResponsePoint[] {
  const out: ResponsePoint[] = [];
  for (let i = 0; i <= n; i++) {
    const f = (fMax * i) / n;
    const r = (TWO_PI * f) / mp.omegaN;
    const d = daf(r, zeta);
    out.push({ f, r, daf: d, amplitude: (F0 / k) * d, phaseDeg: (phaseLag(r, zeta) * 180) / Math.PI });
  }
  return out;
}

export interface ResonanceResult {
  sdof: SDOFResult;
  modal: ModalProperties;
  damping: number;
  r: number;
  daf: number;
  amplitude: number;
  phaseDeg: number;
  peakFreq: number;
  peakDaf: number;
  /** quality factor Q = 1/(2ζ) */
  quality: number;
  /** half-power bandwidth Δf ≈ 2ζ fₙ (exact for small ζ) [Hz] */
  bandwidth: number;
  /** time constant of the transient decay 1/(ζωₙ) [s] */
  decayTime: number;
  diagnostics: Diagnostic[];
}

export function simulateResonance(p: ResonanceParams): ResonanceResult {
  const cCrit = 2 * Math.sqrt(p.stiffness * p.mass);
  const c = p.zeta * cCrit;
  const mp = modalProperties(p.mass, p.stiffness, c);
  const sdof = simulateSDOF({
    mass: p.mass,
    stiffness: p.stiffness,
    damping: c,
    x0: 0,
    v0: 0,
    load: 'harmonic',
    F0: p.F0,
    forcingFreq: p.forcingFreq,
    loadStart: 0,
    pulseDuration: 0,
    duration: p.duration,
  });
  const r = (TWO_PI * p.forcingFreq) / mp.omegaN;
  const d = daf(r, p.zeta);
  const diagnostics = sdof.diagnostics.filter((x) => !x.title.startsWith('Fast oscillation'));
  const decayTime = p.zeta > 0 ? 1 / (p.zeta * mp.omegaN) : Infinity;

  if (p.zeta > 0 && 4 * decayTime > p.duration) {
    diagnostics.push(info('Steady state not yet reached', `The transient decays with time constant 1/(ζωₙ) = ${decayTime.toFixed(1)} s; about 4–5 time constants are needed. Increase the duration to see the steady-state amplitude.`));
  }
  if (Math.abs(r - 1) < 0.15 && p.zeta < 0.1 && p.zeta > 0) {
    diagnostics.push(info('Beating during build-up', 'Near resonance the transient (at ω_d) and the forced response (at Ω) have almost equal frequencies; their superposition produces beats until the transient has decayed.'));
  }
  if (d > 50) {
    diagnostics.push(warn('Very large amplification', `DAF = ${d.toFixed(0)}. A linear model is unlikely to hold at such amplitudes in a real structure.`));
  }
  if (mp.fN > 6) {
    diagnostics.push(info('Fast oscillation', 'Lower the playback speed to avoid aliasing in the animation.'));
  }

  return {
    sdof,
    modal: mp,
    damping: c,
    r,
    daf: d,
    amplitude: (p.F0 / p.stiffness) * d,
    phaseDeg: (phaseLag(r, p.zeta) * 180) / Math.PI,
    peakFreq: peakRatio(p.zeta) * mp.fN,
    peakDaf: peakDAF(p.zeta),
    quality: p.zeta > 0 ? 1 / (2 * p.zeta) : Infinity,
    bandwidth: 2 * p.zeta * mp.fN,
    decayTime,
    diagnostics,
  };
}
