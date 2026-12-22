import { describe, expect, it } from 'vitest';

import { createBasketballConfig, type BasketballConfig } from '../data/basketballConfig';
import { calculateLaunch } from './force';
import {
  adjustKeyboardAimAngle,
  adjustKeyboardLaunchForce,
  createInitialKeyboardAim,
  getKeyboardForcePercent,
  keyboardAimToDragEndpoint,
} from './keyboardAim';

const createConfig = (): BasketballConfig => {
  const result = createBasketballConfig({
    launchPosition: { x: 20, y: 80 },
    playBounds: { x: 0, y: 0, width: 100, height: 100 },
    launchArea: { x: 10, y: 70, width: 20, height: 20 },
    scoringZone: { x: 60, y: 30, width: 20, height: 10 },
    ballRadius: 2,
    maximumLaunchForce: 10,
    maximumDragDistance: 20,
    minimumDragDistance: 4,
    gravity: { x: 0, y: 1 },
    trajectoryStepSeconds: 1,
    trajectorySampleCount: 3,
    restSpeedThreshold: 0.01,
    restDwellMs: 500,
  });

  if (!result.ok) {
    throw new Error('Expected valid keyboard basketball test configuration.');
  }
  return result.value;
};

describe('keyboard basketball aim', () => {
  it('converts keyboard aim into a drag endpoint consumed by the shared launch calculation', () => {
    const config = createConfig();
    const aim = createInitialKeyboardAim(config);
    const endpoint = keyboardAimToDragEndpoint(config.launchPosition, aim, config);
    const launch = calculateLaunch(config.launchPosition, endpoint, config);

    expect(launch.canLaunch).toBe(true);
    expect(launch.clampedDragDistance).toBeCloseTo(10);
    expect(launch.force.x).toBeGreaterThan(0);
    expect(launch.force.y).toBeLessThan(0);
    expect(Math.hypot(launch.force.x, launch.force.y)).toBeCloseTo(5);
  });

  it('bounds repeated aim and force adjustments to playable values', () => {
    const config = createConfig();
    let aim = createInitialKeyboardAim(config);

    for (let index = 0; index < 30; index += 1) {
      aim = adjustKeyboardAimAngle(aim, 'left');
      aim = adjustKeyboardLaunchForce(aim, 'increase', config);
    }
    expect(aim).toEqual({ angleDegrees: -85, dragDistance: 20 });
    expect(getKeyboardForcePercent(aim, config)).toBe(100);

    for (let index = 0; index < 30; index += 1) {
      aim = adjustKeyboardAimAngle(aim, 'right');
      aim = adjustKeyboardLaunchForce(aim, 'decrease', config);
    }
    expect(aim).toEqual({ angleDegrees: -5, dragDistance: 4 });
    expect(getKeyboardForcePercent(aim, config)).toBe(20);
  });
});
