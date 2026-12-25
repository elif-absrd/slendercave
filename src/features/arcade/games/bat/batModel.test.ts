import { describe, expect, it } from 'vitest';

import {
  BAT,
  BAT_FIELD,
  createBat,
  flap,
  PIPE,
  pipeSpeed,
  stepBat,
  type BatState,
} from './batModel';

const middle = () => 0.5;

/** A state with one pipe placed `x` field pixels from the left. */
const withPipe = (x: number, gapTop: number, overrides: Partial<BatState> = {}): BatState => ({
  ...createBat(middle),
  pipes: [{ x, gapTop, passed: false }],
  ...overrides,
});

describe('basement bat model', () => {
  it('starts in the middle with the first pipe off screen to the right', () => {
    const state = createBat(middle);

    expect(state.y).toBe(BAT_FIELD.height / 2);
    expect(state.score).toBe(0);
    expect(state.pipes).toHaveLength(1);
    expect(state.pipes[0]?.x).toBeGreaterThan(BAT_FIELD.width);
  });

  it('falls under gravity and rises after a flap', () => {
    const fallen = stepBat(createBat(middle), 300, middle);
    expect(fallen.y).toBeGreaterThan(BAT_FIELD.height / 2);

    const flapped = stepBat(flap(createBat(middle)), 150, middle);
    expect(flapped.y).toBeLessThan(BAT_FIELD.height / 2);
  });

  it('ends the game on the floor but only stops at the ceiling', () => {
    const floor = stepBat({ ...createBat(middle), y: BAT_FIELD.height - BAT.radius - 2, vy: 300 }, 50, middle);
    expect(floor.over).toBe(true);

    const ceiling = stepBat({ ...createBat(middle), y: BAT.radius + 2, vy: -470 }, 50, middle);
    expect(ceiling.over).toBe(false);
    // Stopped at the ceiling, then gravity starts pulling it back down.
    expect(ceiling.y).toBeLessThan(BAT.radius + 3);
    expect(ceiling.vy).toBeGreaterThanOrEqual(0);
  });

  it('ends the game when the bat hits a pipe', () => {
    // The bat is level with the solid part above a low gap.
    const state = withPipe(BAT.x - 10, 300, { y: 150 });
    expect(stepBat(state, 16, middle).over).toBe(true);
  });

  it('flies through a gap and scores once for each pipe passed', () => {
    const gapTop = BAT_FIELD.height / 2 - PIPE.gap / 2;
    let state = withPipe(BAT.x + 40, gapTop);
    // Flap as needed to stay inside the gap while the pipe slides past.
    for (let frame = 0; frame < 80 && state.score === 0; frame += 1) {
      if (state.y > BAT_FIELD.height / 2 + 20) state = flap(state);
      state = stepBat(state, 16, middle);
      expect(state.over).toBe(false);
    }

    expect(state.score).toBe(1);
    state = stepBat(state, 16, middle);
    expect(state.score).toBe(1);
  });

  it('keeps spawning pipes at an even spacing and removes old ones', () => {
    let state = createBat(middle);
    for (let frame = 0; frame < 120; frame += 1) {
      state = stepBat(flap({ ...state, y: 250, vy: 0 }), 16, middle);
    }
    const xs = state.pipes.map((pipe) => pipe.x);
    expect(xs.length).toBeGreaterThan(1);
    xs.slice(1).forEach((x, index) => {
      expect(x - (xs[index] ?? 0)).toBeCloseTo(PIPE.spacing);
    });
    expect(Math.min(...xs)).toBeGreaterThan(-PIPE.width);
  });

  it('puts every gap inside the field', () => {
    for (const value of [0, 0.5, 0.999]) {
      const gapTop = createBat(() => value).pipes[0]?.gapTop ?? -1;
      expect(gapTop).toBeGreaterThanOrEqual(PIPE.edgeMargin);
      expect(gapTop + PIPE.gap).toBeLessThanOrEqual(BAT_FIELD.height - PIPE.edgeMargin);
    }
  });

  it('speeds the pipes up as the score grows, up to a limit', () => {
    expect(pipeSpeed(5)).toBeGreaterThan(pipeSpeed(0));
    expect(pipeSpeed(1000)).toBe(340);
  });
});
