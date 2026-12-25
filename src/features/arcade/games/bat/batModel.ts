/** Basement Bat rules (a one-button flyer) as pure functions on a 1000x500 field. */

export const BAT_FIELD = Object.freeze({ width: 1000, height: 500 });

export const BAT = Object.freeze({ x: 260, radius: 15 });
export const PIPE = Object.freeze({ width: 78, gap: 165, spacing: 330, edgeMargin: 60 });

/** Field pixels per second squared. */
const GRAVITY = 1500;
const FLAP_VELOCITY = -470;
const MAX_FALL_SPEED = 720;
const BASE_PIPE_SPEED = 230;
const PIPE_SPEED_PER_POINT = 4;
const MAX_PIPE_SPEED = 340;
const FIRST_PIPE_X = BAT_FIELD.width + 80;
const MAX_SLICE_MS = 8;

export type Pipe = Readonly<{
  /** Left edge. */
  x: number;
  /** Top of the gap the bat flies through. */
  gapTop: number;
  passed: boolean;
}>;

export type BatState = Readonly<{
  /** Bat center height. */
  y: number;
  vy: number;
  pipes: readonly Pipe[];
  score: number;
  over: boolean;
}>;

/** Returns a number in [0, 1), like Math.random. Injected so tests are repeatable. */
export type RandomSource = () => number;

export const pipeSpeed = (score: number): number =>
  Math.min(MAX_PIPE_SPEED, BASE_PIPE_SPEED + score * PIPE_SPEED_PER_POINT);

const randomGapTop = (random: RandomSource): number => {
  const lowest = PIPE.edgeMargin;
  const highest = BAT_FIELD.height - PIPE.edgeMargin - PIPE.gap;
  return lowest + random() * (highest - lowest);
};

export const createBat = (random: RandomSource): BatState => ({
  y: BAT_FIELD.height / 2,
  vy: 0,
  pipes: [{ x: FIRST_PIPE_X, gapTop: randomGapTop(random), passed: false }],
  score: 0,
  over: false,
});

export const flap = (state: BatState): BatState =>
  state.over ? state : { ...state, vy: FLAP_VELOCITY };

const hitsPipe = (y: number, pipe: Pipe): boolean => {
  const nearestX = Math.max(pipe.x, Math.min(BAT.x, pipe.x + PIPE.width));
  if (Math.abs(BAT.x - nearestX) >= BAT.radius) return false;
  const dx = BAT.x - nearestX;
  // Distance to the solid part above and below the gap.
  const gapBottom = pipe.gapTop + PIPE.gap;
  const nearestTopY = Math.min(y, pipe.gapTop);
  const nearestBottomY = Math.max(y, gapBottom);
  const radiusSquared = BAT.radius ** 2;
  return (
    dx ** 2 + (y - nearestTopY) ** 2 < radiusSquared ||
    dx ** 2 + (y - nearestBottomY) ** 2 < radiusSquared
  );
};

const slice = (state: BatState, seconds: number, random: RandomSource): BatState => {
  const vy = Math.min(MAX_FALL_SPEED, state.vy + GRAVITY * seconds);
  let y = state.y + vy * seconds;
  let nextVy = vy;
  // The ceiling stops the bat but does not end the game.
  if (y < BAT.radius) {
    y = BAT.radius;
    nextVy = Math.max(0, nextVy);
  }

  const move = pipeSpeed(state.score) * seconds;
  let score = state.score;
  let pipes = state.pipes
    .map((pipe) => {
      const x = pipe.x - move;
      const passed = pipe.passed || x + PIPE.width < BAT.x - BAT.radius;
      if (passed && !pipe.passed) score += 1;
      return { ...pipe, x, passed };
    })
    .filter((pipe) => pipe.x + PIPE.width > 0);

  const last = pipes.at(-1);
  if (last === undefined || last.x <= BAT_FIELD.width - PIPE.spacing) {
    pipes = [
      ...pipes,
      {
        x: (last?.x ?? BAT_FIELD.width - PIPE.spacing) + PIPE.spacing,
        gapTop: randomGapTop(random),
        passed: false,
      },
    ];
  }

  const hitFloor = y + BAT.radius >= BAT_FIELD.height;
  if (hitFloor) y = BAT_FIELD.height - BAT.radius;
  const over = hitFloor || pipes.some((pipe) => hitsPipe(y, pipe));
  return { y, vy: nextVy, pipes, score, over };
};

export const stepBat = (state: BatState, deltaMs: number, random: RandomSource): BatState => {
  if (state.over || deltaMs <= 0) return state;
  let next = state;
  let remaining = deltaMs;
  while (remaining > 0 && !next.over) {
    const ms = Math.min(MAX_SLICE_MS, remaining);
    next = slice(next, ms / 1000, random);
    remaining -= ms;
  }
  return next;
};
