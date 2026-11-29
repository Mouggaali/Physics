import { integrateRK4, type Derivative } from './core/integrators';
import { DEG, clamp } from './core/math';
import { createSeries, type TimeSeries } from './core/series';
import { error, info, warn, type Diagnostic, type SolutionMethod } from './core/validation';

/**
 * Projectile motion in a uniform gravitational field over flat ground.
 *
 * Vacuum:     r̈ = −g ŷ                         (exact, analytical)
 * With drag:  m r̈ = −m g ŷ − ½ ρ C_d A |v| v     (quadratic drag, RK4)
 *
 * Assumptions: point mass, no lift / spin (no Magnus effect), no wind,
 * constant g and ρ, constant drag coefficient, flat non-rotating Earth.
 */
export interface ProjectileParams {
  /** launch speed [m/s] */
  v0: number;
  /** launch angle above horizontal [deg] */
  angleDeg: number;
  /** gravitational acceleration [m/s²] */
  g: number;
  /** launch height [m] */
  h0: number;
  /** mass [kg] */
  mass: number;
  /** air resistance on/off */
  drag: boolean;
  /** drag coefficient [–] */
  cd: number;
  /** diameter of the (spherical) body [m] */
  diameter: number;
  /** air density [kg/m³] */
  rho: number;
}

export const PROJECTILE_DEFAULTS: ProjectileParams = {
  v0: 30,
  angleDeg: 45,
  g: 9.81,
  h0: 0,
  mass: 0.43,
  drag: false,
  cd: 0.47,
  diameter: 0.22,
  rho: 1.225,
};

export type ProjectileChannel = 'x' | 'y' | 'vx' | 'vy' | 'ax' | 'ay' | 'speed';
const CHANNELS: readonly ProjectileChannel[] = ['x', 'y', 'vx', 'vy', 'ax', 'ay', 'speed'];

export interface VacuumSolution {
  flightTime: number;
  range: number;
  maxHeight: number;
  apexTime: number;
}

export interface ProjectileResult {
  series: TimeSeries<ProjectileChannel>;
  method: SolutionMethod;
  flightTime: number;
  range: number;
  maxHeight: number;
  apexTime: number;
  impactSpeed: number;
  impactAngleDeg: number;
  /** Vacuum reference (always analytical). */
  vacuum: VacuumSolution;
  /** Terminal speed √(mg/k) when drag is enabled. */
  terminalSpeed?: number;
  /** Drag constant k = ½ρC_dA [kg/m]. */
  dragConstant: number;
  reynolds?: number;
  diagnostics: Diagnostic[];
}

const SPEED_OF_SOUND = 343; // m/s at 20 °C
const AIR_VISCOSITY = 1.81e-5; // Pa·s at 15 °C

export function dragConstant(p: ProjectileParams): number {
  const area = (Math.PI * p.diameter * p.diameter) / 4;
  return 0.5 * p.rho * p.cd * area;
}

/** Closed-form vacuum solution including a non-zero launch height. */
export function vacuumSolution(p: ProjectileParams): VacuumSolution {
  const th = p.angleDeg * DEG;
  const vx = p.v0 * Math.cos(th);
  const vy = p.v0 * Math.sin(th);
  const disc = vy * vy + 2 * p.g * p.h0;
  const flightTime = (vy + Math.sqrt(Math.max(0, disc))) / p.g;
  const apexTime = Math.max(0, vy / p.g);
  const maxHeight = p.h0 + (vy > 0 ? (vy * vy) / (2 * p.g) : 0);
  return { flightTime, range: vx * flightTime, maxHeight, apexTime };
}

function analytical(p: ProjectileParams, vac: VacuumSolution): TimeSeries<ProjectileChannel> {
  const th = p.angleDeg * DEG;
  const vx0 = p.v0 * Math.cos(th);
  const vy0 = p.v0 * Math.sin(th);
  const T = vac.flightTime;
  const n = clamp(Math.ceil(T / 0.004), 50, 6000);
  const dt = T / n || 1e-3;
  const s = createSeries(CHANNELS, n + 1, dt);
  for (let i = 0; i <= n; i++) {
    const t = i * dt;
    const vy = vy0 - p.g * t;
    s.ch.x[i] = vx0 * t;
    s.ch.y[i] = Math.max(0, p.h0 + vy0 * t - 0.5 * p.g * t * t);
    s.ch.vx[i] = vx0;
    s.ch.vy[i] = vy;
    s.ch.ax[i] = 0;
    s.ch.ay[i] = -p.g;
    s.ch.speed[i] = Math.hypot(vx0, vy);
  }
  return s;
}

function dragDerivative(p: ProjectileParams): Derivative {
  const kOverM = dragConstant(p) / p.mass;
  // state: [x, y, vx, vy]
  return (_t, y, out) => {
    const v = Math.hypot(y[2], y[3]);
    out[0] = y[2];
    out[1] = y[3];
    out[2] = -kOverM * v * y[2];
    out[3] = -p.g - kOverM * v * y[3];
  };
}

/** Integrates with drag until ground impact; returns impact time by linear interpolation. */
function findImpactTime(p: ProjectileParams, h: number, maxT: number): number {
  const f = dragDerivative(p);
  const th = p.angleDeg * DEG;
  const y0 = [0, p.h0, p.v0 * Math.cos(th), p.v0 * Math.sin(th)];
  let prevY = p.h0;
  let prevT = 0;
  let impact = maxT;
  integrateRK4(f, y0, 0, h, Math.ceil(maxT / h), (i, t, y) => {
    if (i > 0 && y[1] < 0 && prevY >= 0) {
      impact = prevT + (h * prevY) / (prevY - y[1]);
      return false;
    }
    prevY = y[1];
    prevT = t;
  });
  return impact;
}

