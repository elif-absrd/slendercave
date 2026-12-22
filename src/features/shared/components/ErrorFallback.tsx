import {
  Component,
  type ErrorInfo,
  type ReactNode,
} from 'react';

export type ErrorBoundaryProps = Readonly<{
  children: ReactNode;
  diagnosticCode: string;
  fallback: (error: Error) => ReactNode;
}>;

type ErrorBoundaryState = Readonly<{ error: Error | null }>;

/**
 * Contains render failures at a deliberate feature boundary. React renders all
 * diagnostic values as text; no failure value is ever interpreted as HTML.
 */
export class ErrorBoundary extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  override state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    if (import.meta.env.DEV) {
      console.error(`[${this.props.diagnosticCode}]`, error, info.componentStack);
    }
  }

  override render(): ReactNode {
    return this.state.error === null
      ? this.props.children
      : this.props.fallback(this.state.error);
  }
}

export type ErrorFallbackProps = Readonly<{
  title: string;
  message: string;
  diagnosticCode: string;
  error: Error;
  children?: ReactNode;
}>;

/** Visitor-safe failure copy with development-only, text-escaped diagnostics. */
export function ErrorFallback({
  title,
  message,
  diagnosticCode,
  error,
  children,
}: ErrorFallbackProps) {
  return (
    <section className="error-fallback" role="alert">
      <h2>{title}</h2>
      <p>{message}</p>
      {children}
      {import.meta.env.DEV ? (
        <details className="error-fallback__diagnostics">
          <summary>Development diagnostics</summary>
          <p>
            Code: <code>{diagnosticCode}</code>
          </p>
          <pre>{error.message}</pre>
        </details>
      ) : null}
    </section>
  );
}
