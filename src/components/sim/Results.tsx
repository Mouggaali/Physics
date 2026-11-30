import clsx from 'clsx';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertTriangle, Calculator, Cpu, Info, OctagonAlert } from 'lucide-react';
import type { Diagnostic, SolutionMethod } from '@/physics/core/validation';
import { Tex } from '@/components/ui/Tex';
import type { RefStatSet, Stat } from './types';

export function MethodBadge({ method, className }: { method: SolutionMethod; className?: string }) {
  const analytical = method === 'analytical';
  return (
    <span
      title={analytical ? 'Exact closed-form solution' : 'Numerical integration (RK4)'}
      className={clsx(
        'inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10.5px] font-medium',
        analytical ? 'bg-signal-lime/10 text-signal-lime' : 'bg-signal-blue/10 text-signal-blue',
        className,
      )}
    >
      {analytical ? <Calculator size={10} /> : <Cpu size={10} />}
      {analytical ? 'Analytical' : 'Numerical'}
    </span>
  );
}

function delta(cur?: number, ref?: number): string | null {
  if (cur === undefined || ref === undefined || !Number.isFinite(cur) || !Number.isFinite(ref)) return null;
  if (ref === 0) return cur === 0 ? '±0 %' : null;
  const d = ((cur - ref) / Math.abs(ref)) * 100;
  if (Math.abs(d) < 0.005) return '±0 %';
  return `${d > 0 ? '+' : '−'}${Math.abs(d) < 10 ? Math.abs(d).toFixed(2) : Math.abs(d).toFixed(1)} %`;
}

export function StatGrid({ stats, reference }: { stats: Stat[]; reference?: Stat[] | null }) {
  const refMap = new Map((reference ?? []).map((s) => [s.label, s]));
  return (
    <div className="grid grid-cols-2 gap-2">
      {stats.map((s) => (
        <div
          key={s.label}
          title={s.hint}
          className={clsx('rounded-lg border p-2.5', s.emphasis ? 'border-accent/30 bg-accent-soft' : 'border-lab-border bg-lab-bg/50')}
        >
          <div className="flex items-center justify-between gap-1">
            <div className="flex min-w-0 items-baseline gap-1 text-[10.5px] text-lab-muted">
              {s.symbol && <Tex className="text-lab-dim">{s.symbol}</Tex>}
              <span className="truncate">{s.label}</span>
            </div>
            {s.method && (
              <span title={s.method === 'analytical' ? 'Analytical' : 'Numerical'} className={s.method === 'analytical' ? 'text-signal-lime' : 'text-signal-blue'}>
                {s.method === 'analytical' ? <Calculator size={10} /> : <Cpu size={10} />}
              </span>
            )}
          </div>
          <div className="mt-1 flex items-baseline gap-1">
            <span className={clsx('num text-[15px] font-medium', s.emphasis ? 'text-accent' : 'text-lab-text')}>{s.value}</span>
            {s.unit && <span className="text-[10.5px] text-lab-dim">{s.unit}</span>}
          </div>
          {reference && refMap.has(s.label) && (
            <div className="mt-1 flex items-baseline justify-between gap-1 border-t border-lab-border/70 pt-1 text-[10px] text-lab-dim">
              <span className="num truncate">ref {refMap.get(s.label)!.value}</span>
              {delta(s.num, refMap.get(s.label)!.num) && <span className="num text-signal-violet">{delta(s.num, refMap.get(s.label)!.num)}</span>}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

/**
 * Side-by-side table of the current run and up to four comparison runs.
 * Δ is the difference of each comparison run relative to the current run.
 */
export function ComparisonTable({ stats, refs }: { stats: Stat[]; refs: RefStatSet[] }) {
  const maps = refs.map((r) => new Map(r.stats.map((s) => [s.label, s])));
  const rel = (ref?: number, cur?: number) => {
    if (ref === undefined || cur === undefined || !Number.isFinite(ref) || !Number.isFinite(cur)) return null;
    if (cur === 0) return ref === 0 ? '±0 %' : null;
    const d = ((ref - cur) / Math.abs(cur)) * 100;
    if (Math.abs(d) < 0.005) return '±0 %';
    return `${d > 0 ? '+' : '−'}${Math.abs(d) < 10 ? Math.abs(d).toFixed(2) : Math.abs(d).toFixed(1)} %`;
  };
  return (
    <div className="overflow-x-auto rounded-lg border border-lab-border">
      <table className="w-full min-w-max border-collapse text-[11px]">
        <thead>
          <tr className="bg-lab-raised/70 text-left text-lab-muted">
            <th className="sticky left-0 z-10 bg-lab-raised px-2.5 py-2 font-medium">Quantity</th>
            <th className="px-2.5 py-2 font-medium">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-accent" /> Current
              </span>
            </th>
            {refs.map((r) => (
              <th key={r.id} className="px-2.5 py-2 font-medium">
                <span className="inline-flex max-w-[140px] items-center gap-1.5 truncate" title={r.name}>
                  <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: r.color }} />
                  <span className="truncate">{r.name}</span>
                </span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {stats.map((s) => (
            <tr key={s.label} className="border-t border-lab-border/70">
              <td className="sticky left-0 z-10 bg-lab-panel px-2.5 py-1.5 text-lab-muted">
                {s.label}
                {s.unit && <span className="text-lab-dim"> [{s.unit}]</span>}
              </td>
              <td className="num px-2.5 py-1.5 text-lab-text">{s.value}</td>
              {maps.map((m, i) => {
                const r = m.get(s.label);
                const d = rel(r?.num, s.num);
                return (
                  <td key={refs[i].id} className="num px-2.5 py-1.5 text-lab-text">
                    {r ? r.value : '—'}
                    {d && <span className="ml-1.5 text-[10px]" style={{ color: refs[i].color }}>{d}</span>}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const ICON = { info: Info, warning: AlertTriangle, error: OctagonAlert };
const TONE = {
  info: 'border-signal-blue/25 bg-signal-blue/[0.06] text-signal-blue',
  warning: 'border-signal-amber/30 bg-signal-amber/[0.07] text-signal-amber',
  error: 'border-signal-rose/30 bg-signal-rose/[0.08] text-signal-rose',
};

export function Diagnostics({ items }: { items: Diagnostic[] }) {
  return (
    <div className="flex flex-col gap-2" aria-live="polite">
      <AnimatePresence initial={false}>
        {items.map((d) => {
          const Icon = ICON[d.level];
          return (
            <motion.div
              key={d.title}
              layout
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className={clsx('overflow-hidden rounded-lg border', TONE[d.level])}
            >
              <div className="flex gap-2.5 px-3 py-2">
                <Icon size={14} className="mt-0.5 shrink-0" />
                <div>
                  <div className="text-[12px] font-medium">{d.title}</div>
                  {d.detail && <div className="mt-0.5 text-[11.5px] leading-relaxed text-lab-muted">{d.detail}</div>}
                </div>
              </div>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
