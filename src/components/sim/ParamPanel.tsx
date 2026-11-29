import clsx from 'clsx';
import { RotateCcw } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Tex } from '@/components/ui/Tex';
import { Button } from '@/components/ui/primitives';
import type { NumberParam, ParamGroup, SelectParam, ToggleParam } from './types';

/** strip TeX markup for native tooltips */
const plain = (s: string) => s.replace(/\$|\\(?:tfrac|frac)?/g, '');

const decimals = (step: number) => Math.max(0, Math.ceil(-Math.log10(step) - 1e-9));

function NumberControl<P>({ def, value, onChange }: { def: NumberParam<P>; value: number; onChange: (v: number) => void }) {
  const d = decimals(def.step);
  const [text, setText] = useState(value.toFixed(d));
  useEffect(() => setText(value.toFixed(d)), [value, d]);
  const commit = () => {
    const v = Number(text.replace(',', '.'));
    if (Number.isFinite(v)) onChange(Math.min(def.max, Math.max(def.min, v)));
    else setText(value.toFixed(d));
  };
  const fill = ((value - def.min) / (def.max - def.min)) * 100;
  const id = `param-${def.key}`;
  return (
    <div className="group">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={id} className="flex min-w-0 items-baseline gap-1.5 text-[12.5px] text-lab-muted" title={plain(def.description)}>
          <span className="truncate">{def.label}</span>
          <Tex className="text-[11px] text-lab-dim">{def.symbol}</Tex>
        </label>
        <div className="flex items-center rounded-md border border-lab-border bg-lab-bg/80 focus-within:border-accent/60">
          <input
            id={id}
            type="number"
            inputMode="decimal"
            value={text}
            step={def.step}
            min={def.min}
            max={def.max}
            onChange={(e) => setText(e.target.value)}
            onBlur={commit}
            onKeyDown={(e) => e.key === 'Enter' && (e.currentTarget as HTMLInputElement).blur()}
            className="num w-[68px] bg-transparent px-1.5 py-1 text-right text-[12px] text-lab-text focus:outline-none"
          />
          <span className="min-w-[34px] border-l border-lab-border px-1.5 text-[10.5px] text-lab-dim">{def.unit || '–'}</span>
        </div>
      </div>
      <input
        type="range"
        aria-label={def.label}
        className="slider mt-1.5"
        min={def.min}
        max={def.max}
        step={def.step}
        value={value}
        style={{ ['--fill' as string]: `${fill}%` }}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </div>
  );
}

function ToggleControl<P>({ def, value, onChange }: { def: ToggleParam<P>; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      role="switch"
      aria-checked={value}
      onClick={() => onChange(!value)}
      title={plain(def.description)}
      className="flex w-full items-center justify-between gap-3 rounded-lg py-1 text-[12.5px] text-lab-muted hover:text-lab-text"
    >
      {def.label}
      <span className={clsx('relative h-5 w-9 rounded-full transition-colors', value ? 'bg-accent' : 'bg-lab-line')}>
        <span className={clsx('absolute top-0.5 h-4 w-4 rounded-full bg-lab-text shadow transition-all', value ? 'left-[18px]' : 'left-0.5')} />
      </span>
    </button>
  );
}

function SelectControl<P>({ def, value, onChange }: { def: SelectParam<P>; value: string; onChange: (v: string) => void }) {
  return (
    <div>
      <div className="mb-1.5 text-[12.5px] text-lab-muted">{def.label}</div>
      <div className="grid grid-cols-2 gap-1">
        {def.options.map((o) => (
          <button
            key={o.value}
            onClick={() => onChange(o.value)}
            className={clsx(
              'rounded-md border px-2 py-1.5 text-[11.5px] transition-colors',
              o.value === value ? 'border-accent/50 bg-accent-soft text-accent' : 'border-lab-border text-lab-muted hover:border-lab-line hover:text-lab-text',
            )}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export function ParamPanel<P extends object>({
  groups,
  params,
  set,
  reset,
}: {
  groups: ParamGroup<P>[];
  params: P;
  set: <K extends keyof P>(k: K, v: P[K]) => void;
  reset: () => void;
}) {
  const values = params as Record<string, unknown>;
  const setAny = set as (k: string, v: unknown) => void;
  return (
    <div className="flex flex-col">
      <div className="flex items-center justify-between border-b border-lab-border px-4 py-3">
        <div className="label-caps">Parameters</div>
        <Button size="sm" variant="ghost" onClick={reset} title="Reset all parameters to their default values">
          <RotateCcw size={12} /> Reset
        </Button>
      </div>
      <div className="flex flex-col divide-y divide-lab-border">
        {groups.map((g) => {
          const visible = g.params.filter((d) => !d.visible || d.visible(params));
          if (!visible.length) return null;
          return (
            <div key={g.title} className="flex flex-col gap-4 px-4 py-4">
              <div className="text-[11.5px] font-medium text-lab-text">{g.title}</div>
              {visible.map((d) => {
                if (d.kind === 'number') return <NumberControl key={d.key} def={d} value={values[d.key] as number} onChange={(v) => setAny(d.key, v)} />;
                if (d.kind === 'toggle') return <ToggleControl key={d.key} def={d} value={values[d.key] as boolean} onChange={(v) => setAny(d.key, v)} />;
                return <SelectControl key={d.key} def={d} value={values[d.key] as string} onChange={(v) => setAny(d.key, v)} />;
              })}
            </div>
          );
        })}
      </div>
    </div>
  );
}
