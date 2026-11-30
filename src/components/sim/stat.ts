import { fmt } from '@/lib/format';
import type { Stat } from './types';

/** Builds a numeric result tile; keeps the raw value for reference comparison. */
export function stat(label: string, num: number, digits = 4, extra: Omit<Stat, 'label' | 'value' | 'num'> = {}): Stat {
  const value = Number.isInteger(num) && Math.abs(num) < 1e5 ? String(num).replace('-', '−') : fmt(num, digits);
  return { label, num, value, ...extra };
}
