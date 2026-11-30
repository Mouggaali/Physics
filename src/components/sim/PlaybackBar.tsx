import { Pause, Play, RotateCcw } from 'lucide-react';
import type { SimClock } from '@/hooks/useSimClock';
import { fmt } from '@/lib/format';

const SPEEDS = [0.01, 0.02, 0.05, 0.1, 0.25, 0.5, 1, 2, 4, 10, 25, 50, 100];

/** `timeUnit` labels the simulation-time axis (s, min, ps, T_c, …). */
export function PlaybackBar({ clock, timeUnit = 's' }: { clock: SimClock; timeUnit?: string }) {
  const { t, duration, playing, toggle, reset, seek, speed, setSpeed } = clock;
  const fill = duration > 0 ? (t / duration) * 100 : 0;
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-lab-border px-3 py-2.5">
      <div className="flex items-center gap-1">
        <button
          onClick={toggle}
          aria-label={playing ? 'Pause' : 'Play'}
          className="grid h-9 w-9 place-items-center rounded-lg bg-accent text-lab-bg transition-colors hover:bg-accent-strong"
        >
          {playing ? <Pause size={16} fill="currentColor" /> : <Play size={16} fill="currentColor" className="translate-x-[1px]" />}
        </button>
        <button onClick={reset} aria-label="Reset simulation" className="grid h-9 w-9 place-items-center rounded-lg text-lab-muted hover:bg-lab-hover hover:text-lab-text">
          <RotateCcw size={15} />
        </button>
      </div>
      <input
        type="range"
        className="slider min-w-[120px] flex-1"
        aria-label="Simulation time"
        min={0}
        max={duration}
        step={duration / 1000 || 0.001}
        value={Math.min(t, duration)}
        style={{ ['--fill' as string]: `${fill}%` }}
        onChange={(e) => seek(Number(e.target.value))}
      />
      <div className="num w-[132px] text-right text-[11.5px] text-lab-muted">
        <span className="text-lab-text">{fmt(t, 3).padStart(5)}</span> / {fmt(duration, 3)} {timeUnit}
      </div>
      <label className="flex items-center gap-1.5 text-[11px] text-lab-dim">
        Speed
        <select
          value={speed}
          onChange={(e) => setSpeed(Number(e.target.value))}
          className="num rounded-md border border-lab-border bg-lab-bg px-1.5 py-1 text-[11.5px] text-lab-text focus:outline-none focus:ring-1 focus:ring-accent/50"
        >
          {SPEEDS.map((s) => (
            <option key={s} value={s}>
              {s}×
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}
