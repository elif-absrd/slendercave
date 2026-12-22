import { ErrorBoundary, ErrorFallback } from '../features/shared/components/ErrorFallback';
import { AppShell } from './AppShell';

const APPLICATION_ERROR_CODE = 'APP_UNEXPECTED_RENDER_FAILURE';

export function App() {
  return (
    <ErrorBoundary
      diagnosticCode={APPLICATION_ERROR_CODE}
      fallback={(error) => (
        <main className="application-error-fallback">
          <ErrorFallback
            title="The portfolio could not start"
            message="An unexpected problem prevented the portfolio from loading. Reload the page to try again."
            diagnosticCode={APPLICATION_ERROR_CODE}
            error={error}
          >
            <button type="button" onClick={() => window.location.reload()}>
              Reload portfolio
            </button>
          </ErrorFallback>
        </main>
      )}
    >
      <AppShell />
    </ErrorBoundary>
  );
}
