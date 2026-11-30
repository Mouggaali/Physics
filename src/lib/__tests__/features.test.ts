import { describe, expect, it } from 'vitest';
import { paramsToQuery, sanitizeParams } from '@/hooks/useParams';
import { seriesCsv, toCsv } from '@/lib/export';
import { createSeries } from '@/physics/core/series';
import { PROJECTILE_DEFAULTS } from '@/physics/projectile';

describe('URL parameters', () => {
  it('round-trips only the changed parameters', () => {
    const p = { ...PROJECTILE_DEFAULTS, angleDeg: 30, drag: true };
    const q = paramsToQuery(PROJECTILE_DEFAULTS, p);
    expect(q).toBe('angleDeg=30&drag=true');
    const back = { ...PROJECTILE_DEFAULTS, ...sanitizeParams(PROJECTILE_DEFAULTS, Object.fromEntries(new URLSearchParams(q))) };
    expect(back).toEqual(p);
  });

  it('ignores unknown keys and invalid values', () => {
    const s = sanitizeParams(PROJECTILE_DEFAULTS, { v0: 'abc', angleDeg: '12.5', evil: '<script>', mass: 'Infinity' });
    expect(s).toEqual({ angleDeg: 12.5 });
  });
});

describe('CSV export', () => {
  it('writes metadata, a header with units and decimated rows', () => {
    const s = createSeries(['x'], 5, 0.5);
    s.ch.x.set([0, 1, 2, 3, 4]);
    const csv = toCsv({ ...seriesCsv(s, [{ key: 'x', label: 'x [m]' }], 3), meta: { simulation: 'Test' } });
    expect(csv.split('\n')).toEqual(['# simulation: Test', 't [s],x [m]', '0,0', '1,2', '2,4']);
  });
});
