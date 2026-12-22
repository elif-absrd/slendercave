import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ErrorBoundary, ErrorFallback } from './ErrorFallback';

const ThrowingFeature = ({ message }: Readonly<{ message: string }>) => {
  throw new Error(message);
};

describe('ErrorBoundary and ErrorFallback', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('contains a feature render failure and reports visitor-safe fallback text', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const untrustedMessage = '<img src=x onerror="window.attacked=true">';

    const { container } = render(
      <ErrorBoundary
        diagnosticCode="TEST_FEATURE_FAILURE"
        fallback={(error) => (
          <ErrorFallback
            title="Feature unavailable"
            message="The remaining features are still available."
            diagnosticCode="TEST_FEATURE_FAILURE"
            error={error}
          />
        )}
      >
        <ThrowingFeature message={untrustedMessage} />
      </ErrorBoundary>,
    );

    expect(screen.getByRole('alert')).toHaveTextContent('Feature unavailable');
    expect(screen.getByRole('alert')).toHaveTextContent(
      'The remaining features are still available.',
    );
    expect(screen.getByText(untrustedMessage)).toBeInTheDocument();
    expect(container.querySelector('img')).not.toBeInTheDocument();
    expect((window as Window & { attacked?: boolean }).attacked).toBeUndefined();
    expect(console.error).toHaveBeenCalled();
  });
});
