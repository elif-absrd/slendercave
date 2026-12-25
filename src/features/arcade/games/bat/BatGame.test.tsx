import { fireEvent, render, screen } from '@testing-library/react';
import { axe } from 'jest-axe';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { installGameTestHarness } from '../gameTestHarness';
import { BAT_BOARD_LABEL, BatGame } from './BatGame';

let runFor: (ms: number) => void;

beforeEach(() => {
  window.localStorage.clear();
  ({ runFor } = installGameTestHarness());
});

afterEach(() => {
  vi.restoreAllMocks();
});

const renderBat = () => {
  const utils = render(<BatGame random={() => 0.5} />);
  const board = screen.getByRole('application', { name: BAT_BOARD_LABEL });
  return { ...utils, board };
};

const phase = (board: HTMLElement) => board.closest('[data-phase]')?.getAttribute('data-phase');

describe('BatGame', () => {
  it('opens on a focused board with start instructions and no buttons', async () => {
    const { container, board } = renderBat();
    runFor(500);

    expect(screen.getByRole('region', { name: 'Basement Bat' })).toBeInTheDocument();
    expect(board).toHaveFocus();
    // The bat hovers and waits for the first flap.
    expect(phase(board)).toBe('ready');
    expect(screen.queryAllByRole('button')).toHaveLength(0);
    expect((await axe(container)).violations).toEqual([]);
  });

  it('starts with a flap and crashes into the floor without more flaps', () => {
    const { board } = renderBat();

    fireEvent.keyDown(board, { key: ' ' });
    expect(phase(board)).toBe('playing');
    runFor(400);
    expect(phase(board)).toBe('playing');

    runFor(1500);
    expect(phase(board)).toBe('over');
    expect(screen.getByText('Game over · Score 0')).toBeInTheDocument();
  });

  it('stays up while flapping and flaps with Up, W and taps', () => {
    const { board } = renderBat();

    fireEvent.pointerDown(board, { pointerId: 1, isPrimary: true, clientX: 5, clientY: 5 });
    expect(phase(board)).toBe('playing');
    const keys = ['ArrowUp', 'w', ' '];
    for (let flapIndex = 0; flapIndex < 6; flapIndex += 1) {
      runFor(330);
      fireEvent.keyDown(board, { key: keys[flapIndex % keys.length] });
    }

    expect(phase(board)).toBe('playing');
  });

  it('ignores flaps right after a crash, then starts a new round', () => {
    const { board } = renderBat();

    fireEvent.keyDown(board, { key: 'Enter' });
    for (let frame = 0; frame < 200 && phase(board) === 'playing'; frame += 1) runFor(16);
    expect(phase(board)).toBe('over');

    fireEvent.keyDown(board, { key: ' ' });
    expect(phase(board)).toBe('over');

    runFor(700);
    fireEvent.keyDown(board, { key: ' ' });
    expect(phase(board)).toBe('playing');
  });
});
