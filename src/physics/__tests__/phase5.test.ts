import { describe, expect, it } from 'vitest';
import { BODIES, G, ORBIT_DEFAULTS, elements, initialState, keplerPropagator, simulateOrbit, solveKepler } from '../orbit';
import { FIELD_DEFAULTS, PARTICLES, analyseFields, exactState, simulateFields } from '../fields';
import { OPTICS_DEFAULTS, analyseInterface, brewsterAngle, criticalAngle, fresnel, snell, thinLens } from '../optics';
import { FLUIDS, VENTURI_DEFAULTS, simulateVenturi, venturiFlowRate } from '../fluids';
import { GAS_DEFAULTS, hendersonZ, simulateGas } from '../gas';
import { DEG } from '../core/math';

const rel = (a: number, b: number) => Math.abs(a - b) / Math.abs(b);
const muEarth = G * BODIES.earth.M;

describe('orbital mechanics', () => {
  it('circular speed gives e = 0 and Kepler’s third law', () => {
    const r0 = BODIES.earth.R + 400e3;
    const vc = Math.sqrt(muEarth / r0);
    const el = elements(muEarth, [r0, 0], [0, vc]);
    expect(el.e).toBeLessThan(1e-12);
    expect(rel(el.period, 2 * Math.PI * Math.sqrt(r0 ** 3 / muEarth))).toBeLessThan(1e-12);
  });

  it('escape speed gives a parabola, more gives a hyperbola', () => {
    const r0 = BODIES.earth.R + 400e3;
    const ve = Math.sqrt((2 * muEarth) / r0);
    expect(elements(muEarth, [r0, 0], [0, ve]).type).toBe('parabolic');
    expect(elements(muEarth, [r0, 0], [0, ve * 1.1]).type).toBe('hyperbolic');
  });

  it('Kepler solver satisfies E − e sin E = M', () => {
    for (const e of [0.1, 0.7, 0.99]) for (const M of [0.3, 2, 5.5]) {
      const E = solveKepler(M, e);
      expect(E - e * Math.sin(E)).toBeCloseTo(M, 12);
    }
  });

  it('Kepler propagation conserves energy and angular momentum, returns after one period', () => {
    for (const speed of [8.4, 10.5, 12]) {
      const p = { ...ORBIT_DEFAULTS, speed, flightAngle: 10 };
      const { r, v } = initialState(p);
      const el = elements(muEarth, r, v);
      const prop = keplerPropagator(el, r);
      for (const t of [500, 3000, 20000]) {
        const s = prop(t);
        const rr = Math.hypot(s.x, s.y);
        expect(rel((s.vx ** 2 + s.vy ** 2) / 2 - muEarth / rr, el.energy)).toBeLessThan(1e-9);
        expect(rel(s.x * s.vy - s.y * s.vx, el.h)).toBeLessThan(1e-9);
      }
      if (el.type === 'elliptic') {
        const s = prop(el.period);
        expect(Math.hypot(s.x - r[0], s.y - r[1]) / r[0]).toBeLessThan(1e-8);
      }
    }
  });

  it('RK4 cross-check agrees with the exact orbit', () => {
    const res = simulateOrbit(ORBIT_DEFAULTS);
    expect(res.rk4Error).toBeLessThan(1e-6);
  });

  it('detects surface impact for a suborbital launch', () => {
    const res = simulateOrbit({ ...ORBIT_DEFAULTS, speed: 5, flightAngle: 30 });
    expect(res.impactTime).not.toBeNull();
    const last = res.series.length - 1;
    expect(res.series.ch.r[last]).toBeCloseTo(BODIES.earth.R, -1);
  });
});

describe('charged particle', () => {
  it('Larmor radius and cyclotron period', () => {
    const p = { ...FIELD_DEFAULTS, Ex: 0, Ey: 0 };
    const a = analyseFields(p);
    const { m, q } = PARTICLES.electron;
    expect(rel(a.larmor, (m * p.speed * 1e3) / (Math.abs(q) * p.Bz * 1e-3))).toBeLessThan(1e-12);
    expect(rel(a.periodC, (2 * Math.PI * m) / (Math.abs(q) * p.Bz * 1e-3))).toBeLessThan(1e-12);
    const s = exactState(p, a, a.periodC);
    expect(Math.hypot(s.x, s.y) / a.larmor).toBeLessThan(1e-9);
  });

  it('guiding centre drifts at E/B, independent of charge sign', () => {
    for (const particle of ['electron', 'proton'] as const) {
      const p = { ...FIELD_DEFAULTS, particle, Ex: 0, Ey: 500, Bz: 1 };
      const a = analyseFields(p);
      const s = exactState(p, a, 3 * a.periodC);
      expect(s.x / (3 * a.periodC)).toBeCloseTo(500 / 1e-3, 6);
      expect(Math.abs(s.y)).toBeLessThan(1e-9 * a.larmor + 1e-15);
    }
  });

  it('exact solution satisfies m dv/dt = q(E + v×B)', () => {
    const p = { ...FIELD_DEFAULTS, particle: 'proton' as const, Ex: 300, Ey: -200, Bz: 50, angle: 37 };
    const a = analyseFields(p);
    const t = 0.37 * a.periodC;
    const h = a.periodC * 1e-6;
    const s0 = exactState(p, a, t - h);
    const s1 = exactState(p, a, t + h);
    const s = exactState(p, a, t);
    const B = p.Bz * 1e-3;
    const ax = (a.q / a.m) * (p.Ex + s.vy * B);
    const ay = (a.q / a.m) * (p.Ey - s.vx * B);
    expect(rel((s1.vx - s0.vx) / (2 * h), ax)).toBeLessThan(1e-6);
    expect(rel((s1.vy - s0.vy) / (2 * h), ay)).toBeLessThan(1e-6);
  });

  it('Boris pusher agrees with the exact trajectory', () => {
    const r = simulateFields(FIELD_DEFAULTS);
    expect(r.borisError).toBeLessThan(1e-3);
  });
});

