import { useCallback, useState } from 'react';

export interface Reference<P> {
  name: string;
  params: P;
}

export interface ReferenceState<P> {
  ref: Reference<P> | null;
  pin: (name: string, params: P) => void;
  clear: () => void;
}

/** A pinned parameter set that the current run is compared against. */
export function useReference<P>(): ReferenceState<P> {
  const [ref, setRef] = useState<Reference<P> | null>(null);
  const pin = useCallback((name: string, params: P) => setRef({ name, params }), []);
  const clear = useCallback(() => setRef(null), []);
  return { ref, pin, clear };
}
