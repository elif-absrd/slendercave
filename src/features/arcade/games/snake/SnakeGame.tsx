import {
  useCallback,
  useLayoutEffect,
  useRef,
  type KeyboardEvent,
  type PointerEvent,
} from 'react';

import { ArcadeGameFrame } from '../ArcadeGameFrame';
import { isActionKey, readCssColors, useCanvasLoop } from '../canvasGame';
import { useArcadeRound } from '../useArcadeRound';
import {
  createSnake,
  keyDirection,
  queueTurn,
  stepIntervalMs,
  stepSnake,
  swipeDirection,
  type Direction,
  type RandomSource,
  type SnakeState,
} from './snakeModel';

export const SNAKE_GAME_ID = 'snake';
export const SNAKE_BOARD_LABEL = 'Snake game board';

const TAP_DISTANCE_PX = 12;

const PALETTE_PROPERTIES = {
  background: ['--arcade-game-background', '#0b0908'],
  grid: ['--arcade-game-grid', 'rgb(217 211 199 / 10%)'],
  snake: ['--arcade-game-snake', '#d9d3c7'],
  head: ['--arcade-game-snake-head', '#ffffff'],
  food: ['--arcade-game-food', '#5b8def'],
} as const;

type Palette = Record<keyof typeof PALETTE_PROPERTIES, string>;

const FALLBACK_PALETTE = Object.fromEntries(
  Object.entries(PALETTE_PROPERTIES).map(([name, [, fallback]]) => [name, fallback]),
) as Palette;

const drawBoard = (canvas: HTMLCanvasElement, state: SnakeState, palette: Palette) => {
  const context = canvas.getContext('2d');
  if (context === null) return;
  const { width, height } = canvas;
  const cell = Math.floor(Math.min(width / state.cols, height / state.rows));
  const boardWidth = cell * state.cols;
  const boardHeight = cell * state.rows;
  const left = Math.floor((width - boardWidth) / 2);
  const top = Math.floor((height - boardHeight) / 2);

  context.clearRect(0, 0, width, height);
  context.fillStyle = palette.background;
  context.fillRect(left, top, boardWidth, boardHeight);
  context.strokeStyle = palette.grid;
  context.lineWidth = Math.max(1, cell * 0.04);
  context.strokeRect(left + 0.5, top + 0.5, boardWidth - 1, boardHeight - 1);

  const inset = Math.max(1, Math.round(cell * 0.08));
  context.fillStyle = palette.food;
  context.beginPath();
  context.arc(
    left + (state.food.x + 0.5) * cell,
    top + (state.food.y + 0.5) * cell,
    cell * 0.36,
    0,
    Math.PI * 2,
  );
  context.fill();

  state.body.forEach((part, index) => {
    context.fillStyle = index === 0 ? palette.head : palette.snake;
    context.fillRect(
      left + part.x * cell + inset,
      top + part.y * cell + inset,
      cell - inset * 2,
      cell - inset * 2,
    );
  });
};

export type SnakeGameProps = Readonly<{
  random?: RandomSource;
}>;

export function SnakeGame({ random = Math.random }: SnakeGameProps) {
  const round = useArcadeRound(SNAKE_GAME_ID);
  const { phase, start, setScore, finish } = round;
  const surfaceRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stateRef = useRef<SnakeState>(createSnake(random));
  const phaseRef = useRef(phase);
  const paletteRef = useRef<Palette>(FALLBACK_PALETTE);
  const swipeRef = useRef<{ pointerId: number; x: number; y: number } | null>(null);
  const elapsedRef = useRef(0);

  useLayoutEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  useLayoutEffect(() => {
    surfaceRef.current?.focus();
  }, []);

  // Moves the snake only while playing; draws every frame.
  useCanvasLoop(canvasRef, {
    onResize: (canvas) => {
      paletteRef.current = readCssColors(canvas, PALETTE_PROPERTIES);
    },
    onFrame: (delta) => {
      if (phaseRef.current === 'playing') {
        elapsedRef.current += delta;
        let state = stateRef.current;
        while (!state.over && elapsedRef.current >= stepIntervalMs(state.score)) {
          elapsedRef.current -= stepIntervalMs(state.score);
          const next = stepSnake(state, random);
          if (next.score !== state.score) setScore(next.score);
          state = next;
        }
        stateRef.current = state;
        if (state.over) {
          phaseRef.current = 'over';
          finish(state.score);
        }
      }
      const canvas = canvasRef.current;
      if (canvas !== null) drawBoard(canvas, stateRef.current, paletteRef.current);
    },
  });

  const startGame = useCallback((turn?: Direction) => {
    const fresh = createSnake(random);
    stateRef.current = turn === undefined ? fresh : queueTurn(fresh, turn);
    elapsedRef.current = 0;
    phaseRef.current = 'playing';
    start();
  }, [random, start]);

  const steer = (direction: Direction) => {
    if (phaseRef.current === 'playing') {
      stateRef.current = queueTurn(stateRef.current, direction);
    } else {
      startGame(direction);
    }
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const direction = keyDirection(event.key);
    if (direction !== null) {
      event.preventDefault();
      steer(direction);
      return;
    }
    if (isActionKey(event.key) && !event.repeat) {
      event.preventDefault();
      if (phaseRef.current !== 'playing') startGame();
    }
  };

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (!event.isPrimary) return;
    swipeRef.current = { pointerId: event.pointerId, x: event.clientX, y: event.clientY };
    event.currentTarget.focus();
  };

  const handlePointerUp = (event: PointerEvent<HTMLDivElement>) => {
    const swipe = swipeRef.current;
    if (swipe === null || swipe.pointerId !== event.pointerId) return;
    swipeRef.current = null;
    const dx = event.clientX - swipe.x;
    const dy = event.clientY - swipe.y;
    const direction = swipeDirection(dx, dy);
    if (direction !== null) {
      steer(direction);
    } else if (Math.hypot(dx, dy) <= TAP_DISTANCE_PX && phaseRef.current !== 'playing') {
      startGame();
    }
  };

  return (
    <ArcadeGameFrame title="Snake" round={round} controls="Arrow keys, WASD or swipe to steer">
      <div
        ref={surfaceRef}
        className="arcade-game__surface"
        tabIndex={0}
        role="application"
        aria-label={SNAKE_BOARD_LABEL}
        onKeyDown={handleKeyDown}
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUp}
        onPointerCancel={() => {
          swipeRef.current = null;
        }}
      >
        <canvas ref={canvasRef} className="arcade-game__canvas" aria-hidden="true" />
      </div>
    </ArcadeGameFrame>
  );
}
