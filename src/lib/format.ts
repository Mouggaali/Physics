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
