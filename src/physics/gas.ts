import { createSeries, type TimeSeries } from './core/series';
import { error, info, warn, type Diagnostic } from './core/validation';

/**
 * Two-dimensional hard-disk gas in a square box (kinetic theory).
 *
 * N equal discs move freely and collide elastically with each other and
 * with the walls. Pressure is measured from the momentum transferred to the
 * walls and compared with the 2-D ideal-gas law P·A = N k T and with the
 * Henderson equation of state for hard discs. The speed distribution relaxes
 * to the 2-D Maxwell–Boltzmann (Rayleigh) distribution.
 *
 * Units inside the integrator: nm, ps, nm/ps (= 1000 m/s).
 */
export const K_B = 1.380649e-23;
export const AMU_KG = 1.66053906660e-27;

export type Species = 'He' | 'Ne' | 'Ar' | 'Xe';
export const SPECIES: Record<Species, { label: string; mass: number }> = {
  He: { label: 'Helium (4 u)', mass: 4.0026 },
  Ne: { label: 'Neon (20 u)', mass: 20.18 },
  Ar: { label: 'Argon (40 u)', mass: 39.95 },
  Xe: { label: 'Xenon (131 u)', mass: 131.29 },
};

export interface GasParams {
  species: Species;
  N: number;
  /** initial temperature [K] */
  temperature: number;
  /** box side [nm] */
  box: number;
  /** disc radius [nm] */
  radius: number;
  initial: 'equal' | 'maxwell';
  seed: number;
  /** simulated time [ps] */
  duration: number;
}

export const GAS_DEFAULTS: GasParams = {
  species: 'Ar',
  N: 150,
  temperature: 300,
  box: 40,
  radius: 0.25,
  initial: 'equal',
  seed: 1,
  duration: 800,
};

/** Small deterministic PRNG (mulberry32) so runs are reproducible. */
export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface GasResult {
  N: number;
  L: number;
  r: number;
  frames: number;
  frameDt: number;
  /** positions per frame: [x0, y0, x1, y1, …] [nm] */
  positions: Float32Array;
  /** speeds per frame [m/s] */
  speeds: Float32Array;
  /** running quantities per frame: P (running mean, mN/m), kurt = ⟨v⁴⟩/⟨v²⟩², coll (collisions per particle) */
  series: TimeSeries<'P' | 'kurt' | 'coll'>;
  massKg: number;
  /** kinetic temperature from ⟨½mv²⟩ = kT (constant) [K] */
  Tkin: number;
  /** pressures [mN/m] */
  Pmeasured: number;
  Pideal: number;
  Phenderson: number;
  packing: number;
  meanFreePath: number;
  vMostProbable: number;
  vMean: number;
  vRms: number;
  energyDrift: number;
  wallCollisions: number;
  pairCollisions: number;
  effectiveDuration: number;
  diagnostics: Diagnostic[];
}

/** 2-D Maxwell–Boltzmann speed distribution f(v) = (m v / kT) exp(−m v² / 2kT) [1/(m/s)]. */
export function maxwell2D(v: number, massKg: number, T: number): number {
  const a = massKg / (K_B * T);
  return a * v * Math.exp(-0.5 * a * v * v);
}

/** Henderson equation of state for hard discs: Z = PA/NkT = (1 + η²/8)/(1 − η)². */
export function hendersonZ(eta: number): number {
  return (1 + (eta * eta) / 8) / (1 - eta) ** 2;
}

