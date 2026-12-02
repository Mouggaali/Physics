import { describe, expect, it } from 'vitest';
import { DIFFRACTION_DEFAULTS } from '@/physics/diffraction';
import { GAS_DEFAULTS } from '@/physics/gas';
import { HEAT_DEFAULTS } from '@/physics/heat';
import { KERNELS } from '@/workers/kernels';

/** Results must survive structured cloning to cross the Web Worker boundary. */
describe('worker kernels', () => {
  const cases = [
    ['diffraction', DIFFRACTION_DEFAULTS],
    ['heat', HEAT_DEFAULTS],
    ['gas', GAS_DEFAULTS],
  ] as const;
  for (const [kind, params] of cases)
    it(`${kind}: result is structured-cloneable and unchanged by cloning`, () => {
      const kernel = KERNELS[kind] as (p: unknown) => unknown;
      const res = kernel(structuredClone(params));
      const copy = structuredClone(res);
      expect(copy).toEqual(res);
    });
});
