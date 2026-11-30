import { TWO_PI } from './core/math';
import { info, warn, type Diagnostic } from './core/validation';

/**
 * Diffraction of monochromatic light by slits, gratings and a circular aperture.
 *
 * Analytical (Fraunhofer, far field):
 *   slits:     I/I₀ = sinc²β · [sin(Nα) / (N sin α)]²,  β = π a sinθ/λ,  α = π d sinθ/λ
 *   circular:  I/I₀ = [2 J₁(x)/x]²,                     x = π D sinθ/λ
 *
 * Numerical (Huygens–Fresnel): the aperture is sampled densely and the
 * wavelets e^{ikr} are summed at every screen point, using the exact
 * distance r. This is valid in the near field too, where the Fraunhofer
 * formula fails. Slits use the 2-D (cylindrical-wave) kernel e^{ikr}/√r·(z/r);
 * the circular aperture uses the paraxial Fresnel–Hankel integral.
 *
 * Intensities are normalised to the on-axis far-field intensity of the
 * same aperture, so both curves share a scale.
 */
export type Aperture = 'single' | 'double' | 'grating' | 'circular';

export interface DiffractionParams {
  aperture: Aperture;
  /** wavelength [nm] */
  wavelength: number;
  /** slit width / aperture diameter [µm] */
  width: number;
  /** slit separation (centre to centre) [µm] */
  spacing: number;
  /** number of slits (grating) */
  slits: number;
  /** aperture–screen distance [m] */
  distance: number;
  /** half-width of the screen shown [mm] */
  screen: number;
  /** show the intensity on a logarithmic scale */
  logScale: boolean;
}

export const DIFFRACTION_DEFAULTS: DiffractionParams = {
  aperture: 'double',
  wavelength: 532,
  width: 40,
  spacing: 160,
  slits: 6,
  distance: 1,
  screen: 40,
  logScale: false,
};

export interface DiffractionResult {
  /** screen coordinate [m] */
  X: Float64Array;
  /** Fraunhofer intensity (normalised) */
  fraunhofer: Float64Array;
  /** Huygens–Fresnel intensity (normalised) */
  numerical: Float64Array;
  /** slit centres [m] (empty for the circular aperture) */
  centres: number[];
  /** total aperture width [m] */
  apertureWidth: number;
  /** Fresnel number (W/2)² / (λ z) */
  fresnelNumber: number;
  /** half-angle of the central maximum (first zero) [rad] */
  theta1: number;
  /** fringe spacing λz/d [m] (double, grating) */
  fringeSpacing: number;
  /** highest grating order that exists (d sinθ = mλ with |sinθ| < 1) */
  maxOrder: number;
  /** grating orders: angle [rad], screen position [m], suppressed by a single-slit zero */
  orders: { m: number; theta: number; X: number; missing: boolean }[];
  /** first zeros of the single-slit / Airy envelope on the screen [m] */
  envelopeZeros: number[];
  /** max |I_num − I_F| over the screen (far-field agreement) */
  maxDeviation: number;
  /** quadrature points per slit (or radial points) */
  samples: number;
  diagnostics: Diagnostic[];
}

/**
 * Bessel function J_n(x): trapezoidal rule on Bessel's integral (spectrally accurate) for
 * |x| ≤ 25, Hankel's asymptotic expansion beyond (error < 1e-6).
 */
export function besselJ(n: number, x: number): number {
  if (Math.abs(x) > 25) {
    const ax = Math.abs(x);
    const mu = 4 * n * n;
    const e = 8 * ax;
    const P = 1 - ((mu - 1) * (mu - 9)) / (2 * e * e) + ((mu - 1) * (mu - 9) * (mu - 25) * (mu - 49)) / (24 * e ** 4);
    const Q = (mu - 1) / e - ((mu - 1) * (mu - 9) * (mu - 25)) / (6 * e ** 3);
    const chi = ax - ((2 * n + 1) * Math.PI) / 4;
    const v = Math.sqrt(2 / (Math.PI * ax)) * (P * Math.cos(chi) - Q * Math.sin(chi));
    return x < 0 && n % 2 ? -v : v;
  }
  const m = 36; // error ~ J_{2m}(x), negligible for |x| ≤ 25
  let s = 0;
  for (let i = 0; i < m; i++) {
    const tau = ((i + 0.5) / m) * Math.PI;
    s += Math.cos(n * tau - x * Math.sin(tau));
  }
  return s / m;
}

/** Fraunhofer intensity of N slits as a function of sinθ (normalised to 1 at θ = 0). */
export function slitPattern(s: number, a: number, d: number, N: number, lambda: number): number {
  const beta = (Math.PI * a * s) / lambda;
  const env = Math.abs(beta) < 1e-9 ? 1 : (Math.sin(beta) / beta) ** 2;
  if (N <= 1) return env;
  const alpha = (Math.PI * d * s) / lambda;
  const sa = Math.sin(alpha);
  const arr = Math.abs(sa) < 1e-9 ? 1 : (Math.sin(N * alpha) / (N * sa)) ** 2;
  return env * arr;
}

