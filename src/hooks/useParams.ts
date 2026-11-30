import { useCallback, useEffect, useState } from 'react';

export interface ParamState<P> {
  params: P;
  defaults: P;
  set: <K extends keyof P>(key: K, value: P[K]) => void;
  reset: () => void;
  apply: (preset: Partial<P>) => void;
}

/**
 * Coerces untrusted values (URL query, saved experiments) onto the shape of the
 * defaults: only known keys, same primitive type, finite numbers.
 */
export function sanitizeParams<P extends object>(defaults: P, input: Record<string, unknown>): Partial<P> {
  const out: Record<string, unknown> = {};
  for (const [key, def] of Object.entries(defaults)) {
    if (!(key in input)) continue;
    const raw = input[key];
    if (typeof def === 'number') {
      const n = typeof raw === 'number' ? raw : Number(raw);
      if (Number.isFinite(n)) out[key] = n;
    } else if (typeof def === 'boolean') {
      out[key] = raw === true || raw === 'true' || raw === '1';
    } else if (typeof def === 'string' && typeof raw === 'string' && raw.length < 64) {
      out[key] = raw;
    }
  }
  return out as Partial<P>;
}

/** Query string with only the parameters that differ from the defaults. */
export function paramsToQuery<P extends object>(defaults: P, params: P): string {
  const q = new URLSearchParams();
  for (const [key, def] of Object.entries(defaults)) {
    const v = (params as Record<string, unknown>)[key];
    if (v !== def) q.set(key, typeof v === 'number' ? String(Number(v.toPrecision(10))) : String(v));
  }
  return q.toString();
}

function readQuery<P extends object>(defaults: P): Partial<P> {
  if (typeof window === 'undefined') return {};
  const q = new URLSearchParams(window.location.search);
  return sanitizeParams(defaults, Object.fromEntries(q.entries()));
}

/**
 * Parameter state of a simulation. The state is mirrored in the URL query so
 * that every configuration is a shareable link.
 */
export function useParamState<P extends object>(defaults: P): ParamState<P> {
  const [params, setParams] = useState<P>(() => ({ ...defaults, ...readQuery(defaults) }));
  const set = useCallback(<K extends keyof P>(key: K, value: P[K]) => setParams((prev) => ({ ...prev, [key]: value })), []);
  const reset = useCallback(() => setParams(defaults), [defaults]);
  const apply = useCallback((preset: Partial<P>) => setParams({ ...defaults, ...preset }), [defaults]);

  useEffect(() => {
    const id = window.setTimeout(() => {
      const q = paramsToQuery(defaults, params);
      const url = `${window.location.pathname}${q ? `?${q}` : ''}`;
      if (url !== `${window.location.pathname}${window.location.search}`) window.history.replaceState(window.history.state, '', url);
    }, 250);
    return () => window.clearTimeout(id);
  }, [defaults, params]);

  return { params, defaults, set, reset, apply };
}
