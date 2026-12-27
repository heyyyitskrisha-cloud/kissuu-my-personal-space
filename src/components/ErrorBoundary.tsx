import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let message = 'Something went wrong while loading your personal space.';
    try {
      const parsed = JSON.parse(error.message) as { error?: string };
      if (parsed?.error) message = parsed.error;
    } catch {
      if (error.message) message = error.message;
    }
    return { hasError: true, message };
  }

  componentDidCatch(error: Error): void {
    console.error('UI ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center p-6 bg-[var(--bg-canvas)] text-[var(--text-primary)]">
          <div className="max-w-md w-full kissuu-card rounded-2xl p-8 text-center space-y-4">
            <h1 className="font-display text-3xl font-semibold">KISSUU paused gently</h1>
            <p className="text-sm text-[var(--text-muted)]">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="kissuu-btn-primary px-5 py-2.5 rounded-xl text-xs font-medium"
            >
              Reload Space
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
