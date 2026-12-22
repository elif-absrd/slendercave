import { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { createSceneViewportTransform } from '../../scene/model/viewportTransform';
import {
  createBasketballConfig,
  type BasketballConfig,
} from '../data/basketballConfig';
import {
  projectBasketballRoom,
  type BasketballRoomProjection,
} from '../model/basketballRoomProjection';
import {
  createBasketballPhysicsAdapter,
  type BasketballPhysicsAdapter,
  type BasketballPhysicsSnapshot,
} from '../model/physicsAdapter';
import { BasketballBallInteraction } from './BasketballBallInteraction';

const createConfig = (): BasketballConfig => {
  const result = createBasketballConfig({
    launchPosition: { x: 20, y: 80 },
    playBounds: { x: 0, y: 0, width: 100, height: 100 },
    launchArea: { x: 10, y: 70, width: 20, height: 20 },
    scoringZone: { x: 60, y: 30, width: 20, height: 10 },
    ballRadius: 3,
    maximumLaunchForce: 0.04,
    maximumDragDistance: 20,
    minimumDragDistance: 4,
    gravity: { x: 0, y: 1 },
    trajectoryStepSeconds: 1,
    trajectorySampleCount: 3,
    restSpeedThreshold: 0.01,
    restDwellMs: 500,
  });

  if (!result.ok) {
    throw new Error('Expected valid basketball interaction test configuration.');
  }
  return result.value;
};

const createProjection = (
  config: BasketballConfig,
): BasketballRoomProjection =>
  projectBasketballRoom(
    createSceneViewportTransform({
      viewport: { width: 1000, height: 500 },
      sourceSize: { width: 1000, height: 500 },
    }),
    config,
  );

function InteractionHarness({
  adapter,
  config,
}: Readonly<{
  adapter: BasketballPhysicsAdapter;
  config: BasketballConfig;
}>) {
  const [snapshot, setSnapshot] = useState(() => adapter.getSnapshot());

  return (
    <BasketballBallInteraction
      adapter={adapter}
      config={config}
      snapshot={snapshot}
      roomProjection={createProjection(config)}
      onSnapshotChange={setSnapshot}
    />
  );
}

const capturedPointers = new WeakMap<Element, Set<number>>();
const originalSetPointerCapture = Element.prototype.setPointerCapture;
const originalReleasePointerCapture = Element.prototype.releasePointerCapture;
const originalHasPointerCapture = Element.prototype.hasPointerCapture;

beforeEach(() => {
  Element.prototype.setPointerCapture = function setPointerCapture(pointerId) {
    const pointers = capturedPointers.get(this) ?? new Set<number>();
    pointers.add(pointerId);
    capturedPointers.set(this, pointers);
  };
  Element.prototype.releasePointerCapture = function releasePointerCapture(pointerId) {
    capturedPointers.get(this)?.delete(pointerId);
  };
  Element.prototype.hasPointerCapture = function hasPointerCapture(pointerId) {
    return capturedPointers.get(this)?.has(pointerId) ?? false;
  };
});

afterEach(() => {
  Element.prototype.setPointerCapture = originalSetPointerCapture;
  Element.prototype.releasePointerCapture = originalReleasePointerCapture;
  Element.prototype.hasPointerCapture = originalHasPointerCapture;
});

const prepareCourtGeometry = (): SVGSVGElement => {
  const court = screen.getByLabelText('Basketball court');
  Object.defineProperty(court, 'getBoundingClientRect', {
    configurable: true,
    value: () => ({
      x: 0,
      y: 0,
      top: 0,
      right: 1000,
      bottom: 500,
      left: 0,
      width: 1000,
      height: 500,
      toJSON: () => ({}),
    }),
  });
  return court as unknown as SVGSVGElement;
};

describe('BasketballBallInteraction', () => {
  it.each(['mouse', 'touch'] as const)(
    'captures one %s drag directly on the room ball and releases a shot',
    (pointerType) => {
      const config = createConfig();
      const adapter = createBasketballPhysicsAdapter(config);
      render(<InteractionHarness adapter={adapter} config={config} />);
      const court = prepareCourtGeometry();
      const ball = screen.getByRole('button', {
        name: 'Basketball: drag to aim and release to shoot',
      });
      const projection = createProjection(config);

      fireEvent.pointerDown(ball, {
        pointerId: 7,
        pointerType,
        isPrimary: true,
        button: 0,
        clientX: projection.launchPosition.x,
        clientY: projection.launchPosition.y,
      });
      expect(ball.hasPointerCapture(7)).toBe(true);
      expect(adapter.getSnapshot().session.kind).toBe('aiming');

      fireEvent.pointerMove(court, {
        pointerId: 7,
        pointerType,
        isPrimary: true,
        clientX: 0,
        clientY: projection.launchPosition.y,
      });
      expect(screen.getByTestId('basketball-trajectory')).toBeInTheDocument();

      fireEvent.pointerUp(court, {
        pointerId: 7,
        pointerType,
        isPrimary: true,
        clientX: 0,
        clientY: projection.launchPosition.y,
      });
      expect(ball.hasPointerCapture(7)).toBe(false);
      expect(adapter.getSnapshot().session.kind).toBe('in-flight');
      expect(adapter.getTestSeams().ball.isStatic).toBe(false);

      adapter.destroy();
    },
  );

  it.each(['Enter', ' '] as const)(
    'adjusts aim and force on the focused ball, then launches with %j',
    (launchKey) => {
      const config = createConfig();
      const adapter = createBasketballPhysicsAdapter(config);
      render(<InteractionHarness adapter={adapter} config={config} />);
      const ball = screen.getByRole('button', {
        name: 'Basketball: drag to aim and release to shoot',
      });

      ball.focus();
      fireEvent.keyDown(ball, { key: 'ArrowLeft' });
      fireEvent.keyDown(ball, { key: 'ArrowUp' });

      expect(ball).toHaveFocus();
      expect(screen.getByText(/Aim 50 degrees upward\. Force 60 percent\./)).toHaveAttribute(
        'aria-live',
        'polite',
      );
      expect(screen.getByTestId('basketball-trajectory')).toBeInTheDocument();

      fireEvent.keyDown(ball, { key: launchKey, repeat: false });
      expect(adapter.getSnapshot().session.kind).toBe('in-flight');
      expect(adapter.getTestSeams().ball.isStatic).toBe(false);

      adapter.destroy();
    },
  );

  it('exposes instructions and score announcements without a gameplay button panel', () => {
    const config = createConfig();
    const adapter = createBasketballPhysicsAdapter(config);
    const initialSnapshot = adapter.getSnapshot();
    const projection = createProjection(config);
    const { rerender } = render(
      <BasketballBallInteraction
        adapter={adapter}
        config={config}
        snapshot={initialSnapshot}
        roomProjection={projection}
        onSnapshotChange={() => undefined}
      />,
    );

    const ball = screen.getByRole('button', {
      name: 'Basketball: drag to aim and release to shoot',
    });
    const instructionsId = ball.getAttribute('aria-describedby');
    expect(instructionsId).not.toBeNull();
    expect(document.getElementById(instructionsId!)).toHaveTextContent(
      /use Left and Right Arrow to adjust aim/i,
    );
    expect(screen.queryByRole('button', { name: 'Aim left' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Aim right' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Decrease force' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Increase force' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Shoot' })).not.toBeInTheDocument();
    expect(document.querySelector('.basketball-controls')).not.toBeInTheDocument();

    const score = screen.getByText('Score: 0');
    expect(score).toHaveAttribute('role', 'status');
    expect(score).toHaveAttribute('aria-live', 'polite');
    expect(score).toHaveAttribute('aria-atomic', 'true');

    const scoredSnapshot: BasketballPhysicsSnapshot = Object.freeze({
      ...initialSnapshot,
      session: Object.freeze({
        kind: 'ready' as const,
        score: 1,
        ball: config.launchPosition,
      }),
    });
    rerender(
      <BasketballBallInteraction
        adapter={adapter}
        config={config}
        snapshot={scoredSnapshot}
        roomProjection={projection}
        onSnapshotChange={() => undefined}
      />,
    );
    expect(score).toHaveTextContent('Score: 1');

    adapter.destroy();
  });
});
