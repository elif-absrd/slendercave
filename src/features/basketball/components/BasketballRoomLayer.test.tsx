import { useState } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { axe } from 'jest-axe';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createSceneViewportTransform } from '../../scene/model/viewportTransform';
import {
  SCENE_SOURCE_SIZE,
  basketballGameConfig as config,
  idealLaunchSpeed,
  liftBall,
} from '../model/dragThrow';
import {
  BASKETBALL_BALL_LABEL,
  BASKETBALL_ROUND_SECONDS,
  BasketballRoomLayer,
} from './BasketballRoomLayer';

// One CSS pixel per scene pixel keeps pointer math easy to read.
const transform = createSceneViewportTransform({
  viewport: SCENE_SOURCE_SIZE,
  sourceSize: SCENE_SOURCE_SIZE,
});

const start = config.startPosition;
const sceneX = (ball: HTMLElement) => Number(ball.getAttribute('data-scene-x'));
const sceneY = (ball: HTMLElement) => Number(ball.getAttribute('data-scene-y'));

let frameCallbacks: FrameRequestCallback[] = [];
let clock = 0;

const runFrames = (count: number) => {
  for (let index = 0; index < count && frameCallbacks.length > 0; index += 1) {
    const callbacks = frameCallbacks;
    frameCallbacks = [];
    clock += 1000 / 60;
    act(() => callbacks.forEach((callback) => callback(clock)));
  }
};

const pointer = (x: number, y: number) => ({
  pointerId: 3,
  pointerType: 'mouse',
  isPrimary: true,
  button: 0,
  clientX: x,
  clientY: y,
});

/** Lifts the ball to `releaseY` and lets go after a flick at `speed` scene px/s. */
const flick = (ball: HTMLElement, releaseY: number, speed: number) => {
  fireEvent.pointerDown(ball, pointer(start.x, start.y));
  clock += 300;
  const flickStartY = releaseY + speed * 0.05;
  fireEvent.pointerMove(ball, pointer(start.x, flickStartY));
  clock += 50;
  fireEvent.pointerUp(ball, pointer(start.x, releaseY));
};

beforeEach(() => {
  frameCallbacks = [];
  clock = 0;
  vi.spyOn(globalThis, 'requestAnimationFrame').mockImplementation((callback) => {
    frameCallbacks.push(callback);
    return frameCallbacks.length;
  });
  vi.spyOn(globalThis, 'cancelAnimationFrame').mockImplementation(() => {
    frameCallbacks = [];
  });
  vi.spyOn(performance, 'now').mockImplementation(() => clock);
  Element.prototype.setPointerCapture = () => undefined;
  Element.prototype.hasPointerCapture = () => false;
  Element.prototype.releasePointerCapture = () => undefined;
});

afterEach(() => {
  vi.restoreAllMocks();
});

function RoomHarness() {
  const [open, setOpen] = useState(true);
  return (
    <main aria-label="Storeroom">
      {open ? (
        <BasketballRoomLayer transform={transform} onRequestClose={() => setOpen(false)} />
      ) : (
        'Room remains mounted'
      )}
    </main>
  );
}

const renderBall = () => {
  render(<RoomHarness />);
  return screen.getByRole('button', { name: BASKETBALL_BALL_LABEL });
};

