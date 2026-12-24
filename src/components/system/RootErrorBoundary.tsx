import { Component, type ErrorInfo, type ReactNode } from 'react';

export interface RootErrorBoundaryProps {
  children: ReactNode;
  /** Hook for error reporting. Called once per caught render error. */
  onError?: (error: Error, info: ErrorInfo) => void;
  /** Injected in tests; defaults to a full page reload. */
  onReload?: () => void;
}

interface RootErrorBoundaryState {
  hasError: boolean;
}

/**
 * Last line of defence around the whole app: a render error anywhere below
 * shows a reload screen instead of unmounting everything to a blank page.
 */
export class RootErrorBoundary extends Component<RootErrorBoundaryProps, RootErrorBoundaryState> {
  state: RootErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): RootErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('[RootErrorBoundary] Unhandled render error', error, info.componentStack);
    try {
      this.props.onError?.(error, info);
    } catch (reportingError) {
      // A broken reporter must not take down the fallback screen as well.
      console.error('[RootErrorBoundary] Error reporter failed', reportingError);
    }
  }

  private handleReload = (): void => {
    if (this.props.onReload) {
      this.props.onReload();
      return;
    }
    window.location.reload();
  };

  render(): ReactNode {
    if (!this.state.hasError) return this.props.children;

    return (
      <div
        role="alert"
        className="flex min-h-screen flex-col items-center justify-center bg-ivory px-6 py-16 text-center text-charcoal-900"
      >
        <h1 className="font-serif text-3xl sm:text-4xl">Something went wrong</h1>
        <p className="mt-4 max-w-md text-base">
          This page ran into a problem, and reloading it usually puts things right.
        </p>
        <button
          type="button"
          onClick={this.handleReload}
          className="mt-8 inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl bg-forest-800 px-6 py-3 text-base font-medium text-ivory focus:outline-none focus-visible:ring-2 focus-visible:ring-forest-800 focus-visible:ring-offset-2"
        >
          Reload
        </button>
      </div>
    );
  }
}

export default RootErrorBoundary;
