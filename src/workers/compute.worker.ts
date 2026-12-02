import { KERNELS, type ComputeRequest, type ComputeResponse } from './kernels';

/** Runs physics kernels off the main thread. One request at a time, in order. */
const scope = self as unknown as {
  onmessage: ((e: MessageEvent<ComputeRequest>) => void) | null;
  postMessage: (msg: ComputeResponse) => void;
};

scope.onmessage = (e) => {
  const { id, kind, params } = e.data;
  const t0 = performance.now();
  try {
    const kernel = KERNELS[kind] as (p: unknown) => unknown;
    const result = kernel(params);
    scope.postMessage({ id, result, ms: performance.now() - t0 });
  } catch (err) {
    scope.postMessage({ id, error: err instanceof Error ? `${err.name}: ${err.message}` : String(err) });
  }
};
