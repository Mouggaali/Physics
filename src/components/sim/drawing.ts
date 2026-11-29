import { C } from '@/theme';

/** World → screen mapping with equal scale on both axes (y up). */
export interface View {
  sx: (x: number) => number;
  sy: (y: number) => number;
  scale: number;
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}

export function fitView(
  w: number,
  h: number,
  box: { x0: number; x1: number; y0: number; y1: number },
  pad = { l: 48, r: 24, t: 24, b: 36 },
  align: 'center' | 'bottom-left' = 'center',
): View {
  const sw = (w - pad.l - pad.r) / (box.x1 - box.x0);
  const sh = (h - pad.t - pad.b) / (box.y1 - box.y0);
  const scale = Math.max(1e-9, Math.min(sw, sh));
  // centre the box in the free space
  const ox = align === 'center' ? pad.l + (w - pad.l - pad.r - scale * (box.x1 - box.x0)) / 2 : pad.l;
  const oy = align === 'center' ? pad.b + (h - pad.t - pad.b - scale * (box.y1 - box.y0)) / 2 : pad.b;
  const sx = (x: number) => ox + (x - box.x0) * scale;
  const sy = (y: number) => h - (oy + (y - box.y0) * scale);
  // visible world extents
  return { sx, sy, scale, x0: box.x0 - (ox - 0) / scale, x1: box.x0 + (w - ox) / scale, y0: box.y0 - (h - (h - oy)) / scale, y1: box.y0 + (h - oy) / scale };
}

/** 1-2-5 tick spacing. */
export function niceStep(range: number, target = 6): number {
  const raw = range / target;
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const n = raw / mag;
  return (n < 1.5 ? 1 : n < 3.5 ? 2 : n < 7.5 ? 5 : 10) * mag;
}

export function drawGrid(ctx: CanvasRenderingContext2D, v: View, w: number, h: number, unit = 'm', target = 8) {
  const step = niceStep(Math.max(v.x1 - v.x0, v.y1 - v.y0), target);
  ctx.save();
  ctx.lineWidth = 1;
  ctx.font = '10px "JetBrains Mono", monospace';
  ctx.fillStyle = C.dim;
  for (let x = Math.ceil(v.x0 / step) * step; x <= v.x1; x += step) {
    const px = Math.round(v.sx(x)) + 0.5;
    ctx.strokeStyle = Math.abs(x) < step / 2 ? C.gridStrong : C.grid;
    ctx.beginPath();
    ctx.moveTo(px, 0);
    ctx.lineTo(px, h);
    ctx.stroke();
  }
  for (let y = Math.ceil(v.y0 / step) * step; y <= v.y1; y += step) {
    const py = Math.round(v.sy(y)) + 0.5;
    ctx.strokeStyle = Math.abs(y) < step / 2 ? C.gridStrong : C.grid;
    ctx.beginPath();
    ctx.moveTo(0, py);
    ctx.lineTo(w, py);
    ctx.stroke();
  }
  // scale bar
  const len = step * v.scale;
  const bx = w - len - 16;
  const by = h - 14;
  ctx.strokeStyle = C.muted;
  ctx.beginPath();
  ctx.moveTo(bx, by - 4);
  ctx.lineTo(bx, by);
  ctx.lineTo(bx + len, by);
  ctx.lineTo(bx + len, by - 4);
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = C.muted;
  ctx.fillText(`${Number(step.toPrecision(3))} ${unit}`, bx + len / 2, by - 6);
  ctx.restore();
}

export function arrow(ctx: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, color: string, width = 2, head = 8) {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const len = Math.hypot(dx, dy);
  if (len < 1) return;
  const ux = dx / len;
  const uy = dy / len;
  const hl = Math.min(head, len * 0.6);
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1 - ux * hl * 0.8, y1 - uy * hl * 0.8);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x1 - ux * hl - uy * hl * 0.5, y1 - uy * hl + ux * hl * 0.5);
  ctx.lineTo(x1 - ux * hl + uy * hl * 0.5, y1 - uy * hl - ux * hl * 0.5);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/** Horizontal coil spring between x0 and x1 at height y (screen units). */
