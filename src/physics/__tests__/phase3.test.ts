import { describe, expect, it } from 'vitest';
import { jacobiEigen } from '../core/linalg';
import { sampleAt } from '../core/series';
import {
  INTERFERENCE_DEFAULTS,
  STANDING_DEFAULTS,
  WAVE_DEFAULTS,
  interferenceComponents,
  resolveWave,
  resultantAmplitude,
  standingDisplacement,
  standingMode,
  superpose,
  waveDisplacement,
} from '../waves';
import { MDOF_DEFAULTS, computeModes, simulateMDOF } from '../mdof';
import { BEAM_DEFAULTS, betaL, beamModes, simulateBeam, staticDeflectionExact, staticDeflectionModal } from '../beam';
import { COLLISION_DEFAULTS, simulateCollisions, stateAtTime, twoBody1D } from '../collisions';
import { modalProperties } from '../sdof';

const rel = (a: number, b: number) => Math.abs(a - b) / Math.abs(b);

describe('travelling wave', () => {
  it('v = f·λ in every derive mode', () => {
    expect(resolveWave({ ...WAVE_DEFAULTS, derive: 'speed', frequency: 2, wavelength: 3 }).v).toBeCloseTo(6, 12);
    expect(resolveWave({ ...WAVE_DEFAULTS, derive: 'wavelength', frequency: 2, speed: 6 }).lambda).toBeCloseTo(3, 12);
    expect(resolveWave({ ...WAVE_DEFAULTS, derive: 'frequency', wavelength: 3, speed: 6 }).f).toBeCloseTo(2, 12);
  });

  it('pattern moves at speed v in the chosen direction', () => {
    for (const direction of ['right', 'left'] as const) {
      const w = resolveWave({ ...WAVE_DEFAULTS, direction });
      const dt = 0.37;
      for (const x of [0, 1.3, 4.2]) expect(waveDisplacement(w, x + w.dir * w.v * dt, dt)).toBeCloseTo(waveDisplacement(w, x, 0), 12);
    }
  });
});

describe('interference', () => {
  it('two co-propagating waves: amplitude √(A₁²+A₂²+2A₁A₂cosΔφ)', () => {
    for (const dphi of [0, 60, 90, 150, 180]) {
      const p = { ...INTERFERENCE_DEFAULTS, A1: 0.3, A2: 0.2, phi1Deg: 0, phi2Deg: dphi };
      const cs = interferenceComponents(p);
      let max = 0;
      for (let i = 0; i < 2000; i++) max = Math.max(max, Math.abs(superpose(cs, p.speed, 0.7, (i / 2000) * 2)));
      expect(max).toBeCloseTo(resultantAmplitude(0.3, 0.2, (dphi * Math.PI) / 180), 5);
    }
  });

  it('equal amplitudes in anti-phase cancel everywhere', () => {
    const p = { ...INTERFERENCE_DEFAULTS, A1: 0.3, A2: 0.3, phi2Deg: 180 };
    const cs = interferenceComponents(p);
    for (const x of [0, 1, 2.5]) for (const t of [0, 0.3, 1.7]) expect(Math.abs(superpose(cs, p.speed, x, t))).toBeLessThan(1e-12);
  });

  it('counter-propagating equal waves form a standing wave with fixed nodes', () => {
    const p = { ...INTERFERENCE_DEFAULTS, A1: 0.2, A2: 0.2, phi2Deg: 0, dir2: 'left' as const };
    const cs = interferenceComponents(p);
    const lambda = p.speed / p.f1;
    // sin(kx−ωt) + sin(kx+ωt) = 2 sin(kx) cos(ωt) → nodes at x = mλ/2
    for (const t of [0.1, 0.9, 2.3]) expect(Math.abs(superpose(cs, p.speed, lambda / 2, t))).toBeLessThan(1e-12);
  });
});

