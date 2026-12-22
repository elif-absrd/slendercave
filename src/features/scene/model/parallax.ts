import type { Vector2 } from '../../shared/model';
import type { ManualLayer } from '../data/sceneConfig';

export const HARD_MAXIMUM_PARALLAX_RATIO = 0.02;
export const NEUTRAL_DEPTH = 0.5;

export type PointerBounds = Readonly<{
  left: number;
  top: number;
  width: number;
  height: number;
}>;

export type DepthField = Readonly<{
  sample: (point: Vector2) => number | null;
}>;

export type ResolvedDepth = Readonly<{
  depth: number;
  source: 'manual-layer' | 'depth-map' | 'neutral';
  manualLayerId?: ManualLayer['id'];
}>;

const clamp = (value: number, minimum: number, maximum: number): number =>
  Math.min(Math.max(value, minimum), maximum);

const finiteOrZero = (value: number): number => (Number.isFinite(value) ? value : 0);

export const clampParallaxInput = (input: Vector2): Vector2 =>
  Object.freeze({
    x: clamp(finiteOrZero(input.x), -1, 1),
    y: clamp(finiteOrZero(input.y), -1, 1),
  });

/** Converts a client-space pointer to centered WebGL-style coordinates. */
export const normalizePointerInput = (
  clientPoint: Vector2,
  bounds: PointerBounds,
): Vector2 => {
  if (
    !Number.isFinite(bounds.left) ||
    !Number.isFinite(bounds.top) ||
    !Number.isFinite(bounds.width) ||
    !Number.isFinite(bounds.height) ||
    bounds.width <= 0 ||
    bounds.height <= 0
  ) {
    return Object.freeze({ x: 0, y: 0 });
  }

  return clampParallaxInput({
    x: ((finiteOrZero(clientPoint.x) - bounds.left) / bounds.width) * 2 - 1,
    y: 1 - ((finiteOrZero(clientPoint.y) - bounds.top) / bounds.height) * 2,
  });
};

export const signedDepth = (depth: number): number =>
  clamp((Number.isFinite(depth) ? depth : NEUTRAL_DEPTH) * 2 - 1, -1, 1);

/**
 * Resolves the sampling offset used by both the depth shader and manual layers.
 * The hard cap is applied here even when an invalid caller-supplied limit is larger.
 */
export const calculateParallaxUvOffset = (
  input: Vector2,
  depth: number,
  requestedMaximumRatio: number,
): Vector2 => {
  const normalizedInput = clampParallaxInput(input);
  const maximumRatio = clamp(
    Number.isFinite(requestedMaximumRatio) ? requestedMaximumRatio : 0,
    0,
    HARD_MAXIMUM_PARALLAX_RATIO,
  );
  const depthFactor = signedDepth(depth);

  return Object.freeze({
    x: clamp(normalizedInput.x * depthFactor * maximumRatio, -HARD_MAXIMUM_PARALLAX_RATIO, HARD_MAXIMUM_PARALLAX_RATIO),
    y: clamp(normalizedInput.y * depthFactor * maximumRatio, -HARD_MAXIMUM_PARALLAX_RATIO, HARD_MAXIMUM_PARALLAX_RATIO),
  });
};

const containsPoint = (layer: ManualLayer, point: Vector2): boolean =>
  point.x >= layer.bounds.x &&
  point.x <= layer.bounds.x + layer.bounds.width &&
  point.y >= layer.bounds.y &&
  point.y <= layer.bounds.y + layer.bounds.height;

/**
 * Resolves manual-layer depth before sampled depth without sorting or changing
 * either the layer registry or records passed by future hotspot callers.
 */
export const resolveDepthAt = (
  point: Vector2,
  manualLayers: readonly ManualLayer[],
  depthField?: DepthField | null,
): ResolvedDepth => {
  let selectedLayer: ManualLayer | null = null;

  if (Number.isFinite(point.x) && Number.isFinite(point.y)) {
    for (const layer of manualLayers) {
      if (
        containsPoint(layer, point) &&
        (selectedLayer === null || layer.zOrder > selectedLayer.zOrder)
      ) {
        selectedLayer = layer;
      }
    }
  }

  if (selectedLayer !== null) {
    return Object.freeze({
      depth: selectedLayer.depth,
      source: 'manual-layer' as const,
      manualLayerId: selectedLayer.id,
    });
  }

  const sampledDepth = depthField?.sample(point);
  if (sampledDepth !== null && sampledDepth !== undefined && Number.isFinite(sampledDepth)) {
    return Object.freeze({
      depth: clamp(sampledDepth, 0, 1),
      source: 'depth-map' as const,
    });
  }

  return Object.freeze({ depth: NEUTRAL_DEPTH, source: 'neutral' as const });
};
