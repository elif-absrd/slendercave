/** Breakout rules as pure functions on a fixed 1000x500 field. */

export const BREAKOUT_FIELD = Object.freeze({ width: 1000, height: 500 });

export const PADDLE = Object.freeze({ width: 140, height: 14, top: 466, keySpeed: 900 });
export const BALL_RADIUS = 8;
export const START_LIVES = 3;

const BRICK_COLUMNS = 10;
const BRICK_GAP = 8;
const BRICK_MARGIN_X = 40;
const BRICK_TOP = 56;
const BRICK_HEIGHT = 22;
const MAX_BRICK_ROWS = 7;
/** Steepest bounce off the paddle edge, measured from straight up. */
const MAX_BOUNCE_RADIANS = (60 * Math.PI) / 180;
const LAUNCH_RADIANS = (20 * Math.PI) / 180;
/** Physics runs in short slices so the fast ball cannot pass through a brick. */
const MAX_SLICE_MS = 4;

export type Brick = Readonly<{ x: number; y: number; width: number; height: number; row: number }>;
export type Ball = Readonly<{ x: number; y: number; vx: number; vy: number }>;

export type BreakoutState = Readonly<{
  /** Paddle center. */
  paddleX: number;
  ball: Ball;
  /** True while the ball rests on the paddle waiting to be launched. */
  attached: boolean;
  bricks: readonly Brick[];
  lives: number;
  level: number;
  score: number;
  over: boolean;
}>;

/** Ball speed in field pixels per second. Each level is a little faster. */
export const ballSpeed = (level: number): number => Math.min(720, 380 + (level - 1) * 45);

export const brickRows = (level: number): number => Math.min(MAX_BRICK_ROWS, 4 + level);

export const createBricks = (level: number): readonly Brick[] => {
  const width =
    (BREAKOUT_FIELD.width - BRICK_MARGIN_X * 2 - BRICK_GAP * (BRICK_COLUMNS - 1)) / BRICK_COLUMNS;
  const bricks: Brick[] = [];
  for (let row = 0; row < brickRows(level); row += 1) {
    for (let column = 0; column < BRICK_COLUMNS; column += 1) {
      bricks.push({
        x: BRICK_MARGIN_X + column * (width + BRICK_GAP),
        y: BRICK_TOP + row * (BRICK_HEIGHT + BRICK_GAP),
        width,
        height: BRICK_HEIGHT,
        row,
      });
    }
  }
  return bricks;
};

const restingBall = (paddleX: number): Ball => ({
  x: paddleX,
  y: PADDLE.top - BALL_RADIUS - 1,
  vx: 0,
  vy: 0,
});

const clampPaddle = (x: number): number =>
  Math.min(BREAKOUT_FIELD.width - PADDLE.width / 2, Math.max(PADDLE.width / 2, x));

export const createBreakout = (): BreakoutState => {
  const paddleX = BREAKOUT_FIELD.width / 2;
  return {
    paddleX,
    ball: restingBall(paddleX),
    attached: true,
    bricks: createBricks(1),
    lives: START_LIVES,
    level: 1,
    score: 0,
    over: false,
  };
};

/** Moves the paddle center to `x`, kept on the field. A resting ball moves with it. */
export const movePaddle = (state: BreakoutState, x: number): BreakoutState => {
  if (state.over) return state;
  const paddleX = clampPaddle(x);
  return {
    ...state,
    paddleX,
    ball: state.attached ? restingBall(paddleX) : state.ball,
  };
};

export const launchBall = (state: BreakoutState): BreakoutState => {
  if (state.over || !state.attached) return state;
  const speed = ballSpeed(state.level);
  return {
    ...state,
    attached: false,
    ball: {
      ...state.ball,
      vx: speed * Math.sin(LAUNCH_RADIANS),
      vy: -speed * Math.cos(LAUNCH_RADIANS),
    },
  };
};

