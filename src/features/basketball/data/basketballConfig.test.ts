import { describe, expect, it } from 'vitest';

import {
  basketballConfig,
  createBasketballConfig,
  type BasketballConfigInput,
} from './basketballConfig';

const validInput = (): BasketballConfigInput => ({
  launchPosition: { x: 20, y: 80 },
  playBounds: { x: 0, y: 0, width: 100, height: 100 },
  launchArea: { x: 10, y: 70, width: 20, height: 20 },
  scoringZone: { x: 70, y: 30, width: 15, height: 10 },
  ballRadius: 2,
  maximumLaunchForce: 10,
  maximumDragDistance: 20,
  minimumDragDistance: 4,
  gravity: { x: 0, y: 9.8 },
  trajectoryStepSeconds: 0.1,
  trajectorySampleCount: 5,
  restSpeedThreshold: 0.5,
  restDwellMs: 500,
});

const codesFor = (input: BasketballConfigInput): readonly string[] => {
  const result = createBasketballConfig(input);
  expect(result.ok).toBe(false);
  return result.ok ? [] : result.error.map(({ code }) => code);
};

describe('basketball configuration', () => {
  it('provides a validated canonical court configuration', () => {
    expect(basketballConfig.launchArea).toEqual(
      expect.objectContaining({ width: expect.any(Number), height: expect.any(Number) }),
    );
    expect(basketballConfig.maximumDragDistance).toBeGreaterThan(
      basketballConfig.minimumDragDistance,
    );
    expect(basketballConfig.trajectorySampleCount).toBeGreaterThan(0);
  });

  it('accepts finite geometry and ordered launch thresholds', () => {
    const result = createBasketballConfig(validInput());

    expect(result).toEqual({ ok: true, value: validInput() });
  });

  it('rejects nonfinite geometry and invalid positive or nonnegative limits', () => {
    const input = validInput();
    const codes = codesFor({
      ...input,
      launchPosition: { x: Number.NaN, y: input.launchPosition.y },
      ballRadius: 0,
      maximumLaunchForce: -1,
      restDwellMs: -1,
      trajectorySampleCount: 2.5,
    });

    expect(codes).toEqual(
      expect.arrayContaining([
        'not-finite',
        'must-be-positive',
        'must-be-nonnegative',
        'invalid-sample-count',
      ]),
    );
  });

  it('rejects launch positions whose ball would overlap a play boundary', () => {
    const input = validInput();
    const codes = codesFor({
      ...input,
      launchPosition: { x: 1, y: 80 },
    });

    expect(codes).toContain('launch-ball-outside-play-bounds');
  });

  it('rejects reversed drag limits and court geometry outside play bounds', () => {
    const input = validInput();
    const codes = codesFor({
      ...input,
      minimumDragDistance: 21,
      launchArea: { x: 90, y: 70, width: 20, height: 20 },
      scoringZone: { x: -10, y: 30, width: 15, height: 10 },
    });

    expect(codes).toEqual(
      expect.arrayContaining([
        'invalid-drag-range',
        'launch-area-outside-play-bounds',
        'scoring-zone-outside-play-bounds',
        'launch-position-outside-launch-area',
      ]),
    );
  });
});
