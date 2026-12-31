import { AlertTriangle, RotateCcw, RefreshCw } from 'lucide-react';
import { Component, type ErrorInfo, type ReactNode } from 'react';
import { loadLocalePreference, resolveLocale } from '../lib/i18n';
import { AI_HUB_LOCALES } from '../lib/aiHubLocales';
import { POLISH_LOCALES } from '../lib/polishLocales';

interface ErrorBoundaryProps {
  children: ReactNode;
  variant?: 'global' | 'tool';
  title?: string;
  onReset?: () => void;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
  showDetails: boolean;
}

/**
 * React Error Boundary (global or per-tool) so a single corrupted file or WebGL failure
 * never crashes DropPress into a blank screen.
 */
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = {
    hasError: false,
    errorMessage: '',
    showDetails: false,
  };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'Unexpected rendering error',
      showDetails: false,
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    // Keep lightweight console diagnostic without exposing secrets or telemetry
    console.error('[DropPress ErrorBoundary]', error, info.componentStack);
  }

  private handleReload = (): void => {
    if (this.props.variant === 'tool') {
      this.props.onReset?.();
      this.setState({ hasError: false, errorMessage: '', showDetails: false });
      return;
    }
    window.location.reload();
  };

  private handleRecover = (): void => {
    this.setState({ hasError: false, errorMessage: '', showDetails: false });
  };

  render(): ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const locale = resolveLocale(loadLocalePreference());
    const p = POLISH_LOCALES[locale];
    const aiCopy = AI_HUB_LOCALES[locale];
    const isTool = this.props.variant === 'tool';

    return (
      <div
        role="alert"
        className={`flex w-full items-center justify-center p-6 ${
          isTool ? 'min-h-[360px] flex-1' : 'min-h-screen dp-min-h-viewport w-screen'
        }`}
        style={{
          backgroundColor: isTool ? 'transparent' : 'var(--bg-canvas, #090D16)',
          color: 'var(--text-primary, #EEF0F4)',
        }}
      >
        <div
          className="w-full max-w-md rounded-2xl border p-7 text-center shadow-2xl"
          style={{
            borderColor: 'var(--border-hairline, rgba(255,255,255,0.12))',
            backgroundColor: 'var(--bg-surface, #101521)',
          }}
        >
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-amber-500/30 bg-amber-500/10 text-amber-400">
            <AlertTriangle className="h-6 w-6" aria-hidden="true" />
          </div>

          <h1 className="font-display mt-4 text-[20px] font-bold tracking-tight">
            {this.props.title || p.errorTitle}
          </h1>
          <p
            className="mt-2 text-[13.5px] leading-relaxed"
            style={{ color: 'var(--text-secondary, #98A2B3)' }}
          >
            {isTool
              ? aiCopy.toolCrashBody
              : p.errorSubtitle}
          </p>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={this.handleReload}
              className="dp-accent-btn touch-manipulation inline-flex h-10 items-center justify-center gap-2 rounded-xl px-5 text-[13.5px] font-semibold"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              {isTool ? aiCopy.toolReloadBtn : p.errorReloadBtn}
            </button>
            {!isTool && (
              <button
                type="button"
                onClick={this.handleRecover}
                className="dp-surface-btn touch-manipulation inline-flex h-10 items-center justify-center gap-2 rounded-xl border px-4 text-[13px] font-medium"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                {p.errorTryAgainBtn}
              </button>
            )}
          </div>

          {this.state.errorMessage && (
            <div className="mt-5 border-t pt-3 text-left" style={{ borderColor: 'var(--border-hairline, rgba(255,255,255,0.08))' }}>
              <button
                type="button"
                onClick={() => this.setState((prev) => ({ ...prev, showDetails: !prev.showDetails }))}
                className="text-[11.5px] font-medium opacity-70 transition-opacity hover:opacity-100"
              >
                {p.errorDetailsLabel}
              </button>
              {this.state.showDetails && (
                <pre
                  className="font-mono-num mt-2 max-h-28 overflow-auto rounded-lg border p-2.5 text-[11px] leading-relaxed"
                  style={{
                    borderColor: 'var(--border-hairline, rgba(255,255,255,0.1))',
                    backgroundColor: 'var(--bg-canvas, #090D16)',
                    color: '#F87171',
                  }}
                >
                  {this.state.errorMessage}
                </pre>
              )}
            </div>
          )}
        </div>
      </div>
    );
  }
}
