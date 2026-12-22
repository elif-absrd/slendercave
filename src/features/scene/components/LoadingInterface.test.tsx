import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { LoadingInterface } from './LoadingInterface';

describe('LoadingInterface', () => {
  it('announces determinate loading progress as a bounded integer percentage', () => {
    render(
      <LoadingInterface
        status={{ kind: 'loading', attempt: 1, completed: 2, total: 3 }}
        onRetry={vi.fn()}
      />,
    );

    expect(screen.getByRole('status')).toHaveTextContent('66%');
    expect(screen.getByRole('progressbar')).toHaveAttribute('value', '66');
  });

  it('announces loading without inventing progress for an unknown total', () => {
    render(
      <LoadingInterface
        status={{ kind: 'loading', attempt: 1, completed: 0 }}
        onRetry={vi.fn()}
      />,
    );

    expect(screen.getByRole('status')).toHaveTextContent(
      'Loading required resources…',
    );
    expect(screen.getByRole('progressbar')).not.toHaveAttribute('value');
  });

  it('renders an alert and invokes Retry after required loading fails', async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn();
    render(
      <LoadingInterface
        status={{
          kind: 'required-error',
          attempt: 2,
          resource: 'basement scene',
          reason: 'The image could not be loaded.',
        }}
        onRetry={onRetry}
      />,
    );

    expect(screen.getByRole('alert')).toHaveAccessibleName(
      'Unable to load the portfolio',
    );
    expect(screen.getByRole('alert')).toHaveTextContent(
      'The basement scene could not be prepared.',
    );

    await user.click(screen.getByRole('button', { name: 'Retry' }));
    expect(onRetry).toHaveBeenCalledOnce();
  });
});
