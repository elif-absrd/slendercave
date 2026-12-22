import type { BasketballConfig } from '../data/basketballConfig';
import type { Vector2 } from '../../shared/model';

export const MINIMUM_KEYBOARD_AIM_DEGREES = -85;
export const MAXIMUM_KEYBOARD_AIM_DEGREES = -5;
export const KEYBOARD_AIM_STEP_DEGREES = 5;
export const KEYBOARD_FORCE_STEP_RATIO = 0.1;

export type KeyboardAim = Readonly<{
  angleDegrees: number;
  dragDistance: number;
}>;

const clamp = (value: number, minimum: number, maximum: number): number =>
  Math.min(maximum, Math.max(minimum, value));

export const createInitialKeyboardAim = (
  config: BasketballConfig,
): KeyboardAim =>
  Object.freeze({
    angleDegrees: -45,
    dragDistance: clamp(
      config.maximumDragDistance * 0.5,
      config.minimumDragDistance,
      config.maximumDragDistance,
    ),
  });

export const adjustKeyboardAimAngle = (
  aim: KeyboardAim,
  direction: 'left' | 'right',
): KeyboardAim =>
  Object.freeze({
    ...aim,
    angleDegrees: clamp(
      aim.angleDegrees +
        (direction === 'left'
          ? -KEYBOARD_AIM_STEP_DEGREES
          : KEYBOARD_AIM_STEP_DEGREES),
      MINIMUM_KEYBOARD_AIM_DEGREES,
      MAXIMUM_KEYBOARD_AIM_DEGREES,
    ),
  });

export const adjustKeyboardLaunchForce = (
  aim: KeyboardAim,
  direction: 'increase' | 'decrease',
  config: BasketballConfig,
): KeyboardAim =>
  Object.freeze({
    ...aim,
    dragDistance: clamp(
      aim.dragDistance +
        (direction === 'increase' ? 1 : -1) *
          config.maximumDragDistance *
          KEYBOARD_FORCE_STEP_RATIO,
      config.minimumDragDistance,
      config.maximumDragDistance,
    ),
  });

/**
 * Converts keyboard aim and force into the same drag endpoint consumed by the
 * pointer path, the pure launch calculation, and the Matter adapter.
 */
export const keyboardAimToDragEndpoint = (
  origin: Vector2,
  aim: KeyboardAim,
  config: BasketballConfig,
): Vector2 => {
  const angleDegrees = clamp(
    aim.angleDegrees,
    MINIMUM_KEYBOARD_AIM_DEGREES,
    MAXIMUM_KEYBOARD_AIM_DEGREES,
  );
  const dragDistance = clamp(
    aim.dragDistance,
    config.minimumDragDistance,
    config.maximumDragDistance,
  );
  const angleRadians = (angleDegrees * Math.PI) / 180;

  return Object.freeze({
    x: origin.x - Math.cos(angleRadians) * dragDistance,
    y: origin.y - Math.sin(angleRadians) * dragDistance,
  });
};

export const getKeyboardForcePercent = (
  aim: KeyboardAim,
  config: BasketballConfig,
): number =>
  Math.round(
    (clamp(aim.dragDistance, 0, config.maximumDragDistance) /
      config.maximumDragDistance) *
      100,
  );
