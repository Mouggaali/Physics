import { createSeries, type TimeSeries } from './core/series';
import { error, info, warn, type Diagnostic } from './core/validation';

/**
 * Transient heat conduction in a rod (1-D, lateral surface insulated):
 *
 *   ∂T/∂t = α ∂²T/∂x²,   α = k / (ρ c)
 *
 * Left end:  fixed temperature or insulated.
 * Right end: fixed temperature, insulated or convection −k ∂T/∂x = h (T − T∞).
 *
 * Numerical solution: finite differences in space (second order, ghost nodes
 * for flux conditions) and the θ-scheme in time (explicit FTCS θ = 0,
 * Crank–Nicolson θ = ½, implicit BTCS θ = 1). The scheme is written in
 * conservative form, so the discrete heat balance closes to round-off.
 *
 * Exact solution: steady profile + eigenfunction series
 *   T = T_s(x) + Σ b_n X_n(x) exp(−α λ_n² t)
 * with the Sturm–Liouville eigenvalues of each boundary combination.
 */
export type LeftBC = 'fixed' | 'insulated';
export type RightBC = 'fixed' | 'insulated' | 'convection';
export type Scheme = 'explicit' | 'crank-nicolson' | 'implicit';
export type InitialProfile = 'uniform' | 'hot-spot' | 'linear';
export type MaterialId = 'copper' | 'aluminium' | 'steel' | 'stainless' | 'glass' | 'brick' | 'wood';

export interface Material {
  label: string;
  /** thermal conductivity [W/(m·K)] */
  k: number;
  /** density [kg/m³] */
  rho: number;
  /** specific heat [J/(kg·K)] */
  c: number;
}

export const MATERIALS: Record<MaterialId, Material> = {
  copper: { label: 'Copper', k: 401, rho: 8960, c: 385 },
  aluminium: { label: 'Aluminium', k: 237, rho: 2700, c: 897 },
  steel: { label: 'Carbon steel', k: 50, rho: 7850, c: 490 },
  stainless: { label: 'Stainless steel', k: 16, rho: 8000, c: 500 },
  glass: { label: 'Glass', k: 1.0, rho: 2500, c: 840 },
  brick: { label: 'Brick', k: 0.7, rho: 1900, c: 840 },
  wood: { label: 'Pine wood', k: 0.12, rho: 500, c: 1600 },
};

export interface HeatParams {
  material: MaterialId;
  /** rod length [cm] */
  length: number;
  left: LeftBC;
  right: RightBC;
  /** left wall temperature [°C] */
  TL: number;
  /** right wall temperature [°C] */
  TR: number;
  /** ambient temperature for convection [°C] */
  Tinf: number;
  /** convection coefficient [W/(m²·K)] */
  h: number;
  profile: InitialProfile;
  /** initial temperature [°C] */
  T0: number;
  /** hot-spot / second end temperature of the initial profile [°C] */
  Thot: number;
  scheme: Scheme;
  /** number of intervals */
  nodes: number;
  /** mesh Fourier number r = α Δt / Δx² */
  r: number;
  /** simulated time [min] */
  duration: number;
}

export const HEAT_DEFAULTS: HeatParams = {
  material: 'aluminium',
  length: 30,
  left: 'fixed',
  right: 'convection',
  TL: 100,
  TR: 20,
  Tinf: 20,
  h: 25,
  profile: 'uniform',
  T0: 20,
  Thot: 200,
  scheme: 'crank-nicolson',
  nodes: 40,
  r: 0.4,
  duration: 20,
};

export type HeatChannel = 'Tq1' | 'Tmid' | 'Tq3' | 'Tend' | 'qL' | 'qR' | 'QL' | 'QR' | 'E' | 'err';
const CHANNELS: readonly HeatChannel[] = ['Tq1', 'Tmid', 'Tq3', 'Tend', 'qL', 'qR', 'QL', 'QR', 'E', 'err'];

