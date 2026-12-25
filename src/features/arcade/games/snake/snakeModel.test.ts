import { describe, expect, it } from 'vitest';

import {
  createSnake,
  keyDirection,
  placeFood,
  queueTurn,
  SNAKE_GRID,
  SNAKE_START_LENGTH,
  stepIntervalMs,
  stepSnake,
  swipeDirection,
  type SnakeState,
} from './snakeModel';

const first = () => 0;

/** A small board with the food parked out of the way unless a test moves it. */
const board = (overrides: Partial<SnakeState> = {}): SnakeState => ({
  cols: 8,
  rows: 5,
  body: [{ x: 3, y: 2 }, { x: 2, y: 2 }, { x: 1, y: 2 }],
  direction: 'right',
  queuedTurns: [],
  food: { x: 7, y: 4 },
  score: 0,
  over: false,
  ...overrides,
});

describe('snake model', () => {
  it('starts heading right in the middle row with three segments and food on a free cell', () => {
    const state = createSnake(first);

    expect(state.cols).toBe(SNAKE_GRID.cols);
    expect(state.rows).toBe(SNAKE_GRID.rows);
    expect(state.body).toHaveLength(SNAKE_START_LENGTH);
    expect(state.direction).toBe('right');
    expect(state.score).toBe(0);
    expect(state.over).toBe(false);
    expect(state.body).not.toContainEqual(state.food);
  });

  it('moves one cell per step and keeps its length', () => {
    const next = stepSnake(board(), first);

    expect(next.body).toEqual([{ x: 4, y: 2 }, { x: 3, y: 2 }, { x: 2, y: 2 }]);
    expect(next.score).toBe(0);
  });

  it('grows and scores when it eats, then places new food off the snake', () => {
    const next = stepSnake(board({ food: { x: 4, y: 2 } }), first);

    expect(next.body).toHaveLength(4);
    expect(next.score).toBe(1);
    expect(next.body).not.toContainEqual(next.food);
  });

  it('ends the game at a wall', () => {
    const next = stepSnake(board({ body: [{ x: 7, y: 2 }, { x: 6, y: 2 }, { x: 5, y: 2 }] }), first);

    expect(next.over).toBe(true);
    expect(next.body[0]).toEqual({ x: 7, y: 2 });
  });

  it('ends the game when the head runs into the body', () => {
    // A loop of five: turning down from here bites the segment below the head.
    const state = board({
      body: [{ x: 3, y: 2 }, { x: 4, y: 2 }, { x: 4, y: 3 }, { x: 3, y: 3 }, { x: 2, y: 3 }],
      direction: 'left',
    });

    expect(stepSnake(queueTurn(state, 'down'), first).over).toBe(true);
  });

  it('may move into the cell its tail is leaving', () => {
    const state = board({
      body: [{ x: 3, y: 2 }, { x: 4, y: 2 }, { x: 4, y: 3 }, { x: 3, y: 3 }],
      direction: 'left',
    });

    expect(stepSnake(queueTurn(state, 'down'), first).over).toBe(false);
  });

  it('ignores reversing into itself, even through two quick key presses', () => {
    const state = board();

    expect(queueTurn(state, 'left').queuedTurns).toEqual([]);
    const upThenDown = queueTurn(queueTurn(state, 'up'), 'down');
    expect(upThenDown.queuedTurns).toEqual(['up']);
  });

  it('applies quick turns one step at a time and keeps at most two', () => {
    const queued = queueTurn(queueTurn(queueTurn(board(), 'up'), 'left'), 'down');
    expect(queued.queuedTurns).toEqual(['up', 'left']);

    const afterOne = stepSnake(queued, first);
    expect(afterOne.direction).toBe('up');
    expect(afterOne.body[0]).toEqual({ x: 3, y: 1 });
    const afterTwo = stepSnake(afterOne, first);
    expect(afterTwo.direction).toBe('left');
    expect(afterTwo.body[0]).toEqual({ x: 2, y: 1 });
  });

  it('places food only on free cells and reports a full board', () => {
    const body = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 0, y: 1 }];
    expect(placeFood(2, 2, body, () => 0)).toEqual({ x: 1, y: 1 });
    expect(placeFood(2, 2, body, () => 0.99)).toEqual({ x: 1, y: 1 });
    expect(placeFood(3, 1, [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 2, y: 0 }], () => 0)).toBeNull();
  });

  it('speeds up as the score grows, down to a minimum interval', () => {
    expect(stepIntervalMs(0)).toBe(150);
    expect(stepIntervalMs(5)).toBeLessThan(stepIntervalMs(0));
    expect(stepIntervalMs(500)).toBe(70);
  });

  it('reads arrow keys, WASD and swipes', () => {
    expect(keyDirection('ArrowUp')).toBe('up');
    expect(keyDirection('a')).toBe('left');
    expect(keyDirection('D')).toBe('right');
    expect(keyDirection('x')).toBeNull();
    expect(swipeDirection(40, 5)).toBe('right');
    expect(swipeDirection(-3, -60)).toBe('up');
    expect(swipeDirection(10, 8)).toBeNull();
  });
});
