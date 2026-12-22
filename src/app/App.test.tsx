import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('./AppShell', () => ({
  AppShell: () => {
    throw new Error('<script>untrusted diagnostic</script>');
  },
}));

import { App } from './App';

describe('App', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('contains top-level render failures with safe recovery copy', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { container } = render(<App />);

    expect(screen.getByRole('alert')).toHaveTextContent(
      'The portfolio could not start',
    );
    expect(screen.getByRole('button', { name: 'Reload portfolio' })).toBeInTheDocument();
    expect(container.querySelector('script')).not.toBeInTheDocument();
    expect(screen.getByText('<script>untrusted diagnostic</script>')).toBeInTheDocument();
  });
});