describe('standing waves', () => {
  it('fixed–fixed: fₙ = n v / 2L and n+1 nodes', () => {
    const m = standingMode({ ...STANDING_DEFAULTS, mode: 3 });
    expect(m.f).toBeCloseTo((3 * Math.sqrt(20 / 0.5)) / (2 * 4), 12);
    expect(m.nodes.length).toBe(4);
    expect(m.antinodes.length).toBe(3);
    for (const x of m.nodes) expect(Math.abs(m.shape(x))).toBeLessThan(1e-12);
  });

  it('fixed–free: odd harmonics only, antinode at the free end', () => {
    const m = standingMode({ ...STANDING_DEFAULTS, boundary: 'fixed-free', mode: 2 });
    expect(m.f / m.f1).toBeCloseTo(3, 12);
    expect(Math.abs(m.shape(STANDING_DEFAULTS.length))).toBeCloseTo(1, 12);
  });

  it('equals the sum of two counter-propagating travelling waves', () => {
    const p = { ...STANDING_DEFAULTS, mode: 2 };
    const m = standingMode(p);
    for (const [x, t] of [[0.7, 0.2], [2.1, 1.3]]) {
      const travelling = (p.amplitude / 2) * (Math.sin(m.k * x - m.omega * t) + Math.sin(m.k * x + m.omega * t));
      expect(standingDisplacement(m, p.amplitude, x, t)).toBeCloseTo(travelling, 12);
    }
  });
});

describe('MDOF', () => {
  it('Jacobi diagonalises a symmetric matrix', () => {
    const { values } = jacobiEigen([[2, -1, 0], [-1, 2, -1], [0, -1, 2]]);
    expect(values[0]).toBeCloseTo(2 - Math.SQRT2, 12);
    expect(values[1]).toBeCloseTo(2, 12);
    expect(values[2]).toBeCloseTo(2 + Math.SQRT2, 12);
  });

  it('2-DOF chain: ω² = (3 ∓ √5)/2 · k/m', () => {
    const md = computeModes([1, 1], [1, 1]);
    expect(md.omega[0] ** 2).toBeCloseTo((3 - Math.sqrt(5)) / 2, 12);
    expect(md.omega[1] ** 2).toBeCloseTo((3 + Math.sqrt(5)) / 2, 12);
  });

  it('modes are M-orthonormal and effective masses sum to the total mass', () => {
    const m = [1200, 1000, 800, 600];
    const md = computeModes(m, [5e5, 4e5, 3e5, 2e5]);
    for (let a = 0; a < 4; a++)
      for (let b = 0; b < 4; b++) {
        const v = md.phi[a].reduce((s, x, i) => s + x * m[i] * md.phi[b][i], 0);
        expect(v).toBeCloseTo(a === b ? 1 : 0, 10);
      }
    expect(md.effMass.reduce((a, b) => a + b, 0)).toBeCloseTo(3600, 6);
  });

  it('1-DOF reduces to the SDOF natural frequency', () => {
    const md = computeModes([2], [200]);
    expect(md.omega[0]).toBeCloseTo(modalProperties(2, 200, 0).omegaN, 12);
  });

  it('modal superposition agrees with direct RK4 integration', () => {
    for (const excitation of ['mode', 'release', 'ground'] as const) {
      const r = simulateMDOF({ ...MDOF_DEFAULTS, n: 4, excitation, modeNo: 2 });
      const peak = Math.max(...r.peak);
      expect(r.maxError / peak).toBeLessThan(1e-6);
    }
  });

  it('a pure mode keeps its shape', () => {
    const r = simulateMDOF({ ...MDOF_DEFAULTS, excitation: 'mode', modeNo: 2, zeta: 0 });
    const phi = r.modes.phi[1];
    for (const t of [0.13, 0.71, 2.4]) {
      const ratio = sampleAt(r.series, 'u0', t) / sampleAt(r.series, 'u2', t);
      if (Math.abs(sampleAt(r.series, 'u2', t)) > 1e-4) expect(ratio).toBeCloseTo(phi[0] / phi[2], 4);
    }
  });
});

