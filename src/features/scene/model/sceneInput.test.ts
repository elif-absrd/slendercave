import { describe, expect, it } from 'vitest';

import { normalizeOrientationReading } from './sceneInput';

describe('orientation input normalization', () => {
  it('normalizes available orientation axes and clamps large tilts', () => {
    expect(normalizeOrientationReading({ beta: 22.5, gamma: -45 })).toEqual({
      x: -1,
      y: 0.5,
    });
    expect(normalizeOrientationReading({ beta: 90, gamma: null })).toEqual({
      x: 0,
      y: 1,
    });
  });

  it('ignores readings with no finite axis', () => {
    expect(normalizeOrientationReading({ beta: null, gamma: null })).toBeNull();
    expect(normalizeOrientationReading({ beta: Number.NaN, gamma: Infinity })).toBeNull();
  });
});
