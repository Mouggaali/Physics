import { describe, expect, it } from 'vitest';
import { ellipticK } from '../core/math';
import { integrateRK4 } from '../core/integrators';
import { sampleAt } from '../core/series';
import { PROJECTILE_DEFAULTS, rangeVsAngle, simulateProjectile, vacuumSolution } from '../projectile';
import { PENDULUM_DEFAULTS, exactPeriod, simulatePendulum } from '../pendulum';
import { SDOF_DEFAULTS, freeResponse, harmonicSteadyState, modalProperties, simulateSDOF } from '../sdof';
import { RESONANCE_DEFAULTS, daf, peakDAF, peakRatio, simulateResonance } from '../resonance';

const rel = (a: number, b: number) => Math.abs(a - b) / Math.abs(b);

describe('core', () => {
  it('K(0) = π/2 and K(1/√2) matches reference', () => {
    expect(ellipticK(0)).toBeCloseTo(Math.PI / 2, 14);
    expect(ellipticK(Math.SQRT1_2)).toBeCloseTo(1.8540746773013719, 12);
  });

  it('RK4 is 4th order on y\' = −y', () => {
    const err = (h: number) => {
      let y = 0;
      integrateRK4((_t, s, o) => { o[0] = -s[0]; }, [1], 0, h, Math.round(1 / h), (_i, _t, s) => { y = s[0]; });
      return Math.abs(y - Math.exp(-1));
    };
    const order = Math.log2(err(0.1) / err(0.05));
    expect(order).toBeGreaterThan(3.8);
    expect(order).toBeLessThan(4.2);
  });
});

describe('projectile', () => {
  it('vacuum range at 45° equals v²/g', () => {
    const r = simulateProjectile({ ...PROJECTILE_DEFAULTS, angleDeg: 45, h0: 0, drag: false });
    expect(r.method).toBe('analytical');
    expect(r.range).toBeCloseTo((30 * 30) / 9.81, 9);
    expect(r.maxHeight).toBeCloseTo((30 * 30) / (4 * 9.81), 9);
    expect(r.flightTime).toBeCloseTo((2 * 30 * Math.SQRT1_2) / 9.81, 9);
  });

  it('launch height increases flight time per closed form', () => {
    const v = vacuumSolution({ ...PROJECTILE_DEFAULTS, angleDeg: 0, v0: 10, h0: 20 });
    expect(v.flightTime).toBeCloseTo(Math.sqrt((2 * 20) / 9.81), 12);
    expect(v.range).toBeCloseTo(10 * Math.sqrt((2 * 20) / 9.81), 12);
  });

  it('numerical drag solution converges to vacuum when drag → 0', () => {
    const p = { ...PROJECTILE_DEFAULTS, drag: true, rho: 1e-9 };
    const r = simulateProjectile(p);
    expect(r.method).toBe('numerical');
    expect(rel(r.range, r.vacuum.range)).toBeLessThan(1e-6);
    expect(rel(r.flightTime, r.vacuum.flightTime)).toBeLessThan(1e-6);
  });

  it('drag shortens range and approaches terminal speed in a long fall', () => {
    const r = simulateProjectile({ ...PROJECTILE_DEFAULTS, drag: true });
    expect(r.range).toBeLessThan(r.vacuum.range);
    const fall = simulateProjectile({ ...PROJECTILE_DEFAULTS, drag: true, v0: 0, angleDeg: 0, h0: 3000 });
    expect(rel(fall.impactSpeed, fall.terminalSpeed!)).toBeLessThan(1e-3);
  });

  it('optimal angle is 45° in vacuum and lower with drag', () => {
    const vac = rangeVsAngle({ ...PROJECTILE_DEFAULTS, drag: false }, 1);
    const best = vac.reduce((a, b) => (b.range > a.range ? b : a));
    expect(best.angle).toBe(45);
    const drag = rangeVsAngle({ ...PROJECTILE_DEFAULTS, drag: true, v0: 40 }, 1);
    const bestD = drag.reduce((a, b) => (b.range > a.range ? b : a));
    expect(bestD.angle).toBeLessThan(45);
  });
});

