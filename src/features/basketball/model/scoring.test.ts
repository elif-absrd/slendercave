import { describe, expect, it } from 'vitest';

import { createBasketballConfig, type BasketballConfig } from '../data/basketballConfig';
import { advanceShot, createShot } from './scoring';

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

describe('basketball scoring', () => {
  it('scores a downward crossing inside the horizontal scoring zone', () => {
    const shot = createShot('shot-1', { x: 70, y: 25 }, { x: 0, y: 4 });
    const advanced = advanceShot(shot, { x: 70, y: 32 }, { x: 0, y: 4 }, config());

    expect(advanced.scoredNow).toBe(true);
    expect(advanced.shot.scored).toBe(true);
  });

  it('does not score upward, outside, or noncrossing motion', () => {
    const shot = createShot('shot-1', { x: 70, y: 25 }, { x: 0, y: 4 });

    expect(
      advanceShot(shot, { x: 70, y: 32 }, { x: 0, y: -1 }, config()).scoredNow,
    ).toBe(false);
    expect(
      advanceShot(shot, { x: 90, y: 32 }, { x: 0, y: 4 }, config()).scoredNow,
    ).toBe(false);
    expect(
      advanceShot(shot, { x: 70, y: 28 }, { x: 0, y: 4 }, config()).scoredNow,
    ).toBe(false);
  });

  it('does not score nonfinite motion', () => {
    const shot = createShot('shot-1', { x: 70, y: 25 }, { x: 0, y: 4 });

    expect(
      advanceShot(
        shot,
        { x: 70, y: 32 },
        { x: 0, y: Number.POSITIVE_INFINITY },
        config(),
      ).scoredNow,
    ).toBe(false);
  });

  it('never emits a second score for an already-scored shot', () => {
    const shot = createShot('shot-1', { x: 70, y: 25 }, { x: 0, y: 4 });
    const first = advanceShot(shot, { x: 70, y: 32 }, { x: 0, y: 4 }, config());
    const movedAboveAgain = advanceShot(
      first.shot,
      { x: 70, y: 25 },
      { x: 0, y: -4 },
      config(),
    );
    const second = advanceShot(
      movedAboveAgain.shot,
      { x: 70, y: 32 },
      { x: 0, y: 4 },
      config(),
    );

    expect(first.scoredNow).toBe(true);
    expect(second.scoredNow).toBe(false);
    expect(second.shot.scored).toBe(true);
  });
});
