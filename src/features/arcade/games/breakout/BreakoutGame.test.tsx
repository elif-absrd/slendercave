import { fireEvent, render, screen } from '@testing-library/react';
import { axe } from 'jest-axe';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { installGameTestHarness } from '../gameTestHarness';
import { highScoreKey } from '../highScores';
import { BREAKOUT_BOARD_LABEL, BREAKOUT_GAME_ID, BreakoutGame } from './BreakoutGame';

let runFor: (ms: number) => void;

beforeEach(() => {
  window.localStorage.clear();
  ({ runFor } = installGameTestHarness());
});

afterEach(() => {
  vi.restoreAllMocks();
});

const renderBreakout = () => {
  const utils = render(<BreakoutGame />);
  const board = screen.getByRole('application', { name: BREAKOUT_BOARD_LABEL });
  return { ...utils, board };
};

const phase = (board: HTMLElement) => board.closest('[data-phase]')?.getAttribute('data-phase');

/** Holds Left long enough to park the paddle at the left wall. */
const parkPaddleLeft = (board: HTMLElement) => {
  fireEvent.keyDown(board, { key: 'ArrowLeft' });
  runFor(800);
  fireEvent.keyUp(board, { key: 'ArrowLeft' });
};

describe('BreakoutGame', () => {
  it('opens on a focused board with start instructions and no buttons', async () => {
    const { container, board } = renderBreakout();
    runFor(20);

    expect(screen.getByRole('region', { name: 'Breakout' })).toBeInTheDocument();
    expect(board).toHaveFocus();
    expect(phase(board)).toBe('ready');
    expect(board).toHaveAttribute('data-lives', '3');
    expect(screen.queryAllByRole('button')).toHaveLength(0);
    expect((await axe(container)).violations).toEqual([]);
  });

  it('starts and launches with Space, breaks bricks and keeps score', () => {
    const { board } = renderBreakout();

    fireEvent.keyDown(board, { key: ' ' });
    expect(phase(board)).toBe('playing');
    runFor(20);
    expect(board).toHaveAttribute('data-ball', 'moving');

    runFor(1500);
    expect(Number(screen.getByTestId('arcade-game-score').textContent?.replace(/\D/g, ''))).toBeGreaterThan(0);
  });

  it('loses lives for missed balls, ends after three and saves the best', () => {
    const { board } = renderBreakout();

    fireEvent.keyDown(board, { key: 'Enter' });
    for (let attempt = 0; attempt < 6 && phase(board) === 'playing'; attempt += 1) {
      parkPaddleLeft(board);
      runFor(6000);
      // Serve again after a miss.
      if (phase(board) === 'playing') fireEvent.keyDown(board, { key: ' ' });
    }

    expect(phase(board)).toBe('over');
    expect(board).toHaveAttribute('data-lives', '0');
    expect(screen.getByText(/^Game over · Score \d+$/)).toBeInTheDocument();
    const best = Number(window.localStorage.getItem(highScoreKey(BREAKOUT_GAME_ID)));
    expect(best).toBeGreaterThan(0);
    expect(screen.getByTestId('arcade-game-best')).toHaveTextContent(`Best ${best}`);
  }, 30_000);

  it('starts a new round with a tap after game over', () => {
    const { board } = renderBreakout();

    fireEvent.keyDown(board, { key: ' ' });
    for (let attempt = 0; attempt < 6 && phase(board) === 'playing'; attempt += 1) {
      parkPaddleLeft(board);
      runFor(6000);
      if (phase(board) === 'playing') fireEvent.keyDown(board, { key: ' ' });
    }
    expect(phase(board)).toBe('over');

    runFor(700);
    fireEvent.pointerDown(board, { pointerId: 1, isPrimary: true, clientX: 10, clientY: 10 });
    fireEvent.pointerUp(board, { pointerId: 1, isPrimary: true, clientX: 10, clientY: 10 });
    expect(phase(board)).toBe('playing');
    expect(screen.getByTestId('arcade-game-score')).toHaveTextContent('Score 0');
    runFor(20);
    expect(board).toHaveAttribute('data-lives', '3');
  }, 30_000);
});
