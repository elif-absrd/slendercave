/** Snake rules as pure functions, so they can be tested without a canvas. */

export type Cell = Readonly<{ x: number; y: number }>;
export type Direction = 'up' | 'down' | 'left' | 'right';

export type SnakeState = Readonly<{
  cols: number;
  rows: number;
  /** Head first. */
  body: readonly Cell[];
  direction: Direction;
  /** Turns pressed since the last step, applied one per step. */
  queuedTurns: readonly Direction[];
  food: Cell;
  score: number;
  over: boolean;
}>;

/** Returns a number in [0, 1), like Math.random. Injected so tests are repeatable. */
export type RandomSource = () => number;

export const SNAKE_GRID = Object.freeze({ cols: 26, rows: 13 });
export const SNAKE_START_LENGTH = 3;
const MAX_QUEUED_TURNS = 2;

const SLOWEST_STEP_MS = 150;
const FASTEST_STEP_MS = 70;
const SPEED_UP_PER_FOOD_MS = 4;

const DELTAS: Record<Direction, Cell> = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
};

const OPPOSITE: Record<Direction, Direction> = {
  up: 'down',
  down: 'up',
  left: 'right',
  right: 'left',
};

const sameCell = (a: Cell, b: Cell): boolean => a.x === b.x && a.y === b.y;

/** Milliseconds between moves. The snake speeds up with every food it eats. */
export const stepIntervalMs = (score: number): number =>
  Math.max(FASTEST_STEP_MS, SLOWEST_STEP_MS - score * SPEED_UP_PER_FOOD_MS);

/** Picks a random free cell, or null when the snake fills the board. */
export const placeFood = (
  cols: number,
  rows: number,
  body: readonly Cell[],
  random: RandomSource,
): Cell | null => {
  const taken = new Set(body.map(({ x, y }) => y * cols + x));
  const free = cols * rows - taken.size;
  if (free <= 0) return null;
  let target = Math.min(free - 1, Math.floor(random() * free));
  for (let index = 0; index < cols * rows; index += 1) {
    if (taken.has(index)) continue;
    if (target === 0) return { x: index % cols, y: Math.floor(index / cols) };
    target -= 1;
  }
  return null;
};

export const createSnake = (
  random: RandomSource,
  { cols, rows } = SNAKE_GRID,
): SnakeState => {
  const headX = Math.floor(cols / 3);
  const y = Math.floor(rows / 2);
  const body = Array.from({ length: SNAKE_START_LENGTH }, (_, index) => ({ x: headX - index, y }));
  return {
    cols,
    rows,
    body,
    direction: 'right',
    queuedTurns: [],
    food: placeFood(cols, rows, body, random) ?? { x: cols - 1, y },
    score: 0,
    over: false,
  };
};

/**
 * Queues a turn for a later step. Reversing into the snake's own neck and
 * repeating the current heading are ignored.
 */
export const queueTurn = (state: SnakeState, turn: Direction): SnakeState => {
  if (state.over || state.queuedTurns.length >= MAX_QUEUED_TURNS) return state;
  const heading = state.queuedTurns.at(-1) ?? state.direction;
  if (turn === heading || turn === OPPOSITE[heading]) return state;
  return { ...state, queuedTurns: [...state.queuedTurns, turn] };
};

/** Moves the snake one cell. Hitting a wall or its own body ends the game. */
export const stepSnake = (state: SnakeState, random: RandomSource): SnakeState => {
  if (state.over) return state;
  const [turn, ...queuedTurns] = state.queuedTurns;
  const direction = turn ?? state.direction;
  const head = state.body[0];
  if (head === undefined) return { ...state, over: true };
  const delta = DELTAS[direction];
  const next = { x: head.x + delta.x, y: head.y + delta.y };
  const eats = sameCell(next, state.food);
  // The tail moves out of the way this step unless the snake grows.
  const bodyAfterMove = eats ? state.body : state.body.slice(0, -1);
  const hitsWall = next.x < 0 || next.y < 0 || next.x >= state.cols || next.y >= state.rows;
  if (hitsWall || bodyAfterMove.some((cell) => sameCell(cell, next))) {
    return { ...state, direction, queuedTurns, over: true };
  }

  const body = [next, ...bodyAfterMove];
  if (!eats) return { ...state, body, direction, queuedTurns };

  const food = placeFood(state.cols, state.rows, body, random);
  return {
    ...state,
    body,
    direction,
    queuedTurns,
    score: state.score + 1,
    // A full board is a win; end the round there.
    food: food ?? next,
    over: food === null,
  };
};

/** Turns a swipe into a direction, or null when it is too short to count. */
export const swipeDirection = (dx: number, dy: number, minimumDistance = 24): Direction | null => {
  if (Math.max(Math.abs(dx), Math.abs(dy)) < minimumDistance) return null;
  if (Math.abs(dx) > Math.abs(dy)) return dx > 0 ? 'right' : 'left';
  return dy > 0 ? 'down' : 'up';
};

const KEY_DIRECTIONS: Readonly<Record<string, Direction>> = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
  w: 'up',
  W: 'up',
  s: 'down',
  S: 'down',
  a: 'left',
  A: 'left',
  d: 'right',
  D: 'right',
};

export const keyDirection = (key: string): Direction | null => KEY_DIRECTIONS[key] ?? null;
