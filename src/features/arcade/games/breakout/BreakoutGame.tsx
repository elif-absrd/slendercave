import { useLayoutEffect, useRef, type KeyboardEvent, type PointerEvent } from 'react';

import { ArcadeGameFrame } from '../ArcadeGameFrame';
import {
  fitField,
  isActionKey,
  pointerToField,
  readCssColors,
  useCanvasLoop,
} from '../canvasGame';
import { useArcadeRound } from '../useArcadeRound';
import {
  BALL_RADIUS,
  BREAKOUT_FIELD,
  createBreakout,
  launchBall,
  movePaddle,
  PADDLE,
  stepBreakout,
  type BreakoutState,
} from './breakoutModel';

export const BREAKOUT_GAME_ID = 'breakout';
export const BREAKOUT_BOARD_LABEL = 'Breakout game board';

/** Ignore start input briefly after a game over so a launch press does not restart at once. */
const RESTART_DELAY_MS = 600;

const PALETTE_PROPERTIES = {
  background: ['--arcade-game-background', '#0b0908'],
  grid: ['--arcade-game-grid', 'rgb(217 211 199 / 10%)'],
  paddle: ['--arcade-game-paddle', '#d9d3c7'],
  ball: ['--arcade-game-ball', '#ffffff'],
  brickA: ['--arcade-game-brick-a', '#5b8def'],
  brickB: ['--arcade-game-brick-b', '#d9d3c7'],
  text: ['--arcade-game-text', '#ddd5c8'],
} as const;

type Palette = Record<keyof typeof PALETTE_PROPERTIES, string>;

const FALLBACK_PALETTE = Object.fromEntries(
  Object.entries(PALETTE_PROPERTIES).map(([name, [, fallback]]) => [name, fallback]),
) as Palette;

const LEFT_KEYS = new Set(['ArrowLeft', 'a', 'A']);
const RIGHT_KEYS = new Set(['ArrowRight', 'd', 'D']);

const drawBreakout = (canvas: HTMLCanvasElement, state: BreakoutState, palette: Palette) => {
  const context = canvas.getContext('2d');
  if (context === null) return;
  const { scale, left, top } = fitField(canvas, BREAKOUT_FIELD.width, BREAKOUT_FIELD.height);

  context.clearRect(0, 0, canvas.width, canvas.height);
  context.save();
  context.translate(left, top);
  context.scale(scale, scale);

  context.fillStyle = palette.background;
  context.fillRect(0, 0, BREAKOUT_FIELD.width, BREAKOUT_FIELD.height);
  context.strokeStyle = palette.grid;
  context.lineWidth = 2;
  context.strokeRect(1, 1, BREAKOUT_FIELD.width - 2, BREAKOUT_FIELD.height - 2);

  for (const brick of state.bricks) {
    context.fillStyle = brick.row % 2 === 0 ? palette.brickA : palette.brickB;
    context.globalAlpha = 1 - brick.row * 0.08;
    context.fillRect(brick.x, brick.y, brick.width, brick.height);
  }
  context.globalAlpha = 1;

  context.fillStyle = palette.paddle;
  context.fillRect(state.paddleX - PADDLE.width / 2, PADDLE.top, PADDLE.width, PADDLE.height);

  context.fillStyle = palette.ball;
  context.beginPath();
  context.arc(state.ball.x, state.ball.y, BALL_RADIUS, 0, Math.PI * 2);
  context.fill();

  // Level and remaining lives along the top edge.
  context.fillStyle = palette.text;
  context.font = '600 18px ui-monospace, monospace';
  context.textBaseline = 'middle';
  context.fillText(`LEVEL ${state.level}`, 16, 26);
  for (let life = 0; life < state.lives; life += 1) {
    context.beginPath();
    context.arc(BREAKOUT_FIELD.width - 24 - life * 22, 26, 6, 0, Math.PI * 2);
    context.fill();
  }

  context.restore();
};

