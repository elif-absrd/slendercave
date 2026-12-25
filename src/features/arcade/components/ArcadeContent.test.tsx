import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { gameRegistry, validateGameRegistry, type GameEntry } from '../data/gameRegistry';
import { highScoreKey } from '../games/highScores';
import { ArcadeContent } from './ArcadeContent';

beforeEach(() => {
  window.localStorage.clear();
});


const registryFixture = (entries: readonly unknown[]): readonly GameEntry[] => {
  const result = validateGameRegistry(entries);
  if (!result.ok) throw new Error('Invalid arcade component test registry.');
  return result.value;
};

const renderArcade = (
  registry: readonly GameEntry[],
  onRequestClose = vi.fn(),
) => render(
  <ArcadeContent
    registry={registry}
    onRequestClose={onRequestClose}
  />,
);

describe('ArcadeContent', () => {
  it('renders user-created games in a named terminal and previews the selection', () => {
    const registry = registryFixture([
      {
        id: 'owner-game-one',
        status: 'final',
        authorship: 'user-created',
        title: 'Owner Game One',
        summary: 'First owner-created game.',
      },
      {
        id: 'external-game',
        status: 'final',
        authorship: 'external',
        title: 'External Game',
        summary: 'A game by someone else.',
      },
      {
        id: 'owner-game-two',
        status: 'final',
        authorship: 'user-created',
        title: 'Owner Game Two',
        summary: 'Second owner-created game.',
        destination: {
          label: 'View game',
          href: 'https://example.com/owner-game-two',
        },
      },
    ]);

    renderArcade(registry);

    expect(
      screen.getByRole('region', { name: 'User-created arcade games' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Games' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Preview' })).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Arcade shortcuts' })).toHaveTextContent(
      '01 / 02',
    );
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
    expect(screen.queryByText('External Game')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Owner Game One' })).toBeInTheDocument();

    fireEvent.mouseEnter(screen.getByRole('button', { name: 'Owner Game Two' }));

    expect(screen.getByRole('heading', { name: 'Owner Game Two' })).toBeInTheDocument();
    expect(screen.getByText('Second owner-created game.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'View game' })).toHaveAttribute(
      'href',
      'https://example.com/owner-game-two',
    );
    expect(screen.getByRole('link', { name: 'View game' })).toHaveAttribute(
      'target',
      '_blank',
    );
    expect(screen.getByRole('link', { name: 'View game' })).toHaveAttribute(
      'rel',
      'noopener noreferrer',
    );
    expect(screen.getByRole('navigation', { name: 'Arcade shortcuts' })).toHaveTextContent(
      '02 / 02',
    );
  }, 10_000);

  it('shows a dedicated placeholder when filtering leaves no user-created games', () => {
    const registry = registryFixture([
      {
        id: 'external-only',
        status: 'final',
        authorship: 'external',
        title: 'External Only',
        summary: 'Not authored by the portfolio owner.',
      },
    ]);

    renderArcade(registry);

    expect(screen.getByRole('status')).toHaveTextContent(
      'Placeholder: user-created game details and playable destinations are being prepared.',
    );
    expect(screen.queryByRole('list')).not.toBeInTheDocument();
    expect(screen.getByText('Coming soon')).toBeInTheDocument();
  });

  it('renders the cabinet as a non-modal full-screen layer without a Back button', () => {
    renderArcade([]);

    const surface = screen.getByRole('region', {
      name: 'User-created arcade games',
    });
    expect(surface.parentElement).toHaveClass('arcade-terminal-layer');
    expect(surface.querySelector('img.arcade-terminal-surface__cabinet')).not.toBeNull();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Back to room' })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'User-created arcade games' })).toHaveFocus();
  });

  it('closes only when the click lands outside the cabinet', () => {
    const onRequestClose = vi.fn();
    renderArcade([], onRequestClose);

    fireEvent.click(screen.getByRole('region', { name: 'User-created arcade games' }));
    fireEvent.click(screen.getByRole('heading', { name: 'User-created arcade games' }));
    expect(onRequestClose).not.toHaveBeenCalled();

    fireEvent.click(screen.getByTestId('arcade-backdrop'));
    expect(onRequestClose).toHaveBeenCalledOnce();
  });

  it('shows eight rows at a time and pages the list with the keyboard', () => {
    const registry = registryFixture(
      Array.from({ length: 10 }, (_, index) => ({
        id: `game-${index + 1}`,
        status: 'final',
        authorship: 'user-created',
        title: `Game ${index + 1}`,
        summary: `Summary ${index + 1}`,
      })),
    );

    renderArcade(registry);

    expect(screen.getAllByRole('listitem')).toHaveLength(8);
    expect(screen.queryByRole('button', { name: 'Game 9' })).not.toBeInTheDocument();

    // Arrow keys work straight away, while focus is still on the cabinet title.
    expect(screen.getByRole('heading', { name: 'User-created arcade games' })).toHaveFocus();
    for (let step = 0; step < 8; step += 1) {
      fireEvent.keyDown(document.activeElement ?? document.body, { key: 'ArrowDown' });
    }

    expect(screen.getByRole('button', { name: 'Game 9' })).toHaveAttribute('aria-current', 'true');
    expect(screen.queryByRole('button', { name: 'Game 1' })).not.toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Arcade shortcuts' })).toHaveTextContent(
      '09 / 10',
    );
  });

  it('picks games with the arrow keys and plays them with Enter, without touching the mouse', () => {
    window.localStorage.setItem(highScoreKey('snake'), '12');
    const onOpenGame = vi.fn();
    render(<ArcadeContent onRequestClose={vi.fn()} onOpenGame={onOpenGame} />);

    expect(screen.getAllByRole('listitem')).toHaveLength(gameRegistry.length);
    expect(screen.getByRole('button', { name: 'Snake' })).toHaveAttribute('aria-current', 'true');
    expect(screen.getByText('Best: 12')).toBeInTheDocument();

    const title = screen.getByRole('heading', { name: 'User-created arcade games' });
    fireEvent.keyDown(title, { key: 'Enter' });
    expect(onOpenGame).toHaveBeenLastCalledWith('snake');

    fireEvent.keyDown(title, { key: 'ArrowDown' });
    expect(screen.getByRole('button', { name: 'Breakout' })).toHaveAttribute('aria-current', 'true');
    expect(screen.getByRole('heading', { name: 'Breakout' })).toBeInTheDocument();
    fireEvent.keyDown(title, { key: 'Enter' });
    expect(onOpenGame).toHaveBeenLastCalledWith('breakout');

    fireEvent.keyDown(title, { key: 'ArrowDown' });
    fireEvent.keyDown(title, { key: 'ArrowDown' });
    expect(screen.getByRole('button', { name: 'Basement Bat' })).toHaveAttribute('aria-current', 'true');
    fireEvent.keyDown(title, { key: 'ArrowUp' });
    expect(screen.getByRole('button', { name: 'Breakout' })).toHaveAttribute('aria-current', 'true');
    expect(onOpenGame).toHaveBeenCalledTimes(2);
  });

  it('opens a game with one click and highlights rows on hover', () => {
    const onOpenGame = vi.fn();
    render(<ArcadeContent onRequestClose={vi.fn()} onOpenGame={onOpenGame} />);

    fireEvent.mouseEnter(screen.getByRole('button', { name: 'Basement Bat' }));
    expect(screen.getByRole('heading', { name: 'Basement Bat' })).toBeInTheDocument();
    expect(onOpenGame).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Basement Bat' }));
    expect(onOpenGame).toHaveBeenCalledOnce();
    expect(onOpenGame).toHaveBeenCalledWith('bat');
    expect(screen.queryByRole('button', { name: /^Play / })).not.toBeInTheDocument();
  });

  it('marks list-only entries without a game as coming soon', () => {
    renderArcade(registryFixture([{
      id: 'future-game',
      status: 'placeholder',
      authorship: 'user-created',
      title: 'Future Game',
      summary: 'Not built yet.',
    }]));

    expect(screen.queryByRole('button', { name: /^Play / })).not.toBeInTheDocument();
    expect(screen.getByText('Coming soon')).toBeInTheDocument();
  });

  it.each([
    ['breakout', 'Breakout', 'Breakout game board'],
    ['bat', 'Basement Bat', 'Basement Bat game board'],
  ] as const)('plays %s on the cabinet screen', async (game, title, board) => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => null);
    render(<ArcadeContent game={game} onRequestClose={vi.fn()} />);

    expect(await screen.findByRole('region', { name: title })).toBeInTheDocument();
    expect(screen.getByRole('application', { name: board })).toHaveFocus();
    vi.restoreAllMocks();
  });

  it('plays the open game on the cabinet screen instead of the list', async () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => null);
    const onRequestClose = vi.fn();
    render(<ArcadeContent game="snake" onRequestClose={onRequestClose} />);

    expect(await screen.findByRole('region', { name: 'Snake' })).toBeInTheDocument();
    expect(screen.getByRole('application', { name: 'Snake game board' })).toHaveFocus();
    expect(screen.queryByRole('list', { name: 'User-created games' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId('arcade-backdrop'));
    expect(onRequestClose).toHaveBeenCalledOnce();
    vi.restoreAllMocks();
  });

  it('moves only the left joystick in all four arrow directions, then springs it back', () => {
    vi.useFakeTimers();
    try {
      render(<ArcadeContent onRequestClose={vi.fn()} />);
      const stick = screen.getByTestId('arcade-joystick');
      const title = screen.getByRole('heading', { name: 'User-created arcade games' });
      expect(document.querySelectorAll('.arcade-terminal-surface__joystick')).toHaveLength(1);
      expect(stick).toHaveAttribute('data-tilt', 'center');

      for (const [key, tilt] of [
        ['ArrowUp', 'up'],
        ['ArrowDown', 'down'],
        ['ArrowLeft', 'left'],
        ['ArrowRight', 'right'],
      ] as const) {
        fireEvent.keyDown(title, { key });
        expect(stick).toHaveAttribute('data-tilt', tilt);
        act(() => {
          vi.advanceTimersByTime(100);
        });
      }

      act(() => {
        vi.advanceTimersByTime(200);
      });
      expect(stick).toHaveAttribute('data-tilt', 'center');

      // Left and Right do not change the highlighted game.
      expect(screen.getByRole('button', { name: 'Breakout' })).toHaveAttribute('aria-current', 'true');
    } finally {
      vi.useRealTimers();
    }
  });

  it('shows [Back to Home] while the mouse is outside the cabinet', () => {
    renderArcade([]);
    const hint = screen.getByTestId('back-to-home-hint');

    fireEvent.pointerMove(screen.getByTestId('arcade-backdrop'), { pointerType: 'mouse', clientX: 5, clientY: 5 });
    expect(hint).toHaveAttribute('data-visible', 'true');
    expect(hint).toHaveTextContent('[Back to Home]');

    fireEvent.pointerMove(screen.getByRole('region', { name: 'User-created arcade games' }), {
      pointerType: 'mouse',
      clientX: 400,
      clientY: 300,
    });
    expect(hint).toHaveAttribute('data-visible', 'false');
  });
});
