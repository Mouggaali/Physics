/**
 * Fixed-step explicit integrators for first-order ODE systems  y' = f(t, y).
 *
 * The classical 4th-order Runge–Kutta method has local truncation error O(h⁵)
 * and global error O(h⁴). It is not symplectic, so for conservative systems a
 * tiny energy drift remains; the models report that drift explicitly so the
 * user can judge the numerical quality.
 */

export type Derivative = (t: number, y: Float64Array, out: Float64Array) => void;

export interface RK4Workspace {
  k1: Float64Array;
  k2: Float64Array;
  k3: Float64Array;
  k4: Float64Array;
  tmp: Float64Array;
}

export function createRK4Workspace(n: number): RK4Workspace {
  return {
    k1: new Float64Array(n),
    k2: new Float64Array(n),
    k3: new Float64Array(n),
    k4: new Float64Array(n),
    tmp: new Float64Array(n),
  };
}

/** Advances `y` in place by one RK4 step of size h. */
export function rk4Step(f: Derivative, t: number, y: Float64Array, h: number, ws: RK4Workspace): void {
  const n = y.length;
  const { k1, k2, k3, k4, tmp } = ws;
  f(t, y, k1);
  for (let i = 0; i < n; i++) tmp[i] = y[i] + 0.5 * h * k1[i];
  f(t + 0.5 * h, tmp, k2);
  for (let i = 0; i < n; i++) tmp[i] = y[i] + 0.5 * h * k2[i];
  f(t + 0.5 * h, tmp, k3);
  for (let i = 0; i < n; i++) tmp[i] = y[i] + h * k3[i];
  f(t + h, tmp, k4);
  for (let i = 0; i < n; i++) y[i] += (h / 6) * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]);
}

/**
 * Integrates from t0 over `steps` steps of size h. `onStep` is called with the
 * state *after* each step (and once for the initial state with index 0).
 * Returning `false` from onStep stops the integration early.
 */
export function integrateRK4(
  f: Derivative,
  y0: ArrayLike<number>,
  t0: number,
  h: number,
  steps: number,
  onStep: (i: number, t: number, y: Float64Array) => boolean | void,
): void {
  const y = Float64Array.from(y0);
  const ws = createRK4Workspace(y.length);
  let t = t0;
  if (onStep(0, t, y) === false) return;
  for (let i = 1; i <= steps; i++) {
    rk4Step(f, t, y, h, ws);
    t = t0 + i * h; // avoid accumulated round-off in t
    if (onStep(i, t, y) === false) return;
  }
}
