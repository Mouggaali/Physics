import clsx from 'clsx';
import { AnimatePresence, motion } from 'framer-motion';
import { FlaskConical, LayoutDashboard, Library, Menu, X } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { CATEGORIES } from '@/simulations/categories';
import { simsInCategory } from '@/simulations/registry';

function Logo() {
  return (
    <div className="flex items-center gap-2.5 px-2">
      <div className="relative grid h-8 w-8 place-items-center rounded-lg bg-gradient-to-br from-accent/25 to-signal-violet/10 ring-1 ring-accent/30">
        <svg viewBox="0 0 32 32" className="h-5 w-5">
          <path d="M4 18c4-10 8-10 12 0s8 10 12 0" fill="none" stroke="#3ee0cf" strokeWidth="2.6" strokeLinecap="round" />
          <circle cx="16" cy="18" r="3" fill="#f5b84b" />
        </svg>
      </div>
      <div className="leading-tight">
        <div className="font-display text-[15px] font-semibold tracking-tight">Physics Playground</div>
        <div className="text-[10.5px] text-lab-dim">Digital physics laboratory</div>
      </div>
    </div>
  );
}

function NavItem({ to, icon, children, end, count }: { to: string; icon: ReactNode; children: ReactNode; end?: boolean; count?: number }) {
  return (
    <NavLink
      to={to}
      end={end}
      className={({ isActive }) =>
        clsx(
          'group relative flex items-center gap-2.5 rounded-lg px-2.5 py-[7px] text-[13px] transition-colors',
          isActive ? 'bg-lab-hover text-lab-text' : 'text-lab-muted hover:bg-lab-raised hover:text-lab-text',
        )
      }
    >
      {({ isActive }) => (
        <>
          {isActive && <motion.span layoutId="nav-indicator" className="absolute left-0 top-1.5 bottom-1.5 w-[2px] rounded-full bg-accent" />}
          <span className="shrink-0">{icon}</span>
          <span className="truncate">{children}</span>
          {count !== undefined && count > 0 && <span className="ml-auto text-[10.5px] text-lab-dim num">{count}</span>}
        </>
      )}
    </NavLink>
  );
}

function SidebarContent() {
  return (
    <div className="flex h-full flex-col gap-6 px-3 py-4">
      <Logo />
      <nav className="flex flex-col gap-0.5">
        <div className="label-caps mb-1.5 px-2.5">Workspace</div>
        <NavItem to="/" end icon={<LayoutDashboard size={16} />}>Dashboard</NavItem>
        <NavItem to="/library" end icon={<Library size={16} />}>Simulation Library</NavItem>
      </nav>
      <nav className="flex flex-col gap-0.5">
        <div className="label-caps mb-1.5 px-2.5">Disciplines</div>
        {CATEGORIES.map((c) => {
          const Icon = c.icon;
          const available = simsInCategory(c.id).filter((s) => s.status === 'available').length;
          return (
            <NavItem key={c.id} to={`/library/${c.id}`} icon={<Icon size={16} style={{ color: c.color }} />} count={available}>
              {c.title}
            </NavItem>
          );
        })}
      </nav>
      <div className="mt-auto rounded-xl border border-lab-border bg-lab-raised/60 p-3">
        <div className="flex items-center gap-2 text-xs font-medium text-lab-text">
          <FlaskConical size={14} className="text-accent" />
          Build phase 4
        </div>
        <p className="mt-1 text-[11px] leading-relaxed text-lab-muted">
          10 validated simulations with sharing, saved experiments, comparison and export. Fluids, E&amp;M, thermo, optics and astro are next.
        </p>
      </div>
    </div>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const location = useLocation();
  useEffect(() => setOpen(false), [location.pathname]);

  return (
    <div className="flex h-full">
      {/* desktop sidebar */}
      <aside className="hidden w-64 shrink-0 border-r border-lab-border bg-lab-panel/80 lg:block">
        <SidebarContent />
      </aside>

      {/* mobile drawer */}
      <AnimatePresence>
        {open && (
          <>
            <motion.div
              className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm lg:hidden"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setOpen(false)}
            />
            <motion.aside
              className="fixed inset-y-0 left-0 z-50 w-72 border-r border-lab-border bg-lab-panel lg:hidden"
              initial={{ x: -300 }}
              animate={{ x: 0 }}
              exit={{ x: -300 }}
              transition={{ type: 'spring', stiffness: 380, damping: 36 }}
            >
              <button aria-label="Close menu" className="absolute right-3 top-4 grid h-8 w-8 place-items-center rounded-lg text-lab-muted hover:bg-lab-hover" onClick={() => setOpen(false)}>
                <X size={16} />
              </button>
              <SidebarContent />
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-12 items-center gap-3 border-b border-lab-border bg-lab-panel/80 px-4 lg:hidden">
          <button aria-label="Open menu" className="grid h-8 w-8 place-items-center rounded-lg text-lab-muted hover:bg-lab-hover" onClick={() => setOpen(true)}>
            <Menu size={18} />
          </button>
          <span className="font-display text-sm font-semibold">Physics Playground</span>
        </header>
        <main className="lab-grid min-h-0 flex-1 overflow-y-auto">{children}</main>
      </div>
    </div>
  );
}
