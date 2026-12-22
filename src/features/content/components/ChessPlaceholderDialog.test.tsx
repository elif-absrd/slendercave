import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { PLACEHOLDER_MESSAGE_KEYS } from '../data/placeholderContentRegistry';
import { ChessPlaceholderDialog } from './ChessPlaceholderDialog';

function ChessPlaceholderHarness({
  onRequestClose,
}: Readonly<{ onRequestClose: () => void }>) {
  return (
    <>
      <main>Basement scene</main>
      <ChessPlaceholderDialog
        messageKey={PLACEHOLDER_MESSAGE_KEYS.chessPlanned}
        onRequestClose={onRequestClose}
      />
    </>
  );
}

describe('ChessPlaceholderDialog', () => {
  it('opens a labelled planned-interaction surface from configured content', () => {
    render(<ChessPlaceholderHarness onRequestClose={vi.fn()} />);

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

  it('routes the visible Back control through the close request', () => {
    const onRequestClose = vi.fn();
    render(<ChessPlaceholderHarness onRequestClose={onRequestClose} />);

    fireEvent.click(screen.getByRole('button', { name: 'Back to room' }));

    expect(onRequestClose).toHaveBeenCalledTimes(1);
  });
});