export interface HeatResult {
  /** node positions [m] */
  x: Float64Array;
  /** temperature profiles, one per output frame (numerical) */
  frames: Float64Array[];
  /** exact profiles at the same output times */
  exact: Float64Array[];
  /** steady-state profile */
  steady: Float64Array;
  /** probe / flux time series (time in seconds). qL: heat flux into the left end, qR: out of the right end [W/m²]; QL, QR, E cumulative [J/m²]; err: max |T − T_exact| [K] */
  series: TimeSeries<HeatChannel>;
  alpha: number;
  k: number;
  dx: number;
  dt: number;
  steps: number;
  /** effective mesh Fourier number (may differ from the requested one if capped) */
  r: number;
  /** stability limit of the explicit scheme */
  rMax: number;
  /** Biot number hL/k (convection only) */
  Bi: number;
  /** slowest decay time 1/(α λ₁²) [s]; Infinity if no decay */
  tau1: number;
  /** steady heat flux through the rod (into the left end) [W/m²] */
  qSteady: number;
  /** max |numerical − exact| relative to the temperature span, for t > 0 */
  maxError: number;
  /** relative closure of the discrete heat balance */
  energyError: number;
  /** time at which the explicit scheme blew up [s] */
  divergedAt?: number;
  temperatureSpan: [number, number];
  diagnostics: Diagnostic[];
}

const SI = (p: HeatParams) => {
  const m = MATERIALS[p.material] ?? MATERIALS.aluminium;
  return { ...m, L: p.length * 1e-2, T: p.duration * 60, alpha: m.k / (m.rho * m.c) };
};

/** Initial temperature f(x). */
export function initialTemperature(p: HeatParams, x: number, L: number): number {
  if (p.profile === 'uniform') return p.T0;
  if (p.profile === 'linear') return p.T0 + ((p.Thot - p.T0) * x) / L;
  return Math.abs(x / L - 0.5) <= 0.1 ? p.Thot : p.T0;
}

/** Steady-state temperature profile and the steady heat flux into the left end. */
export function steadyState(p: HeatParams): { T: (x: number) => number; q: number } {
  const { L, k } = SI(p);
  if (p.left === 'fixed') {
    if (p.right === 'fixed') return { T: (x) => p.TL + ((p.TR - p.TL) * x) / L, q: (k * (p.TL - p.TR)) / L };
    if (p.right === 'insulated') return { T: () => p.TL, q: 0 };
    const g = (p.h * (p.Tinf - p.TL)) / (k + p.h * L);
    return { T: (x) => p.TL + g * x, q: -k * g };
  }
  if (p.right === 'fixed') return { T: () => p.TR, q: 0 };
  if (p.right === 'convection') return { T: () => p.Tinf, q: 0 };
  // both insulated: the mean of the initial profile is conserved
  const mean = p.profile === 'uniform' ? p.T0 : p.profile === 'linear' ? 0.5 * (p.T0 + p.Thot) : p.T0 + 0.2 * (p.Thot - p.T0);
  return { T: () => mean, q: 0 };
}

function bisect(f: (x: number) => number, a: number, b: number): number {
  let fa = f(a);
  for (let i = 0; i < 100; i++) {
    const m = 0.5 * (a + b);
    const fm = f(m);
    if (fa * fm <= 0) b = m;
    else {
      a = m;
      fa = fm;
    }
  }
  return 0.5 * (a + b);
}