describe('pendulum', () => {
  it('small amplitude period matches 2π√(L/g)', () => {
    const r = simulatePendulum({ ...PENDULUM_DEFAULTS, theta0Deg: 1, damping: 0, duration: 20 });
    expect(rel(r.periodMeasured, r.periodSmall)).toBeLessThan(5e-5);
  });

  it('large amplitude period matches elliptic-integral solution', () => {
    for (const a of [60, 120, 170]) {
      const r = simulatePendulum({ ...PENDULUM_DEFAULTS, theta0Deg: a, damping: 0, duration: 40 });
      expect(rel(r.periodMeasured, exactPeriod(1.5, 9.81, (a * Math.PI) / 180))).toBeLessThan(1e-5);
    }
  });

  it('conserves energy without damping and balances it with damping', () => {
    const r = simulatePendulum({ ...PENDULUM_DEFAULTS, theta0Deg: 90, damping: 0 });
    expect(r.energyError).toBeLessThan(1e-7);
    const d = simulatePendulum({ ...PENDULUM_DEFAULTS, theta0Deg: 90, damping: 0.3 });
    expect(d.energyError).toBeLessThan(1e-6);
  });
});

describe('SDOF', () => {
  it('modal properties', () => {
    const mp = modalProperties(2, 200, 2);
    expect(mp.omegaN).toBeCloseTo(10, 12);
    expect(mp.zeta).toBeCloseTo(0.05, 12);
    expect(mp.omegaD).toBeCloseTo(10 * Math.sqrt(1 - 0.0025), 12);
  });

  it.each([
    ['underdamped', 2],
    ['critical', 40],
    ['overdamped', 120],
  ])('free vibration (%s) matches analytical solution', (_name, c) => {
    const r = simulateSDOF({ ...SDOF_DEFAULTS, damping: c, v0: 0.3 });
    expect(r.maxError).toBeLessThan(1e-7);
    expect(r.energyBalanceError).toBeLessThan(1e-5);
  });

  it('analytical free response satisfies initial conditions', () => {
    for (const c of [0, 2, 40, 120]) {
      const mp = modalProperties(2, 200, c);
      expect(freeResponse(mp, 0.1, 0.3, 0)).toBeCloseTo(0.1, 12);
      const h = 1e-6;
      expect((freeResponse(mp, 0.1, 0.3, h) - freeResponse(mp, 0.1, 0.3, -0)) / h).toBeCloseTo(0.3, 4);
    }
  });

  it('step load: overshoot 1 + exp(−ζπ/√(1−ζ²)) and settles at F₀/k', () => {
    const r = simulateSDOF({ ...SDOF_DEFAULTS, x0: 0, v0: 0, load: 'step', loadStart: 0, duration: 60 });
    const z = r.modal.zeta;
    expect(r.maxError).toBeLessThan(1e-7);
    expect(rel(r.peakDisplacement / r.staticDeflection, 1 + Math.exp((-z * Math.PI) / Math.sqrt(1 - z * z)))).toBeLessThan(1e-4);
    expect(sampleAt(r.series, 'x', 60)).toBeCloseTo(r.staticDeflection, 5);
  });

  it('impulse load matches analytical superposition', () => {
    const r = simulateSDOF({ ...SDOF_DEFAULTS, x0: 0, v0: 0, load: 'impulse', loadStart: 0.5, pulseDuration: 0.03 });
    expect(r.maxError).toBeLessThan(1e-7);
  });

  it('harmonic load reaches analytical steady-state amplitude', () => {
    const p = { ...SDOF_DEFAULTS, x0: 0, v0: 0, load: 'harmonic' as const, damping: 8, duration: 40 };
    const r = simulateSDOF(p);
    const ss = harmonicSteadyState(r.modal, p.stiffness, p.F0, 2 * Math.PI * p.forcingFreq);
    const tail = r.series.ch.x.slice(Math.floor(r.series.length * 0.8));
    const amp = Math.max(...Array.from(tail, Math.abs));
    expect(rel(amp, ss.amplitude)).toBeLessThan(1e-3);
    expect(r.maxError).toBeLessThan(1e-7);
    expect(r.energyBalanceError).toBeLessThan(1e-4);
  });
});

describe('resonance', () => {
  it('DAF limits and peak location', () => {
    expect(daf(0, 0.1)).toBe(1);
    expect(daf(1, 0.1)).toBeCloseTo(5, 12);
    const z = 0.1;
    const rp = peakRatio(z);
    expect(daf(rp, z)).toBeCloseTo(peakDAF(z), 12);
    expect(daf(rp * 1.001, z)).toBeLessThan(peakDAF(z));
    expect(daf(rp * 0.999, z)).toBeLessThan(peakDAF(z));
    expect(peakRatio(0.8)).toBe(0);
  });

  it('time response converges to analytical steady state', () => {
    const r = simulateResonance({ ...RESONANCE_DEFAULTS, zeta: 0.1, duration: 30 });
    const s = r.sdof.series;
    const tail = s.ch.x.slice(Math.floor(s.length * 0.85));
    const amp = Math.max(...Array.from(tail, Math.abs));
    expect(rel(amp, r.amplitude)).toBeLessThan(2e-3);
  });
});
