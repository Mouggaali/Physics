import { useCallback, useEffect, useRef, useState, type MutableRefObject } from 'react';

export interface SimClock {
  /** current simulation time, updated every animation frame (read by canvases) */
  tRef: MutableRefObject<number>;
  /** throttled copy of the time for React UI (charts, readouts) */
  t: number;
  duration: number;
  playing: boolean;
  speed: number;
  setSpeed: (s: number) => void;
  toggle: () => void;
  play: () => void;
  pause: () => void;
  reset: () => void;
  seek: (t: number) => void;
}

const UI_INTERVAL_MS = 100;

/**
 * Animation clock that maps wall-clock time to simulation time.
 * Simulation time advances at `speed` × real time and stops at `duration`.
 */
export function useSimClock(duration: number, autoplay = true, initialSpeed = 1): SimClock {
  const tRef = useRef(0);
  const [t, setT] = useState(0);
  const [playing, setPlaying] = useState(autoplay);
  const [speed, setSpeed] = useState(initialSpeed);
  const speedRef = useRef(speed);
  speedRef.current = speed;
  const durRef = useRef(duration);
  durRef.current = duration;

  // keep the playhead inside a shrinking solution
  useEffect(() => {
    if (tRef.current > duration) {
      tRef.current = duration;
      setT(duration);
    }
  }, [duration]);

  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    let last = performance.now();
    let lastUi = 0;
    const loop = (now: number) => {
      // rAF timestamps are frame-start times and can precede `last` (taken with performance.now()
      // when the loop started), so clamp below at 0: simulation time must never run backwards.
      const dReal = Math.min(0.25, Math.max(0, (now - last) / 1000)); // also tolerate slow frames and tab switches
      last = now;
      tRef.current += dReal * speedRef.current;
      if (tRef.current >= durRef.current) {
        tRef.current = durRef.current;
        setT(durRef.current);
        setPlaying(false);
        return;
      }
      if (now - lastUi > UI_INTERVAL_MS) {
        lastUi = now;
        setT(tRef.current);
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      setT(tRef.current);
    };
  }, [playing]);

  const play = useCallback(() => {
    if (tRef.current >= durRef.current - 1e-9) {
      tRef.current = 0;
      setT(0);
    }
    setPlaying(true);
  }, []);
  const pause = useCallback(() => setPlaying(false), []);
  const toggle = useCallback(() => (playing ? pause() : play()), [playing, play, pause]);
  const reset = useCallback(() => {
    tRef.current = 0;
    setT(0);
    setPlaying(false);
  }, []);
  const seek = useCallback((x: number) => {
    tRef.current = Math.max(0, Math.min(durRef.current, x));
    setT(tRef.current);
  }, []);

  return { tRef, t, duration, playing, speed, setSpeed, toggle, play, pause, reset, seek };
}
