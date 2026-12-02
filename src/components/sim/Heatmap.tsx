import { useEffect, useRef } from 'react';
import { fmtTick } from '@/lib/format';
import { C } from '@/theme';

const NEG = [90, 169, 255]; // blue
const ZERO = [13, 17, 23];
const POS = [245, 184, 75]; // amber

/** Diverging colour for v ∈ [−1, 1]. */
export function divergingRGB(v: number): [number, number, number] {
  const a = Math.max(-1, Math.min(1, v));
  const c = a < 0 ? NEG : POS;
  const w = Math.abs(a) ** 0.8;
  return [ZERO[0] + (c[0] - ZERO[0]) * w, ZERO[1] + (c[1] - ZERO[1]) * w, ZERO[2] + (c[2] - ZERO[2]) * w];
}

/** Sequential colour for v ∈ [0, 1] (intensity maps). */
export function sequentialRGB(v: number): [number, number, number] {
  const a = Math.max(0, Math.min(1, v));
  return [ZERO[0] + (62 - ZERO[0]) * a + 120 * a * a, ZERO[1] + (224 - ZERO[1]) * a, ZERO[2] + (207 - ZERO[2]) * a];
}

/**
 * Renders a scalar field f(x, y) into an ImageData at reduced resolution.
 * Used for space–time diagrams and 2-D wave fields.
 */
export function paintField(
  ctx: CanvasRenderingContext2D,
  px: number,
  py: number,
  pw: number,
  ph: number,
  res: [number, number],
  f: (u: number, v: number) => number,
  colour: (v: number) => [number, number, number] = divergingRGB,
) {
  const nx = Math.min(4096, Math.max(1, Math.round(res[0]) || 1));
  const ny = Math.min(4096, Math.max(1, Math.round(res[1]) || 1));
  if (!(pw > 0 && ph > 0)) return; // canvas not laid out (yet)
  const img = new ImageData(nx, ny);
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const [r, g, b] = colour(f((i + 0.5) / nx, (j + 0.5) / ny));
      const o = 4 * (j * nx + i);
      img.data[o] = r;
      img.data[o + 1] = g;
      img.data[o + 2] = b;
      img.data[o + 3] = 255;
    }
  const off = document.createElement('canvas');
  off.width = nx;
  off.height = ny;
  off.getContext('2d')!.putImageData(img, 0, 0);
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(off, px, py, pw, ph);
  ctx.restore();
}

/**
 * Static heatmap chart with axes, e.g. a space–time diagram y(x, t).
 * `value(x, y)` must return a number in [−1, 1].
 */
export function HeatmapChart({
  value,
  xRange,
  yRange,
  xLabel,
  yLabel,
  cursorY,
  height = 200,
  version,
}: {
  value: (x: number, y: number) => number;
  xRange: [number, number];
  yRange: [number, number];
  xLabel: string;
  yLabel: string;
  cursorY?: number;
  height?: number;
  /** change to force a repaint of the field */
  version: unknown;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const fieldRef = useRef<HTMLCanvasElement | null>(null);
  const versionRef = useRef<unknown>(undefined);

  useEffect(() => {
    const canvas = ref.current!;
    if (versionRef.current !== version) {
      versionRef.current = version;
      fieldRef.current = null;
    }
    const draw = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      const ctx = canvas.getContext('2d')!;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const L = 46;
      const B = 22;
      const pw = w - L - 8;
      const ph = h - B - 6;
      // field (cached per version)
      if (!fieldRef.current) {
        const off = document.createElement('canvas');
        off.width = Math.max(10, Math.round(pw));
        off.height = Math.max(10, Math.round(ph));
        paintField(off.getContext('2d')!, 0, 0, off.width, off.height, [Math.min(220, Math.round(pw / 2)), Math.min(140, Math.round(ph / 2))], (u, v) =>
          value(xRange[0] + u * (xRange[1] - xRange[0]), yRange[1] - v * (yRange[1] - yRange[0])),
        );
        fieldRef.current = off;
      }
      ctx.clearRect(0, 0, w, h);
      ctx.drawImage(fieldRef.current, L, 6, pw, ph);
      ctx.strokeStyle = C.line;
      ctx.strokeRect(L + 0.5, 6.5, pw - 1, ph - 1);
      ctx.fillStyle = C.dim;
      ctx.font = '10px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      for (let i = 0; i <= 4; i++) {
        const xv = xRange[0] + (i / 4) * (xRange[1] - xRange[0]);
        ctx.fillText(fmtTick(xv), L + (i / 4) * pw, h - 8);
      }
      ctx.textAlign = 'right';
      for (let i = 0; i <= 4; i++) {
        const yv = yRange[0] + (i / 4) * (yRange[1] - yRange[0]);
        ctx.fillText(fmtTick(yv), L - 5, 6 + ph - (i / 4) * ph + 3);
      }
      ctx.textAlign = 'left';
      ctx.fillText(xLabel, L + pw - ctx.measureText(xLabel).width - 4, h - 8 - 12);
      ctx.save();
      ctx.translate(10, 6 + ph / 2);
      ctx.rotate(-Math.PI / 2);
      ctx.textAlign = 'center';
      ctx.fillText(yLabel, 0, 0);
      ctx.restore();
      if (cursorY !== undefined && cursorY >= yRange[0] && cursorY <= yRange[1]) {
        const cy = 6 + ph - ((cursorY - yRange[0]) / (yRange[1] - yRange[0])) * ph;
        ctx.strokeStyle = C.accent;
        ctx.setLineDash([3, 3]);
        ctx.beginPath();
        ctx.moveTo(L, cy);
        ctx.lineTo(L + pw, cy);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    };
    draw();
    const ro = new ResizeObserver(() => {
      fieldRef.current = null;
      draw();
    });
    ro.observe(canvas);
    return () => ro.disconnect();
  }, [value, xRange, yRange, xLabel, yLabel, cursorY, version]);

  return <canvas ref={ref} style={{ width: '100%', height }} aria-label={`${yLabel} versus ${xLabel} heatmap`} role="img" />;
}

