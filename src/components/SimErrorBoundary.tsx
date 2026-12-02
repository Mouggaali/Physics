import { AlertTriangle, RotateCcw, SlidersHorizontal } from 'lucide-react';
import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Link } from 'react-router-dom';

interface Props {
  /** changing this key (e.g. the simulation id) clears a previous error */
  resetKey: string;
  title: string;
  libraryPath: string;
  children: ReactNode;
}

interface State {
  error: Error | null;
  key: string;
}

/**
 * Catches render errors (and failed chunk loads) of a single simulation so
 * the rest of the app keeps working. Offers a retry and a reset to the
 * default parameters, since a bad parameter set in the URL is the most
 * likely cause.
 */
export class SimErrorBoundary extends Component<Props, State> {
  state: State = { error: null, key: this.props.resetKey };

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { error };
  }

  static getDerivedStateFromProps(props: Props, state: State): Partial<State> | null {
    return props.resetKey !== state.key ? { error: null, key: props.resetKey } : null;
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(`[${this.props.title}] simulation crashed:`, error, info.componentStack);
  }

  private retry = () => this.setState({ error: null });

  private resetParams = () => {
    const url = new URL(window.location.href);
    url.search = '';
    window.history.replaceState(window.history.state, '', url);
    this.setState({ error: null });
  };

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    const chunk = /dynamically imported module|Failed to fetch|Loading chunk/i.test(error.message);
    return (
      <div className="mx-auto max-w-2xl px-4 py-16" role="alert">
        <div className="panel p-8">
          <div className="flex items-center gap-2 text-signal-rose">
            <AlertTriangle size={18} />
            <span className="label-caps text-signal-rose">Simulation stopped</span>
          </div>
          <h1 className="mt-3 font-display text-2xl font-semibold">{this.props.title} ran into a problem</h1>
          <p className="mt-2 text-sm leading-relaxed text-lab-muted">
            {chunk
              ? 'The simulation code could not be loaded. Check your connection and try again.'
              : 'Something went wrong while computing or drawing this simulation. The rest of the lab still works. Resetting the parameters usually helps.'}
          </p>
          <pre className="mt-4 max-h-32 overflow-auto rounded-lg border border-lab-border bg-lab-bg/60 p-3 font-mono text-[11px] text-lab-dim">{error.message}</pre>
          <div className="mt-6 flex flex-wrap gap-2">
            <button onClick={chunk ? () => window.location.reload() : this.retry} className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-accent px-3 text-sm font-medium text-lab-bg hover:brightness-110">
              <RotateCcw size={14} /> Try again
            </button>
            {!chunk && (
              <button onClick={this.resetParams} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-lab-border px-3 text-sm text-lab-text hover:bg-lab-hover">
                <SlidersHorizontal size={14} /> Reset parameters
              </button>
            )}
            <Link to={this.props.libraryPath} className="inline-flex h-9 items-center rounded-lg px-3 text-sm text-lab-muted hover:text-lab-text">
              Back to the library
            </Link>
          </div>
        </div>
      </div>
    );
  }
}
