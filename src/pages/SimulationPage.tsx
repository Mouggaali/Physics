import { Clock3, Loader2 } from 'lucide-react';
import { Suspense, useEffect } from 'react';
import { Link, useParams } from 'react-router-dom';
import { SimErrorBoundary } from '@/components/SimErrorBoundary';
import { Badge } from '@/components/ui/primitives';
import { categoryById } from '@/simulations/categories';
import { simById } from '@/simulations/registry';
import { recordVisit } from '@/store/userData';
import NotFound from './NotFound';

function Loading() {
  return (
    <div className="grid min-h-[60vh] place-items-center text-lab-muted">
      <Loader2 className="animate-spin" size={22} />
    </div>
  );
}

export default function SimulationPage() {
  const { simId = '' } = useParams();
  const sim = simById(simId);
  useEffect(() => {
    if (sim?.status === 'available') recordVisit(sim.id);
  }, [sim]);

  if (!sim) return <NotFound />;
  const cat = categoryById(sim.category)!;

  if (sim.status !== 'available' || !sim.component) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16">
        <Link to={`/library/${cat.id}`} className="label-caps hover:text-accent">← {cat.title}</Link>
        <div className="panel mt-4 p-8">
          <Badge color={cat.color}>{cat.short}</Badge>
          <h1 className="mt-3 font-display text-2xl font-semibold">{sim.title}</h1>
          <p className="mt-2 text-sm leading-relaxed text-lab-muted">{sim.summary}</p>
          <div className="mt-6 flex items-center gap-2 rounded-lg border border-lab-border bg-lab-bg/60 p-3 text-sm text-lab-muted">
            <Clock3 size={15} className="text-signal-amber" />
            Planned for build phase {sim.phase}. The simulation interface, numerical core and validation tests will follow the same standard as the existing simulations.
          </div>
        </div>
      </div>
    );
  }

  const Component = sim.component;
  return (
    <SimErrorBoundary resetKey={sim.id} title={sim.title} libraryPath={`/library/${cat.id}`}>
      <Suspense fallback={<Loading />}>
        <Component key={sim.id} />
      </Suspense>
    </SimErrorBoundary>
  );
}
