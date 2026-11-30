import { describe, expect, it } from 'vitest';
import { DIFFRACTION_DEFAULTS, airyPattern, besselJ, simulateDiffraction, slitPattern, type DiffractionParams } from '../diffraction';

const base: DiffractionParams = { ...DIFFRACTION_DEFAULTS };

describe('special functions and closed forms', () => {
  it('Bessel functions match tabulated values', () => {
    expect(besselJ(0, 1)).toBeCloseTo(0.7651976866, 9);
    expect(besselJ(1, 1)).toBeCloseTo(0.4400505857, 9);
    expect(besselJ(1, 3.8317059702)).toBeCloseTo(0, 9); // first zero of J₁
    expect(besselJ(0, 20)).toBeCloseTo(0.1670246643, 9);
  });

  it('single slit: zeros at a sinθ = mλ, side lobe 4.72 %', () => {
    const a = 40e-6;
    const l = 500e-9;
    for (const m of [1, 2, 3]) expect(slitPattern((m * l) / a, a, a, 1, l)).toBeLessThan(1e-20);
    // first side maximum at β ≈ 1.4303π
    expect(slitPattern((1.4303 * l) / a, a, a, 1, l)).toBeCloseTo(0.0472, 4);
  });

  it('grating: principal maxima at d sinθ = mλ keep the envelope value', () => {
    const a = 20e-6;
    const d = 70e-6;
    const l = 600e-9;
    for (const m of [1, 2, 3]) {
      const s = (m * l) / d;
      expect(slitPattern(s, a, d, 8, l)).toBeCloseTo(slitPattern(s, a, d, 1, l), 9);
    }
    // first zero next to the central maximum at sinθ = λ/(N d)
    expect(slitPattern(l / (8 * d), a, d, 8, l)).toBeLessThan(1e-20);
  });

  it('Airy pattern: first dark ring at 1.22 λ/D', () => {
    const D = 100e-6;
    const l = 550e-9;
    expect(airyPattern((1.21967 * l) / D, D, l)).toBeLessThan(1e-9);
    expect(airyPattern((0.5 * l) / D, D, l)).toBeGreaterThan(0.3);
  });
});

describe('Huygens–Fresnel numerical model', () => {
  it('agrees with Fraunhofer in the far field (single slit)', () => {
    const r = simulateDiffraction({ ...base, aperture: 'single', width: 30, distance: 5, screen: 300 }, 401);
    expect(r.fresnelNumber).toBeLessThan(0.01);
    expect(r.maxDeviation).toBeLessThan(0.01);
  });

  it('agrees with Fraunhofer in the far field (grating)', () => {
    const r = simulateDiffraction({ ...base, aperture: 'grating', width: 10, spacing: 30, slits: 5, distance: 5, screen: 400 }, 401);
    expect(r.maxDeviation).toBeLessThan(0.02);
  });

  it('agrees with Airy in the far field (circular)', () => {
    const r = simulateDiffraction({ ...base, aperture: 'circular', width: 60, distance: 5, screen: 150 }, 301);
    expect(r.maxDeviation).toBeLessThan(0.01);
  });

  it('circular aperture: on-axis near-field intensity sinc²(πN_F/2)', () => {
    // Fresnel number 1 → the first Fresnel zone fills the aperture: on-axis intensity is 4× the far-field scale
    const l = 500e-9;
    const D = 1e-3;
    const z = (D / 2) ** 2 / l; // N_F = 1
    const r = simulateDiffraction({ ...base, aperture: 'circular', width: D * 1e6, wavelength: l * 1e9, distance: z, screen: 0.5 }, 3);
    const phi = Math.PI; // π N_F
    const expected = (Math.sin(phi / 2) / (phi / 2)) ** 2;
    expect(r.numerical[1]).toBeCloseTo(expected, 3);
    expect(r.diagnostics.some((d) => d.title.startsWith('Near field'))).toBe(true);
  });

  it('near field deviates from Fraunhofer and is flagged', () => {
    const r = simulateDiffraction({ ...base, aperture: 'single', width: 1000, distance: 0.2, screen: 2 }, 401);
    expect(r.fresnelNumber).toBeGreaterThan(1);
    expect(r.maxDeviation).toBeGreaterThan(0.2);
  });
});

describe('characteristic quantities', () => {
  it('fringe spacing λz/d, orders and missing orders', () => {
    const r = simulateDiffraction({ ...base, aperture: 'grating', width: 25, spacing: 100, slits: 4, wavelength: 500, distance: 2 }, 201);
    expect(r.fringeSpacing).toBeCloseTo((500e-9 * 2) / 100e-6, 12);
    expect(r.maxOrder).toBe(199);
    const missing = r.orders.filter((o) => o.missing && o.m > 0).map((o) => o.m);
    expect(missing.slice(0, 3)).toEqual([4, 8, 12]);
    expect(r.diagnostics.some((d) => d.title === 'Missing orders')).toBe(true);
  });

  it('central maximum half-angle: λ/a for a slit, 1.22 λ/D for a disc', () => {
    expect(simulateDiffraction({ ...base, aperture: 'single', width: 50, wavelength: 500 }, 11).theta1).toBeCloseTo(Math.asin(0.01), 12);
    expect(simulateDiffraction({ ...base, aperture: 'circular', width: 50, wavelength: 500 }, 11).theta1).toBeCloseTo(Math.asin(0.0121967), 9);
  });
});
