import { Camera, Check, Loader2, ChevronRight, FileSpreadsheet, GitCompareArrows, Link2, Save, SlidersHorizontal, X } from 'lucide-react';
import { useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import type { SimClock } from '@/hooks/useSimClock';
import type { ParamState } from '@/hooks/useParams';
import type { ReferenceState } from '@/hooks/useReference';
import { downloadCsv, type CsvData } from '@/lib/export';
import type { Diagnostic, SolutionMethod } from '@/physics/core/validation';
import { categoryById } from '@/simulations/categories';
import { simById } from '@/simulations/registry';
import { Badge, FavoriteButton, Segmented } from '@/components/ui/primitives';
import { ChartDeck, type ChartDef } from './Charts';
import { ExperimentsPanel } from './ExperimentsPanel';
import { LearnPanel } from './LearnPanel';
import { ParamPanel } from './ParamPanel';
import { PlaybackBar } from './PlaybackBar';
import { ComparisonTable, Diagnostics, MethodBadge, StatGrid } from './Results';
import type { EduContent, ParamGroup, RefStatSet, Stat } from './types';

export interface SimulationLayoutProps<P extends object> {
  simId: string;
  paramState: ParamState<P>;
  groups: ParamGroup<P>[];
  clock: SimClock;
  /** the main visualisation (usually a SimCanvas) */
  stage: ReactNode;
  /** controls rendered in the stage header (display toggles) */
  stageControls?: ReactNode;
  /** small legend rendered under the stage */
  stageLegend?: ReactNode;
  method: SolutionMethod;
  diagnostics: Diagnostic[];
  stats: Stat[];
  charts: ChartDef[];
  initialCharts?: string[];
  edu: EduContent<P>;
  /** pinned reference run (compare mode) */
  reference: ReferenceState<P>;
  /** stats of every comparison run, matched to `stats` by label */
  refStats?: RefStatSet[] | null;
  /** unit of the clock / time axis (default s) */
  timeUnit?: string;
  /** data for the CSV download */
  exportCsv?: () => Omit<CsvData, 'meta'>;
  /** a new result is being computed in the background (the shown one is the previous result) */
  computing?: boolean;
}

function HeaderButton({ onClick, children, title }: { onClick: () => void; children: ReactNode; title: string }) {
  return (
    <button onClick={onClick} title={title} className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs text-lab-muted transition-colors hover:bg-lab-hover hover:text-lab-text">
      {children}
    </button>
  );
}

/**
 * Consistent three-panel simulation interface:
 *   left   – parameters
 *   centre – interactive visualisation + playback
 *   right  – results, charts and the educational section
 * Collapses to two columns (results below) and to a single column on phones.
 */
export function SimulationLayout<P extends object>(props: SimulationLayoutProps<P>) {
  const { simId, paramState, groups, clock, stage, stageControls, stageLegend, method, diagnostics, stats, charts, initialCharts, edu, reference, refStats, exportCsv, timeUnit, computing } = props;
  const meta = simById(simId)!;
  const cat = categoryById(meta.category)!;
  const [tab, setTab] = useState<'analysis' | 'experiments' | 'learn'>('analysis');
  const [copied, setCopied] = useState(false);
  const [resultView, setResultView] = useState<'table' | 'tiles'>('table');
  const stageRef = useRef<HTMLDivElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  // on phones the parameter panel starts collapsed so the simulation is visible first
  const [paramsOpen, setParamsOpen] = useState(() => typeof window === 'undefined' || window.matchMedia('(min-width: 1024px)').matches);

  const applyPreset = (preset: Partial<P>) => {
    paramState.apply(preset);
    clock.reset();
    clock.play();
    setTab('analysis');
  };

  const share = async () => {
    const url = window.location.href;
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      window.prompt('Copy this link', url);
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const csv = () => {
    if (!exportCsv) return;
    const data = exportCsv();
    downloadCsv({ ...data, meta: { simulation: meta.title, method, exported: new Date().toISOString(), parameters: JSON.stringify(paramState.params) } }, `${simId}.csv`);
  };

  const snapshot = () => {
    const canvas = stageRef.current?.querySelector('canvas');
    if (!canvas) return;
    const a = document.createElement('a');
    a.href = canvas.toDataURL('image/png');
    a.download = `${simId}-t${clock.tRef.current.toFixed(2)}s.png`;
    a.click();
  };

  const openSave = () => {
    setTab('experiments');
    setTimeout(() => nameRef.current?.focus(), 50);
  };

  return (
    <div className="mx-auto max-w-[1800px] px-3 py-4 sm:px-5 lg:py-5">
      {/* header */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <nav className="flex items-center gap-1 text-[11.5px] text-lab-dim">
            <Link to="/library" className="hover:text-lab-text">Library</Link>
            <ChevronRight size={12} />
            <Link to={`/library/${cat.id}`} className="hover:text-lab-text">{cat.title}</Link>
          </nav>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <h1 className="font-display text-xl font-semibold tracking-tight sm:text-2xl">{meta.title}</h1>
            <Badge color={cat.color}>{cat.short}</Badge>
            <MethodBadge method={method} />
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-0.5">
          <HeaderButton onClick={share} title="Copy a link that reproduces this exact set-up">
            {copied ? <Check size={14} className="text-accent" /> : <Link2 size={14} />} {copied ? 'Link copied' : 'Share'}
          </HeaderButton>
          <HeaderButton onClick={openSave} title="Save this set-up as an experiment">
            <Save size={14} /> Save
          </HeaderButton>
          {exportCsv && (
            <HeaderButton onClick={csv} title="Download the simulated time series as CSV">
              <FileSpreadsheet size={14} /> CSV
            </HeaderButton>
          )}
          <HeaderButton onClick={snapshot} title="Save the current frame as PNG">
            <Camera size={14} /> <span className="hidden sm:inline">Snapshot</span>
          </HeaderButton>
          <button
            onClick={() => setParamsOpen((o) => !o)}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs text-lab-muted hover:bg-lab-hover hover:text-lab-text lg:hidden"
            aria-expanded={paramsOpen}
          >
            <SlidersHorizontal size={14} /> Parameters
          </button>
          <FavoriteButton simId={simId} />
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[272px_minmax(0,1fr)] min-[1400px]:grid-cols-[272px_minmax(0,1fr)_400px]">
        {/* left: parameters */}
        <aside className={`panel self-start lg:sticky lg:top-4 lg:block lg:max-h-[calc(100vh-2rem)] lg:overflow-y-auto ${paramsOpen ? 'block' : 'hidden'}`}>
          <ParamPanel groups={groups} params={paramState.params} set={paramState.set} reset={() => { paramState.reset(); clock.reset(); clock.play(); }} />
        </aside>

        {/* centre: stage */}
        <section className="flex min-w-0 flex-col gap-3">
          <div className="panel overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-lab-border px-3 py-2">
              <div className="flex items-center gap-2">
                <span className={`h-1.5 w-1.5 rounded-full ${clock.playing ? 'animate-pulseDot bg-accent' : 'bg-lab-dim'}`} />
                <span className="label-caps">Simulation</span>
                {computing && (
                  <span className="inline-flex items-center gap-1 text-[11px] text-lab-muted" role="status" aria-live="polite">
                    <Loader2 size={12} className="animate-spin text-accent" /> computing…
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-1">{stageControls}</div>
            </div>
            <div ref={stageRef} className="relative h-[clamp(280px,52vh,580px)] bg-[radial-gradient(ellipse_at_top,rgba(62,224,207,0.05),transparent_60%)]">{stage}</div>
            {stageLegend && <div className="flex flex-wrap gap-x-4 gap-y-1 border-t border-lab-border px-3 py-2 text-[11px] text-lab-muted">{stageLegend}</div>}
            <PlaybackBar clock={clock} timeUnit={timeUnit} />
          </div>
          {diagnostics.length > 0 && <Diagnostics items={diagnostics} />}
        </section>

        {/* right: results & learning */}
        <aside className="panel min-w-0 self-start lg:col-span-2 min-[1400px]:col-span-1">
          <div className="flex items-center justify-between gap-2 border-b border-lab-border px-4 py-2.5">
            <div className="label-caps">Results &amp; Analysis</div>
            <Segmented
              size="sm"
              value={tab}
              onChange={setTab}
              options={[
                { value: 'analysis', label: 'Analysis' },
                { value: 'experiments', label: 'Experiments' },
                { value: 'learn', label: 'Learn' },
              ]}
            />
          </div>
          <div className="p-4">
            {tab === 'analysis' && (
              <div className="flex flex-col gap-4">
                {reference.refs.length > 0 && (
                  <div className="flex flex-col gap-2 rounded-lg border border-lab-border bg-lab-bg/50 p-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5 text-[11.5px] text-lab-text">
                        <GitCompareArrows size={13} className="text-signal-violet" />
                        Comparing {reference.refs.length + 1} runs
                      </span>
                      <div className="flex items-center gap-1.5">
                        <Segmented
                          size="sm"
                          value={resultView}
                          onChange={setResultView}
                          options={[
                            { value: 'table', label: 'Table' },
                            { value: 'tiles', label: 'Tiles' },
                          ]}
                        />
                        <button onClick={reference.clear} className="rounded px-1.5 py-1 text-[11px] text-lab-dim hover:bg-lab-hover hover:text-lab-text">
                          Clear
                        </button>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-lab-border px-2 py-0.5 text-[11px] text-lab-muted">
                        <span className="h-2 w-2 rounded-full bg-accent" /> Current (solid)
                      </span>
                      {reference.refs.map((r) => (
                        <span key={r.id} className="inline-flex max-w-[200px] items-center gap-1.5 rounded-full border border-lab-border py-0.5 pl-2 pr-1 text-[11px] text-lab-muted">
                          <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: r.color }} />
                          <span className="truncate" title={r.name}>{r.name}</span>
                          <button aria-label={`Remove ${r.name} from comparison`} onClick={() => reference.remove(r.id)} className="grid h-4 w-4 shrink-0 place-items-center rounded-full hover:bg-lab-hover hover:text-lab-text">
                            <X size={10} />
                          </button>
                        </span>
                      ))}
                    </div>
                  </div>
                )}
                {reference.refs.length > 0 && refStats?.length && resultView === 'table' ? (
                  <ComparisonTable stats={stats} refs={refStats} />
                ) : (
                  <StatGrid stats={stats} />
                )}
                <ChartDeck charts={charts} initial={initialCharts} columns={1} />
              </div>
            )}
            {tab === 'experiments' && (
              <ExperimentsPanel
                simId={simId}
                groups={groups}
                paramState={paramState}
                reference={reference}
                nameInputRef={nameRef}
                onCompare={() => setTab('analysis')}
                onLoad={(p) => {
                  paramState.apply(p);
                  clock.reset();
                  clock.play();
                  setTab('analysis');
                }}
              />
            )}
            {tab === 'learn' && (
              <LearnPanel content={edu} groups={groups} onApplyPreset={applyPreset} />
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}

/** Small pill toggle for display options in the stage header. */
export function StageToggle({ active, onClick, children, color }: { active: boolean; onClick: () => void; children: ReactNode; color?: string }) {
  return (
    <button
      onClick={onClick}
      aria-pressed={active}
      className={`inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[11px] transition-colors ${active ? 'bg-lab-hover text-lab-text' : 'text-lab-dim hover:text-lab-muted'}`}
    >
      <span className="h-2 w-2 rounded-full" style={{ backgroundColor: active ? color ?? '#3ee0cf' : '#273244' }} />
      {children}
    </button>
  );
}

export function LegendItem({ color, children, dashed }: { color: string; children: ReactNode; dashed?: boolean }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="inline-block h-[2px] w-4" style={{ background: dashed ? `repeating-linear-gradient(90deg, ${color} 0 4px, transparent 4px 7px)` : color }} />
      {children}
    </span>
  );
}