export function spring(ctx: CanvasRenderingContext2D, x0: number, x1: number, y: number, coils = 9, amp = 10, color: string = C.accent) {
  const lead = Math.min(14, Math.abs(x1 - x0) * 0.12);
  const a = x0 + lead;
  const b = x1 - lead;
  const n = coils * 2;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(x0, y);
  ctx.lineTo(a, y);
  for (let i = 0; i < n; i++) ctx.lineTo(a + ((b - a) * (i + 0.5)) / n, y + (i % 2 === 0 ? -amp : amp));
  ctx.lineTo(b, y);
  ctx.lineTo(x1, y);
  ctx.stroke();
  ctx.restore();
}

/** Viscous damper (dashpot) between x0 (cylinder) and x1 (piston rod end). */
export function dashpot(ctx: CanvasRenderingContext2D, x0: number, x1: number, y: number, h = 14, color: string = C.violet) {
  const cylLen = 46;
  const cx = x0 + 16;
  const pistonX = Math.min(Math.max(cx + 8, x1 - 30), cx + cylLen - 4);
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x0, y);
  ctx.lineTo(cx, y);
  ctx.moveTo(cx, y - h / 2);
  ctx.lineTo(cx, y + h / 2);
  ctx.moveTo(cx, y - h / 2);
  ctx.lineTo(cx + cylLen, y - h / 2);
  ctx.moveTo(cx, y + h / 2);
  ctx.lineTo(cx + cylLen, y + h / 2);
  ctx.stroke();
  ctx.fillStyle = `${color}22`;
  ctx.fillRect(cx, y - h / 2, cylLen, h);
  ctx.beginPath();
  ctx.moveTo(pistonX, y - h / 2 + 3);
  ctx.lineTo(pistonX, y + h / 2 - 3);
  ctx.moveTo(pistonX, y);
  ctx.lineTo(x1, y);
  ctx.stroke();
  ctx.restore();
}

/** Hatched support (wall or ground). */
export function hatch(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, dir: 'down' | 'up' | 'left' = 'down') {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.strokeStyle = C.line;
  ctx.lineWidth = 1;
  for (let i = -h - w; i < w + h; i += 7) {
    ctx.beginPath();
    ctx.moveTo(x + i, y + h);
    ctx.lineTo(x + i + h, y);
    ctx.stroke();
  }
  ctx.restore();
  ctx.save();
  ctx.strokeStyle = C.muted;
  ctx.lineWidth = 2;
  ctx.beginPath();
  if (dir === 'down') {
    ctx.moveTo(x, y);
    ctx.lineTo(x + w, y);
  } else if (dir === 'up') {
    ctx.moveTo(x, y + h);
    ctx.lineTo(x + w, y + h);
  } else {
    ctx.moveTo(x + w, y);
    ctx.lineTo(x + w, y + h);
  }
  ctx.stroke();
  ctx.restore();
}

export function text(ctx: CanvasRenderingContext2D, s: string, x: number, y: number, color: string = C.muted, align: CanvasTextAlign = 'left', size = 11) {
  ctx.save();
  ctx.font = `${size}px "JetBrains Mono", monospace`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(s, x, y);
  ctx.restore();
}

/** Simple horizontal bar gauge used for energy split etc. */
export function stackedBar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  parts: { value: number; color: string }[],
  total: number,
) {
  ctx.save();
  ctx.fillStyle = C.raised;
  ctx.fillRect(x, y, w, h);
  let cx = x;
  for (const p of parts) {
    const pw = total > 0 ? (Math.max(0, p.value) / total) * w : 0;
    ctx.fillStyle = p.color;
    ctx.fillRect(cx, y, pw, h);
    cx += pw;
  }
  ctx.strokeStyle = C.line;
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  ctx.restore();
}
