import { GitCompareArrows, Pin, Save, Trash2, Upload, X } from 'lucide-react';
import { useRef, useState } from 'react';
import { Button } from '@/components/ui/primitives';
import { sanitizeParams, type ParamState } from '@/hooks/useParams';
import { MAX_REFS, type ReferenceState } from '@/hooks/useReference';
import { deleteExperiment, saveExperiment, useUserData } from '@/store/userData';
import type { NumberParam, ParamGroup } from './types';

/** Human-readable summary of the parameters that differ from the defaults. */
function describe<P extends object>(groups: ParamGroup<P>[], defaults: P, params: Record<string, unknown>) {
  const parts: string[] = [];
  for (const g of groups)
    for (const d of g.params) {
      const v = params[d.key];
      if (v === undefined || v === (defaults as Record<string, unknown>)[d.key]) continue;
      if (d.kind === 'number') parts.push(`${d.label} ${Number((v as number).toPrecision(4))} ${(d as NumberParam<P>).unit}`.trim());
      else if (d.kind === 'toggle') parts.push(`${d.label} ${v ? 'on' : 'off'}`);
      else parts.push(`${d.label}: ${d.options.find((o) => o.value === v)?.label ?? String(v)}`);
    }
  return parts.length ? parts.join(' · ') : 'Default parameters';
}

/**
 * Save named experiments (custom set-ups with notes), load them, and pin a
 * parameter set as reference for side-by-side comparison.
 */
