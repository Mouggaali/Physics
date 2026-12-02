import { useEffect, useRef, useState } from 'react';
import { KERNELS, type ComputeRequest, type ComputeResponse, type KernelName, type KernelParams, type KernelResult } from '@/workers/kernels';

// ── one shared worker for the whole app ─────────────────────────────────
let worker: Worker | null = null;
let workerBroken = false;
let nextId = 1;
const pendingCalls = new Map<number, { resolve: (r: unknown) => void; reject: (e: Error) => void }>();

function getWorker(): Worker | null {
  if (workerBroken || typeof Worker === 'undefined') return null;
  if (worker) return worker;
  try {
    worker = new Worker(new URL('../workers/compute.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (e: MessageEvent<ComputeResponse>) => {
      const call = pendingCalls.get(e.data.id);
      if (!call) return;
      pendingCalls.delete(e.data.id);
      if ('error' in e.data) call.reject(new Error(e.data.error));
      else call.resolve(e.data.result);
    };
    worker.onerror = (e) => {
      // the worker itself failed (e.g. could not load): fall back to the main thread
      e.preventDefault();
      workerBroken = true;
      worker?.terminate();
      worker = null;
      for (const call of pendingCalls.values()) call.reject(new Error('worker-unavailable'));
      pendingCalls.clear();
    };
  } catch {
    workerBroken = true;
    worker = null;
  }
  return worker;
}

function runInWorker<K extends KernelName>(kind: K, params: KernelParams<K>): Promise<KernelResult<K>> {
  const w = getWorker();
  if (!w) return Promise.reject(new Error('worker-unavailable'));
  const id = nextId++;
  return new Promise((resolve, reject) => {
    pendingCalls.set(id, { resolve: resolve as (r: unknown) => void, reject });
    const req: ComputeRequest = { id, kind, params };
    w.postMessage(req);
  });
}

const runHere = <K extends KernelName>(kind: K, params: KernelParams<K>) => (KERNELS[kind] as (p: KernelParams<K>) => KernelResult<K>)(params);

export interface WorkerComputeState<P, R> {
  /** latest available result (the previous one while a new computation runs) */
  result: R;
  /** the parameters that produced `result` (use these for drawing so view and data match) */
  params: P;
  /** a newer computation is running */
  pending: boolean;
}

/**
 * Computes `KERNELS[kind](params)` in a Web Worker so the page stays
 * responsive. The first result is computed synchronously (there is nothing
 * to show before it); later parameter changes are sent to the worker and the
 * previous result stays visible until the new one arrives. While a run is in
 * flight only the newest parameter set is queued. Errors are re-thrown during
 * render so the simulation's error boundary catches them.
 */
export function useWorkerCompute<K extends KernelName>(kind: K, params: KernelParams<K>): WorkerComputeState<KernelParams<K>, KernelResult<K>> {
  const [state, setState] = useState(() => ({ result: runHere(kind, params), params, pending: false }));
  const [error, setError] = useState<Error | null>(null);
  const busy = useRef(false);
  const queued = useRef<KernelParams<K> | null>(null);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  useEffect(() => {
    if (params === state.params && !state.pending) return;
    const start = (p: KernelParams<K>) => {
      busy.current = true;
      setState((s) => ({ ...s, pending: true }));
      runInWorker(kind, p)
        .catch((err: Error) => {
          if (err.message !== 'worker-unavailable') throw err;
          return runHere(kind, p);
        })
        .then(
          (result) => {
            if (!alive.current) return;
            const next = queued.current;
            queued.current = null;
            busy.current = false;
            setState({ result, params: p, pending: next !== null });
            if (next) start(next);
          },
          (err: Error) => {
            busy.current = false;
            queued.current = null;
            if (alive.current) setError(err);
          },
        );
    };
    if (busy.current) queued.current = params;
    else start(params);
  }, [kind, params]); // eslint-disable-line react-hooks/exhaustive-deps

  if (error) throw error;
  return { result: state.result, params: state.params, pending: state.pending };
}
