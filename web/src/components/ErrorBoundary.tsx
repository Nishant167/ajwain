import { Component, type ErrorInfo, type ReactNode } from 'react';

type Props = { children: ReactNode };
type State = { error: Error | null };

/**
 * Catches render-time errors anywhere below it in the tree. Without this,
 * a single thrown error in any view unmounts the whole React tree and the
 * user sees a blank white page with no way back in except a hard refresh
 * (which, for a study tracker someone is using under deadline stress, is
 * the worst possible moment for that).
 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    // eslint-disable-next-line no-console
    console.error('Unhandled UI error:', error, info.componentStack);
    // Hook a monitoring SDK's captureException here (see production report).
  }

  private reset = () => this.setState({ error: null });

  render() {
    if (!this.state.error) return this.props.children;

    return (
      <div className="center-note" role="alert" style={{ display: 'grid', gap: '0.75rem', textAlign: 'center' }}>
        <p>Something went wrong displaying this page.</p>
        <p style={{ opacity: 0.7, fontSize: '0.9em' }}>
          Your data is safe — this is a display error, not a data-loss error.
        </p>
        <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'center' }}>
          <button onClick={this.reset}>Try again</button>
          <button onClick={() => window.location.assign('/dashboard')}>Go to dashboard</button>
        </div>
      </div>
    );
  }
}
