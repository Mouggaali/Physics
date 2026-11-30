import { describe, expect, it } from 'vitest';
import { HEAT_DEFAULTS, MATERIALS, eigenModes, exactSolution, simulateHeat, steadyState, type HeatParams } from '../heat';

const base: HeatParams = { ...HEAT_DEFAULTS };
const alphaOf = (p: HeatParams) => MATERIALS[p.material].k / (MATERIALS[p.material].rho * MATERIALS[p.material].c);

describe('heat conduction — exact solution', () => {
  it('fixed–fixed: matches the classical first-mode decay of a uniform rod', () => {
    // T0 = 0, both ends at 0 except initial uniform 1: b₁ = 4/π
    const p: HeatParams = { ...base, left: 'fixed', right: 'fixed', TL: 0, TR: 0, profile: 'uniform', T0: 1 };
    const L = p.length / 100;
    const a = alphaOf(p);
    const t = 0.2 * (L * L) / a; // late enough for modes ≥ 3 to vanish
    const ex = exactSolution(p, [L / 2]).at(t)[0];
    const twoModes = (4 / Math.PI) * Math.exp(-a * (Math.PI / L) ** 2 * t) - (4 / (3 * Math.PI)) * Math.exp(-a * (3 * Math.PI / L) ** 2 * t);
    expect(Math.abs(ex - twoModes)).toBeLessThan(1e-6);
  });

  it('reproduces the initial profile at t = 0 away from discontinuities', () => {
    // TL = f(0) so the initial data has no jump at the fixed end
    const p: HeatParams = { ...base, right: 'convection', TL: 20, profile: 'linear', T0: 20, Thot: 80 };
    const L = p.length / 100;
    const xs = [0.3 * L, 0.6 * L, 0.9 * L];
    const u = exactSolution(p, xs, 800).at(0);
    xs.forEach((x, i) => expect(u[i]).toBeCloseTo(20 + (60 * x) / L, 1));
  });

  it('convection eigenvalues satisfy μ tan μ… conditions', () => {
    const p: HeatParams = { ...base, left: 'fixed', right: 'convection', h: 500 };
    const L = p.length / 100;
    const Bi = (p.h * L) / MATERIALS[p.material].k;
    for (const lam of eigenModes(p, 5).lambda) {
      const m = lam * L;
      expect(Math.abs(Bi * Math.sin(m) + m * Math.cos(m))).toBeLessThan(1e-10);
    }
    const q = { ...p, left: 'insulated' as const };
    for (const lam of eigenModes(q, 5).lambda) {
      const m = lam * L;
      expect(Math.abs(m * Math.sin(m) - Bi * Math.cos(m))).toBeLessThan(1e-10);
    }
  });

  it('steady state: linear profile and Fourier flux q = kΔT/L', () => {
    const p: HeatParams = { ...base, material: 'steel', left: 'fixed', right: 'fixed', TL: 100, TR: 0 };
    const ss = steadyState(p);
    expect(ss.T(0.15)).toBeCloseTo(50, 10);
    expect(ss.q).toBeCloseTo((50 * 100) / 0.3, 8);
  });
});

describe('heat conduction — numerical schemes', () => {
  const combos: [HeatParams['left'], HeatParams['right']][] = [
    ['fixed', 'fixed'],
    ['fixed', 'insulated'],
    ['fixed', 'convection'],
    ['insulated', 'fixed'],
    ['insulated', 'convection'],
    ['insulated', 'insulated'],
  ];
  for (const [left, right] of combos)
    it(`Crank–Nicolson agrees with the series solution (${left}–${right}) and closes the heat balance`, () => {
      const p: HeatParams = { ...base, left, right, profile: 'linear', T0: 20, Thot: 60, h: 200, nodes: 60, r: 0.5, duration: 10 };
      const res = simulateHeat(p);
      expect(res.divergedAt).toBeUndefined();
      expect(res.maxError).toBeLessThan(2e-3);
      expect(res.energyError).toBeLessThan(1e-10);
    });

  it('second-order convergence in space (Crank–Nicolson)', () => {
    const p: HeatParams = { ...base, left: 'fixed', right: 'fixed', TL: 100, TR: 20, profile: 'linear', T0: 20, Thot: 20, duration: 3, r: 0.25 };
    const e1 = simulateHeat({ ...p, nodes: 20 }).maxError;
    const e2 = simulateHeat({ ...p, nodes: 40 }).maxError;
    // the corner discontinuity at x = 0 limits the rate slightly; expect ≳ 1.6
    expect(Math.log2(e1 / e2)).toBeGreaterThan(1.6);
  });

  it('explicit scheme is stable for r ≤ ½ and blows up for r > ½', () => {
    const p: HeatParams = { ...base, left: 'fixed', right: 'fixed', profile: 'hot-spot', scheme: 'explicit', nodes: 40, duration: 10 };
    const ok = simulateHeat({ ...p, r: 0.45 });
    expect(ok.divergedAt).toBeUndefined();
    const [lo, hi] = ok.temperatureSpan;
    for (const f of ok.frames) for (const v of f) expect(v >= lo - 1e-9 && v <= hi + 1e-9).toBe(true);
    const bad = simulateHeat({ ...p, r: 0.6 });
    expect(bad.divergedAt).toBeDefined();
    expect(bad.diagnostics.some((d) => d.level === 'error')).toBe(true);
  });

  it('implicit scheme stays bounded for very large r (unconditional stability)', () => {
    const p: HeatParams = { ...base, profile: 'hot-spot', scheme: 'implicit', r: 50, duration: 30 };
    const res = simulateHeat(p);
    const [lo, hi] = res.temperatureSpan;
    for (const f of res.frames) for (const v of f) expect(v >= lo - 1e-9 && v <= hi + 1e-9).toBe(true);
  });

  it('approaches the steady state and the steady flux', () => {
    const p: HeatParams = { ...base, material: 'copper', length: 20, left: 'fixed', right: 'fixed', TL: 100, TR: 20, duration: 30 };
    const res = simulateHeat(p);
    const last = res.frames[res.frames.length - 1];
    for (let j = 0; j < last.length; j++) expect(Math.abs(last[j] - res.steady[j])).toBeLessThan(1e-3);
    const qEnd = res.series.ch.qL[res.series.length - 1];
    expect(Math.abs(qEnd - res.qSteady) / res.qSteady).toBeLessThan(1e-3);
  });

  it('insulated rod conserves its mean temperature', () => {
    const p: HeatParams = { ...base, left: 'insulated', right: 'insulated', profile: 'hot-spot', T0: 20, Thot: 120, duration: 15 };
    const res = simulateHeat(p);
    const E = res.series.ch.E;
    const m = MATERIALS[p.material];
    const scale = m.rho * m.c * 100 * (p.length / 100); // ρ c ΔT L  [J/m²]
    expect(Math.abs(E[E.length - 1]) / scale).toBeLessThan(1e-12);
    expect(res.series.ch.QL[E.length - 1]).toBe(0);
    // relaxes to the mean of the initial profile: 20 + 0.2·100 = 40 °C
    expect(res.series.ch.Tmid[E.length - 1]).toBeCloseTo(40, 3);
  });
});
