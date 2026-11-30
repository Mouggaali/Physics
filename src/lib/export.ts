import type { TimeSeries } from '@/physics/core/series';

export interface CsvColumn {
  key: string;
  /** header label, including the unit, e.g. "x [m]" */
  label: string;
}

export interface CsvData {
  columns: CsvColumn[];
  rows: Record<string, number>[];
  /** metadata written as leading comment lines (parameters, method, …) */
  meta?: Record<string, unknown>;
}

function triggerDownload(href: string, filename: string) {
  const a = document.createElement('a');
  a.href = href;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

export function downloadText(text: string, filename: string, mime = 'text/plain') {
  const url = URL.createObjectURL(new Blob([text], { type: `${mime};charset=utf-8` }));
  triggerDownload(url, filename);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function toCsv(data: CsvData): string {
  const lines: string[] = [];
  for (const [k, v] of Object.entries(data.meta ?? {})) lines.push(`# ${k}: ${String(v)}`);
  const esc = (s: string) => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
  lines.push(data.columns.map((c) => esc(c.label)).join(','));
  for (const r of data.rows) lines.push(data.columns.map((c) => (Number.isFinite(r[c.key]) ? String(r[c.key]) : '')).join(','));
  return lines.join('\n');
}

export function downloadCsv(data: CsvData, filename: string) {
  downloadText(toCsv(data), filename.endsWith('.csv') ? filename : `${filename}.csv`, 'text/csv');
}

/** CSV rows of a time series, decimated to at most `maxRows`. */
export function seriesCsv<K extends string>(s: TimeSeries<K>, cols: { key: K; label: string; scale?: number }[], maxRows = 20000): Pick<CsvData, 'columns' | 'rows'> {
  const stride = Math.max(1, Math.ceil(s.length / maxRows));
  const rows: Record<string, number>[] = [];
  for (let i = 0; i < s.length; i += stride) {
    const r: Record<string, number> = { t: s.t[i] };
    for (const c of cols) r[c.key] = s.ch[c.key][i] * (c.scale ?? 1);
    rows.push(r);
  }
  return { columns: [{ key: 't', label: 't [s]' }, ...cols.map((c) => ({ key: c.key, label: c.label }))], rows };
}

/** Exports the chart inside `container` (Recharts SVG or a canvas) as PNG or SVG. */
export async function exportChart(container: HTMLElement, filename: string, format: 'png' | 'svg') {
  const svg = container.querySelector('svg.recharts-surface') as SVGSVGElement | null;
  const canvas = container.querySelector('canvas') as HTMLCanvasElement | null;
  if (!svg && canvas) {
    triggerDownload(canvas.toDataURL('image/png'), `${filename}.png`);
    return;
  }
  if (!svg) return;
  const { width, height } = svg.getBoundingClientRect();
  const clone = svg.cloneNode(true) as SVGSVGElement;
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('width', String(width));
  clone.setAttribute('height', String(height));
  const bg = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
  bg.setAttribute('width', '100%');
  bg.setAttribute('height', '100%');
  bg.setAttribute('fill', '#0d1117');
  clone.insertBefore(bg, clone.firstChild);
  const style = document.createElementNS('http://www.w3.org/2000/svg', 'style');
  style.textContent = 'text{font-family:"JetBrains Mono",ui-monospace,monospace;font-size:10px}';
  clone.insertBefore(style, clone.firstChild);
  const xml = new XMLSerializer().serializeToString(clone);
  if (format === 'svg') {
    downloadText(xml, `${filename}.svg`, 'image/svg+xml');
    return;
  }
  const img = new Image();
  const url = URL.createObjectURL(new Blob([xml], { type: 'image/svg+xml;charset=utf-8' }));
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error('Could not rasterise chart'));
    img.src = url;
  });
  const scale = 2;
  const c = document.createElement('canvas');
  c.width = Math.round(width * scale);
  c.height = Math.round(height * scale);
  const ctx = c.getContext('2d')!;
  ctx.scale(scale, scale);
  ctx.drawImage(img, 0, 0, width, height);
  URL.revokeObjectURL(url);
  triggerDownload(c.toDataURL('image/png'), `${filename}.png`);
}

export function slug(s: string) {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}
