import { describe, expect, it } from 'vitest';

import { createBasketballConfig, type BasketballConfig } from '../data/basketballConfig';
import {
  applyFlightFrame,
  beginAim,
  cancelAim,
  closeBasketballSession,
  getBallPosition,
  getResetReason,
  openBasketballSession,
  releaseAim,
  updateAim,
  type BasketballSessionState,
} from './basketballSession';

const config = (): BasketballConfig => {
  const result = createBasketballConfig({
    launchPosition: { x: 20, y: 80 },
    playBounds: { x: 0, y: 0, width: 100, height: 100 },
    launchArea: { x: 10, y: 70, width: 20, height: 20 },
    scoringZone: { x: 60, y: 30, width: 20, height: 10 },
    ballRadius: 2,
    maximumLaunchForce: 10,
    maximumDragDistance: 20,
    minimumDragDistance: 4,
    gravity: { x: 0, y: 2 },
    trajectoryStepSeconds: 1,
    trajectorySampleCount: 3,
    restSpeedThreshold: 0.5,
    restDwellMs: 500,
  });

  if (!result.ok) {
    throw new Error('Expected valid basketball test configuration.');
  }
  return result.value;
};

const launchedSession = (): BasketballSessionState => {
  const game = config();
  const aiming = beginAim(openBasketballSession(game), game);
  return releaseAim(aiming, { x: 10, y: 80 }, 'shot-1', game).session;
};

describe('basketball session state machine', () => {
  it('opens and reopens at the canonical launch state with score zero', () => {
    const game = config();
    const first = openBasketballSession(game);
    const reopened = openBasketballSession(game);

    expect(first).toEqual({ kind: 'ready', score: 0, ball: game.launchPosition });
    expect(closeBasketballSession()).toEqual({ kind: 'idle' });
    expect(reopened).toEqual(first);
  });

  it('keeps the ball at the aim origin while pointer updates change preview only', () => {
    const game = config();
    const aiming = beginAim(openBasketballSession(game), game);
    const updated = updateAim(aiming, { x: 5, y: 90 }, game);

    expect(updated.kind).toBe('aiming');
    expect(getBallPosition(updated)).toEqual(game.launchPosition);
    if (updated.kind === 'aiming') {
      expect(updated.pointer).toEqual({ x: 5, y: 90 });
      expect(updated.preview.launch.force.x).toBeGreaterThan(0);
      expect(updated.preview.launch.force.y).toBeLessThan(0);
    }
  });

  it('cancels aim or rejects a subminimum release back to the same ready position', () => {
    const game = config();
    const aiming = beginAim(openBasketballSession(game), game);

    expect(cancelAim(aiming)).toEqual({
      kind: 'ready',
      score: 0,
      ball: game.launchPosition,
    });
    expect(releaseAim(aiming, { x: 18, y: 80 }, 'short-shot', game)).toEqual({
      session: { kind: 'ready', score: 0, ball: game.launchPosition },
      launch: null,
    });
  });

  it('releases with the exact bounded vector used by the final aim preview', () => {
    const game = config();
    const aiming = beginAim(openBasketballSession(game), game);
    const updated = updateAim(aiming, { x: -20, y: 80 }, game);
    const released = releaseAim(updated, { x: -20, y: 80 }, 'shot-1', game);

    expect(released.launch?.force).toEqual({ x: 10, y: 0 });
    expect(released.session.kind).toBe('in-flight');
    if (updated.kind === 'aiming' && released.session.kind === 'in-flight') {
      expect(released.session.shot.velocity).toEqual(updated.preview.launch.force);
      expect(released.session.shot.currentCenter).toEqual(updated.origin);
    }
  });

  it('increments score once for one downward crossing', () => {
    const game = config();
    let session = launchedSession();

    session = applyFlightFrame(
      session,
      { center: { x: 70, y: 25 }, velocity: { x: 0, y: 4 }, restingOutsideLaunchMs: 0 },
      game,
    );
    session = applyFlightFrame(
      session,
      { center: { x: 70, y: 32 }, velocity: { x: 0, y: 4 }, restingOutsideLaunchMs: 0 },
      game,
    );
    session = applyFlightFrame(
      session,
      { center: { x: 70, y: 40 }, velocity: { x: 0, y: 4 }, restingOutsideLaunchMs: 0 },
      game,
    );

    expect(session.kind).toBe('in-flight');
    if (session.kind === 'in-flight') {
      expect(session.score).toBe(1);
      expect(session.shot.scored).toBe(true);
    }
  });

  it('identifies partial ball exits, nonfinite frames, and dwell-qualified rest', () => {
    const game = config();

    expect(
      getResetReason(
        { center: { x: 99, y: 50 }, velocity: { x: 2, y: 0 }, restingOutsideLaunchMs: 0 },
        game,
      ),
    ).toBe('out-of-bounds');
    expect(
      getResetReason(
        {
          center: { x: 50, y: 50 },
          velocity: { x: Number.NaN, y: 0 },
          restingOutsideLaunchMs: 0,
        },
        game,
      ),
    ).toBe('out-of-bounds');
    expect(
      getResetReason(
        { center: { x: 50, y: 50 }, velocity: { x: 0.2, y: 0 }, restingOutsideLaunchMs: 499 },
        game,
      ),
    ).toBeNull();
    expect(
      getResetReason(
        { center: { x: 50, y: 50 }, velocity: { x: 0.2, y: 0 }, restingOutsideLaunchMs: 500 },
        game,
      ),
    ).toBe('resting');
  });

  it('resets out-of-bounds and nonfinite ball states without changing score', () => {
    const game = config();
    const launched = launchedSession();
    const scored: BasketballSessionState =
      launched.kind === 'in-flight' ? { ...launched, score: 3 } : launched;
    const outOfBoundsReset = applyFlightFrame(
      scored,
      { center: { x: 103, y: 50 }, velocity: { x: 2, y: 0 }, restingOutsideLaunchMs: 0 },
      game,
    );
    const nonfiniteReset = applyFlightFrame(
      scored,
      {
        center: { x: 50, y: 50 },
        velocity: { x: Number.POSITIVE_INFINITY, y: 0 },
        restingOutsideLaunchMs: 0,
      },
      game,
    );

    expect(outOfBoundsReset).toEqual({
      kind: 'ready',
      score: 3,
      ball: game.launchPosition,
    });
    expect(nonfiniteReset).toEqual({
      kind: 'ready',
      score: 3,
      ball: game.launchPosition,
    });
  });
});
