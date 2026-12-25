import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { PLACEHOLDER_MESSAGE_KEYS } from '../data/placeholderContentRegistry';
import { ChessPlaceholderDialog } from './ChessPlaceholderDialog';

function ChessPlaceholderHarness() {
  return (
    <>
      <main>Basement scene</main>
      <ChessPlaceholderDialog messageKey={PLACEHOLDER_MESSAGE_KEYS.chessPlanned} />
    </>
  );
}

describe('ChessPlaceholderDialog', () => {
  it('opens a labelled planned-interaction surface from configured content', () => {
    render(<ChessPlaceholderHarness />);

    expect(
      screen.getByRole('region', { name: 'Chess interaction planned' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(
      screen.getByText(
        'Placeholder: the chess interaction is planned for a future update.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole('main')).not.toHaveAttribute('inert');
  });

  it('has no Back button', () => {
    render(<ChessPlaceholderHarness />);

    expect(screen.queryByRole('button', { name: /back/i })).not.toBeInTheDocument();
  });
});
