import clsx from 'clsx';
import { Star } from 'lucide-react';
import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { toggleFavorite, useUserData } from '@/store/userData';

export function Button({
  variant = 'default',
  size = 'md',
  className,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'default' | 'primary' | 'ghost'; size?: 'sm' | 'md' }) {
  return (
    <button
      {...rest}
      className={clsx(
        'inline-flex items-center justify-center gap-1.5 rounded-lg font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60 disabled:opacity-40 disabled:pointer-events-none',
        size === 'sm' ? 'h-7 px-2.5 text-xs' : 'h-9 px-3.5 text-sm',
        variant === 'primary' && 'bg-accent text-lab-bg hover:bg-accent-strong',
        variant === 'default' && 'border border-lab-line bg-lab-raised text-lab-text hover:bg-lab-hover',
        variant === 'ghost' && 'text-lab-muted hover:bg-lab-hover hover:text-lab-text',
        className,
      )}
    />
  );
}

export function Badge({ children, color, className }: { children: ReactNode; color?: string; className?: string }) {
  return (
    <span
      className={clsx('inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium leading-none', className)}
      style={color ? { color, backgroundColor: `${color}1a`, boxShadow: `inset 0 0 0 1px ${color}33` } : undefined}
    >
      {children}
    </span>
  );
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
  size = 'md',
}: {
  value: T;
  options: { value: T; label: ReactNode }[];
  onChange: (v: T) => void;
  size?: 'sm' | 'md';
}) {
  return (
    <div className="inline-flex rounded-lg border border-lab-border bg-lab-bg/60 p-0.5" role="tablist">
      {options.map((o) => (
        <button
          key={o.value}
          role="tab"
          aria-selected={o.value === value}
          onClick={() => onChange(o.value)}
          className={clsx(
            'rounded-md font-medium transition-colors',
            size === 'sm' ? 'px-2 py-1 text-[11px]' : 'px-3 py-1.5 text-xs',
            o.value === value ? 'bg-lab-hover text-lab-text shadow-sm' : 'text-lab-muted hover:text-lab-text',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function FavoriteButton({ simId, className }: { simId: string; className?: string }) {
  const { favorites } = useUserData();
  const active = favorites.includes(simId);
  return (
    <button
      aria-label={active ? 'Remove from favourites' : 'Add to favourites'}
      aria-pressed={active}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        toggleFavorite(simId);
      }}
      className={clsx(
        'grid h-8 w-8 place-items-center rounded-lg transition-colors hover:bg-lab-hover',
        active ? 'text-signal-amber' : 'text-lab-dim hover:text-lab-muted',
        className,
      )}
    >
      <Star size={16} fill={active ? 'currentColor' : 'none'} />
    </button>
  );
}

export function SectionHeader({ title, action, subtitle }: { title: string; subtitle?: string; action?: ReactNode }) {
  return (
    <div className="mb-3 flex items-end justify-between gap-4">
      <div>
        <h2 className="font-display text-base font-semibold tracking-tight text-lab-text">{title}</h2>
        {subtitle && <p className="mt-0.5 text-xs text-lab-muted">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}
