/**
 * Uniformly sampled time series. Every channel shares the same time grid
 * t_i = i·dt, i = 0..length-1, which makes interpolation O(1).
 */
export interface TimeSeries<K extends string> {
  dt: number;
  length: number;
  duration: number;
  t: Float64Array;
  ch: Record<K, Float64Array>;
}

export function createSeries<K extends string>(keys: readonly K[], length: number, dt: number): TimeSeries<K> {
  const ch = {} as Record<K, Float64Array>;
  for (const k of keys) ch[k] = new Float64Array(length);
  const t = new Float64Array(length);
  for (let i = 0; i < length; i++) t[i] = i * dt;
  return { dt, length, duration: (length - 1) * dt, t, ch };
}

/** Returns a copy of the series truncated to `length` samples. */
export function truncateSeries<K extends string>(s: TimeSeries<K>, length: number): TimeSeries<K> {
  const ch = {} as Record<K, Float64Array>;
  for (const k of Object.keys(s.ch) as K[]) ch[k] = s.ch[k].slice(0, length);
  return { dt: s.dt, length, duration: (length - 1) * s.dt, t: s.t.slice(0, length), ch };
}

/** Linear interpolation of one channel at time t (clamped to the series range). */
export function sampleAt<K extends string>(s: TimeSeries<K>, key: K, t: number): number {
  const arr = s.ch[key];
  if (s.length === 0) return 0;
  if (t <= 0) return arr[0];
  const f = t / s.dt;
  const i = Math.floor(f);
  if (i >= s.length - 1) return arr[s.length - 1];
  const w = f - i;
  return arr[i] * (1 - w) + arr[i + 1] * w;
}

/** Interpolates all channels at time t. */
export function stateAt<K extends string>(s: TimeSeries<K>, t: number): Record<K, number> {
  const out = {} as Record<K, number>;
  for (const k of Object.keys(s.ch) as K[]) out[k] = sampleAt(s, k, t);
  return out;
}

export type ChartRow = { t: number } & Record<string, number>;

/**
 * Converts a series into at most `maxPoints` rows for charting, keeping only
 * samples with t ≤ tMax (progressive reveal during playback). The last row is
 * interpolated exactly at tMax so the line ends at the playhead.
 */
export function toChartRows<K extends string>(
  s: TimeSeries<K>,
  keys: readonly K[],
  maxPoints = 500,
  tMax = Infinity,
): ChartRow[] {
  const end = Math.min(s.duration, tMax);
  const lastIdx = Math.min(s.length - 1, Math.floor(end / s.dt + 1e-9));
  const stride = Math.max(1, Math.ceil(s.length / maxPoints));
  const rows: ChartRow[] = [];
  for (let i = 0; i <= lastIdx; i += stride) {
    const row = { t: s.t[i] } as ChartRow;
    for (const k of keys) row[k] = s.ch[k][i];
    rows.push(row);
  }
  if (rows.length === 0 || rows[rows.length - 1].t < end - 1e-12) {
    const row = { t: end } as ChartRow;
    for (const k of keys) row[k] = sampleAt(s, k, end);
    rows.push(row);
  }
  return rows;
}

export function maxAbs(arr: ArrayLike<number>, from = 0, to = arr.length): number {
  let m = 0;
  for (let i = from; i < to; i++) {
    const v = Math.abs(arr[i]);
    if (v > m) m = v;
  }
  return m;
}
