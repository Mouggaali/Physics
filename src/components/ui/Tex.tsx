import katex from 'katex';
import { Fragment, useMemo } from 'react';

/** Renders a LaTeX expression with KaTeX. */
export function Tex({ children, block = false, className }: { children: string; block?: boolean; className?: string }) {
  const html = useMemo(
    () => katex.renderToString(children, { displayMode: block, throwOnError: false, strict: 'ignore' }),
    [children, block],
  );
  return block ? (
    <div className={className} dangerouslySetInnerHTML={{ __html: html }} />
  ) : (
    <span className={className} dangerouslySetInnerHTML={{ __html: html }} />
  );
}

/**
 * Plain text with inline math between `$…$` and **bold** segments.
 * Keeps educational content readable as plain strings.
 */
export function RichText({ text, className }: { text: string; className?: string }) {
  const parts = useMemo(() => text.split(/(\$[^$]+\$|\*\*[^*]+\*\*)/g), [text]);
  return (
    <span className={className}>
      {parts.map((p, i) => {
        if (p.startsWith('$') && p.endsWith('$') && p.length > 2) return <Tex key={i}>{p.slice(1, -1)}</Tex>;
        if (p.startsWith('**') && p.endsWith('**')) return <strong key={i} className="font-semibold text-lab-text">{p.slice(2, -2)}</strong>;
        return <Fragment key={i}>{p}</Fragment>;
      })}
    </span>
  );
}
