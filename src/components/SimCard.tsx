import clsx from 'clsx';
import { motion } from 'framer-motion';
import { ArrowUpRight, Clock3 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { categoryById } from '@/simulations/categories';
import type { SimulationMeta } from '@/simulations/registry';
import { Badge, FavoriteButton } from './ui/primitives';
import { SimThumb } from './SimThumb';

export function SimCard({ sim, compact = false }: { sim: SimulationMeta; compact?: boolean }) {
  const cat = categoryById(sim.category)!;
  const available = sim.status === 'available';
  const body = (
    <motion.div
      whileHover={available ? { y: -2 } : undefined}
      transition={{ type: 'spring', stiffness: 400, damping: 30 }}
      className={clsx(
        'panel group relative flex h-full flex-col overflow-hidden transition-colors',
        available ? 'hover:border-lab-line' : 'opacity-70',
      )}
    >
      {!compact && (
        <div className="relative h-28 border-b border-lab-border bg-lab-bg/70">
          <SimThumb id={sim.id} color={cat.color} />
          {!available && (
            <span className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-md bg-lab-raised/90 px-2 py-1 text-[11px] text-lab-muted ring-1 ring-lab-border">
              <Clock3 size={11} /> Phase {sim.phase}
            </span>
          )}
        </div>
      )}
      <div className="flex flex-1 flex-col gap-2 p-4">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <Badge color={cat.color}>{cat.short}</Badge>
            <h3 className="mt-2 font-display text-[15px] font-semibold tracking-tight text-lab-text">{sim.title}</h3>
          </div>
          {available ? <FavoriteButton simId={sim.id} className="-mr-2 -mt-1" /> : null}
        </div>
        <p className="line-clamp-2 text-[12.5px] leading-relaxed text-lab-muted">{sim.summary}</p>
        <div className="mt-auto flex items-center justify-between pt-2">
          <span className="text-[11px] text-lab-dim">{available ? sim.level : 'Coming soon'}</span>
          {available && <ArrowUpRight size={15} className="text-lab-dim transition-colors group-hover:text-accent" />}
        </div>
      </div>
    </motion.div>
  );
  return (
    <Link to={`/sim/${sim.id}`} className="block h-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60 rounded-xl">
      {body}
    </Link>
  );
}