/** Phasor diagram: vectors added tip to tail, plus the resultant. */
export function PhasorDiagram({ phasors, height = 190 }: { phasors: { amp: number; angle: number; color: string; label: string }[]; height?: number }) {
  const total = phasors.reduce((s, p) => s + p.amp, 0) || 1;
  const R = 80;
  const scale = R / total;
  let x = 0;
  let y = 0;
  const segs = phasors.map((p) => {
    const x0 = x;
    const y0 = y;
    x += p.amp * Math.cos(p.angle) * scale;
    y += p.amp * Math.sin(p.angle) * scale;
    return { ...p, x0, y0, x1: x, y1: y };
  });
  const arrowHead = (x0: number, y0: number, x1: number, y1: number) => {
    const a = Math.atan2(y1 - y0, x1 - x0);
    const h = 7;
    return `${x1},${y1} ${x1 - h * Math.cos(a - 0.4)},${y1 - h * Math.sin(a - 0.4)} ${x1 - h * Math.cos(a + 0.4)},${y1 - h * Math.sin(a + 0.4)}`;
  };
  return (
    <svg viewBox="-100 -100 200 200" style={{ width: '100%', height }} role="img" aria-label="Phasor diagram">
      <circle cx={0} cy={0} r={R} fill="none" stroke={C.grid} />
      <line x1={-100} y1={0} x2={100} y2={0} stroke={C.grid} />
      <line x1={0} y1={-100} x2={0} y2={100} stroke={C.grid} />
      <g transform="scale(1,-1)">
        {segs.map((s) => (
          <g key={s.label}>
            <line x1={s.x0} y1={s.y0} x2={s.x1} y2={s.y1} stroke={s.color} strokeWidth={2} />
            <polygon points={arrowHead(s.x0, s.y0, s.x1, s.y1)} fill={s.color} />
          </g>
        ))}
        {Math.hypot(x, y) > 1 && (
          <>
            <line x1={0} y1={0} x2={x} y2={y} stroke={C.text} strokeWidth={2.4} strokeDasharray="5 3" />
            <polygon points={arrowHead(0, 0, x, y)} fill={C.text} />
          </>
        )}
      </g>
      {segs.map((s, i) => (
        <text key={s.label} x={-96} y={-86 + i * 13} fill={s.color} fontSize={10} fontFamily="JetBrains Mono, monospace">
          {s.label}
        </text>
      ))}
      <text x={-96} y={-86 + segs.length * 13} fill={C.text} fontSize={10} fontFamily="JetBrains Mono, monospace">
        resultant
      </text>
    </svg>
  );
}
