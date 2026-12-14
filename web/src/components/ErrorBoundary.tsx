import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Link } from 'react-router-dom';

interface State { error: Error | null }

/**
 * Catches a crash in one page so the masthead, tabs and footer stay up. Layout keys it by path,
 * so moving to another page clears the error.
 */
export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Page crashed', error, info.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <section className="page-head" role="alert">
        <h1>This page hit a problem</h1>
        <p>
          Something on this page failed to load. Reload to try again, or <Link to="/">go to player search</Link>.
        </p>
      </section>
    );
  }
}
