/** Shared colour tokens for canvas drawings and charts (mirrors tailwind.config.js). */
export const C = {
  bg: '#07090d',
  panel: '#0d1117',
  raised: '#121821',
  border: '#1d2633',
  line: '#273244',
  grid: 'rgba(120,150,190,0.08)',
  gridStrong: 'rgba(120,150,190,0.16)',
  text: '#e6edf3',
  muted: '#8b98a9',
  dim: '#5b6778',
  accent: '#3ee0cf',
  amber: '#f5b84b',
  violet: '#a993ff',
  rose: '#ff7a93',
  lime: '#a3e36b',
  blue: '#5aa9ff',
} as const;

/** Ordered categorical palette for chart series. */
export const SERIES = [C.accent, C.amber, C.violet, C.rose, C.lime, C.blue] as const;
