import type { ChartRow } from '@/physics/core/series';
import type { SolutionMethod } from '@/physics/core/validation';

type Key<P> = keyof P & string;

interface BaseParam<P> {
  key: Key<P>;
  label: string;
  description: string;
  /** hide the control when this returns false */
  visible?: (p: P) => boolean;
}

export interface NumberParam<P> extends BaseParam<P> {
  kind: 'number';
  /** LaTeX symbol, e.g. "v_0" */
  symbol: string;
  /** SI unit as plain text, e.g. "m/s" */
  unit: string;
  min: number;
  max: number;
  step: number;
}

export interface ToggleParam<P> extends BaseParam<P> {
  kind: 'toggle';
}

export interface SelectParam<P> extends BaseParam<P> {
  kind: 'select';
  options: { value: string; label: string }[];
}

export type ParamDef<P> = NumberParam<P> | ToggleParam<P> | SelectParam<P>;

export interface ParamGroup<P> {
  title: string;
  params: ParamDef<P>[];
}

export interface Experiment<P> {
  title: string;
  /** what to do (may contain $tex$) */
  steps: string;
  /** what to look for */
  observe: string;
  /** parameter preset loaded by the "Set up" button */
  preset?: Partial<P>;
}

/** Educational content of a simulation. Strings may contain inline `$tex$` and `**bold**`. */
export interface EduContent<P> {
  theory: { title: string; paragraphs: string[] }[];
  equations: { label: string; tex: string; note?: string }[];
  assumptions: string[];
  experiments: Experiment<P>[];
  insights: { title: string; body: string }[];
}

export interface Stat {
  label: string;
  value: string;
  /** raw numeric value, used to show the difference with a reference run */
  num?: number;
  unit?: string;
  /** LaTeX symbol shown before the label */
  symbol?: string;
  method?: SolutionMethod;
  emphasis?: boolean;
  hint?: string;
}

/** Identity of a comparison run (reference). */
export interface RefMeta {
  id: string;
  name: string;
  color: string;
}

/** Chart rows of a comparison run, overlaid as dashed lines in its colour. */
export interface RefSeries extends RefMeta {
  rows: ChartRow[];
}

/** Result tiles of a comparison run, matched to the current stats by label. */
export interface RefStatSet extends RefMeta {
  stats: Stat[];
}

export const refMeta = (r: RefMeta): RefMeta => ({ id: r.id, name: r.name, color: r.color });
