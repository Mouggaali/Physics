import { useCallback, useState } from 'react';

export interface ParamState<P> {
  params: P;
  set: <K extends keyof P>(key: K, value: P[K]) => void;
  reset: () => void;
  apply: (preset: Partial<P>) => void;
}

export function useParamState<P extends object>(defaults: P): ParamState<P> {
  const [params, setParams] = useState<P>(defaults);
  const set = useCallback(<K extends keyof P>(key: K, value: P[K]) => setParams((prev) => ({ ...prev, [key]: value })), []);
  const reset = useCallback(() => setParams(defaults), [defaults]);
  const apply = useCallback((preset: Partial<P>) => setParams({ ...defaults, ...preset }), [defaults]);
  return { params, set, reset, apply };
}
