import { describe, expect, it } from 'vitest';

import { createNormalizedRect } from '../../shared/model';
import { createSceneViewportTransform } from '../../scene/model/viewportTransform';
import {
  SCENE_SOURCE_SIZE,
  basketballGameConfig as config,
  idealLaunchSpeed,
  launchVelocity,
  liftBall,
  planShot,
  rimCenter,
  sceneToViewport,
  radiusAtDepth,
  restingFrame,
  shotFrameAt,
  upwardFlickSpeed,
  viewportToScene,
} from './dragThrow';

const shoot = (speed: number, from = config.startPosition) =>
  planShot(from, launchVelocity(speed, config), config);

describe('flick-to-shoot basketball model', () => {
  it('only lets the ball move vertically within the lift range', () => {
    const { startPosition, maximumLift } = config;

    expect(liftBall(startPosition.y - 100, config)).toEqual({
      x: startPosition.x,
      y: startPosition.y - 100,
    });
    expect(liftBall(-1000, config).y).toBe(startPosition.y - maximumLift);
    expect(liftBall(5000, config).y).toBe(startPosition.y);
    expect(liftBall(Number.NaN, config)).toEqual(startPosition);
  });

  it('scores a throw at the ideal speed from any lift height', () => {
    for (const lift of [0, 100, config.maximumLift]) {
      const origin = liftBall(config.startPosition.y - lift, config);
      const plan = shoot(idealLaunchSpeed(origin, config), origin);

      expect(plan.outcome).toBe('make');
      const end = shotFrameAt(plan, plan.duration, config);
      expect(end.position.x).toBeCloseTo(rimCenter(config).x);
      expect(end.position.y).toBeGreaterThan(config.rim.y);
      expect(end.radius).toBeCloseTo(config.hoopRadius);
    }
  });

  it('forgives throws that are a little off', () => {
    const ideal = idealLaunchSpeed(config.startPosition, config);

    expect(shoot(ideal * 0.92).outcome).toBe('make');
    expect(shoot(ideal * 1.08).outcome).toBe('make');
  });

  it('misses short or long when the flick is too soft or too hard', () => {
    const ideal = idealLaunchSpeed(config.startPosition, config);

    expect(shoot(ideal * 0.7).outcome).toBe('short');
    expect(shoot(ideal * 1.35).outcome).toBe('long');
    expect(shoot(0).outcome).toBe('short');
  });

  it('starts large in front of the hoop and shrinks as it flies away', () => {
    const start = restingFrame(config.startPosition, config);
    expect(start.position.x).toBeCloseTo(rimCenter(config).x);
    expect(start.radius).toBe(config.nearRadius);
    expect(radiusAtDepth(config.hoopDepth, config)).toBeCloseTo(config.hoopRadius);

    const plan = shoot(idealLaunchSpeed(config.startPosition, config));
    const midway = shotFrameAt(plan, (plan.rimTime ?? 0) / 2, config);
    expect(midway.position.y).toBeLessThan(config.startPosition.y);
    expect(midway.radius).toBeLessThan(config.nearRadius);
    expect(midway.radius).toBeGreaterThan(config.hoopRadius);
  });
  it('measures upward flick speed from recent samples only', () => {
    expect(
      upwardFlickSpeed([
        { time: 0, y: 800 },
        { time: 400, y: 800 },
        { time: 450, y: 750 },
        { time: 500, y: 700 },
      ]),
    ).toBeCloseTo(1000);
    expect(upwardFlickSpeed([{ time: 0, y: 700 }, { time: 50, y: 800 }])).toBe(0);
    expect(upwardFlickSpeed([])).toBe(0);
  });

  it('round-trips points between scene pixels and the zoomed viewport', () => {
    const target = createNormalizedRect({ x: 0.3, y: 0.2, width: 0.3, height: 0.3 });
    if (!target.ok) throw new Error('Invalid focus fixture.');
    const transform = createSceneViewportTransform({
      viewport: { width: 1280, height: 720 },
      sourceSize: SCENE_SOURCE_SIZE,
      focus: { target: target.value, minZoom: 1, maxZoom: 3 },
    });
    const point = { x: 905, y: 297 };

    const back = viewportToScene(transform, sceneToViewport(transform, point));
    expect(back.x).toBeCloseTo(point.x);
    expect(back.y).toBeCloseTo(point.y);
  });
});
