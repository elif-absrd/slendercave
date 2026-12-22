import type { BasketballConfig } from '../data/basketballConfig';
import type { Vector2 } from '../../shared/model';

export type ShotState = Readonly<{
  id: string;
  previousCenter: Vector2;
  currentCenter: Vector2;
  velocity: Vector2;
  scored: boolean;
}>;

export type ShotAdvance = Readonly<{
  shot: ShotState;
  scoredNow: boolean;
}>;

export const createShot = (
  id: string,
  center: Vector2,
  velocity: Vector2,
): ShotState =>
  Object.freeze({
    id: id.trim(),
    previousCenter: Object.freeze({ ...center }),
    currentCenter: Object.freeze({ ...center }),
    velocity: Object.freeze({ ...velocity }),
    scored: false,
  });

const isFiniteVector = (vector: Vector2): boolean =>
  Number.isFinite(vector.x) && Number.isFinite(vector.y);

const crossesScoringPlane = (
  shot: ShotState,
  currentCenter: Vector2,
  velocity: Vector2,
  config: BasketballConfig,
): boolean => {
  if (
    !isFiniteVector(shot.currentCenter) ||
    !isFiniteVector(currentCenter) ||
    !isFiniteVector(velocity)
  ) {
    return false;
  }

  const planeY = config.scoringZone.y;
  const insideHorizontalZone =
    currentCenter.x >= config.scoringZone.x &&
    currentCenter.x <= config.scoringZone.x + config.scoringZone.width;

  return (
    shot.currentCenter.y < planeY &&
    currentCenter.y >= planeY &&
    velocity.y > 0 &&
    insideHorizontalZone
  );
};

/** Advances one shot frame and emits at most one scoring event for the shot. */
export const advanceShot = (
  shot: ShotState,
  currentCenter: Vector2,
  velocity: Vector2,
  config: BasketballConfig,
): ShotAdvance => {
  const scoredNow =
    !shot.scored && crossesScoringPlane(shot, currentCenter, velocity, config);

  return Object.freeze({
    shot: Object.freeze({
      ...shot,
      previousCenter: shot.currentCenter,
      currentCenter: Object.freeze({ ...currentCenter }),
      velocity: Object.freeze({ ...velocity }),
      scored: shot.scored || scoredNow,
    }),
    scoredNow,
  });
};