function numerical(p: ProjectileParams, vac: VacuumSolution): TimeSeries<ProjectileChannel> {
  const f = dragDerivative(p);
  const th = p.angleDeg * DEG;
  const y0 = [0, p.h0, p.v0 * Math.cos(th), p.v0 * Math.sin(th)];
  // Drag only shortens flights, so the vacuum time is a safe upper bound — except
  // for downward/very slow launches from height where we allow extra margin.
  const maxT = Math.max(vac.flightTime * 1.05, 1e-3) + 1;
  const h0 = Math.min(1e-3, Math.max(vac.flightTime, 1e-2) / 4000);
  // Pass 1: locate impact. Pass 2: rerun on a grid that ends exactly at impact.
  const tImpact = findImpactTime(p, h0, maxT);
  const n = clamp(Math.ceil(tImpact / h0), 50, 200_000);
  const h = tImpact / n || h0;
  const s = createSeries(CHANNELS, n + 1, h);
  const d = new Float64Array(4);
  integrateRK4(f, y0, 0, h, n, (i, t, y) => {
    f(t, y, d);
    s.ch.x[i] = y[0];
    s.ch.y[i] = Math.max(0, y[1]);
    s.ch.vx[i] = y[2];
    s.ch.vy[i] = y[3];
    s.ch.ax[i] = d[2];
    s.ch.ay[i] = d[3];
    s.ch.speed[i] = Math.hypot(y[2], y[3]);
  });
  s.ch.y[n] = 0;
  return s;
}

export function simulateProjectile(p: ProjectileParams): ProjectileResult {
  const diagnostics: Diagnostic[] = [];
  const vac = vacuumSolution(p);

  if (p.h0 <= 0 && p.angleDeg <= 0) {
    diagnostics.push(error('No flight', 'Launched horizontally from ground level — the projectile lands immediately.'));
  }

  const useDrag = p.drag && p.cd > 0 && p.diameter > 0 && p.rho > 0;
  const series = useDrag ? numerical(p, vac) : analytical(p, vac);
  const last = series.length - 1;

  let maxHeight = p.h0;
  let apexIdx = 0;
  for (let i = 0; i < series.length; i++) {
    if (series.ch.y[i] > maxHeight) {
      maxHeight = series.ch.y[i];
      apexIdx = i;
    }
  }

  const k = dragConstant(p);
  const result: ProjectileResult = {
    series,
    method: useDrag ? 'numerical' : 'analytical',
    flightTime: series.duration,
    range: series.ch.x[last],
    maxHeight: useDrag ? maxHeight : vac.maxHeight,
    apexTime: useDrag ? apexIdx * series.dt : vac.apexTime,
    impactSpeed: series.ch.speed[last],
    impactAngleDeg: Math.atan2(-series.ch.vy[last], series.ch.vx[last]) / DEG,
    vacuum: vac,
    dragConstant: k,
    diagnostics,
  };

  if (!p.drag) {
    diagnostics.push(info('Mass has no effect in vacuum', 'Without air resistance every body follows the same path (equivalence principle). Enable drag to see the influence of mass.'));
  } else {
    result.terminalSpeed = Math.sqrt((p.mass * p.g) / k);
    result.reynolds = (p.rho * p.v0 * p.diameter) / AIR_VISCOSITY;
    if (p.v0 > 0.8 * SPEED_OF_SOUND) {
      diagnostics.push(warn('Compressible flow regime', `v₀ = ${p.v0.toFixed(0)} m/s exceeds Mach 0.8. A constant C_d is no longer realistic near and above the speed of sound.`));
    }
    if (result.reynolds > 3e5) {
      diagnostics.push(warn('Drag crisis possible', `Re ≈ ${result.reynolds.toExponential(1)}. Above Re ≈ 3·10⁵ the boundary layer of a sphere turns turbulent and C_d drops sharply.`));
    } else if (result.reynolds < 1e3) {
      diagnostics.push(warn('Low Reynolds number', `Re ≈ ${result.reynolds.toFixed(0)}. Drag is no longer purely quadratic in v; a linear (Stokes) contribution becomes important.`));
    }
  }

  if (result.maxHeight > 10_000 || result.range > 50_000) {
    diagnostics.push(warn('Outside flat-Earth model', 'At these heights/distances the variation of g and air density with altitude, and Earth curvature, become significant.'));
  }

  return result;
}

/**
 * Range as a function of launch angle, for exploring the optimum angle.
 * Vacuum: analytical. Drag: RK4 with a coarser step (accuracy ≈ 0.1 %).
 */
export function rangeVsAngle(p: ProjectileParams, stepDeg = 2): { angle: number; range: number; vacuum: number }[] {
  const out: { angle: number; range: number; vacuum: number }[] = [];
  const useDrag = p.drag && p.cd > 0 && p.diameter > 0 && p.rho > 0;
  for (let a = 0; a <= 90 + 1e-9; a += stepDeg) {
    const q = { ...p, angleDeg: a };
    const vac = vacuumSolution(q);
    let range = vac.range;
    if (useDrag) {
      const T = findImpactTime(q, Math.max(vac.flightTime, 1e-2) / 600, vac.flightTime * 1.05 + 1);
      // range from a short re-integration up to the impact time
      const f = dragDerivative(q);
      const n = 600;
      const h = T / n;
      let x = 0;
      integrateRK4(f, [0, q.h0, q.v0 * Math.cos(a * DEG), q.v0 * Math.sin(a * DEG)], 0, h, n, (_i, _t, y) => {
        x = y[0];
      });
      range = x;
    }
    out.push({ angle: a, range, vacuum: vac.range });
  }
  return out;
}
