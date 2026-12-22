import { describe, expect, it } from 'vitest';

import { createBasketballConfig, type BasketballConfig } from '../data/basketballConfig';
import { calculateLaunch, createTrajectoryPreview } from './force';

const config = (): BasketballConfig => {
  const result = createBasketballConfig({
    launchPosition: { x: 20, y: 80 },
    playBounds: { x: 0, y: 0, width: 100, height: 100 },
    launchArea: { x: 10, y: 70, width: 20, height: 20 },
    scoringZone: { x: 70, y: 30, width: 15, height: 10 },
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

describe('basketball launch calculation', () => {
  it('launches opposite the drag and clamps force at the configured maximum', () => {
    const launch = calculateLaunch({ x: 20, y: 80 }, { x: -20, y: 80 }, config());

    expect(launch.canLaunch).toBe(true);
    expect(launch.dragDistance).toBe(40);
    expect(launch.clampedDragDistance).toBe(20);
    expect(launch.force).toEqual({ x: 10, y: 0 });
    expect(Math.hypot(launch.force.x, launch.force.y)).toBe(10);
  });

  it('rejects drags below the minimum distance with zero force', () => {
    expect(calculateLaunch({ x: 20, y: 80 }, { x: 18, y: 80 }, config())).toEqual({
      force: { x: 0, y: 0 },
      dragDistance: 2,
      clampedDragDistance: 2,
      canLaunch: false,
    });
  });

  it('derives trajectory points from the same bounded launch vector', () => {
    const preview = createTrajectoryPreview(
      { x: 20, y: 80 },
      { x: 10, y: 80 },
      config(),
    );

    expect(preview.launch.force).toEqual({ x: 5, y: 0 });
    expect(preview.points).toEqual([
      { x: 20, y: 80 },
      { x: 25, y: 81 },
      { x: 30, y: 84 },
    ]);
  });
});
