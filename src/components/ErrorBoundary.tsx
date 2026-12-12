import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error?.message || 'Unexpected error occurred.' };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('App ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[var(--bg-canvas)] p-6 text-[var(--ink-main)]">
          <div className="max-w-lg w-full border border-[var(--danger)] bg-[var(--bg-surface)] p-5 space-y-3">
            <h1 className="text-base font-bold text-[var(--danger)]">
              Something went wrong
            </h1>
            <p className="text-xs font-mono break-words text-[var(--ink-main)] bg-[var(--bg-well)] p-3 border border-[var(--border-line)]">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, message: '' });
                window.location.reload();
              }}
              className="px-3 py-1.5 text-xs font-medium bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 cursor-pointer"
            >
              Reload Calculator
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
