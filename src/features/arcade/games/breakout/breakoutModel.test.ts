import { describe, expect, it } from 'vitest';

import {
  BALL_RADIUS,
  ballSpeed,
  BREAKOUT_FIELD,
  brickRows,
  createBreakout,
  launchBall,
  movePaddle,
  PADDLE,
  START_LIVES,
  stepBreakout,
  type BreakoutState,
} from './breakoutModel';

const flying = (ball: BreakoutState['ball'], overrides: Partial<BreakoutState> = {}): BreakoutState => ({
  ...createBreakout(),
  attached: false,
  bricks: [],
  ball,
  ...overrides,
});

describe('breakout model', () => {
  it('starts on level 1 with three lives, a full wall and the ball on the paddle', () => {
    const state = createBreakout();

    expect(state.level).toBe(1);
    expect(state.lives).toBe(START_LIVES);
    expect(state.bricks).toHaveLength(10 * brickRows(1));
    expect(state.attached).toBe(true);
    expect(state.ball.x).toBe(state.paddleX);
    expect(state.ball.y).toBeLessThan(PADDLE.top);
    // A resting ball does not move.
    expect(stepBreakout(state, 500)).toBe(state);
  });

  it('keeps the paddle on the field and carries a resting ball with it', () => {
    const left = movePaddle(createBreakout(), -500);
    expect(left.paddleX).toBe(PADDLE.width / 2);
    expect(left.ball.x).toBe(PADDLE.width / 2);

    const right = movePaddle(createBreakout(), 5000);
    expect(right.paddleX).toBe(BREAKOUT_FIELD.width - PADDLE.width / 2);
  });

  it('launches the ball upward at the level speed', () => {
    const state = launchBall(createBreakout());

    expect(state.attached).toBe(false);
    expect(state.ball.vy).toBeLessThan(0);
    expect(Math.hypot(state.ball.vx, state.ball.vy)).toBeCloseTo(ballSpeed(1));
    expect(launchBall(state)).toBe(state);
  });

  it('bounces off the side and top walls', () => {
    const side = stepBreakout(flying({ x: BALL_RADIUS + 1, y: 250, vx: -400, vy: 0 }), 20);
    expect(side.ball.vx).toBeGreaterThan(0);

    const ceiling = stepBreakout(flying({ x: 500, y: BALL_RADIUS + 1, vx: 0, vy: -400 }), 20);
    expect(ceiling.ball.vy).toBeGreaterThan(0);
  });

  it('bounces straight up from the paddle center and at an angle near its edge', () => {
    const above = PADDLE.top - BALL_RADIUS - 2;
    const center = stepBreakout(flying({ x: 500, y: above, vx: 0, vy: 400 }), 20);
    expect(center.ball.vy).toBeLessThan(0);
    expect(center.ball.vx).toBeCloseTo(0);

    const edge = stepBreakout(flying({ x: 560, y: above, vx: 0, vy: 400 }), 20);
    expect(edge.ball.vy).toBeLessThan(0);
    expect(edge.ball.vx).toBeGreaterThan(200);
  });

  it('breaks one brick, scores and bounces back', () => {
    const state = createBreakout();
    const target = state.bricks.at(-1);
    if (target === undefined) throw new Error('Expected bricks.');
    const hit = stepBreakout(
      flying(
        { x: target.x + target.width / 2, y: target.y + target.height + BALL_RADIUS + 1, vx: 0, vy: -400 },
        { bricks: state.bricks },
      ),
      20,
    );

    expect(hit.score).toBe(1);
    expect(hit.bricks).toHaveLength(state.bricks.length - 1);
    expect(hit.bricks).not.toContainEqual(target);
    expect(hit.ball.vy).toBeGreaterThan(0);
  });

  it('loses a life when the ball falls past the paddle and ends after the last one', () => {
    const falling = flying({ x: 100, y: BREAKOUT_FIELD.height - 2, vx: 0, vy: 600 }, {
      bricks: createBreakout().bricks,
    });
    const missed = stepBreakout(falling, 100);
    expect(missed.lives).toBe(START_LIVES - 1);
    expect(missed.attached).toBe(true);
    expect(missed.over).toBe(false);

    const last = stepBreakout({ ...falling, lives: 1 }, 100);
    expect(last.lives).toBe(0);
    expect(last.over).toBe(true);
  });

  it('moves to a faster level with more bricks when the wall is cleared', () => {
    const state = createBreakout();
    const lastBrick = state.bricks[0];
    if (lastBrick === undefined) throw new Error('Expected bricks.');
    const cleared = stepBreakout(
      flying(
        { x: lastBrick.x + 10, y: lastBrick.y + lastBrick.height + BALL_RADIUS + 1, vx: 0, vy: -400 },
        { bricks: [lastBrick], score: 49 },
      ),
      20,
    );

    expect(cleared.level).toBe(2);
    expect(cleared.score).toBe(50);
    expect(cleared.bricks).toHaveLength(10 * brickRows(2));
    expect(brickRows(2)).toBeGreaterThan(brickRows(1));
    expect(cleared.attached).toBe(true);
    expect(ballSpeed(2)).toBeGreaterThan(ballSpeed(1));
  });

  it('does not let a fast ball pass through a brick in one long frame', () => {
    const state = createBreakout();
    const target = state.bricks.at(-1);
    if (target === undefined) throw new Error('Expected bricks.');
    const hit = stepBreakout(
      flying({ x: target.x + target.width / 2, y: target.y + 120, vx: 0, vy: -720 }, { bricks: [target] }),
      250,
    );

    expect(hit.score).toBe(1);
  });
});
