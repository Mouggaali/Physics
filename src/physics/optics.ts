import { DEG } from './core/math';
import { info, warn, type Diagnostic } from './core/validation';

/**
 * Geometrical optics.
 *  • Interface: Snell's law n₁ sin θ₁ = n₂ sin θ₂, Fresnel reflectances for
 *    s- and p-polarisation, total internal reflection, Cauchy dispersion.
 *  • Thin lens: 1/f = 1/d_o + 1/d_i (real-is-positive), m = −d_i/d_o.
 */
export interface OpticsParams {
  mode: 'interface' | 'lens';
  /** refractive indices (at 589 nm) */
  n1: number;
  n2: number;
  /** angle of incidence [deg] */
  incidence: number;
  /** show red/green/blue rays using Cauchy dispersion of medium 2 */
  dispersion: boolean;
  /** focal length [cm] (negative = diverging) */
  focal: number;
  /** object distance [cm] */
  objectDist: number;
  /** object height [cm] */
  objectHeight: number;
  duration: number;
}

export const OPTICS_DEFAULTS: OpticsParams = {
  mode: 'interface',
  n1: 1.0,
  n2: 1.5,
  incidence: 40,
  dispersion: false,
  focal: 10,
  objectDist: 25,
  objectHeight: 3,
  duration: 120,
};

/** Refraction angle [rad] or NaN for total internal reflection. */
export function snell(n1: number, n2: number, theta1: number): number {
  const s = (n1 / n2) * Math.sin(theta1);
  return Math.abs(s) > 1 ? NaN : Math.asin(s);
}

export function criticalAngle(n1: number, n2: number): number {
  return n1 > n2 ? Math.asin(n2 / n1) : NaN;
}

export function brewsterAngle(n1: number, n2: number): number {
  return Math.atan(n2 / n1);
}

/** Fresnel power reflectances (s and p) at an interface. */
export function fresnel(n1: number, n2: number, theta1: number): { Rs: number; Rp: number; R: number } {
  const t2 = snell(n1, n2, theta1);
  if (Number.isNaN(t2)) return { Rs: 1, Rp: 1, R: 1 };
  const ci = Math.cos(theta1);
  const ct = Math.cos(t2);
  const rs = (n1 * ci - n2 * ct) / (n1 * ci + n2 * ct);
  const rp = (n2 * ci - n1 * ct) / (n2 * ci + n1 * ct);
  return { Rs: rs * rs, Rp: rp * rp, R: 0.5 * (rs * rs + rp * rp) };
}

/**
 * Cauchy dispersion n(λ) = A + B/λ² scaled so that n(589 nm) equals the
 * given index; B is typical of crown glass relative to its excess index.
 */
export function cauchy(n589: number, lambdaNm: number): number {
  if (n589 <= 1.0001) return n589;
  const B = 0.0042e6 * ((n589 - 1) / 0.5); // nm², ≈ 4200 nm² for n = 1.5
  const A = n589 - B / 589 ** 2;
  return A + B / lambdaNm ** 2;
}

export const WAVELENGTHS = [
  { nm: 656, color: '#ff5a5a', label: 'red 656 nm' },
  { nm: 546, color: '#7dff7a', label: 'green 546 nm' },
  { nm: 436, color: '#6a8cff', label: 'blue 436 nm' },
];

export interface InterfaceResult {
  theta1: number;
  theta2: number;
  tir: boolean;
  critical: number;
  brewster: number;
  Rs: number;
  Rp: number;
  R: number;
  T: number;
  /** speeds in both media relative to c */
  v1: number;
  v2: number;
  dispersion: { nm: number; color: string; n: number; theta2: number }[];
  diagnostics: Diagnostic[];
}

export function analyseInterface(p: OpticsParams): InterfaceResult {
  const th1 = p.incidence * DEG;
  const th2 = snell(p.n1, p.n2, th1);
  const fr = fresnel(p.n1, p.n2, th1);
  const crit = criticalAngle(p.n1, p.n2);
  const d: Diagnostic[] = [];
  if (Number.isNaN(th2)) d.push(info('Total internal reflection', `θ₁ exceeds the critical angle θ_c = ${(crit / DEG).toFixed(2)}°: no refracted ray exists, all light is reflected (the basis of optical fibres).`));
  if (Math.abs(p.incidence - brewsterAngle(p.n1, p.n2) / DEG) < 1) d.push(info('Brewster angle', 'Near θ_B the reflected light is almost purely s-polarised: R_p ≈ 0.'));
  if (p.incidence > 85) d.push(info('Grazing incidence', 'Close to 90° almost all light is reflected, whatever the materials.'));
  return {
    theta1: th1,
    theta2: th2,
    tir: Number.isNaN(th2),
    critical: crit,
    brewster: brewsterAngle(p.n1, p.n2),
    ...fr,
    T: 1 - fr.R,
    v1: 1 / p.n1,
    v2: 1 / p.n2,
    dispersion: WAVELENGTHS.map((w) => {
      const n = cauchy(p.n2, w.nm);
      const n1 = cauchy(p.n1, w.nm);
      return { ...w, n, theta2: snell(n1, n, th1) };
    }),
    diagnostics: d,
  };
}

export interface LensResult {
  /** image distance [cm] (positive: real image behind the lens; ±∞ at d_o = f) */
  imageDist: number;
  magnification: number;
  imageHeight: number;
  real: boolean;
  upright: boolean;
  /** optical power [dioptre] */
  power: number;
  diagnostics: Diagnostic[];
}

export function thinLens(f: number, dO: number, hO: number): LensResult {
  const d: Diagnostic[] = [];
  let di: number;
  if (Math.abs(dO - f) < 1e-9) {
    di = Infinity;
    d.push(info('Object in the focal plane', 'The rays leave the lens parallel: the image is at infinity.'));
  } else di = (f * dO) / (dO - f);
  const m = Number.isFinite(di) ? -di / dO : Infinity;
  if (f > 0 && dO < f) d.push(info('Magnifying glass', 'With the object inside the focal length a converging lens forms a virtual, upright, enlarged image.'));
  if (f < 0) d.push(info('Diverging lens', 'A diverging lens always forms a virtual, upright, reduced image of a real object.'));
  if (Math.abs(f) < 3) d.push(warn('Very strong lens', 'Short focal lengths imply thick, strongly curved lenses; the thin-lens and paraxial approximations become inaccurate.'));
  return { imageDist: di, magnification: m, imageHeight: m * hO, real: di > 0, upright: m > 0, power: 100 / f, diagnostics: d };
}
