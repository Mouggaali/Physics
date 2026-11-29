import { ArrowRight } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { SimCard } from '@/components/SimCard';
import { CATEGORIES, categoryById } from '@/simulations/categories';
import { simsInCategory } from '@/simulations/registry';
import NotFound from './NotFound';
import { PageTransition } from './PageTransition';

export function LibraryPage() {
  return (
    <PageTransition>
      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
        <div className="label-caps">Simulation Library</div>
        <h1 className="mt-1 font-display text-2xl font-semibold tracking-tight">All disciplines</h1>
        <p className="mt-1 max-w-2xl text-sm text-lab-muted">
          Eight disciplines, organised by physical principle. Available simulations are fully interactive; planned ones show what is coming next.
        </p>
        <div className="mt-8 flex flex-col gap-10">
          {CATEGORIES.map((c) => {
            const Icon = c.icon;
            const sims = simsInCategory(c.id);
            return (
              <section key={c.id}>
                <div className="mb-3 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <div className="grid h-8 w-8 place-items-center rounded-lg" style={{ backgroundColor: `${c.color}14`, color: c.color }}>
                      <Icon size={16} />
                    </div>
                    <div>
                      <h2 className="font-display text-base font-semibold">{c.title}</h2>
                      <p className="text-xs text-lab-muted">{c.description}</p>
                    </div>
                  </div>
                  <Link to={`/library/${c.id}`} className="hidden shrink-0 items-center gap-1 text-xs text-lab-muted hover:text-accent sm:inline-flex">
                    Open category <ArrowRight size={13} />
                  </Link>
                </div>
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                  {sims.map((s) => (
                    <SimCard key={s.id} sim={s} />
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      </div>
    </PageTransition>
  );
}

export function CategoryPage() {
  const { categoryId = '' } = useParams();
  const c = categoryById(categoryId);
  if (!c) return <NotFound />;
  const Icon = c.icon;
  const sims = simsInCategory(c.id);
  return (
    <PageTransition key={c.id}>
      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
        <Link to="/library" className="label-caps hover:text-accent">← Simulation Library</Link>
        <div className="mt-3 flex items-center gap-3">
          <div className="grid h-11 w-11 place-items-center rounded-xl" style={{ backgroundColor: `${c.color}14`, color: c.color }}>
            <Icon size={22} />
          </div>
          <div>
            <h1 className="font-display text-2xl font-semibold tracking-tight">{c.title}</h1>
            <p className="text-sm text-lab-muted">{c.description}</p>
          </div>
        </div>
        <div className="mt-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {sims.map((s) => (
            <SimCard key={s.id} sim={s} />
          ))}
        </div>
      </div>
    </PageTransition>
  );
}
