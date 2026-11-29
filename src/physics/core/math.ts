export const DEG = Math.PI / 180;
export const TWO_PI = 2 * Math.PI;

export const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

/** Arithmetic–geometric mean, converges quadratically. */
export function agm(a: number, b: number): number {
  for (let i = 0; i < 40; i++) {
    const an = 0.5 * (a + b);
    const bn = Math.sqrt(a * b);
    if (Math.abs(an - bn) <= 1e-15 * an) return an;
    a = an;
    b = bn;
  }
  return 0.5 * (a + b);
}

/**
 * Complete elliptic integral of the first kind, K(k) = ∫₀^{π/2} dφ / √(1 − k² sin²φ),
 * with modulus k (not parameter m = k²). K(k) = π / (2·AGM(1, √(1−k²))).
 */
export function ellipticK(k: number): number {
  if (k < 0 || k >= 1) return Infinity;
  return Math.PI / (2 * agm(1, Math.sqrt(1 - k * k)));
}

/** Wraps an angle into (−π, π]. */
export function wrapAngle(a: number): number {
  let x = (a + Math.PI) % TWO_PI;
  if (x < 0) x += TWO_PI;
  return x - Math.PI;
}
