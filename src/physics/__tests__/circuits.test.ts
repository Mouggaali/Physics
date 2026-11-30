import { describe, expect, it } from 'vitest';
import { sampleAt } from '../core/series';
import { CIRCUIT_DEFAULTS, acSteadyState, simulateCircuit } from '../circuits';

const rel = (a: number, b: number) => Math.abs(a - b) / Math.abs(b);
const base = CIRCUIT_DEFAULTS;

describe('RC circuit', () => {
  const p = { ...base, circuit: 'RC' as const, source: 'step' as const, R: 1000, C: 10, duration: 100 };
  const r = simulateCircuit(p);
  const tau = 1000 * 10e-6;

  it('charges as q = CV(1 − e^{−t/τ}) with i(0) = V/R', () => {
    expect(r.tau).toBeCloseTo(tau, 15);
    expect(rel(sampleAt(r.series, 'q', tau), 10e-6 * p.V0 * (1 - Math.exp(-1)))).toBeLessThan(1e-4);
    expect(r.series.ch.i[0]).toBeCloseTo(p.V0 / p.R, 12);
  });

  it('closes the energy balance (half the source energy is dissipated)', () => {
    expect(r.energyError).toBeLessThan(1e-4);
    const last = r.series.length - 1;
    expect(rel(r.series.ch.eR[last], r.series.ch.eC[last])).toBeLessThan(1e-3);
  });

  it('AC steady state matches |Z| = √(R² + X_C²)', () => {
    const q = { ...p, source: 'ac' as const, freq: 50, duration: 200 };
    const ss = acSteadyState(q);
    expect(rel(ss.Z, Math.hypot(1000, 1 / (2 * Math.PI * 50 * 10e-6)))).toBeLessThan(1e-12);
    const s = simulateCircuit(q).series;
    const tail = Array.from(s.ch.i.slice(Math.floor(s.length * 0.8)), Math.abs);
    expect(rel(Math.max(...tail), ss.I)).toBeLessThan(2e-3);
    expect(ss.phase).toBeGreaterThan(0); // capacitive: current leads
  });
});

describe('RL circuit', () => {
  it('current rises to V/R with time constant L/R and v_L(0) = V', () => {
    const p = { ...base, circuit: 'RL' as const, source: 'step' as const, R: 10, L: 100, duration: 100 };
    const r = simulateCircuit(p);
    expect(r.tau).toBeCloseTo(0.01, 15);
    expect(rel(sampleAt(r.series, 'i', 0.01), (p.V0 / p.R) * (1 - Math.exp(-1)))).toBeLessThan(1e-4);
    expect(r.series.ch.vL[0]).toBeCloseTo(p.V0, 10);
    expect(r.energyError).toBeLessThan(1e-4);
  });
});

describe('RLC circuit', () => {
  it('lossless discharge oscillates at f₀ = 1/(2π√LC)', () => {
    const p = { ...base, source: 'discharge' as const, R: 0, duration: 100 };
    const r = simulateCircuit(p);
    const f0 = 1 / (2 * Math.PI * Math.sqrt(0.1 * 100e-6));
    expect(rel(r.f0, f0)).toBeLessThan(1e-12);
    expect(sampleAt(r.series, 'vC', 1 / f0)).toBeCloseTo(p.V0, 3); // limited by linear interpolation of the samples
    expect(r.energyError).toBeLessThan(1e-6);
  });

  it('agrees with the exact solution and conserves energy', () => {
    const r = simulateCircuit(base);
    expect(r.maxError).toBeLessThan(1e-6);
    expect(r.energyError).toBeLessThan(1e-5);
    expect(rel(r.zeta, (10 / 2) * Math.sqrt(100e-6 / 0.1))).toBeLessThan(1e-12);
  });

  it('at resonance the current amplitude is V₀/R and V_C = Q·V₀', () => {
    const f0 = 1 / (2 * Math.PI * Math.sqrt(0.1 * 100e-6));
    const p = { ...base, source: 'ac' as const, freq: f0, R: 20, duration: 400 };
    const ss = acSteadyState(p);
    expect(rel(ss.I, p.V0 / p.R)).toBeLessThan(1e-12);
    const r = simulateCircuit(p);
    expect(rel(ss.VC, r.Q * p.V0)).toBeLessThan(1e-9);
    const tail = Array.from(r.series.ch.i.slice(Math.floor(r.series.length * 0.85)), Math.abs);
    expect(rel(Math.max(...tail), ss.I)).toBeLessThan(5e-3);
  });
});
