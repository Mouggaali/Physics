import { useCallback, useMemo, useRef, useState } from 'react';
import { C } from '@/theme';

/** Colours of the comparison runs (the current run keeps its own colours). */
export const REF_COLORS = [C.violet, C.lime, C.rose, C.blue] as const;
export const MAX_REFS = REF_COLORS.length;

export interface Reference<P> {
  id: string;
  name: string;
  params: P;
  color: string;
  /** id of the saved experiment it came from, if any */
  sourceId?: string;
}

export interface ReferenceState<P> {
  /** pinned comparison runs, at most MAX_REFS */
  refs: Reference<P>[];
  /** first reference (convenience) */
  ref: Reference<P> | null;
  /** adds a run; returns false when the maximum is reached */
  add: (name: string, params: P, sourceId?: string) => boolean;
  /** alias of add, kept for the single-reference API */
  pin: (name: string, params: P, sourceId?: string) => boolean;
  remove: (id: string) => void;
  /** removes the reference created from a saved experiment */
  removeSource: (sourceId: string) => void;
  hasSource: (sourceId: string) => boolean;
  clear: () => void;
}

let counter = 0;

/** Parameter sets that the current run is compared against. */
export function useReference<P>(): ReferenceState<P> {
  const [refs, setRefs] = useState<Reference<P>[]>([]);
  // mirror of the latest state so `add` can report synchronously whether it succeeded
  const latest = useRef(refs);
  latest.current = refs;
  const add = useCallback((name: string, params: P, sourceId?: string) => {
    const prev = latest.current;
    if (prev.length >= MAX_REFS || (sourceId && prev.some((r) => r.sourceId === sourceId))) return false;
    // the same parameter set twice adds nothing to a comparison
    const key = JSON.stringify(params);
    if (prev.some((r) => JSON.stringify(r.params) === key)) return false;
    const used = new Set(prev.map((r) => r.color));
    const color = REF_COLORS.find((c) => !used.has(c)) ?? REF_COLORS[0];
    const next = [...prev, { id: `ref-${++counter}`, name, params, color, sourceId }];
    latest.current = next;
    setRefs(next);
    return true;
  }, []);
  const remove = useCallback((id: string) => setRefs((prev) => prev.filter((r) => r.id !== id)), []);
  const removeSource = useCallback((sourceId: string) => setRefs((prev) => prev.filter((r) => r.sourceId !== sourceId)), []);
  const clear = useCallback(() => setRefs([]), []);
  const hasSource = useCallback((sourceId: string) => refs.some((r) => r.sourceId === sourceId), [refs]);
  return { refs, ref: refs[0] ?? null, add, pin: add, remove, removeSource, hasSource, clear };
}

export interface RefRun<P, R> {
  id: string;
  name: string;
  color: string;
  params: P;
  res: R;
}

/**
 * Computes the model result of every reference, caching per reference so that
 * adding or removing one run does not recompute the others.
 */
export function useRefRuns<P, R>(reference: ReferenceState<P>, compute: (p: P) => R): RefRun<P, R>[] {
  const cache = useRef(new Map<string, R>());
  return useMemo(() => {
    const live = new Set(reference.refs.map((r) => r.id));
    for (const k of [...cache.current.keys()]) if (!live.has(k)) cache.current.delete(k);
    return reference.refs.map((r) => {
      if (!cache.current.has(r.id)) cache.current.set(r.id, compute(r.params));
      return { id: r.id, name: r.name, color: r.color, params: r.params, res: cache.current.get(r.id)! };
    });
  }, [reference.refs]); // eslint-disable-line react-hooks/exhaustive-deps
}
