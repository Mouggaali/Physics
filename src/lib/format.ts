/** Number formatting for readouts: fixed for moderate magnitudes, scientific otherwise. */
export function fmt(x: number, digits = 3): string {
  if (!Number.isFinite(x)) return x === Infinity ? '∞' : x === -Infinity ? '−∞' : '—';
  if (x === 0) return '0';
  const a = Math.abs(x);
  if (a >= 1e5 || a < 1e-3) {
    const [m, e] = x.toExponential(Math.max(0, digits - 1)).split('e');
    return `${m}·10${superscript(Number(e))}`;
  }
  const dec = Math.max(0, digits - Math.floor(Math.log10(a)) - 1);
  return x.toFixed(Math.min(dec, 6)).replace('-', '−');
}

/** Compact tick labels. */
export function fmtTick(x: number): string {
  if (x === 0) return '0';
  const a = Math.abs(x);
  if (a >= 1e4 || a < 1e-3) return x.toExponential(1).replace('e+', 'e');
  return String(Number(x.toPrecision(3)));
}

const SUP: Record<string, string> = { '-': '⁻', '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' };
function superscript(n: number): string {
  return String(n).split('').map((c) => SUP[c] ?? c).join('');
}

const PREFIXES: [number, string][] = [
  [1e9, 'G'],
  [1e6, 'M'],
  [1e3, 'k'],
  [1, ''],
  [1e-3, 'm'],
  [1e-6, 'µ'],
  [1e-9, 'n'],
  [1e-12, 'p'],
];

/** Formats a value with an SI prefix, e.g. fmtSI(3.6e-8, 's') → "36.0 ns". */
export function fmtSI(x: number, unit: string, digits = 3): string {
  if (!Number.isFinite(x)) return fmt(x);
  if (x === 0) return `0 ${unit}`;
  const a = Math.abs(x);
  const [f, pre] = PREFIXES.find(([v]) => a >= v * 0.9995) ?? PREFIXES[PREFIXES.length - 1];
  return `${fmt(x / f, digits)} ${pre}${unit}`;
}