const circleHitsBrick = (ball: Ball, brick: Brick): boolean => {
  const nearestX = Math.max(brick.x, Math.min(ball.x, brick.x + brick.width));
  const nearestY = Math.max(brick.y, Math.min(ball.y, brick.y + brick.height));
  return (ball.x - nearestX) ** 2 + (ball.y - nearestY) ** 2 < BALL_RADIUS ** 2;
};

/** Advances one short slice of time. */
const slice = (state: BreakoutState, seconds: number): BreakoutState => {
  let { x, y, vx, vy } = state.ball;
  x += vx * seconds;
  y += vy * seconds;

  // Side and top walls.
  if (x - BALL_RADIUS < 0) {
    x = BALL_RADIUS;
    vx = Math.abs(vx);
  } else if (x + BALL_RADIUS > BREAKOUT_FIELD.width) {
    x = BREAKOUT_FIELD.width - BALL_RADIUS;
    vx = -Math.abs(vx);
  }
  if (y - BALL_RADIUS < 0) {
    y = BALL_RADIUS;
    vy = Math.abs(vy);
  }

  // Paddle: the bounce angle depends on where the ball lands on it.
  const halfPaddle = PADDLE.width / 2;
  if (
    vy > 0 &&
    y + BALL_RADIUS >= PADDLE.top &&
    y - BALL_RADIUS <= PADDLE.top + PADDLE.height &&
    x >= state.paddleX - halfPaddle - BALL_RADIUS &&
    x <= state.paddleX + halfPaddle + BALL_RADIUS
  ) {
    const offset = Math.max(-1, Math.min(1, (x - state.paddleX) / halfPaddle));
    const angle = offset * MAX_BOUNCE_RADIANS;
    const speed = Math.hypot(vx, vy);
    vx = speed * Math.sin(angle);
    vy = -speed * Math.cos(angle);
    y = PADDLE.top - BALL_RADIUS;
  }

  // Bricks: break at most one per slice and bounce off the side it was hit on.
  let { bricks, score } = state;
  const hitIndex = bricks.findIndex((brick) => circleHitsBrick({ x, y, vx, vy }, brick));
  const hit = bricks[hitIndex];
  if (hit !== undefined) {
    const overlapX = Math.min(x + BALL_RADIUS - hit.x, hit.x + hit.width - (x - BALL_RADIUS));
    const overlapY = Math.min(y + BALL_RADIUS - hit.y, hit.y + hit.height - (y - BALL_RADIUS));
    if (overlapX < overlapY) {
      vx = x < hit.x + hit.width / 2 ? -Math.abs(vx) : Math.abs(vx);
    } else {
      vy = y < hit.y + hit.height / 2 ? -Math.abs(vy) : Math.abs(vy);
    }
    bricks = bricks.filter((_, index) => index !== hitIndex);
    score += 1;
  }

  // Missed the ball: lose a life and serve again from the paddle.
  if (y - BALL_RADIUS > BREAKOUT_FIELD.height) {
    const lives = state.lives - 1;
    return {
      ...state,
      bricks,
      score,
      lives,
      over: lives <= 0,
      attached: true,
      ball: restingBall(state.paddleX),
    };
  }

  // Cleared the wall: the next level starts with the ball on the paddle.
  if (hit !== undefined && bricks.length === 0) {
    const level = state.level + 1;
    return {
      ...state,
      score,
      level,
      bricks: createBricks(level),
      attached: true,
      ball: restingBall(state.paddleX),
    };
  }

  return { ...state, bricks, score, ball: { x, y, vx, vy } };
};

export const stepBreakout = (state: BreakoutState, deltaMs: number): BreakoutState => {
  if (state.over || state.attached || deltaMs <= 0) return state;
  let next = state;
  let remaining = deltaMs;
  while (remaining > 0 && !next.over && !next.attached) {
    const ms = Math.min(MAX_SLICE_MS, remaining);
    next = slice(next, ms / 1000);
    remaining -= ms;
  }
  return next;
};
