import type { Vector2 } from '../../shared/model';

export type SceneInputVector = Vector2;

export type OrientationReading = Readonly<{
  beta: number | null;
  gamma: number | null;
}>;

export const ZERO_SCENE_INPUT: SceneInputVector = Object.freeze({ x: 0, y: 0 });
export const MAXIMUM_ORIENTATION_TILT_DEGREES = 45;

const clampUnit = (value: number): number => Math.max(-1, Math.min(1, value));

/** Converts device tilt to bounded scene input, or null when no reading exists. */
export const normalizeOrientationReading = (
  reading: OrientationReading,
): SceneInputVector | null => {
  const beta = reading.beta;
  const gamma = reading.gamma;
  const hasBeta = beta !== null && Number.isFinite(beta);
  const hasGamma = gamma !== null && Number.isFinite(gamma);

  if (!hasBeta && !hasGamma) {
    return null;
  }

  return {
    x: hasGamma ? clampUnit(gamma / MAXIMUM_ORIENTATION_TILT_DEGREES) : 0,
    y: hasBeta ? clampUnit(beta / MAXIMUM_ORIENTATION_TILT_DEGREES) : 0,
  };
};