describe('Euler–Bernoulli beam', () => {
  it('βₙL roots match tabulated values', () => {
    const cf = betaL('cf', 3);
    expect(cf[0]).toBeCloseTo(1.875104, 5);
    expect(cf[1]).toBeCloseTo(4.694091, 5);
    const cc = betaL('cc', 2);
    expect(cc[0]).toBeCloseTo(4.730041, 5);
    expect(cc[1]).toBeCloseTo(7.853205, 5);
    expect(betaL('cp', 1)[0]).toBeCloseTo(3.926602, 5);
  });

  it('simply supported f₁ = (π/2L²)√(EI/μ)', () => {
    const p = BEAM_DEFAULTS;
    const EI = p.E * 1e9 * p.I * 1e-8;
    const m = beamModes(p, 1)[0];
    expect(m.freq).toBeCloseTo((Math.PI / (2 * p.length ** 2)) * Math.sqrt(EI / p.mu), 9);
  });

  it('mode shapes satisfy the boundary conditions and are mass-normalised', () => {
    for (const support of ['cf', 'cc', 'cp'] as const) {
      const p = { ...BEAM_DEFAULTS, support };
      for (const m of beamModes(p, 5)) {
        expect(Math.abs(m.phi(0))).toBeLessThan(1e-9);
        if (support !== 'cf') expect(Math.abs(m.phi(p.length))).toBeLessThan(1e-6);
        const N = 4000;
        const h = p.length / N;
        let s = 0;
        for (let i = 0; i <= N; i++) s += (i === 0 || i === N ? 1 : i % 2 ? 4 : 2) * m.phi(i * h) ** 2;
        expect((p.mu * s * h) / 3).toBeCloseTo(1, 6);
      }
    }
  });

  it('modal static deflection converges to PL³/48EI and PL³/3EI', () => {
    const ss = { ...BEAM_DEFAULTS, support: 'ss' as const, loadPos: 0.5 };
    const EI = ss.E * 1e9 * ss.I * 1e-8;
    const P = ss.F0 * 1e3;
    expect(staticDeflectionExact(ss, ss.length / 2)).toBeCloseTo((P * ss.length ** 3) / (48 * EI), 12);
    expect(rel(staticDeflectionModal(ss, ss.length / 2, 41), (P * ss.length ** 3) / (48 * EI))).toBeLessThan(1e-4);
    const cf = { ...BEAM_DEFAULTS, support: 'cf' as const, loadPos: 1 };
    expect(rel(staticDeflectionModal(cf, cf.length, 12), (P * cf.length ** 3) / (3 * EI))).toBeLessThan(1e-3);
  });

  it('released beam oscillates about zero starting from the static shape', () => {
    const r = simulateBeam({ ...BEAM_DEFAULTS, modes: 8 });
    expect(rel(sampleAt(r.series, 'w', 0), r.staticProbeExact!)).toBeLessThan(2e-3);
  });
});

describe('collisions', () => {
  it('1-D two-body collision matches the closed form (e = 1, 0.5, 0)', () => {
    for (const e of [1, 0.5, 0]) {
      const p = { ...COLLISION_DEFAULTS, e };
      const r = simulateCollisions(p);
      const [v1, v2] = twoBody1D(p.m1, p.m2, p.v1, p.v2, e);
      const s = stateAtTime(r, p.duration);
      expect(s.vx[0]).toBeCloseTo(v1, 12);
      expect(s.vx[1]).toBeCloseTo(v2, 12);
      expect(r.momentumEnd[0]).toBeCloseTo(r.momentum0[0], 12);
      const lost = r.impacts.reduce((a, i) => a + i.keLost, 0);
      expect(r.ke0 - r.keEnd).toBeCloseTo(lost, 10);
    }
  });

  it("Newton's cradle: three equal elastic carts transfer the velocity", () => {
    const r = simulateCollisions({ ...COLLISION_DEFAULTS, count: '3', m1: 1, m2: 1, m3: 1, v1: 2, v2: 0, v3: 0, e: 1, duration: 10 });
    const s = stateAtTime(r, 10);
    expect(s.vx[0]).toBeCloseTo(0, 12);
    expect(s.vx[1]).toBeCloseTo(0, 12);
    expect(s.vx[2]).toBeCloseTo(2, 12);
  });

  it('2-D elastic, equal masses, one at rest: 90° between final velocities', () => {
    const r = simulateCollisions({ ...COLLISION_DEFAULTS, mode: '2d', m1: 1, m2: 1, v1: 2, v2: 0, offset: 0.3, e: 1 });
    expect(r.impacts.length).toBe(1);
    const s = stateAtTime(r, r.impacts[0].t + 0.5);
    const dotp = s.vx[0] * s.vx[1] + s.vy[0] * s.vy[1];
    expect(Math.abs(dotp)).toBeLessThan(1e-12);
    expect(r.keEnd).toBeCloseTo(r.ke0, 12);
    expect(r.momentumEnd[1]).toBeCloseTo(r.momentum0[1], 12);
  });
});
