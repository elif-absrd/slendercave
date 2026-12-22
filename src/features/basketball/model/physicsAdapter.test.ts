import { Body } from 'matter-js';
import { describe, expect, it } from 'vitest';

import { createBasketballConfig, type BasketballConfig } from '../data/basketballConfig';
import {
  BASKETBALL_FIXED_STEP_MS,
  BASKETBALL_MAX_ACCUMULATED_STEPS,
  basketballCourtBodyLabels,
  createBasketballPhysicsAdapter,
  type BasketballFrameScheduler,
} from './physicsAdapter';

const createConfig = (): BasketballConfig => {
  const result = createBasketballConfig({
    launchPosition: { x: 20, y: 80 },
    playBounds: { x: 0, y: 0, width: 100, height: 100 },
    launchArea: { x: 10, y: 70, width: 20, height: 20 },
    scoringZone: { x: 60, y: 30, width: 20, height: 10 },
    ballRadius: 2,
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
    throw new Error('Expected valid basketball physics test configuration.');
  }
  return result.value;
};

const createScheduler = (): {
  scheduler: BasketballFrameScheduler;
  callbacks: Map<number, FrameRequestCallback>;
  cancelled: number[];
} => {
  let nextHandle = 1;
  const callbacks = new Map<number, FrameRequestCallback>();
  const cancelled: number[] = [];

  return {
    callbacks,
    cancelled,
    scheduler: {
      requestFrame(callback) {
        const handle = nextHandle;
        nextHandle += 1;
        callbacks.set(handle, callback);
        return handle;
      },
      cancelFrame(handle) {
        cancelled.push(handle);
        callbacks.delete(handle);
      },
    },
  };
};

describe('Matter basketball physics adapter', () => {
  it('owns a distinct engine and world with one ball and static court bodies per session', () => {
    const first = createBasketballPhysicsAdapter(createConfig());
    const second = createBasketballPhysicsAdapter(createConfig());
    const firstSeams = first.getTestSeams();
    const secondSeams = second.getTestSeams();

    expect(firstSeams.engine).not.toBe(secondSeams.engine);
    expect(firstSeams.world).not.toBe(secondSeams.world);
    expect(firstSeams.ball.label).toBe('basketball-ball');
    expect(firstSeams.ball.isStatic).toBe(true);
    expect(firstSeams.courtBodies).toHaveLength(basketballCourtBodyLabels.length);
    expect(firstSeams.courtBodies.every((body) => body.isStatic)).toBe(true);
    expect(first.getDiagnostics().bodyLabels).toEqual([
      'basketball-ball',
      ...basketballCourtBodyLabels,
    ]);

    first.destroy();
    second.destroy();
  });

  it('steps only at fixed 60 Hz and caps delayed-frame catch-up work', () => {
    const adapter = createBasketballPhysicsAdapter(createConfig());

    adapter.advanceBy(BASKETBALL_FIXED_STEP_MS / 2);
    expect(adapter.getDiagnostics().fixedUpdates).toBe(0);

    adapter.advanceBy(BASKETBALL_FIXED_STEP_MS / 2);
    expect(adapter.getDiagnostics().fixedUpdates).toBe(1);
    expect(adapter.getDiagnostics().observedEngineUpdates).toBe(1);

    adapter.advanceBy(10_000);
    expect(adapter.getDiagnostics().fixedUpdates).toBe(
      1 + BASKETBALL_MAX_ACCUMULATED_STEPS,
    );
    expect(adapter.getDiagnostics().accumulatorMs).toBeLessThan(
      BASKETBALL_FIXED_STEP_MS,
    );

    adapter.destroy();
  });

  it('uses the pure aiming and release domain before applying the launch force', () => {
    const adapter = createBasketballPhysicsAdapter(createConfig());

    expect(adapter.beginAim().kind).toBe('aiming');
    const preview = adapter.updateAim({ x: 0, y: 80 });
    expect(preview?.launch.force).toEqual({ x: 0.04, y: 0 });

    const released = adapter.releaseAim({ x: 0, y: 80 });
    expect(released.kind).toBe('in-flight');
    expect(adapter.getTestSeams().ball.isStatic).toBe(false);
    expect(adapter.getTestSeams().ball.force.x).toBeCloseTo(0.04);
    expect(adapter.getTestSeams().ball.force.y).toBeCloseTo(0);

    adapter.destroy();
  });

  it('replaces a numerically corrupted ball and returns the domain to launch state', () => {
    const config = createConfig();
    const adapter = createBasketballPhysicsAdapter(config);
    adapter.beginAim();
    adapter.releaseAim({ x: 0, y: 80 });
    const corruptedBall = adapter.getTestSeams().ball;
    corruptedBall.position.x = Number.NaN;

    const snapshot = adapter.advanceBy(BASKETBALL_FIXED_STEP_MS);

    expect(snapshot.session).toEqual({
      kind: 'ready',
      score: 0,
      ball: config.launchPosition,
    });
    expect(snapshot.center).toEqual(config.launchPosition);
    expect(snapshot.velocity).toEqual({ x: 0, y: 0 });
    expect(adapter.getTestSeams().ball).not.toBe(corruptedBall);
    expect(adapter.getDiagnostics().numericalResets).toBe(1);
    expect(adapter.getDiagnostics().bodyCount).toBe(1 + basketballCourtBodyLabels.length);

    adapter.destroy();
  });

  it('resets an out-of-bounds shot through the pure reset rule', () => {
    const config = createConfig();
    const adapter = createBasketballPhysicsAdapter(config);
    adapter.beginAim();
    adapter.releaseAim({ x: 0, y: 80 });
    Body.setPosition(adapter.getTestSeams().ball, { x: 500, y: 50 });

    const snapshot = adapter.advanceBy(BASKETBALL_FIXED_STEP_MS);

    expect(snapshot.session).toEqual({
      kind: 'ready',
      score: 0,
      ball: config.launchPosition,
    });
    expect(snapshot.center).toEqual(config.launchPosition);
    expect(adapter.getTestSeams().ball.isStatic).toBe(true);

    adapter.destroy();
  });

  it('cancels its frame, removes listeners and bodies, and clears the engine once', () => {
    const scheduled = createScheduler();
    const adapter = createBasketballPhysicsAdapter(createConfig(), {
      scheduler: scheduled.scheduler,
      autoStart: true,
    });

    expect(adapter.getDiagnostics()).toMatchObject({
      running: true,
      listenerAttached: true,
      scheduledFrame: true,
      bodyCount: 1 + basketballCourtBodyLabels.length,
    });

    adapter.destroy();
    adapter.destroy();

    expect(scheduled.cancelled).toEqual([1]);
    expect(scheduled.callbacks.size).toBe(0);
    expect(adapter.getDiagnostics()).toMatchObject({
      running: false,
      destroyed: true,
      listenerAttached: false,
      scheduledFrame: false,
      bodyCount: 0,
    });
    expect(adapter.getSnapshot()).toEqual({
      session: { kind: 'idle' },
      center: null,
      velocity: null,
      interpolationAlpha: 0,
    });
    expect(() => adapter.advanceBy(BASKETBALL_FIXED_STEP_MS)).toThrow(
      'Basketball physics adapter has been destroyed.',
    );
  });
});
