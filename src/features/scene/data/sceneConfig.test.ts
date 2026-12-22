import { describe, expect, it } from 'vitest';

import {
  MAXIMUM_PARALLAX_RATIO,
  SCENE_SOURCE_HEIGHT,
  SCENE_SOURCE_WIDTH,
  createSceneConfig,
  sceneConfig,
  type SceneConfigInput,
} from './sceneConfig';

const validInput = (): SceneConfigInput => ({
  sourceSize: { width: SCENE_SOURCE_WIDTH, height: SCENE_SOURCE_HEIGHT },
  sceneAlt: 'Basement portfolio scene.',
  maximumParallaxRatio: MAXIMUM_PARALLAX_RATIO,
  minZoom: 1,
  maxZoom: 4,
  focusedViews: {
    monitor: { x: 0.7, y: 0.5, width: 0.1, height: 0.1 },
    'arcade-screen': { x: 0.3, y: 0.4, width: 0.1, height: 0.2 },
  },
  manualLayers: [],
  depth: { kind: 'none' },
});

const errorCodes = (input: SceneConfigInput): string[] => {
  const result = createSceneConfig(input);

  expect(result.ok).toBe(false);
  return result.ok ? [] : result.error.map(({ code }) => code);
};

describe('initial scene configuration', () => {
  it('defines source geometry, accessible text, bounded motion, focus targets, and static depth metadata', () => {
    expect(sceneConfig.sourceSize).toEqual({ width: 1672, height: 941 });
    expect(sceneConfig.sceneAlt).toContain('basement');
    expect(sceneConfig.maximumParallaxRatio).toBe(0.02);
    expect(sceneConfig.minZoom).toBe(1);
    expect(sceneConfig.maxZoom).toBe(4);
    expect(sceneConfig.focusedViews.monitor).toEqual({
      x: 0.727,
      y: 0.526,
      width: 0.055,
      height: 0.09,
    });
    expect(sceneConfig.focusedViews['arcade-screen']).toEqual({
      x: 0.315,
      y: 0.411,
      width: 0.083,
      height: 0.288,
    });
    expect(sceneConfig.depth).toEqual({ kind: 'none' });
    expect(sceneConfig.manualLayers).toEqual([]);
  });
});

describe('scene configuration validation', () => {
  it('accepts valid focused rectangles, depth metadata, and a finite manual layer', () => {
    const result = createSceneConfig({
      ...validInput(),
      depth: {
        kind: 'placeholder',
        url: '/depth-placeholder.png',
        expectedSize: { width: 1672, height: 941 },
      },
      manualLayers: [
        {
          id: 'foreground-desk',
          imageUrl: '/desk.png',
          bounds: { x: 0.65, y: 0.45, width: 0.2, height: 0.4 },
          depth: 0.75,
          zOrder: 2,
        },
      ],
    });

    expect(result).toEqual({
      ok: true,
      value: expect.objectContaining({
        depth: {
          kind: 'placeholder',
          url: '/depth-placeholder.png',
          expectedSize: { width: 1672, height: 941 },
        },
        manualLayers: [
          {
            id: 'foreground-desk',
            imageUrl: '/desk.png',
            bounds: { x: 0.65, y: 0.45, width: 0.2, height: 0.4 },
            depth: 0.75,
            zOrder: 2,
          },
        ],
      }),
    });
  });

  it.each([
    {
      name: 'non-finite coordinate',
      bounds: { x: Number.NaN, y: 0.5, width: 0.1, height: 0.1 },
      code: 'not-finite',
    },
    {
      name: 'rectangle outside normalized space',
      bounds: { x: 0.95, y: 0.5, width: 0.1, height: 0.1 },
      code: 'outside-normalized-space',
    },
    {
      name: 'empty rectangle',
      bounds: { x: 0.5, y: 0.5, width: 0, height: 0.1 },
      code: 'must-be-positive',
    },
  ])('rejects a focused view with a $name', ({ bounds, code }) => {
    const input = validInput();

    expect(
      errorCodes({
        ...input,
        focusedViews: { ...input.focusedViews, monitor: bounds },
      }),
    ).toContain(code);
  });

  it.each([Number.NaN, Number.POSITIVE_INFINITY, -0.001, 0.020_001])(
    'rejects invalid parallax ratio %s',
    (maximumParallaxRatio) => {
      const codes = errorCodes({ ...validInput(), maximumParallaxRatio });

      expect(codes).toContain(
        Number.isFinite(maximumParallaxRatio) ? 'parallax-out-of-range' : 'not-finite',
      );
    },
  );

  it('rejects non-finite, below-one, and reversed zoom limits', () => {
    expect(errorCodes({ ...validInput(), minZoom: Number.NaN })).toContain('not-finite');
    expect(errorCodes({ ...validInput(), minZoom: 0.5 })).toContain('zoom-out-of-range');
    expect(errorCodes({ ...validInput(), minZoom: 3, maxZoom: 2 })).toContain(
      'invalid-zoom-range',
    );
  });

  it('rejects non-finite manual-layer depth and z-order values', () => {
    const codes = errorCodes({
      ...validInput(),
      manualLayers: [
        {
          id: 'invalid-depth-layer',
          imageUrl: '/layer.png',
          bounds: { x: 0, y: 0, width: 0.5, height: 0.5 },
          depth: Number.NaN,
          zOrder: Number.POSITIVE_INFINITY,
        },
      ],
    });

    expect(codes.filter((code) => code === 'not-finite')).toHaveLength(2);
  });

  it('rejects invalid manual-layer bounds and incomplete depth metadata', () => {
    const codes = errorCodes({
      ...validInput(),
      manualLayers: [
        {
          id: 'bad-bounds',
          imageUrl: '/layer.png',
          bounds: { x: 0.9, y: 0.9, width: 0.2, height: 0.2 },
          depth: 0.5,
          zOrder: 1,
        },
      ],
      depth: {
        kind: 'production',
        url: '   ',
        expectedSize: { width: 0, height: 941 },
      },
    });

    expect(codes).toEqual(
      expect.arrayContaining([
        'outside-normalized-space',
        'empty-depth-map-url',
        'invalid-image-dimension',
      ]),
    );
  });
});
