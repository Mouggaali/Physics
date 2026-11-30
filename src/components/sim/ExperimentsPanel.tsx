import { GitCompareArrows, Pin, Save, Trash2, Upload, X } from 'lucide-react';
import { useRef, useState } from 'react';
import { Button } from '@/components/ui/primitives';
import { sanitizeParams, type ParamState } from '@/hooks/useParams';
import type { ReferenceState } from '@/hooks/useReference';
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
        <div className="label-caps mb-2">Compare</div>
        {reference.ref ? (
          <div className="flex items-start justify-between gap-2 rounded-lg border border-signal-violet/30 bg-signal-violet/[0.07] p-3">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 font-medium text-signal-violet">
                <GitCompareArrows size={13} /> Reference: {reference.ref.name}
              </div>
              <p className="mt-1 text-[11.5px] text-lab-muted">{describe(groups, defaults, reference.ref.params as Record<string, unknown>)}</p>
              <p className="mt-1 text-[11px] text-lab-dim">Charts show the reference as faint dashed lines; results show the difference in %.</p>
            </div>
            <button aria-label="Stop comparing" onClick={reference.clear} className="grid h-6 w-6 shrink-0 place-items-center rounded text-lab-dim hover:bg-lab-hover hover:text-lab-text">
              <X size={13} />
            </button>
          </div>
        ) : (
          <p className="mb-2 text-lab-muted">Pin the current parameters as a reference, then change parameters to compare both runs.</p>
        )}
        <Button size="sm" className="mt-2" onClick={() => { reference.pin('Pinned set-up', { ...params }); onCompare?.(); }}>
          <Pin size={12} /> Pin current as reference
        </Button>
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
                  <Button size="sm" onClick={() => { reference.pin(e.name, { ...defaults, ...p }); onCompare?.(); }}>
                    <GitCompareArrows size={12} /> Compare
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