describe('BasketballRoomLayer', () => {
  it('renders the ball in the room without a popup and focuses it', async () => {
    const { container } = render(<RoomHarness />);
    const ball = screen.getByRole('button', { name: BASKETBALL_BALL_LABEL });

    expect(screen.getByRole('main', { name: 'Storeroom' })).toContainElement(
      screen.getByRole('region', { name: 'Basketball' }),
    );
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(ball).toHaveFocus();
    expect(sceneX(ball)).toBeCloseTo(start.x);
    expect(sceneY(ball)).toBeCloseTo(start.y);
    expect(screen.getByRole('status')).toHaveTextContent('Score: 0');
    expect((await axe(container)).violations).toEqual([]);
  }, 15_000);

  it('only moves the ball vertically while dragging, even toward the hoop', () => {
    const ball = renderBall();

    fireEvent.pointerDown(ball, pointer(start.x, start.y));
    fireEvent.pointerMove(ball, pointer(start.x + 300, start.y - 120));

    expect(ball).toHaveAttribute('data-ball-mode', 'held');
    expect(sceneX(ball)).toBeCloseTo(start.x);
    expect(sceneY(ball)).toBeCloseTo(start.y - 120);

    fireEvent.pointerMove(ball, pointer(start.x - 300, 0));
    expect(sceneX(ball)).toBeCloseTo(start.x);
    expect(sceneY(ball)).toBeCloseTo(start.y - config.maximumLift);
  });

  it('scores a flick with the right power, then returns the ball to the start', () => {
    const ball = renderBall();
    const releaseY = start.y - 150;
    const speed = idealLaunchSpeed(liftBall(releaseY, config), config);

    flick(ball, releaseY, speed);
    expect(ball).toHaveAttribute('data-ball-mode', 'flying');
    runFrames(200);

    expect(screen.getByRole('status')).toHaveTextContent('Score: 1');
    expect(ball.getAttribute('data-ball-mode')).toMatch(/returning|resting/);
    expect(sceneX(ball)).toBeCloseTo(start.x);
    expect(sceneY(ball)).toBeCloseTo(start.y);
  }, 20_000);

  it('misses a flick that is too soft and resets without scoring', () => {
    const ball = renderBall();
    const releaseY = start.y - 150;
    const speed = idealLaunchSpeed(liftBall(releaseY, config), config) * 0.7;

    flick(ball, releaseY, speed);
    runFrames(200);

    expect(screen.getByRole('status')).toHaveTextContent('Score: 0');
    expect(sceneX(ball)).toBeCloseTo(start.x);
    expect(sceneY(ball)).toBeCloseTo(start.y);
  }, 20_000);

  it('puts the ball back when it is lifted and let go without a flick', () => {
    const ball = renderBall();

    fireEvent.pointerDown(ball, pointer(start.x, start.y));
    fireEvent.pointerMove(ball, pointer(start.x, start.y - 100));
    clock += 500;
    fireEvent.pointerUp(ball, pointer(start.x, start.y - 100));

    expect(ball).toHaveAttribute('data-ball-mode', 'returning');
    expect(sceneY(ball)).toBeCloseTo(start.y);
    expect(screen.getByRole('status')).toHaveTextContent('Score: 0');
  });

  it('lifts with the arrow keys and shoots with Enter', () => {
    const ball = renderBall();

    fireEvent.keyDown(ball, { key: 'ArrowUp' });
    fireEvent.keyDown(ball, { key: 'ArrowRight' });
    expect(sceneX(ball)).toBeCloseTo(start.x);
    expect(sceneY(ball)).toBeLessThan(start.y);

    fireEvent.keyDown(ball, { key: 'Enter' });
    runFrames(200);
    expect(screen.getByRole('status')).toHaveTextContent('Score: 1');
  }, 20_000);

  it('has no buttons besides the ball and leaves when the room around it is clicked', () => {
    const ball = renderBall();

    expect(screen.getAllByRole('button')).toEqual([ball]);
    expect(screen.getByText('Click outside the ball or press Esc to leave')).toBeInTheDocument();

    // Throwing the ball never counts as clicking outside it.
    fireEvent.click(ball);
    expect(screen.getByRole('region', { name: 'Basketball' })).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('basketball-backdrop'));
    expect(screen.getByText('Room remains mounted')).toBeInTheDocument();
  });

  describe('28 second round', () => {
    beforeEach(() => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'] });
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    const timer = () => screen.getByRole('timer', { name: 'Time left' });
    const advance = (ms: number) => act(() => { vi.advanceTimersByTime(ms); });

    it('waits at 0:28 until the ball is first touched', () => {
      renderBall();

      advance(40_000);
      expect(BASKETBALL_ROUND_SECONDS).toBe(28);
      expect(timer()).toHaveTextContent('0:28');
      expect(timer()).toHaveAttribute('data-round-phase', 'ready');
    });

    it('counts down after the first shot and ends the round at zero', () => {
      const ball = renderBall();

      fireEvent.keyDown(ball, { key: 'Enter' });
      runFrames(200);
      expect(screen.getByRole('status')).toHaveTextContent('Score: 1');

      advance(10_000);
      expect(timer()).toHaveTextContent('0:18');

      advance(18_000);
      expect(timer()).toHaveTextContent('0:00');
      expect(timer()).toHaveAttribute('data-round-phase', 'over');
      expect(screen.getByRole('alert')).toHaveTextContent(
        "Time's up! Final score: 1. Flick the ball to play again.",
      );
      expect(screen.queryByRole('button', { name: /play again/i })).not.toBeInTheDocument();
      expect(ball).toHaveFocus();
    }, 20_000);

    it('puts a held ball back when time runs out', () => {
      const ball = renderBall();

      fireEvent.pointerDown(ball, pointer(start.x, start.y));
      fireEvent.pointerMove(ball, pointer(start.x, start.y - 100));
      advance(28_000);

      expect(ball.getAttribute('data-ball-mode')).toMatch(/returning|resting/);
      expect(sceneY(ball)).toBeCloseTo(start.y);
      fireEvent.pointerUp(ball, pointer(start.x, start.y - 160));
      expect(screen.getByRole('status')).toHaveTextContent('Score: 0');
    });

    it('starts a fresh round with the next touch after time is up', () => {
      const ball = renderBall();

      fireEvent.keyDown(ball, { key: 'Enter' });
      runFrames(200);
      advance(28_000);
      expect(screen.getByRole('alert')).toBeInTheDocument();

      fireEvent.keyDown(ball, { key: 'ArrowUp' });

      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
      expect(screen.getByRole('status')).toHaveTextContent('Score: 0');
      expect(timer()).toHaveTextContent('0:28');
      expect(timer()).toHaveAttribute('data-round-phase', 'playing');

      fireEvent.keyDown(ball, { key: 'Enter' });
      runFrames(200);
      expect(screen.getByRole('status')).toHaveTextContent('Score: 1');
    }, 20_000);
  });

  it('shows [Back to Home] over the room around the ball', () => {
    renderBall();
    const hint = screen.getByTestId('back-to-home-hint');

    fireEvent.pointerMove(screen.getByTestId('basketball-backdrop'), { pointerType: 'mouse', clientX: 30, clientY: 30 });
    expect(hint).toHaveAttribute('data-visible', 'true');
    expect(hint).toHaveTextContent('[Back to Home]');

    fireEvent.pointerLeave(screen.getByTestId('basketball-backdrop'));
    expect(hint).toHaveAttribute('data-visible', 'false');
  });
});
