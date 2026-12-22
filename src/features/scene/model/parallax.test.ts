import { describe, expect, it, vi } from 'vitest';

import {
  calculateParallaxUvOffset,
  normalizePointerInput,
  resolveDepthAt,
  signedDepth,
} from './parallax';
import { createSceneConfig, type ManualLayer } from '../data/sceneConfig';

const createLayers = (): readonly ManualLayer[] => {
  const result = createSceneConfig({
    sourceSize: { width: 1672, height: 941 },
    sceneAlt: 'Test basement scene.',
    maximumParallaxRatio: 0.02,
    minZoom: 1,
    maxZoom: 4,
    focusedViews: {
      monitor: { x: 0.7, y: 0.5, width: 0.1, height: 0.1 },
      'arcade-screen': { x: 0.3, y: 0.4, width: 0.1, height: 0.1 },
    },
    depth: { kind: 'none' },
    manualLayers: [
      {
        id: 'back-layer',
        imageUrl: '/back.png',
        bounds: { x: 0.1, y: 0.1, width: 0.5, height: 0.5 },
        depth: 0.25,
        zOrder: 1,
      },
      {
        id: 'front-layer',
        imageUrl: '/front.png',
        bounds: { x: 0.2, y: 0.2, width: 0.2, height: 0.2 },
        depth: 0.9,
        zOrder: 5,
      },
    ],
  });

  if (!result.ok) {
    throw new Error('Expected valid manual layer fixture.');
  }

  return result.value.manualLayers;
};

describe('normalized parallax input', () => {
  it('maps the scene center to zero and clamps points outside the scene', () => {
    const bounds = { left: 100, top: 50, width: 400, height: 200 };

    expect(normalizePointerInput({ x: 300, y: 150 }, bounds)).toEqual({ x: 0, y: 0 });
    expect(normalizePointerInput({ x: 900, y: -100 }, bounds)).toEqual({ x: 1, y: 1 });
  });

  it('returns neutral input for unusable bounds', () => {
    expect(
      normalizePointerInput(
        { x: 10, y: 20 },
        { left: 0, top: 0, width: 0, height: 100 },
      ),
    ).toEqual({ x: 0, y: 0 });
  });
});

describe('bounded parallax math', () => {
  it('uses neutral midpoint depth and opposite signed extremes', () => {
    expect(signedDepth(0)).toBe(-1);
    expect(signedDepth(0.5)).toBe(0);
    expect(signedDepth(1)).toBe(1);
  });

  it('enforces the hard 0.02 per-axis limit for oversized inputs and configuration', () => {
    expect(calculateParallaxUvOffset({ x: 30, y: -40 }, 1, 5)).toEqual({
      x: 0.02,
      y: -0.02,
    });
  });
});

describe('shared depth resolution', () => {
  it('prefers the highest manual layer, then sampled depth, then neutral depth', () => {
    const layers = createLayers();
    const sample = vi.fn(() => 0.7);

    expect(resolveDepthAt({ x: 0.25, y: 0.25 }, layers, { sample })).toMatchObject({
      depth: 0.9,
      source: 'manual-layer',
      manualLayerId: layers[1]?.id,
    });
    expect(sample).not.toHaveBeenCalled();
    expect(resolveDepthAt({ x: 0.8, y: 0.8 }, layers, { sample })).toEqual({
      depth: 0.7,
      source: 'depth-map',
    });
    expect(resolveDepthAt({ x: 0.8, y: 0.8 }, layers)).toEqual({
      depth: 0.5,
      source: 'neutral',
    });
  });

  it('does not reorder or change manual-layer records while resolving depth', () => {
    const layers = createLayers();
    const snapshot = structuredClone(layers);

    resolveDepthAt({ x: 0.25, y: 0.25 }, layers);

    expect(layers).toEqual(snapshot);
    expect(layers.map(({ id }) => id)).toEqual(['back-layer', 'front-layer']);
  });
});