/** Airy pattern of a circular aperture of diameter D. */
export function airyPattern(s: number, D: number, lambda: number): number {
  const x = (Math.PI * D * s) / lambda;
  if (Math.abs(x) < 1e-6) return 1;
  return ((2 * besselJ(1, x)) / x) ** 2;
}

const SI = (p: DiffractionParams) => ({
  lambda: p.wavelength * 1e-9,
  a: p.width * 1e-6,
  d: p.spacing * 1e-6,
  N: p.aperture === 'single' || p.aperture === 'circular' ? 1 : p.aperture === 'double' ? 2 : Math.max(2, Math.round(p.slits)),
  z: p.distance,
  half: p.screen * 1e-3,
});

/** Screen positions where sinθ = s. */
const screenX = (s: number, z: number) => (z * s) / Math.sqrt(1 - s * s);

const MAX_WORK = 3e6;

export function simulateDiffraction(p: DiffractionParams, points = 601): DiffractionResult {
  const { lambda, a, d, N, z, half } = SI(p);
  const k = TWO_PI / lambda;
  const diag: Diagnostic[] = [];
  const circ = p.aperture === 'circular';
  const dEff = Math.max(d, a); // slits cannot overlap
  const centres = circ ? [] : Array.from({ length: N }, (_, i) => (i - (N - 1) / 2) * dEff);
  const W = circ ? a : (N - 1) * dEff + a;
  const NF = (W / 2) ** 2 / (lambda * z);

  const X = new Float64Array(points);
  const IF = new Float64Array(points);
  const IN = new Float64Array(points);
  for (let i = 0; i < points; i++) X[i] = -half + (2 * half * i) / (points - 1);

  // ── Fraunhofer ──
  for (let i = 0; i < points; i++) {
    const r = Math.hypot(X[i], z);
    const s = X[i] / r;
    if (circ) IF[i] = airyPattern(s, a, lambda);
    else IF[i] = slitPattern(s, a, dEff, N, lambda) * (z / r) ** 3; // 2-D kernel: |e^{ikr}/√r · z/r|²
  }

  // ── Huygens–Fresnel ──
  let samples: number;
  let needed: number;
  if (!circ) {
    // samples per slit: phase change between neighbours ≤ 0.2 rad
    const sinMax = Math.min(1, (half + W / 2) / Math.hypot(half + W / 2, z));
    const phaseVar = k * a * sinMax + (k * a * W) / (2 * z) + 1;
    needed = Math.max(24, Math.ceil(phaseVar / 0.2));
    samples = Math.min(4000, needed);
    if (samples * N * points > MAX_WORK) samples = Math.max(8, Math.floor(MAX_WORK / (N * points)));
    const h = a / samples;
    const norm = (N * a) ** 2 / z; // on-axis far-field |U|²
    for (let i = 0; i < points; i++) {
      let re = 0;
      let im = 0;
      for (const c of centres)
        for (let j = 0; j < samples; j++) {
          const xi = c - a / 2 + (j + 0.5) * h; // midpoint rule
          const dx = X[i] - xi;
          const r = Math.sqrt(dx * dx + z * z);
          const amp = (z / r) / Math.sqrt(r);
          const ph = k * r;
          re += amp * Math.cos(ph);
          im += amp * Math.sin(ph);
        }
      IN[i] = ((re * re + im * im) * h * h) / norm;
    }
  } else {
    // paraxial Fresnel–Hankel: U(ρ) ∝ ∫₀^R e^{ik r²/2z} J₀(kρr/z) r dr, normalised by (R²/2)²
    const R = a / 2;
    const phaseVar = (k * R * R) / (2 * z) + (k * half * R) / z + 1;
    needed = Math.max(40, Math.ceil(phaseVar / 0.2));
    samples = Math.min(3000, needed);
    const h = R / samples;
    const norm = (R * R * 0.5) ** 2;
    // symmetric: compute for |X| and mirror
    const cache = new Map<number, number>();
    for (let i = 0; i < points; i++) {
      const rho = Math.abs(X[i]);
      const key = Math.round(rho * 1e9);
      let val = cache.get(key);
      if (val === undefined) {
        let re = 0;
        let im = 0;
        for (let j = 0; j < samples; j++) {
          const rr = (j + 0.5) * h;
          const w = besselJ(0, (k * rho * rr) / z) * rr;
          const ph = (k * rr * rr) / (2 * z);
          re += w * Math.cos(ph);
          im += w * Math.sin(ph);
        }
        val = ((re * re + im * im) * h * h) / norm;
        cache.set(key, val);
      }
      IN[i] = val;
    }
  }

  // ── characteristic quantities ──
  const theta1 = circ ? Math.asin(Math.min(1, (1.21967 * lambda) / a)) : Math.asin(Math.min(1, lambda / a));
  const fringeSpacing = N > 1 ? (lambda * z) / dEff : NaN;
  const maxOrder = N > 1 ? Math.floor(dEff / lambda - 1e-12) : 0;
  const orders: DiffractionResult['orders'] = [];
  if (N > 1)
    for (let m = -maxOrder; m <= maxOrder; m++) {
      const s = (m * lambda) / dEff;
      // order m falls on a single-slit zero (a sinθ = nλ) when m·a/d is a non-zero integer
      const ratio = (m * a) / dEff;
      const missing = m !== 0 && Math.round(ratio) !== 0 && Math.abs(ratio - Math.round(ratio)) < 1e-6;
      orders.push({ m, theta: Math.asin(s), X: screenX(s, z), missing });
    }
  const envelopeZeros: number[] = [];
  if (circ) {
    for (const j of [1.21967, 2.23313, 3.23832]) if ((j * lambda) / a < 1) envelopeZeros.push(screenX((j * lambda) / a, z));
  } else for (let m = 1; m <= 6 && (m * lambda) / a < 1; m++) envelopeZeros.push(screenX((m * lambda) / a, z));

  let maxDeviation = 0;
  for (let i = 0; i < points; i++) maxDeviation = Math.max(maxDeviation, Math.abs(IN[i] - IF[i]));

  // ── diagnostics ──
  if (samples < 0.5 * needed)
    diag.push(warn('Under-resolved wavelet sum', `The aperture would need about ${needed.toLocaleString('en')} sample points per ${circ ? 'radius' : 'slit'} for an accurate Huygens–Fresnel sum, but only ${samples} were used to keep the page responsive. Reduce the screen width, the aperture size or the number of slits.`));
  if (NF > 0.3) {
    diag.push(warn('Near field (Fresnel regime)', `Fresnel number N_F = (W/2)²/(λz) = ${NF.toFixed(2)} is not small: the Fraunhofer formula does not apply at this distance. Trust the Huygens–Fresnel curve; move the screen beyond ≈ ${((W * W) / lambda).toFixed(2)} m for the far-field pattern.`));
  } else if (NF > 0.05) {
    diag.push(info('Close to the far field', `N_F = ${NF.toFixed(3)}: the Fraunhofer formula is approximate here; small differences from the Huygens–Fresnel result are expected.`));
  }
  if (a < 2 * lambda) diag.push(info('Aperture comparable to λ', `The aperture is only ${(a / lambda).toFixed(1)} wavelengths wide: light spreads over almost all angles and scalar diffraction theory becomes approximate.`));
  const missing = orders.filter((o) => o.missing && o.m > 0).map((o) => o.m);
  if (missing.length) diag.push(info('Missing orders', `d/a = ${(dEff / a).toFixed(2)}: interference maxima of order ${missing.join(', ')} fall on a zero of the single-slit envelope and vanish.`));
  if (!circ && N > 1 && d < a) diag.push(warn('Slits overlap', 'The spacing is smaller than the slit width; the spacing was set equal to the width.'));
  if (!(envelopeZeros.length && envelopeZeros[0] <= half))
    diag.push(info('Central maximum wider than the screen', 'The first dark fringe lies outside the screen: widen the screen, move it closer or enlarge the aperture.'));
  if (N > 1 && fringeSpacing < (2 * half) / 300) diag.push(warn('Fringes not resolved', 'The fringe spacing is smaller than the screen resolution; zoom in by reducing the screen width.'));

  return {
    X,
    fraunhofer: IF,
    numerical: IN,
    centres,
    apertureWidth: W,
    fresnelNumber: NF,
    theta1,
    fringeSpacing,
    maxOrder,
    orders,
    envelopeZeros,
    maxDeviation,
    samples,
    diagnostics: diag,
  };
}

/** Approximate sRGB colour of a spectral wavelength (380–780 nm). */
export function wavelengthRGB(nm: number): [number, number, number] {
  let r = 0;
  let g = 0;
  let b = 0;
  if (nm < 440) {
    r = -(nm - 440) / 60;
    b = 1;
  } else if (nm < 490) {
    g = (nm - 440) / 50;
    b = 1;
  } else if (nm < 510) {
    g = 1;
    b = -(nm - 510) / 20;
  } else if (nm < 580) {
    r = (nm - 510) / 70;
    g = 1;
  } else if (nm < 645) {
    r = 1;
    g = -(nm - 645) / 65;
  } else r = 1;
  // intensity falls off near the limits of vision
  const f = nm < 420 ? 0.3 + (0.7 * (nm - 380)) / 40 : nm > 700 ? 0.3 + (0.7 * (780 - nm)) / 80 : 1;
  const c = (v: number) => Math.round(255 * Math.pow(Math.max(0, v * f), 0.8));
  return [c(r), c(g), c(b)];
}
