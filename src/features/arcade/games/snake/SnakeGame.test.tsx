import { act, fireEvent, render, screen } from '@testing-library/react';
import { axe } from 'jest-axe';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { highScoreKey } from '../highScores';
import { SNAKE_BOARD_LABEL, SNAKE_GAME_ID, SnakeGame } from './SnakeGame';

let frameCallbacks: FrameRequestCallback[] = [];
let clock = 0;

/** Advances the animation loop by `ms` in 60 fps frames. */
const runFor = (ms: number) => {
  const frames = Math.ceil(ms / (1000 / 60));
  for (let index = 0; index < frames; index += 1) {
    const callbacks = frameCallbacks;
    frameCallbacks = [];
    clock += 1000 / 60;
    act(() => callbacks.forEach((callback) => callback(clock)));
  }
};

const fakeContext = () =>
  new Proxy({}, { get: (_target, key) => (key === 'canvas' ? undefined : () => undefined) });

beforeEach(() => {
  frameCallbacks = [];
  clock = 0;
  window.localStorage.clear();
  vi.spyOn(globalThis, 'requestAnimationFrame').mockImplementation((callback) => {
    frameCallbacks.push(callback);
    return frameCallbacks.length;
  });
  vi.spyOn(globalThis, 'cancelAnimationFrame').mockImplementation(() => undefined);
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
    () => fakeContext() as unknown as CanvasRenderingContext2D,
  );
});

afterEach(() => {
  vi.restoreAllMocks();
});

const renderSnake = () => {
  // Food always lands in the top-left corner, away from the snake's path.
  const utils = render(<SnakeGame random={() => 0} />);
  return { ...utils, board: screen.getByRole('application', { name: SNAKE_BOARD_LABEL }) };
};

const stage = (board: HTMLElement) => board.closest('[data-phase]');

describe('SnakeGame', () => {
  it('opens on a focused board with start instructions and no buttons', async () => {
    const { container, board } = renderSnake();

    expect(screen.getByRole('region', { name: 'Snake' })).toBeInTheDocument();
    expect(board).toHaveFocus();
    expect(stage(board)).toHaveAttribute('data-phase', 'ready');
    expect(screen.getByText('Press Space or tap to start')).toBeInTheDocument();
    expect(screen.queryAllByRole('button')).toHaveLength(0);
    expect(screen.getByTestId('arcade-game-best')).toHaveTextContent('Best 0');
    expect((await axe(container)).violations).toEqual([]);
  });

  it('starts with Space, runs into the wall and saves the first best score', () => {
    const { board } = renderSnake();

    fireEvent.keyDown(board, { key: ' ' });
    expect(stage(board)).toHaveAttribute('data-phase', 'playing');

    runFor(1000);
    expect(stage(board)).toHaveAttribute('data-phase', 'playing');

    // 17 free cells to the right wall at 150 ms per step.
    runFor(2000);
    expect(stage(board)).toHaveAttribute('data-phase', 'over');
    expect(screen.getByText('Game over · Score 0')).toBeInTheDocument();
    expect(screen.getByText('Press Space or tap to play again')).toBeInTheDocument();
    expect(screen.queryByText('New best!')).not.toBeInTheDocument();
  });

  it('scores food, shows a new best and remembers it for the next visit', () => {
    const { board, unmount } = renderSnake();

    // Steer up into the top row, then left along it to the food in the corner.
    fireEvent.keyDown(board, { key: 'ArrowUp' });
    expect(stage(board)).toHaveAttribute('data-phase', 'playing');
    runFor(6 * 150 + 20);
    fireEvent.keyDown(board, { key: 'ArrowLeft' });
    runFor(8 * 150 + 20);
    expect(screen.getByTestId('arcade-game-score')).toHaveTextContent('Score 1');

    runFor(1000);
    expect(stage(board)).toHaveAttribute('data-phase', 'over');
    expect(screen.getByText('New best!')).toBeInTheDocument();
    expect(screen.getByTestId('arcade-game-best')).toHaveTextContent('Best 1');
    expect(window.localStorage.getItem(highScoreKey(SNAKE_GAME_ID))).toBe('1');

    unmount();
    renderSnake();
    expect(screen.getByTestId('arcade-game-best')).toHaveTextContent('Best 1');
  });

  it('starts again with a tap after game over and steers with swipes', () => {
    const { board } = renderSnake();

    fireEvent.pointerDown(board, { pointerId: 1, isPrimary: true, clientX: 100, clientY: 100 });
    fireEvent.pointerUp(board, { pointerId: 1, clientX: 102, clientY: 101 });
    expect(stage(board)).toHaveAttribute('data-phase', 'playing');

    // Swipe down: the snake turns and hits the bottom wall after six steps.
    fireEvent.pointerDown(board, { pointerId: 2, isPrimary: true, clientX: 100, clientY: 100 });
    fireEvent.pointerUp(board, { pointerId: 2, clientX: 104, clientY: 180 });
    runFor(8 * 150);
    expect(stage(board)).toHaveAttribute('data-phase', 'over');

    fireEvent.pointerDown(board, { pointerId: 3, isPrimary: true, clientX: 50, clientY: 50 });
    fireEvent.pointerUp(board, { pointerId: 3, clientX: 50, clientY: 50 });
    expect(stage(board)).toHaveAttribute('data-phase', 'playing');
    expect(screen.getByTestId('arcade-game-score')).toHaveTextContent('Score 0');
  });

  it('ignores Space while a game is running', () => {
    const { board } = renderSnake();

    fireEvent.keyDown(board, { key: 'Enter' });
    runFor(300);
    fireEvent.keyDown(board, { key: ' ' });
    runFor(300);

    expect(stage(board)).toHaveAttribute('data-phase', 'playing');
  });
});
