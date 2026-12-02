import { simulateDiffraction, type DiffractionParams, type DiffractionResult } from '@/physics/diffraction';
import { simulateGas, type GasParams, type GasResult } from '@/physics/gas';
import { simulateHeat, type HeatParams, type HeatResult } from '@/physics/heat';

/**
 * Heavy physics computations that may run off the main thread.
 * Every kernel is a pure function whose result is structured-cloneable
 * (plain objects and typed arrays), so it can cross the worker boundary.
 */
export const KERNELS = {
  diffraction: (p: DiffractionParams): DiffractionResult => simulateDiffraction(p),
  heat: (p: HeatParams): HeatResult => simulateHeat(p),
  gas: (p: GasParams): GasResult => simulateGas(p),
};

export type KernelName = keyof typeof KERNELS;
export type KernelParams<K extends KernelName> = Parameters<(typeof KERNELS)[K]>[0];
export type KernelResult<K extends KernelName> = ReturnType<(typeof KERNELS)[K]>;

export interface ComputeRequest {
  id: number;
  kind: KernelName;
  params: unknown;
}

export type ComputeResponse = { id: number; result: unknown; ms: number } | { id: number; error: string };