describe('optics', () => {
  it("Snell's law, critical and Brewster angles", () => {
    expect(Math.sin(snell(1, 1.5, 40 * DEG)) * 1.5).toBeCloseTo(Math.sin(40 * DEG), 12);
    expect(criticalAngle(1.5, 1)).toBeCloseTo(Math.asin(1 / 1.5), 12);
    expect(Number.isNaN(snell(1.5, 1, 50 * DEG))).toBe(true);
    expect(fresnel(1, 1.5, brewsterAngle(1, 1.5)).Rp).toBeLessThan(1e-20);
  });

  it('Fresnel: normal incidence and energy conservation', () => {
    expect(fresnel(1, 1.5, 0).R).toBeCloseTo(0.04, 12);
    const a = analyseInterface({ ...OPTICS_DEFAULTS, incidence: 63 });
    expect(a.R + a.T).toBeCloseTo(1, 12);
    expect(fresnel(1.5, 1, 60 * DEG).R).toBe(1);
  });

  it('dispersion: blue bends more than red', () => {
    const a = analyseInterface({ ...OPTICS_DEFAULTS, dispersion: true });
    const red = a.dispersion.find((d) => d.nm === 656)!;
    const blue = a.dispersion.find((d) => d.nm === 436)!;
    expect(blue.n).toBeGreaterThan(red.n);
    expect(blue.theta2).toBeLessThan(red.theta2);
  });

  it('thin lens equation and magnification', () => {
    const l = thinLens(10, 25, 3);
    expect(1 / 25 + 1 / l.imageDist).toBeCloseTo(1 / 10, 12);
    expect(l.magnification).toBeCloseTo(-l.imageDist / 25, 12);
    expect(l.real).toBe(true);
    const mag = thinLens(10, 5, 3);
    expect(mag.real).toBe(false);
    expect(mag.upright).toBe(true);
    expect(mag.magnification).toBeCloseTo(2, 12);
  });
});

describe('Bernoulli / venturi', () => {
  it('continuity and Bernoulli at the throat', () => {
    const p = VENTURI_DEFAULTS;
    const r = simulateVenturi(p);
    expect(r.v2).toBeCloseTo(p.v1 * (p.D1 / p.D2) ** 2, 12);
    expect(r.dp).toBeCloseTo(0.5 * FLUIDS.water.rho * (r.v2 ** 2 - p.v1 ** 2), 6);
  });

  it('total head is constant along the tube (also with elevation)', () => {
    const r = simulateVenturi({ ...VENTURI_DEFAULTS, dz: 1.5 });
    const H = r.profile.totalHead;
    for (const h of H) expect(h).toBeCloseTo(H[0], 9);
  });

  it('venturi meter equation recovers the flow rate', () => {
    const r = simulateVenturi(VENTURI_DEFAULTS);
    expect(rel(venturiFlowRate(r.A1, r.A2, r.dp, r.rho), r.Q)).toBeLessThan(1e-12);
  });
});

describe('ideal gas', () => {
  const res = simulateGas({ ...GAS_DEFAULTS, duration: 1500 });

  it('conserves kinetic energy in elastic collisions', () => {
    expect(res.energyDrift).toBeLessThan(1e-10);
  });

  it('pressure agrees with the hard-disc equation of state', () => {
    expect(rel(res.Pmeasured, res.Phenderson)).toBeLessThan(0.08);
    expect(hendersonZ(0)).toBe(1);
  });

  it('speed distribution relaxes towards Maxwell–Boltzmann (kurtosis → 2)', () => {
    const k = res.series.ch.kurt;
    expect(k[0]).toBeCloseTo(1, 6);
    const tail = Array.from(k.slice(Math.floor(k.length * 0.7)));
    const mean = tail.reduce((a, b) => a + b, 0) / tail.length;
    expect(Math.abs(mean - 2)).toBeLessThan(0.25);
  });
});
