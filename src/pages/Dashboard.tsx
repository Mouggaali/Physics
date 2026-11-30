import { motion } from 'framer-motion';
import { ArrowRight, CheckCircle2, FlaskConical, History, Search, Sigma, Star } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { SimCard } from '@/components/SimCard';
import { SectionHeader } from '@/components/ui/primitives';
import { CATEGORIES } from '@/simulations/categories';
import { AVAILABLE, SIMULATIONS, searchSimulations, simById, simsInCategory } from '@/simulations/registry';
import { useUserData } from '@/store/userData';
import { PageTransition } from './PageTransition';

function timeAgo(at: number) {
  const s = Math.round((Date.now() - at) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return `${Math.floor(s / 86400)} d ago`;
}

export default function Dashboard() {
  const [query, setQuery] = useState('');
  const { favorites, recent, saved } = useUserData();
  const results = useMemo(() => searchSimulations(query), [query]);
  const featured = SIMULATIONS.filter((s) => s.featured);
  const favSims = favorites.map(simById).filter(Boolean) as typeof SIMULATIONS;

  return (
    <PageTransition>
      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
        {/* hero */}
        <section className="panel relative overflow-hidden p-6 sm:p-8">
          <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-accent/10 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-32 right-40 h-72 w-72 rounded-full bg-signal-violet/10 blur-3xl" />
          <div className="relative grid gap-6 lg:grid-cols-[1.4fr_1fr] lg:items-center">
            <div>
              <div className="label-caps text-accent">Digital physics laboratory</div>
              <h1 className="mt-2 font-display text-3xl font-semibold tracking-tight sm:text-4xl">
                Explore physics by <span className="text-accent">experiment</span>.
              </h1>
              <p className="mt-3 max-w-xl text-sm leading-relaxed text-lab-muted">
                Adjust parameters, run simulations and analyse the results. Every model solves the real equations of motion,
                states its assumptions, and is checked against analytical solutions.
              </p>
              <div className="relative mt-5 max-w-md">
                <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-lab-dim" />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search simulations, topics, methods…"
                  className="h-10 w-full rounded-lg border border-lab-line bg-lab-bg/80 pl-9 pr-3 text-sm placeholder:text-lab-dim focus:border-accent/60 focus:outline-none focus:ring-2 focus:ring-accent/20"
                />
              </div>
            </div>
            <div className="grid grid-cols-3 gap-3">
              {[
                { label: 'Simulations ready', value: AVAILABLE.length, icon: CheckCircle2 },
                { label: 'Disciplines', value: CATEGORIES.length, icon: Sigma },
                { label: 'On the roadmap', value: SIMULATIONS.length - AVAILABLE.length, icon: History },
              ].map(({ label, value, icon: Icon }) => (
                <div key={label} className="rounded-xl border border-lab-border bg-lab-bg/60 p-3">
                  <Icon size={15} className="text-accent" />
                  <div className="mt-2 font-display text-2xl font-semibold num">{value}</div>
                  <div className="text-[11px] leading-tight text-lab-muted">{label}</div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {query ? (
          <section className="mt-8">
            <SectionHeader title={`Search results (${results.length})`} subtitle={`for “${query}”`} />
            {results.length ? (
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {results.map((s) => (
                  <SimCard key={s.id} sim={s} />
                ))}
              </div>
            ) : (
              <p className="panel p-6 text-sm text-lab-muted">No simulations match this search.</p>
            )}
          </section>
        ) : (
          <>
            <section className="mt-8">
              <SectionHeader
                title="Featured experiments"
                subtitle="Fully implemented and validated against analytical solutions"
                action={
                  <Link to="/library" className="inline-flex items-center gap-1 text-xs text-lab-muted hover:text-accent">
                    Full library <ArrowRight size={13} />
                  </Link>
                }
              />
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {featured.map((s, i) => (
                  <motion.div key={s.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.04 * i }}>
                    <SimCard sim={s} />
                  </motion.div>
                ))}
              </div>
            </section>

            <div className="mt-8 grid gap-6 lg:grid-cols-2">
              <section>
                <SectionHeader title="Recent experiments" />
                <div className="panel divide-y divide-lab-border">
                  {recent.length === 0 && <p className="p-4 text-sm text-lab-muted">Simulations you open will appear here.</p>}
                  {recent.slice(0, 5).map((r) => {
                    const s = simById(r.simId);
                    if (!s) return null;
                    return (
                      <Link key={r.simId} to={`/sim/${s.id}`} className="flex items-center justify-between gap-3 px-4 py-3 text-sm transition-colors hover:bg-lab-raised">
                        <span className="flex items-center gap-2.5">
                          <History size={14} className="text-lab-dim" />
                          {s.title}
                        </span>
                        <span className="text-xs text-lab-dim">{timeAgo(r.at)}</span>
                      </Link>
                    );
                  })}
                </div>
              </section>
              <section>
                <SectionHeader title="Favourite simulations" />
                <div className="panel divide-y divide-lab-border">
                  {favSims.length === 0 && (
                    <p className="flex items-center gap-2 p-4 text-sm text-lab-muted">
                      Mark a simulation with <Star size={13} className="text-signal-amber" /> to pin it here.
                    </p>
                  )}
                  {favSims.map((s) => (
                    <Link key={s.id} to={`/sim/${s.id}`} className="flex items-center justify-between gap-3 px-4 py-3 text-sm transition-colors hover:bg-lab-raised">
                      <span className="flex items-center gap-2.5">
                        <Star size={14} className="text-signal-amber" fill="currentColor" />
                        {s.title}
                      </span>
                      <ArrowRight size={14} className="text-lab-dim" />
                    </Link>
                  ))}
                </div>
              </section>
            </div>

            <section className="mt-8">
              <SectionHeader title="My experiments" subtitle="Set-ups you saved from a simulation's Experiments tab — stored in this browser" />
              {saved.length === 0 ? (
                <p className="panel flex items-center gap-2 p-4 text-sm text-lab-muted">
                  <FlaskConical size={14} className="text-accent" /> Use <span className="text-lab-text">Save</span> in any simulation to build your own experiments with notes.
                </p>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                  {saved.slice(0, 9).map((e) => {
                    const sim = simById(e.simId);
                    if (!sim) return null;
                    const q = new URLSearchParams(Object.entries(e.params).map(([k, v]) => [k, String(v)])).toString();
                    return (
                      <Link key={e.id} to={`/sim/${e.simId}?${q}`} className="panel group flex flex-col gap-1 p-4 transition-colors hover:border-lab-line">
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate text-sm font-medium text-lab-text">{e.name}</span>
                          <ArrowRight size={14} className="shrink-0 text-lab-dim group-hover:text-accent" />
                        </div>
                        <span className="text-[11.5px] text-accent">{sim.title}</span>
                        {e.notes && <span className="line-clamp-2 text-[12px] text-lab-muted">{e.notes}</span>}
                        <span className="text-[10.5px] text-lab-dim">{timeAgo(e.savedAt)}</span>
                      </Link>
                    );
                  })}
                </div>
              )}
            </section>

            <section className="mt-8">
              <SectionHeader title="Disciplines" subtitle="Browse the simulation library by category" />
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {CATEGORIES.map((c) => {
                  const Icon = c.icon;
                  const sims = simsInCategory(c.id);
                  const ready = sims.filter((s) => s.status === 'available').length;
                  return (
                    <Link key={c.id} to={`/library/${c.id}`} className="panel group flex gap-3 p-4 transition-colors hover:border-lab-line">
                      <div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg" style={{ backgroundColor: `${c.color}14`, color: c.color }}>
                        <Icon size={18} />
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-lab-text">{c.title}</div>
                        <div className="mt-0.5 text-[11.5px] text-lab-muted">
                          {ready > 0 ? `${ready} ready` : 'Planned'} · {sims.length} total
                        </div>
                      </div>
                    </Link>
                  );
                })}
              </div>
            </section>
          </>
        )}
      </div>
    </PageTransition>
  );
}