export function ExperimentsPanel<P extends object>({
  simId,
  groups,
  paramState,
  reference,
  onLoad,
  onCompare,
  nameInputRef,
}: {
  simId: string;
  groups: ParamGroup<P>[];
  paramState: ParamState<P>;
  reference: ReferenceState<P>;
  onLoad: (params: Partial<P>) => void;
  /** called after a reference has been pinned, e.g. to show the analysis */
  onCompare?: () => void;
  nameInputRef?: React.RefObject<HTMLInputElement>;
}) {
  const { saved } = useUserData();
  const mine = saved.filter((s) => s.simId === simId);
  const [name, setName] = useState('');
  const [notes, setNotes] = useState('');
  const [flash, setFlash] = useState<string | null>(null);
  const localRef = useRef<HTMLInputElement>(null);
  const inputRef = nameInputRef ?? localRef;
  const { params, defaults } = paramState;
  const full = reference.refs.length >= MAX_REFS;

  const compareAll = () => {
    let added = false;
    for (const e of mine) if (!reference.hasSource(e.id) && reference.add(e.name, { ...defaults, ...sanitizeParams(defaults, e.params) }, e.id)) added = true;
    if (added) onCompare?.();
  };

  const save = () => {
    const n = name.trim() || `Experiment ${mine.length + 1}`;
    saveExperiment({ simId, name: n, notes: notes.trim(), params: { ...params } as Record<string, unknown> });
    setName('');
    setNotes('');
    setFlash(`Saved “${n}”`);
    setTimeout(() => setFlash(null), 2000);
  };

  return (
    <div className="flex flex-col gap-5 text-[12.5px]">
      <section>
        <div className="label-caps mb-2">
          Compare ({reference.refs.length}/{MAX_REFS})
        </div>
        {reference.refs.length === 0 ? (
          <p className="mb-2 text-lab-muted">
            Pin the current parameters or pick saved experiments (up to {MAX_REFS}). Every run gets its own colour in the charts and a column in the comparison table.
          </p>
        ) : (
          <div className="mb-2 flex flex-col gap-1.5">
            {reference.refs.map((r) => (
              <div key={r.id} className="flex items-start justify-between gap-2 rounded-lg border border-lab-border bg-lab-bg/50 p-2.5">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 font-medium text-lab-text">
                    <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: r.color }} />
                    <span className="truncate">{r.name}</span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-lab-dim">{describe(groups, defaults, r.params as Record<string, unknown>)}</p>
                </div>
                <button aria-label={`Remove ${r.name} from comparison`} onClick={() => reference.remove(r.id)} className="grid h-6 w-6 shrink-0 place-items-center rounded text-lab-dim hover:bg-lab-hover hover:text-lab-text">
                  <X size={13} />
                </button>
              </div>
            ))}
          </div>
        )}
        <div className="flex flex-wrap gap-1.5">
          <Button size="sm" disabled={full} onClick={() => { if (reference.add(describe(groups, defaults, params as Record<string, unknown>), { ...params })) onCompare?.(); }}>
            <Pin size={12} /> Pin current set-up
          </Button>
          {mine.length > 1 && (
            <Button size="sm" disabled={full} onClick={compareAll} title={`Add saved experiments until ${MAX_REFS} runs are compared`}>
              <GitCompareArrows size={12} /> Compare saved
            </Button>
          )}
          {reference.refs.length > 0 && (
            <Button size="sm" variant="ghost" onClick={reference.clear}>
              Clear
            </Button>
          )}
        </div>
        {full && <p className="mt-1.5 text-[11px] text-lab-dim">Maximum of {MAX_REFS} comparison runs reached — remove one to add another.</p>}
      </section>

      <section>
        <div className="label-caps mb-2">Save current set-up</div>
        <div className="flex flex-col gap-2">
          <input
            ref={inputRef}
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={60}
            placeholder="Name, e.g. “Optimum angle with drag”"
            className="h-8 rounded-md border border-lab-line bg-lab-bg px-2.5 text-[12px] placeholder:text-lab-dim focus:border-accent/60 focus:outline-none"
          />
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            maxLength={500}
            rows={2}
            placeholder="Hypothesis or notes (optional)"
            className="resize-none rounded-md border border-lab-line bg-lab-bg px-2.5 py-1.5 text-[12px] placeholder:text-lab-dim focus:border-accent/60 focus:outline-none"
          />
          <div className="flex items-center gap-2">
            <Button size="sm" variant="primary" onClick={save}>
              <Save size={12} /> Save experiment
            </Button>
            {flash && <span className="text-[11px] text-accent">{flash}</span>}
          </div>
          <p className="text-[11px] text-lab-dim">{describe(groups, defaults, params as Record<string, unknown>)}</p>
        </div>
      </section>

      <section>
        <div className="label-caps mb-2">My experiments ({mine.length})</div>
        {mine.length === 0 && <p className="text-lab-dim">No saved experiments for this simulation yet. Saved experiments are stored in this browser.</p>}
        <div className="flex flex-col gap-2">
          {mine.map((e) => {
            const p = sanitizeParams(defaults, e.params);
            return (
              <div key={e.id} className="rounded-lg border border-lab-border bg-lab-bg/50 p-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="truncate font-medium text-lab-text">{e.name}</div>
                    <div className="text-[10.5px] text-lab-dim">{new Date(e.savedAt).toLocaleString()}</div>
                  </div>
                  <button aria-label={`Delete ${e.name}`} onClick={() => deleteExperiment(e.id)} className="grid h-6 w-6 shrink-0 place-items-center rounded text-lab-dim hover:bg-lab-hover hover:text-signal-rose">
                    <Trash2 size={12} />
                  </button>
                </div>
                {e.notes && <p className="mt-1.5 whitespace-pre-wrap text-[11.5px] text-lab-muted">{e.notes}</p>}
                <p className="mt-1.5 text-[11px] text-lab-dim">{describe(groups, defaults, p as Record<string, unknown>)}</p>
                <div className="mt-2 flex gap-1.5">
                  <Button size="sm" onClick={() => onLoad(p)}>
                    <Upload size={12} /> Load
                  </Button>
                  {reference.hasSource(e.id) ? (
                    <Button size="sm" onClick={() => reference.removeSource(e.id)}>
                      <X size={12} /> Stop comparing
                    </Button>
                  ) : (
                    <Button size="sm" disabled={full} onClick={() => { if (reference.add(e.name, { ...defaults, ...p }, e.id)) onCompare?.(); }}>
                      <GitCompareArrows size={12} /> Compare
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
