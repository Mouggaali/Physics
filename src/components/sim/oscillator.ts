import { fmt } from '@/lib/format';
import { C } from '@/theme';
import { arrow, dashpot, hatch, spring, text } from './drawing';

export interface OscillatorFrame {
  t: number;
  /** displacement at time t [m] */
  x: number;
  /** largest |x| of the whole solution — fixes the drawing scale [m] */
  xMax: number;
  /** external force at time t [N] */
  F: number;
  /** largest |F| — fixes the force-arrow scale [N] */
  Fmax: number;
  /** displacement history accessor for the time trace */
  history: (t: number) => number;
  /** visible history window [s] */
  window: number;
  showForce: boolean;
  showTrace: boolean;
  showDamper: boolean;
  /** optional ± envelope drawn in the trace (e.g. steady-state amplitude) [m] */
  envelope?: number;
}

/**
 * Horizontal mass–spring–damper with a "falling" time trace under the mass:
 * the trace at depth τ shows x(t − τ), aligned with the mass position.
 */
export function drawOscillator(ctx: CanvasRenderingContext2D, w: number, h: number, f: OscillatorFrame) {
  const wallX = Math.max(28, w * 0.06);
  const massW = Math.min(76, w * 0.13);
  const massH = Math.min(58, h * 0.14);
  const eqX = w * 0.56;
  const massY = Math.max(56, h * 0.2);
  const minSpring = 70;
  const travel = Math.max(20, Math.min(eqX - massW / 2 - wallX - minSpring, w - eqX - massW / 2 - 24));
  const scale = f.xMax > 0 ? travel / f.xMax : 0;
  const mx = eqX + f.x * scale; // centre of mass block

  // floor and wall
  const floorY = massY + massH / 2 + 7;
  hatch(ctx, wallX, floorY, w - wallX - 10, 10, 'down');
  hatch(ctx, wallX - 16, massY - massH / 2 - 26, 16, floorY - massY + massH / 2 + 26, 'left');

  // equilibrium marker
  ctx.save();
  ctx.strokeStyle = C.gridStrong;
  ctx.setLineDash([3, 4]);
  ctx.beginPath();
  ctx.moveTo(eqX, massY - massH / 2 - 22);
  ctx.lineTo(eqX, h - 10);
  ctx.stroke();
  ctx.restore();
  text(ctx, 'x = 0', eqX, massY - massH / 2 - 30, C.dim, 'center', 10);

  // spring & damper
  const left = mx - massW / 2;
  spring(ctx, wallX, left, massY - (f.showDamper ? 12 : 0), 10, 9, C.accent);
  if (f.showDamper) dashpot(ctx, wallX, left, massY + 14, 14, C.violet);

  // mass
  ctx.save();
  ctx.shadowColor = C.amber;
  ctx.shadowBlur = 16;
  ctx.fillStyle = '#2a2213';
  ctx.strokeStyle = C.amber;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(left, massY - massH / 2, massW, massH, 7);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.stroke();
  ctx.restore();
  text(ctx, 'm', mx, massY, C.amber, 'center', 13);
  // wheels
  ctx.fillStyle = C.muted;
  for (const dx of [-massW / 3, massW / 3]) {
    ctx.beginPath();
    ctx.arc(mx + dx, floorY - 3.5, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // force arrow
  if (f.showForce && f.Fmax > 0 && Math.abs(f.F) > 1e-9 * f.Fmax) {
    const len = (f.F / f.Fmax) * Math.min(80, w * 0.12);
    const x0 = f.F > 0 ? mx + massW / 2 + 4 : mx - massW / 2 - 4;
    arrow(ctx, x0, massY - massH / 2 - 10, x0 + len, massY - massH / 2 - 10, C.rose, 2.4, 9);
    text(ctx, `F = ${fmt(f.F, 3)} N`, x0 + len / 2, massY - massH / 2 - 22, C.rose, 'center', 10);
  }

  // displacement readout
  text(ctx, `x = ${fmt(f.x, 4)} m`, mx, floorY + 22, C.text, 'center', 11);

  // falling time trace
  if (f.showTrace) {
    const top = floorY + 38;
    const bottom = h - 14;
    const pxPerS = (bottom - top) / f.window;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, top - 2, w, bottom - top + 4);
    ctx.clip();
    // time ticks
    ctx.strokeStyle = C.grid;
    ctx.fillStyle = C.dim;
    ctx.font = '10px "JetBrains Mono", monospace';
    const tickStep = f.window > 6 ? 2 : f.window > 3 ? 1 : 0.5;
    for (let tau = 0; tau <= f.window + 1e-9; tau += tickStep) {
      const y = top + tau * pxPerS;
      ctx.beginPath();
      ctx.moveTo(wallX, y);
      ctx.lineTo(w - 10, y);
      ctx.stroke();
      ctx.fillText(tau === 0 ? 'now' : `−${tau}s`, 4, y + 3);
    }
    if (f.envelope && f.envelope * scale < travel * 1.5) {
      ctx.strokeStyle = `${C.lime}66`;
      ctx.setLineDash([4, 4]);
      for (const sgn of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(eqX + sgn * f.envelope * scale, top);
        ctx.lineTo(eqX + sgn * f.envelope * scale, bottom);
        ctx.stroke();
      }
      ctx.setLineDash([]);
    }
    ctx.strokeStyle = C.amber;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    const n = 260;
    let started = false;
    for (let i = 0; i <= n; i++) {
      const tau = (f.window * i) / n;
      const tt = f.t - tau;
      if (tt < 0) break;
      const x = eqX + f.history(tt) * scale;
      const y = top + tau * pxPerS;
      if (!started) {
        ctx.moveTo(x, y);
        started = true;
      } else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.restore();
    // connector from mass to trace head
    ctx.strokeStyle = `${C.amber}55`;
    ctx.beginPath();
    ctx.moveTo(mx, floorY + 30);
    ctx.lineTo(mx, top);
    ctx.stroke();
  }
}
