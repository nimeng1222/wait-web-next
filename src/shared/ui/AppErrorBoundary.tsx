import { Component, type ErrorInfo, type ReactNode } from "react";

type AppErrorBoundaryProps = {
  children: ReactNode;
};

type AppErrorBoundaryState = {
  hasError: boolean;
};

export class AppErrorBoundary extends Component<AppErrorBoundaryProps, AppErrorBoundaryState> {
  state: AppErrorBoundaryState = {
    hasError: false,
  };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("App crashed", error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-background px-6 py-16 text-foreground">
          <div className="mx-auto grid max-w-xl gap-4 rounded-3xl border border-border/60 bg-card/80 p-8 shadow-sm backdrop-blur">
            <div className="text-sm font-medium text-primary">Application Error</div>
            <h1 className="text-3xl font-semibold">The page crashed</h1>
            <p className="text-sm leading-6 text-muted-foreground">
              Refresh the page to retry. If the problem persists, inspect the browser console and server logs.
            </p>
            <button
              type="button"
              className="h-11 rounded-xl border border-input bg-background px-4 text-sm font-medium transition-colors hover:bg-secondary/40"
              onClick={() => window.location.reload()}
            >
              Reload
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
