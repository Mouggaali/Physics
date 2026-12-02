import { useEffect, useRef, type MutableRefObject } from 'react';

export type DrawFn = (ctx: CanvasRenderingContext2D, width: number, height: number, t: number) => void;

/**
 * DPR-aware canvas that redraws every animation frame from `tRef`.
 * The latest `draw` closure is always used, so parameter changes appear instantly
 * without React re-rendering on every frame.
 */
export function SimCanvas({ draw, tRef, className, label }: { draw: DrawFn; tRef: MutableRefObject<number>; className?: string; label: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawRef = useRef(draw);
  drawRef.current = draw;

  useEffect(() => {
    const canvas = canvasRef.current!;
    const ctx = canvas.getContext('2d')!;
    let w = 0;
    let h = 0;
    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      w = rect.width;
      h = rect.height;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    let raf = 0;
    let reported = false;
    const loop = () => {
      // schedule first, so an error in one frame never stops the animation
      raf = requestAnimationFrame(loop);
      if (!(w > 0 && h > 0)) return;
      try {
        ctx.clearRect(0, 0, w, h);
        drawRef.current(ctx, w, h, tRef.current);
      } catch (err) {
        if (!reported) {
          reported = true;
          console.error(`[${label}] drawing failed; the animation keeps running:`, err);
        }
        // undo whatever state the failed frame left behind (save stack, alpha, dashes, clip)
        (ctx as CanvasRenderingContext2D & { reset?: () => void }).reset?.();
        resize();
      }
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [tRef]);

  return <canvas ref={canvasRef} className={className} role="img" aria-label={label} />;
}
