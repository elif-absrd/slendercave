import { describe, expect, it } from 'vitest';

import {
  createHotspotId,
  createIdentifier,
  createNormalized,
  createNormalizedRect,
  createRect,
  createVector2,
} from './primitives';

describe('normalized values', () => {
  it.each([0, 0.5, 1])('accepts %s within the inclusive normalized range', (value) => {
    expect(createNormalized(value)).toEqual({ ok: true, value });
  });

  it.each([-0.01, 1.01])('rejects %s outside the normalized range', (value) => {
    const result = createNormalized(value, ['bounds', 'x']);

    expect(result).toEqual({
      ok: false,
      error: [
        expect.objectContaining({
          code: 'out-of-range',
          path: ['bounds', 'x'],
          received: value,
        }),
      ],
    });
  });

  it.each([Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY])(
    'rejects non-finite value %s',
    (value) => {
      const result = createNormalized(value);

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error[0]?.code).toBe('not-finite');
      }
    },
  );
});

describe('vectors and rectangles', () => {
  it('creates a finite vector without exposing a mutable contract', () => {
    expect(createVector2({ x: -12.5, y: 4 })).toEqual({
      ok: true,
      value: { x: -12.5, y: 4 },
    });
  });

  it('reports every non-finite vector component', () => {
    const result = createVector2({ x: Number.NaN, y: Number.POSITIVE_INFINITY });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.map(({ path }) => path)).toEqual([
        ['vector', 'x'],
        ['vector', 'y'],
      ]);
    }
  });

  it('accepts finite rectangles with positive dimensions', () => {
    expect(createRect({ x: -10, y: 5, width: 100, height: 50 })).toEqual({
      ok: true,
      value: { x: -10, y: 5, width: 100, height: 50 },
    });
  });

  it('rejects empty rectangle dimensions', () => {
    const result = createRect({ x: 0, y: 0, width: 0, height: -1 });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.map(({ code }) => code)).toEqual([
        'must-be-positive',
        'must-be-positive',
      ]);
    }
  });

  it('accepts a nonempty normalized rectangle contained in normalized space', () => {
    expect(createNormalizedRect({ x: 0.2, y: 0.3, width: 0.5, height: 0.7 })).toEqual({
      ok: true,
      value: { x: 0.2, y: 0.3, width: 0.5, height: 0.7 },
    });
  });

  it('rejects normalized rectangles that extend past either boundary', () => {
    const result = createNormalizedRect({ x: 0.8, y: 0.9, width: 0.3, height: 0.2 });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.filter(({ code }) => code === 'outside-normalized-space')).toHaveLength(2);
    }
  });
});

describe('identifiers', () => {
  it('trims and brands a nonempty identifier', () => {
    expect(createIdentifier('  primary-monitor  ', 'SceneView')).toEqual({
      ok: true,
      value: 'primary-monitor',
    });
  });

  it('creates hotspot identifiers through the domain-specific constructor', () => {
    expect(createHotspotId('character')).toEqual({ ok: true, value: 'character' });
  });

  it('rejects whitespace-only identifiers with the supplied path', () => {
    const result = createHotspotId('   ', ['hotspots', 2, 'id']);

    expect(result).toEqual({
      ok: false,
      error: [
        expect.objectContaining({
          code: 'empty-identifier',
          path: ['hotspots', 2, 'id'],
        }),
      ],
    });
  });
});
