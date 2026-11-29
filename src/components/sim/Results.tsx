import clsx from 'clsx';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertTriangle, Calculator, Cpu, Info, OctagonAlert } from 'lucide-react';
import type { Diagnostic, SolutionMethod } from '@/physics/core/validation';
import { Tex } from '@/components/ui/Tex';
import type { Stat } from './types';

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

export function StatGrid({ stats }: { stats: Stat[] }) {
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
        </div>
      ))}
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
