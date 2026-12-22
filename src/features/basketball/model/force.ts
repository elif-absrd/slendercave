import type { BasketballConfig } from '../data/basketballConfig';
import type { Vector2 } from '../../shared/model';

export type LaunchCalculation = Readonly<{
  force: Vector2;
  dragDistance: number;
  clampedDragDistance: number;
  canLaunch: boolean;
}>;

export type TrajectoryPreview = Readonly<{
  launch: LaunchCalculation;
  points: readonly Vector2[];
}>;

const ZERO_VECTOR: Vector2 = Object.freeze({ x: 0, y: 0 });

const isFiniteVector = (value: Vector2): boolean =>
  Number.isFinite(value.x) && Number.isFinite(value.y);

/**
 * Converts a drag into the single bounded opposite vector shared by preview and release.
 */
export const calculateLaunch = (
  origin: Vector2,
  pointer: Vector2,
  config: BasketballConfig,
): LaunchCalculation => {
  if (!isFiniteVector(origin) || !isFiniteVector(pointer)) {
    return Object.freeze({
      force: ZERO_VECTOR,
      dragDistance: 0,
      clampedDragDistance: 0,
      canLaunch: false,
    });
  }

  const oppositeX = origin.x - pointer.x;
  const oppositeY = origin.y - pointer.y;
  const dragDistance = Math.hypot(oppositeX, oppositeY);
  const clampedDragDistance = Math.min(dragDistance, config.maximumDragDistance);
  const canLaunch = dragDistance >= config.minimumDragDistance && dragDistance > 0;

  if (!canLaunch) {
    return Object.freeze({
      force: ZERO_VECTOR,
      dragDistance,
      clampedDragDistance,
      canLaunch: false,
    });
  }

  const forceMagnitude =
    (clampedDragDistance / config.maximumDragDistance) * config.maximumLaunchForce;
  const directionScale = forceMagnitude / dragDistance;

  return Object.freeze({
    force: Object.freeze({
      x: oppositeX * directionScale,
      y: oppositeY * directionScale,
    }),
    dragDistance,
    clampedDragDistance,
    canLaunch: true,
  });
};

export const predictTrajectory = (
  origin: Vector2,
  launch: LaunchCalculation,
  config: BasketballConfig,
): readonly Vector2[] => {
  const points: Vector2[] = [];

  for (let sample = 0; sample < config.trajectorySampleCount; sample += 1) {
    const time = sample * config.trajectoryStepSeconds;
    points.push(
      Object.freeze({
        x: origin.x + launch.force.x * time + 0.5 * config.gravity.x * time * time,
        y: origin.y + launch.force.y * time + 0.5 * config.gravity.y * time * time,
      }),
    );
  }

  return Object.freeze(points);
};

export const createTrajectoryPreview = (
  origin: Vector2,
  pointer: Vector2,
  config: BasketballConfig,
): TrajectoryPreview => {
  const launch = calculateLaunch(origin, pointer, config);

  return Object.freeze({
    launch,
    points: predictTrajectory(origin, launch, config),
  });
};