export function simulateGas(p: GasParams): GasResult {
  const d: Diagnostic[] = [];
  const N = Math.max(2, Math.round(p.N));
  const L = p.box;
  const r = p.radius;
  const massKg = SPECIES[p.species].mass * AMU_KG;
  const kT = K_B * p.temperature;
  const vScale = Math.sqrt(kT / massKg) / 1000; // σ of one velocity component [nm/ps]
  const rand = mulberry32(p.seed * 7919 + 17);

  // ── initial positions on a jittered lattice ───────────────────────────
  const cols = Math.ceil(Math.sqrt(N));
  const cell = L / cols;
  let rr = r;
  if (cell < 2.2 * r) {
    rr = cell / 2.2;
    d.push(error('Too dense', `${N} discs of radius ${r} nm do not fit in the box; the radius was reduced to ${rr.toFixed(3)} nm.`));
  }
  const x = new Float64Array(N);
  const y = new Float64Array(N);
  const vx = new Float64Array(N);
  const vy = new Float64Array(N);
  for (let i = 0; i < N; i++) {
    const cx = (i % cols) + 0.5;
    const cy = Math.floor(i / cols) + 0.5;
    const jitter = Math.max(0, cell / 2 - rr * 1.05);
    x[i] = cx * cell + (rand() * 2 - 1) * jitter;
    y[i] = cy * cell + (rand() * 2 - 1) * jitter;
  }
  // ── initial velocities ─────────────────────────────────────────────────
  for (let i = 0; i < N; i++) {
    if (p.initial === 'equal') {
      const ang = rand() * 2 * Math.PI;
      const s = Math.SQRT2 * vScale; // ⟨v²⟩ = 2kT/m
      vx[i] = s * Math.cos(ang);
      vy[i] = s * Math.sin(ang);
    } else {
      const g = () => Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(2 * Math.PI * rand());
      vx[i] = vScale * g();
      vy[i] = vScale * g();
    }
  }
  // rescale to exactly ⟨½mv²⟩ = kT
  let ke = 0;
  for (let i = 0; i < N; i++) ke += vx[i] ** 2 + vy[i] ** 2;
  const target = 2 * N * vScale * vScale;
  const f = Math.sqrt(target / ke);
  for (let i = 0; i < N; i++) {
    vx[i] *= f;
    vy[i] *= f;
  }
  const E0 = target;

  // ── time stepping with a cell list ─────────────────────────────────────
  const vRms = Math.SQRT2 * vScale;
  const dt = (0.2 * rr) / (3 * vRms);
  let steps = Math.ceil(p.duration / dt);
  const budget = 1.5e7;
  if (steps * N > budget) {
    steps = Math.floor(budget / N);
    d.push(warn('Run shortened', `To stay responsive the simulation was limited to ${(steps * dt).toFixed(0)} ps. Reduce N or the duration.`));
  }
  const tEnd = steps * dt;
  const frames = 480;
  const frameEvery = Math.max(1, Math.floor(steps / (frames - 1)));
  const nFrames = Math.floor(steps / frameEvery) + 1;
  const positions = new Float32Array(nFrames * N * 2);
  const speeds = new Float32Array(nFrames * N);
  const series = createSeries(['P', 'kurt', 'coll'] as const, nFrames, frameEvery * dt);

  const cellSize = Math.max(2 * rr, L / 64);
  const nc = Math.max(1, Math.floor(L / cellSize));
  const head = new Int32Array(nc * nc);
  const next = new Int32Array(N);
  let impulse = 0; // Σ 2 m |v_n| at the walls [kg·nm/ps]
  let wallHits = 0;
  let pairHits = 0;
  const diam2 = 4 * rr * rr;

  const record = (k: number, t: number) => {
    let s2 = 0;
    let s4 = 0;
    for (let i = 0; i < N; i++) {
      positions[2 * (k * N + i)] = x[i];
      positions[2 * (k * N + i) + 1] = y[i];
      const v2 = vx[i] * vx[i] + vy[i] * vy[i];
      speeds[k * N + i] = Math.sqrt(v2) * 1000;
      s2 += v2;
      s4 += v2 * v2;
    }
    s2 /= N;
    s4 /= N;
    series.ch.kurt[k] = s4 / (s2 * s2);
    // 2-D pressure = force per unit wall length. impulse [kg·nm/ps] = 1e3 kg·m/s,
    // t [ps] = 1e-12 s, L [nm] = 1e-9 m  →  P [N/m] = impulse·1e24 / (4 L t); ×1e3 for mN/m
    series.ch.P[k] = t > 0 ? (impulse * 1e27) / (4 * L * t) : NaN;
    series.ch.coll[k] = (2 * pairHits) / N;
  };
  record(0, 0);

  for (let step = 1; step <= steps; step++) {
    for (let i = 0; i < N; i++) {
      x[i] += vx[i] * dt;
      y[i] += vy[i] * dt;
      if (x[i] < rr && vx[i] < 0) {
        vx[i] = -vx[i];
        impulse += 2 * massKg * vx[i];
        wallHits++;
      } else if (x[i] > L - rr && vx[i] > 0) {
        impulse += 2 * massKg * vx[i];
        vx[i] = -vx[i];
        wallHits++;
      }
      if (y[i] < rr && vy[i] < 0) {
        vy[i] = -vy[i];
        impulse += 2 * massKg * vy[i];
        wallHits++;
      } else if (y[i] > L - rr && vy[i] > 0) {
        impulse += 2 * massKg * vy[i];
        vy[i] = -vy[i];
        wallHits++;
      }
    }
    // cell list
    head.fill(-1);
    for (let i = 0; i < N; i++) {
      const cx = Math.min(nc - 1, Math.max(0, Math.floor(x[i] / cellSize)));
      const cy = Math.min(nc - 1, Math.max(0, Math.floor(y[i] / cellSize)));
      const c = cy * nc + cx;
      next[i] = head[c];
      head[c] = i;
    }
    for (let i = 0; i < N; i++) {
      const cx = Math.min(nc - 1, Math.max(0, Math.floor(x[i] / cellSize)));
      const cy = Math.min(nc - 1, Math.max(0, Math.floor(y[i] / cellSize)));
      for (let oy = -1; oy <= 1; oy++) {
        const yy = cy + oy;
        if (yy < 0 || yy >= nc) continue;
        for (let ox = -1; ox <= 1; ox++) {
          const xx = cx + ox;
          if (xx < 0 || xx >= nc) continue;
          for (let j = head[yy * nc + xx]; j >= 0; j = next[j]) {
            if (j <= i) continue;
            const dx = x[j] - x[i];
            const dy = y[j] - y[i];
            const dist2 = dx * dx + dy * dy;
            if (dist2 >= diam2 || dist2 === 0) continue;
            const dd = Math.sqrt(dist2);
            const nx = dx / dd;
            const ny = dy / dd;
            const rel = (vx[i] - vx[j]) * nx + (vy[i] - vy[j]) * ny;
            if (rel <= 0) continue; // already separating
            // equal masses, elastic: exchange the normal velocity components
            vx[i] -= rel * nx;
            vy[i] -= rel * ny;
            vx[j] += rel * nx;
            vy[j] += rel * ny;
            pairHits++;
          }
        }
      }
    }
    if (step % frameEvery === 0) record(step / frameEvery, step * dt);
  }

  let Ef = 0;
  for (let i = 0; i < N; i++) Ef += vx[i] ** 2 + vy[i] ** 2;
  const A = L * L * 1e-18; // m²
  const Tkin = p.temperature;
  const Pideal = ((N * K_B * Tkin) / A) * 1e3; // mN/m
  const packing = (N * Math.PI * rr * rr) / (L * L);
  const Pmeasured = series.ch.P[nFrames - 1];
  const vmp = Math.sqrt(kT / massKg);
  const meanFreePath = 1 / (2 * Math.SQRT2 * (N / (L * L)) * rr);

  if (packing > 0.3) d.push(warn('Dense fluid', `Packing fraction η = ${packing.toFixed(2)}. The gas is far from ideal: excluded area and collisions raise the pressure well above NkT/A.`));
  if (meanFreePath > L) d.push(info('Rarefied gas', `The mean free path (${meanFreePath.toFixed(0)} nm) exceeds the box size: molecules mostly hit the walls, so the speed distribution relaxes slowly.`));
  if (p.initial === 'equal') d.push(info('Relaxation', 'All molecules start with the same speed. Collisions randomise the speeds into the Maxwell–Boltzmann distribution — watch the histogram and the kurtosis approach 2.'));

  return {
    N,
    L,
    r: rr,
    frames: nFrames,
    frameDt: frameEvery * dt,
    positions,
    speeds,
    series,
    massKg,
    Tkin,
    Pmeasured,
    Pideal,
    Phenderson: Pideal * hendersonZ(packing),
    packing,
    meanFreePath,
    vMostProbable: vmp,
    vMean: Math.sqrt((Math.PI * kT) / (2 * massKg)),
    vRms: Math.sqrt((2 * kT) / massKg),
    energyDrift: Math.abs(Ef - E0) / E0,
    wallCollisions: wallHits,
    pairCollisions: pairHits,
    effectiveDuration: tEnd,
    diagnostics: d,
  };
}