export function BreakoutGame() {
  const round = useArcadeRound(BREAKOUT_GAME_ID);
  const { phase, start, setScore, finish } = round;
  const surfaceRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stateRef = useRef<BreakoutState>(createBreakout());
  const phaseRef = useRef(phase);
  const paletteRef = useRef<Palette>(FALLBACK_PALETTE);
  const heldRef = useRef({ left: false, right: false });
  const overForRef = useRef(0);

  useLayoutEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  useLayoutEffect(() => {
    surfaceRef.current?.focus();
  }, []);

  useCanvasLoop(canvasRef, {
    onResize: (canvas) => {
      paletteRef.current = readCssColors(canvas, PALETTE_PROPERTIES);
    },
    onFrame: (delta) => {
      let state = stateRef.current;
      const { left, right } = heldRef.current;
      if (left !== right) {
        const direction = right ? 1 : -1;
        state = movePaddle(state, state.paddleX + direction * PADDLE.keySpeed * (delta / 1000));
      }
      if (phaseRef.current === 'playing') {
        const next = stepBreakout(state, delta);
        if (next.score !== state.score) setScore(next.score);
        state = next;
        if (state.over) {
          phaseRef.current = 'over';
          overForRef.current = 0;
          finish(state.score);
        }
      } else if (phaseRef.current === 'over') {
        overForRef.current += delta;
      }
      stateRef.current = state;
      const surface = surfaceRef.current;
      if (surface !== null) {
        surface.setAttribute('data-lives', String(state.lives));
        surface.setAttribute('data-level', String(state.level));
        surface.setAttribute('data-ball', state.attached ? 'resting' : 'moving');
      }
      const canvas = canvasRef.current;
      if (canvas !== null) drawBreakout(canvas, state, paletteRef.current);
    },
  });

  /** Space, Enter or a tap: start a round, or launch the ball from the paddle. */
  const act = () => {
    if (phaseRef.current === 'playing') {
      stateRef.current = launchBall(stateRef.current);
      return;
    }
    if (phaseRef.current === 'over' && overForRef.current < RESTART_DELAY_MS) return;
    const paddleX = stateRef.current.paddleX;
    stateRef.current = launchBall(movePaddle(createBreakout(), paddleX));
    phaseRef.current = 'playing';
    start();
  };

  const followPointer = (event: PointerEvent<HTMLDivElement>) => {
    const canvas = canvasRef.current;
    if (canvas === null) return;
    const point = pointerToField(
      canvas,
      event.clientX,
      event.clientY,
      BREAKOUT_FIELD.width,
      BREAKOUT_FIELD.height,
    );
    stateRef.current = movePaddle(stateRef.current, point.x);
  };

  const setHeld = (key: string, held: boolean): boolean => {
    if (LEFT_KEYS.has(key)) {
      heldRef.current = { ...heldRef.current, left: held };
      return true;
    }
    if (RIGHT_KEYS.has(key)) {
      heldRef.current = { ...heldRef.current, right: held };
      return true;
    }
    return false;
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (setHeld(event.key, true)) {
      event.preventDefault();
      return;
    }
    if (isActionKey(event.key) && !event.repeat) {
      event.preventDefault();
      act();
    }
  };

  return (
    <ArcadeGameFrame
      title="Breakout"
      round={round}
      controls="Move with the mouse, a finger or ← →. Space or tap launches the ball"
    >
      <div
        ref={surfaceRef}
        className="arcade-game__surface"
        tabIndex={0}
        role="application"
        aria-label={BREAKOUT_BOARD_LABEL}
        onKeyDown={handleKeyDown}
        onKeyUp={(event) => {
          setHeld(event.key, false);
        }}
        onBlur={() => {
          heldRef.current = { left: false, right: false };
        }}
        onPointerMove={followPointer}
        onPointerDown={(event) => {
          if (!event.isPrimary) return;
          event.currentTarget.focus();
          followPointer(event);
        }}
        onPointerUp={(event) => {
          if (event.isPrimary) act();
        }}
      >
        <canvas ref={canvasRef} className="arcade-game__canvas" aria-hidden="true" />
      </div>
    </ArcadeGameFrame>
  );
}