/** Eigenvalues λ_n [1/m] and eigenfunctions X_n of the boundary combination. */
export function eigenModes(p: HeatParams, count: number): { lambda: number[]; X: (n: number, x: number) => number } {
  const { L, k } = SI(p);
  const Bi = (p.h * L) / k;
  const mu: number[] = [];
  let trig: 'sin' | 'cos' = 'sin';
  if (p.left === 'fixed') {
    if (p.right === 'fixed') for (let n = 1; n <= count; n++) mu.push(n * Math.PI);
    else if (p.right === 'insulated') for (let n = 1; n <= count; n++) mu.push((n - 0.5) * Math.PI);
    // X = sin(μx/L),  −k X'(L) = h X(L)  ⇒  Bi·sin μ + μ cos μ = 0
    else for (let n = 1; n <= count; n++) mu.push(bisect((m) => Bi * Math.sin(m) + m * Math.cos(m), (n - 0.5) * Math.PI, n * Math.PI));
  } else {
    trig = 'cos';
    if (p.right === 'fixed') for (let n = 1; n <= count; n++) mu.push((n - 0.5) * Math.PI);
    else if (p.right === 'insulated') for (let n = 1; n <= count; n++) mu.push(n * Math.PI);
    // X = cos(μx/L)  ⇒  μ sin μ − Bi cos μ = 0
    else for (let n = 0; n < count; n++) mu.push(bisect((m) => m * Math.sin(m) - Bi * Math.cos(m), n * Math.PI, (n + 0.5) * Math.PI));
  }
  const lambda = mu.map((m) => m / L);
  const X = trig === 'sin' ? (n: number, x: number) => Math.sin(lambda[n] * x) : (n: number, x: number) => Math.cos(lambda[n] * x);
  return { lambda, X };
}

/** Builds the exact solution T(x, t) as a function of time for a fixed set of x. */
export function exactSolution(p: HeatParams, xs: ArrayLike<number>, modes = 400) {
  const { L, alpha } = SI(p);
  const ss = steadyState(p);
  const { lambda, X } = eigenModes(p, modes);
  // coefficients by composite Simpson quadrature on a fine grid
  const nq = 4000;
  const hq = L / nq;
  const f = new Float64Array(nq + 1);
  for (let i = 0; i <= nq; i++) {
    const x = i * hq;
    f[i] = initialTemperature(p, x, L) - ss.T(x);
  }
  const b = lambda.map((_, n) => {
    let num = 0;
    let den = 0;
    for (let i = 0; i <= nq; i++) {
      const w = i === 0 || i === nq ? 1 : i % 2 ? 4 : 2;
      const xv = X(n, i * hq);
      num += w * f[i] * xv;
      den += w * xv * xv;
    }
    return num / den;
  });
  const Ts = Array.from(xs, (x) => ss.T(x));
  const basis = lambda.map((_, n) => Array.from(xs, (x) => X(n, x)));
  return {
    lambda,
    b,
    at(t: number): Float64Array {
      const out = Float64Array.from(Ts);
      for (let n = 0; n < lambda.length; n++) {
        const a = b[n] * Math.exp(-alpha * lambda[n] * lambda[n] * t);
        if (Math.abs(a) < 1e-14) continue;
        const bn = basis[n];
        for (let j = 0; j < out.length; j++) out[j] += a * bn[j];
      }
      return out;
    },
  };
}

/** Solves a tridiagonal system (Thomas algorithm). a: sub, b: diag, c: super. */
function thomas(a: Float64Array, b: Float64Array, c: Float64Array, d: Float64Array, out: Float64Array, cp: Float64Array, dp: Float64Array) {
  const n = b.length;
  cp[0] = c[0] / b[0];
  dp[0] = d[0] / b[0];
  for (let i = 1; i < n; i++) {
    const m = b[i] - a[i] * cp[i - 1];
    cp[i] = c[i] / m;
    dp[i] = (d[i] - a[i] * dp[i - 1]) / m;
  }
  out[n - 1] = dp[n - 1];
  for (let i = n - 2; i >= 0; i--) out[i] = dp[i] - cp[i] * out[i + 1];
}

const MAX_STEPS = 200_000;
const FRAMES = 240;

