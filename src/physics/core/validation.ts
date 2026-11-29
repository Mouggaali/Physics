export type DiagnosticLevel = 'info' | 'warning' | 'error';

/** A message about model validity, numerical quality or parameter range. */
export interface Diagnostic {
  level: DiagnosticLevel;
  title: string;
  detail?: string;
}

export const info = (title: string, detail?: string): Diagnostic => ({ level: 'info', title, detail });
export const warn = (title: string, detail?: string): Diagnostic => ({ level: 'warning', title, detail });
export const error = (title: string, detail?: string): Diagnostic => ({ level: 'error', title, detail });

/** How a quantity was obtained — shown next to results in the UI. */
export type SolutionMethod = 'analytical' | 'numerical';
