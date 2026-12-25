import { useLayoutEffect, useRef, type KeyboardEvent } from 'react';

import { ArcadeGameFrame } from '../ArcadeGameFrame';
import { fitField, isActionKey, readCssColors, useCanvasLoop } from '../canvasGame';
import { useArcadeRound } from '../useArcadeRound';
import {
  BAT,
  BAT_FIELD,
  createBat,
  flap,
  PIPE,
  stepBat,
  type BatState,
  type RandomSource,
} from './batModel';

export const BAT_GAME_ID = 'bat';
export const BAT_BOARD_LABEL = 'Basement Bat game board';

/** Ignore flaps briefly after a crash so frantic tapping does not restart at once. */
const RESTART_DELAY_MS = 600;
const FLAP_KEYS = new Set(['ArrowUp', 'w', 'W']);

const PALETTE_PROPERTIES = {
  background: ['--arcade-game-background', '#0b0908'],
  grid: ['--arcade-game-grid', 'rgb(217 211 199 / 10%)'],
  bat: ['--arcade-game-bat', '#d9d3c7'],
  eyes: ['--arcade-game-food', '#5b8def'],
  pipe: ['--arcade-game-pipe', '#6f6a62'],
  pipeCap: ['--arcade-game-pipe-cap', '#a29c91'],
} as const;

type Palette = Record<keyof typeof PALETTE_PROPERTIES, string>;

const FALLBACK_PALETTE = Object.fromEntries(
  Object.entries(PALETTE_PROPERTIES).map(([name, [, fallback]]) => [name, fallback]),
) as Palette;

const drawPipe = (context: CanvasRenderingContext2D, x: number, gapTop: number, palette: Palette) => {
  const capHeight = 16;
  const capOverhang = 6;
  const gapBottom = gapTop + PIPE.gap;
  context.fillStyle = palette.pipe;
  context.fillRect(x, 0, PIPE.width, gapTop);
  context.fillRect(x, gapBottom, PIPE.width, BAT_FIELD.height - gapBottom);
  context.fillStyle = palette.pipeCap;
  context.fillRect(x - capOverhang, gapTop - capHeight, PIPE.width + capOverhang * 2, capHeight);
  context.fillRect(x - capOverhang, gapBottom, PIPE.width + capOverhang * 2, capHeight);
};

const drawBat = (context: CanvasRenderingContext2D, y: number, wing: number, palette: Palette) => {
  const { x, radius } = BAT;
  const tipY = y - 4 + wing * 14;
  context.fillStyle = palette.bat;
  // Wings: two pointed curves that sweep up and down.
  for (const side of [-1, 1]) {
    context.beginPath();
    context.moveTo(x + side * 6, y - 2);
    context.quadraticCurveTo(x + side * 22, y - 18 + wing * 8, x + side * 34, tipY);
    context.quadraticCurveTo(x + side * 22, y + 2, x + side * 6, y + 6);
    context.closePath();
    context.fill();
  }
  // Body and ears.
  context.beginPath();
  context.ellipse(x, y, radius * 0.75, radius, 0, 0, Math.PI * 2);
  context.fill();
  for (const side of [-1, 1]) {
    context.beginPath();
    context.moveTo(x + side * 3, y - radius + 3);
    context.lineTo(x + side * 8, y - radius - 7);
    context.lineTo(x + side * 10, y - radius + 5);
    context.closePath();
    context.fill();
  }
  context.fillStyle = palette.eyes;
  for (const side of [-1, 1]) {
    context.beginPath();
    context.arc(x + side * 4, y - 4, 2.4, 0, Math.PI * 2);
    context.fill();
  }
};

const drawField = (
  canvas: HTMLCanvasElement,
  state: BatState,
  wing: number,
  palette: Palette,
) => {
  const context = canvas.getContext('2d');
  if (context === null) return;
  const { scale, left, top } = fitField(canvas, BAT_FIELD.width, BAT_FIELD.height);

  context.clearRect(0, 0, canvas.width, canvas.height);
  context.save();
  context.translate(left, top);
  context.scale(scale, scale);
  context.beginPath();
  context.rect(0, 0, BAT_FIELD.width, BAT_FIELD.height);
  context.clip();

  context.fillStyle = palette.background;
  context.fillRect(0, 0, BAT_FIELD.width, BAT_FIELD.height);
  for (const pipe of state.pipes) drawPipe(context, pipe.x, pipe.gapTop, palette);
  drawBat(context, state.y, wing, palette);

  context.strokeStyle = palette.grid;
  context.lineWidth = 2;
  context.strokeRect(1, 1, BAT_FIELD.width - 2, BAT_FIELD.height - 2);
  context.restore();
};

export type BatGameProps = Readonly<{
  random?: RandomSource;
}>;

export function BatGame({ random = Math.random }: BatGameProps) {
  const round = useArcadeRound(BAT_GAME_ID);
  const { phase, start, setScore, finish } = round;
  const surfaceRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stateRef = useRef<BatState>(createBat(random));
  const phaseRef = useRef(phase);
  const paletteRef = useRef<Palette>(FALLBACK_PALETTE);
  const clockRef = useRef(0);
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
      clockRef.current += delta;
      let state = stateRef.current;
      if (phaseRef.current === 'playing') {
        const next = stepBat(state, delta, random);
        if (next.score !== state.score) setScore(next.score);
        state = next;
        if (state.over) {
          phaseRef.current = 'over';
          overForRef.current = 0;
          finish(state.score);
        }
      } else if (phaseRef.current === 'ready') {
        // Hover in place until the first flap.
        state = { ...state, y: BAT_FIELD.height / 2 + Math.sin(clockRef.current / 260) * 10 };
      } else {
        overForRef.current += delta;
      }
      stateRef.current = state;
      // Wings beat quickly while climbing and glide while falling.
      const wing = state.over
        ? 0.6
        : state.vy < 0
          ? Math.sin(clockRef.current / 45)
          : 0.4 + Math.sin(clockRef.current / 160) * 0.3;
      const canvas = canvasRef.current;
      if (canvas !== null) drawField(canvas, state, wing, paletteRef.current);
    },
  });

  /** One button: start a round or flap. */
  const act = () => {
    if (phaseRef.current === 'playing') {
      stateRef.current = flap(stateRef.current);
      return;
    }
    if (phaseRef.current === 'over' && overForRef.current < RESTART_DELAY_MS) return;
    stateRef.current = flap(createBat(random));
    phaseRef.current = 'playing';
    start();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if ((isActionKey(event.key) || FLAP_KEYS.has(event.key)) && !event.repeat) {
      event.preventDefault();
      act();
    }
  };

  return (
    <ArcadeGameFrame
      title="Basement Bat"
      round={round}
      controls="Space, ↑, a click or a tap flaps. Fly through the gaps"
    >
      <div
        ref={surfaceRef}
        className="arcade-game__surface"
        tabIndex={0}
        role="application"
        aria-label={BAT_BOARD_LABEL}
        onKeyDown={handleKeyDown}
        onPointerDown={(event) => {
          if (!event.isPrimary) return;
          event.preventDefault();
          event.currentTarget.focus();
          act();
        }}
      >
        <canvas ref={canvasRef} className="arcade-game__canvas" aria-hidden="true" />
      </div>
    </ArcadeGameFrame>
  );
}