export function simulateHeat(p: HeatParams): HeatResult {
  const { L, T, alpha, k, rho, c } = SI(p);
  const d: Diagnostic[] = [];
  const N = Math.max(4, Math.round(p.nodes));
  const dx = L / N;
  const theta = p.scheme === 'explicit' ? 0 : p.scheme === 'implicit' ? 1 : 0.5;
  const beta = (p.h * dx) / k; // h Δx / k
  const conv = p.right === 'convection';

  // time step from the requested mesh Fourier number, capped to MAX_STEPS
  let dt = (p.r * dx * dx) / alpha;
  let steps = Math.max(20, Math.ceil(T / dt));
  if (steps > MAX_STEPS) {
    steps = MAX_STEPS;
    d.push(info('Time step enlarged', `The requested r would need more than ${MAX_STEPS.toLocaleString('en')} steps; Δt was increased to keep the computation fast.`));
  }
  dt = T / steps;
  const r = (alpha * dt) / (dx * dx);
  const rMax = conv ? 1 / (2 + 2 * beta) : 0.5;

  // ── operator A (T' = α/Δx² (A T + g)), rows for every node ──
  // Dirichlet nodes are kept fixed (row = 0).
  const n = N + 1;
  const sub = new Float64Array(n);
  const dia = new Float64Array(n);
  const sup = new Float64Array(n);
  const g = new Float64Array(n);
  const fixed = new Uint8Array(n);
  for (let j = 1; j < N; j++) {
    sub[j] = 1;
    dia[j] = -2;
    sup[j] = 1;
  }
  if (p.left === 'fixed') fixed[0] = 1;
  else {
    dia[0] = -2;
    sup[0] = 2; // ghost node T₋₁ = T₁
  }
  if (p.right === 'fixed') fixed[N] = 1;
  else {
    sub[N] = 2;
    dia[N] = conv ? -2 - 2 * beta : -2;
    if (conv) g[N] = 2 * beta * p.Tinf;
  }

  // storage weights: Δx for interior nodes, Δx/2 for flux-boundary nodes, 0 for fixed nodes
  const w = new Float64Array(n);
  for (let j = 0; j < n; j++) w[j] = fixed[j] ? 0 : j === 0 || j === N ? 0.5 * dx : dx;

  // initial state
  const x = new Float64Array(n);
  let Tn = new Float64Array(n);
  for (let j = 0; j < n; j++) {
    x[j] = j * dx;
    // control-volume average of the initial profile (keeps the discrete heat content exact for steps)
    const xa = Math.max(0, x[j] - dx / 2);
    const xb = Math.min(L, x[j] + dx / 2);
    let acc = 0;
    for (let m = 0; m < 32; m++) acc += initialTemperature(p, xa + ((m + 0.5) / 32) * (xb - xa), L);
    Tn[j] = acc / 32;
  }
  if (p.left === 'fixed') Tn[0] = p.TL;
  if (p.right === 'fixed') Tn[N] = p.TR;

  // heat flowing in through the left end and out through the right end per unit area [W/m²],
  // consistent with the discrete operator (half-cell balances)
  const fluxIn = (u: Float64Array) => {
    if (p.left !== 'fixed') return 0;
    return (k * (u[0] - u[1])) / dx;
  };
  const fluxOut = (u: Float64Array) => {
    if (p.right === 'fixed') return (k * (u[N - 1] - u[N])) / dx;
    if (conv) return p.h * (u[N] - p.Tinf);
    return 0;
  };
  // heat stored per unit area relative to the start; with the weights above Σ w dT/dt = q_in − q_out exactly
  const stored = (u: Float64Array) => {
    let s = 0;
    for (let j = 0; j < n; j++) s += w[j] * u[j];
    return rho * c * s;
  };

  // ── θ-scheme matrices ──
  const a = new Float64Array(n);
  const b = new Float64Array(n);
  const cc = new Float64Array(n);
  for (let j = 0; j < n; j++) {
    if (fixed[j]) {
      b[j] = 1;
      continue;
    }
    a[j] = -theta * r * sub[j];
    b[j] = 1 - theta * r * dia[j];
    cc[j] = -theta * r * sup[j];
  }
  const rhs = new Float64Array(n);
  const cp = new Float64Array(n);
  const dp = new Float64Array(n);
  let Tnext = new Float64Array(n);

  // exact solution and output
  const exact = exactSolution(p, x);
  const ss = steadyState(p);
  const steady = Float64Array.from(x, (xv) => ss.T(xv));
  const frameEvery = Math.max(1, Math.floor(steps / FRAMES));
  const nFrames = Math.floor(steps / frameEvery) + 1;
  const frames: Float64Array[] = [];
  const exactFrames: Float64Array[] = [];
  const s = createSeries(CHANNELS, nFrames, frameEvery * dt);

  let lo = Infinity;
  let hi = -Infinity;
  for (const v of [...Tn, ...steady]) {
    lo = Math.min(lo, v);
    hi = Math.max(hi, v);
  }
  if (conv) {
    lo = Math.min(lo, p.Tinf);
    hi = Math.max(hi, p.Tinf);
  }
  const span = Math.max(hi - lo, 1e-9);

  const E0 = stored(Tn);
  let QL = 0;
  let QR = 0;
  let maxErr = 0;
  let balErr = 0;
  let qScale = 0;
  let divergedAt: number | undefined;
  const iq = (f: number) => Math.round(f * N);
  const record = (fi: number, u: Float64Array, t: number) => {
    const ex = exact.at(t);
    let e = 0;
    for (let j = 0; j < n; j++) e = Math.max(e, Math.abs(u[j] - ex[j]));
    if (fi > 0) maxErr = Math.max(maxErr, e / span);
    frames.push(Float64Array.from(u));
    exactFrames.push(ex);
    s.ch.Tq1[fi] = u[iq(0.25)];
    s.ch.Tmid[fi] = u[iq(0.5)];
    s.ch.Tq3[fi] = u[iq(0.75)];
    s.ch.Tend[fi] = u[N];
    s.ch.qL[fi] = fluxIn(u);
    s.ch.qR[fi] = fluxOut(u);
    s.ch.QL[fi] = QL;
    s.ch.QR[fi] = QR;
    s.ch.E[fi] = stored(u) - E0;
    s.ch.err[fi] = e;
  };
  record(0, Tn, 0);

  let fi = 1;
  for (let step = 1; step <= steps; step++) {
    for (let j = 0; j < n; j++) {
      if (fixed[j]) {
        rhs[j] = Tn[j];
        continue;
      }
      let Au = dia[j] * Tn[j] + g[j];
      if (j > 0) Au += sub[j] * Tn[j - 1];
      if (j < N) Au += sup[j] * Tn[j + 1];
      rhs[j] = Tn[j] + (1 - theta) * r * Au + theta * r * g[j];
    }
    thomas(a, b, cc, rhs, Tnext, cp, dp);
    // θ-weighted boundary fluxes make the discrete balance exact
    const qinL = (1 - theta) * fluxIn(Tn) + theta * fluxIn(Tnext);
    const qoutR = (1 - theta) * fluxOut(Tn) + theta * fluxOut(Tnext);
    QL += qinL * dt;
    QR += qoutR * dt;
    qScale = Math.max(qScale, Math.abs(QL), Math.abs(QR));
    const tmp = Tn;
    Tn = Tnext;
    Tnext = tmp;

    if (divergedAt === undefined) {
      let worst = 0;
      for (let j = 0; j < n; j++) worst = Math.max(worst, Math.abs(Tn[j] - 0.5 * (lo + hi)));
      if (!Number.isFinite(worst) || worst > 50 * span) divergedAt = step * dt;
    }
    if (step % frameEvery === 0 && fi < nFrames) {
      const t = step * dt;
      if (divergedAt !== undefined) {
        // hold the last finite frame
        const prev = frames[frames.length - 1];
        frames.push(prev);
        exactFrames.push(exact.at(t));
        for (const key of CHANNELS) s.ch[key][fi] = s.ch[key][fi - 1];
      } else {
        record(fi, Tn, t);
        balErr = Math.max(balErr, Math.abs(s.ch.E[fi] - (QL - QR)));
      }
      fi++;
    }
  }

  const ev = eigenModes(p, 1).lambda[0];
  const decaying = !(p.left === 'insulated' && p.right === 'insulated');
  const tau1 = 1 / (alpha * ev * ev);
  const Bi = conv ? (p.h * L) / k : NaN;
  const eScale = Math.max(qScale, Math.abs(rho * c * span * L), 1e-30);

  // ── diagnostics ──
  if (divergedAt !== undefined) {
    d.push(error('Numerical instability', `The explicit scheme is unstable for r = ${r.toFixed(3)} > ${rMax.toFixed(3)}. Errors grow as (1 − 4r)ⁿ and the solution blew up after ${(divergedAt / 60).toFixed(2)} min; later frames are held. Lower r or choose Crank–Nicolson / implicit.`));
  } else if (p.scheme === 'explicit' && r > rMax) {
    d.push(warn('Above the stability limit', `r = ${r.toFixed(3)} exceeds ${rMax.toFixed(3)}: the explicit scheme amplifies short-wavelength errors. They have not yet grown visibly, but will for longer runs.`));
  }
  if (p.scheme === 'crank-nicolson' && r > 2 && p.profile !== 'linear') {
    d.push(info('Crank–Nicolson ringing', `For large r (here ${r.toFixed(1)}) Crank–Nicolson is stable but damps sharp features poorly: a discontinuous start produces decaying zig-zag oscillations. The fully implicit scheme is smoother but only first-order accurate in time.`));
  }
  if (divergedAt === undefined && maxErr > 0.02) {
    d.push(warn('Discretisation error', `The numerical profile deviates by up to ${(maxErr * 100).toFixed(2)} % of the temperature span from the exact series solution. Refine the mesh or reduce r.`));
  }
  if (decaying && T < 0.5 * tau1) {
    d.push(info('Far from steady state', `The slowest mode decays with τ₁ = ${(tau1 / 60).toFixed(1)} min; after about 5τ₁ the rod is within 1 % of its steady state. Increase the simulated time.`));
  }
  if (conv && Bi < 0.1) {
    d.push(info('Small Biot number', `Bi = hL/k = ${Bi.toFixed(3)} ≪ 1: conduction inside the rod is much faster than heat loss at the convective end, so the temperature varies little along the rod (lumped behaviour).`));
  }
  if (conv && Bi > 10) {
    d.push(info('Large Biot number', `Bi = ${Bi.toFixed(1)} ≫ 1: the surface resistance is negligible, the convective end behaves almost like a fixed temperature T∞.`));
  }
  if (p.left === 'insulated' && p.right === 'insulated') {
    d.push(info('Isolated rod', 'No heat enters or leaves: the temperature evens out to the mean of the initial profile, and the stored energy stays constant.'));
  }

  return {
    x,
    frames,
    exact: exactFrames,
    steady,
    series: s,
    alpha,
    k,
    dx,
    dt,
    steps,
    r,
    rMax,
    Bi,
    tau1: decaying ? tau1 : Infinity,
    qSteady: ss.q,
    maxError: divergedAt === undefined ? maxErr : Infinity,
    energyError: divergedAt === undefined ? balErr / eScale : Infinity,
    divergedAt,
    temperatureSpan: [lo, hi],
    diagnostics: d,
  };
}

/** Profile at time t [s], linearly interpolated between output frames. */
export function profileAt(frames: Float64Array[], frameDt: number, t: number): Float64Array {
  const f = Math.max(0, Math.min(frames.length - 1, t / frameDt));
  const i = Math.floor(f);
  const j = Math.min(frames.length - 1, i + 1);
  const u = f - i;
  const a = frames[i];
  const b = frames[j];
  const out = new Float64Array(a.length);
  for (let k = 0; k < a.length; k++) out[k] = a[k] * (1 - u) + b[k] * u;
  return out;
}
