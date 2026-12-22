import { describe, expect, it } from 'vitest';

import { createNormalizedRect, type NormalizedRect } from '../../shared/model';
import {
  createSceneViewportTransform,
  fitSceneCover,
  getSceneVisualFrame,
  interpolateSceneViewportTransform,
  MINIMUM_HIT_AREA_CSS_PX,
  projectHotspot,
  projectScenePoint,
  projectSceneRect,
} from './viewportTransform';

const normalizedRect = (
  x: number,
  y: number,
  width: number,
  height: number,
): NormalizedRect => {
  const result = createNormalizedRect({ x, y, width, height });
  if (!result.ok) throw new Error('Invalid normalized rectangle test fixture.');
  return result.value;
};

describe('fitSceneCover', () => {
  it('crops horizontally while preserving a wide source aspect ratio', () => {
    expect(fitSceneCover({ width: 1000, height: 1000 }, { width: 2000, height: 1000 })).toEqual({
      x: -500,
      y: 0,
      width: 2000,
      height: 1000,
    });
  });

  it('crops vertically while preserving a tall source aspect ratio', () => {
    expect(fitSceneCover({ width: 1000, height: 500 }, { width: 1000, height: 1000 })).toEqual({
      x: 0,
      y: -250,
      width: 1000,
      height: 1000,
    });
  });

  it.each([
    ['desktop', { width: 1920, height: 987 }],
    ['tablet', { width: 1024, height: 768 }],
    ['portrait phone', { width: 390, height: 844 }],
  ])('covers a %s viewport without bars or distortion', (_name, viewport) => {
    const source = { width: 1672, height: 941 };
    const fitted = fitSceneCover(viewport, source);

    expect(fitted.x).toBeLessThanOrEqual(0);
    expect(fitted.y).toBeLessThanOrEqual(0);
    expect(fitted.x + fitted.width).toBeGreaterThanOrEqual(viewport.width);
    expect(fitted.y + fitted.height).toBeGreaterThanOrEqual(viewport.height);
    expect(fitted.width / fitted.height).toBeCloseTo(source.width / source.height);
  });

  it('rejects non-positive viewport or source dimensions', () => {
    expect(() => fitSceneCover({ width: 0, height: 500 }, { width: 1000, height: 500 })).toThrow(
      RangeError,
    );
    expect(() => fitSceneCover({ width: 1000, height: 500 }, { width: 1000, height: NaN })).toThrow(
      RangeError,
    );
  });
});

describe('createSceneViewportTransform', () => {
  it('calculates focused zoom, clamps it, and centers the focus target', () => {
    const target = normalizedRect(0.1, 0.2, 0.2, 0.2);
    const transform = createSceneViewportTransform({
      viewport: { width: 1000, height: 500 },
      sourceSize: { width: 1000, height: 500 },
      focus: { target, minZoom: 1, maxZoom: 4 },
      parallaxPx: { x: 12, y: -8 },
    });

    expect(transform.zoom).toBe(4);
    expect(transform.focusCenter.x).toBeCloseTo(0.2);
    expect(transform.focusCenter.y).toBeCloseTo(0.3);
    expect(projectScenePoint(transform, transform.focusCenter)).toEqual({ x: 512, y: 242 });
  });

  it('uses the configured minimum zoom when the target would request less', () => {
    const transform = createSceneViewportTransform({
      viewport: { width: 1000, height: 500 },
      sourceSize: { width: 1000, height: 500 },
      focus: {
        target: normalizedRect(0, 0, 1, 1),
        minZoom: 1.5,
        maxZoom: 4,
      },
    });

    expect(transform.zoom).toBe(1.5);
  });

  it('interpolates the cover transform and exposes the resulting full-scene frame', () => {
    const room = createSceneViewportTransform({
      viewport: { width: 1000, height: 500 },
      sourceSize: { width: 1000, height: 500 },
    });
    const focused = createSceneViewportTransform({
      viewport: { width: 1000, height: 500 },
      sourceSize: { width: 1000, height: 500 },
      focus: {
        target: normalizedRect(0.7, 0.5, 0.1, 0.1),
        minZoom: 1,
        maxZoom: 4,
      },
    });

    const halfway = interpolateSceneViewportTransform(room, focused, 0.5);

    expect(halfway.zoom).toBe(2.5);
    expect(halfway.focusCenter).toEqual({ x: 0.625, y: 0.525 });
    expect(getSceneVisualFrame(halfway)).toEqual({
      x: -1062.5,
      y: -406.25,
      width: 2500,
      height: 1250,
    });
    expect(interpolateSceneViewportTransform(room, focused, -1)).toEqual(room);
    expect(interpolateSceneViewportTransform(room, focused, 2)).toEqual(focused);
    expect(() => interpolateSceneViewportTransform(room, focused, NaN)).toThrow(
      RangeError,
    );
  });

  it('returns one deeply immutable CSS-pixel geometry value', () => {
    const transform = createSceneViewportTransform({
      viewport: { width: 800, height: 600 },
      sourceSize: { width: 1600, height: 900 },
    });

    expect(Object.isFrozen(transform)).toBe(true);
    expect(Object.isFrozen(transform.viewport)).toBe(true);
    expect(Object.isFrozen(transform.fittedScene)).toBe(true);
    expect(Object.isFrozen(transform.focusCenter)).toBe(true);
    expect(Object.isFrozen(transform.parallaxPx)).toBe(true);
  });

  it('does not read WebGL device-pixel ratio when calculating CSS geometry', () => {
    const originalDevicePixelRatio = window.devicePixelRatio;
    Object.defineProperty(window, 'devicePixelRatio', { configurable: true, value: 1 });
    const atOne = createSceneViewportTransform({
      viewport: { width: 800, height: 600 },
      sourceSize: { width: 1600, height: 900 },
    });

    Object.defineProperty(window, 'devicePixelRatio', { configurable: true, value: 3 });
    const atThree = createSceneViewportTransform({
      viewport: { width: 800, height: 600 },
      sourceSize: { width: 1600, height: 900 },
    });
    Object.defineProperty(window, 'devicePixelRatio', {
      configurable: true,
      value: originalDevicePixelRatio,
    });

    expect(atThree).toEqual(atOne);
  });

  it('rejects invalid zoom ranges and non-finite parallax offsets', () => {
    const target = normalizedRect(0.1, 0.1, 0.2, 0.2);

    expect(() =>
      createSceneViewportTransform({
        viewport: { width: 800, height: 600 },
        sourceSize: { width: 1600, height: 900 },
        focus: { target, minZoom: 2, maxZoom: 1 },
      }),
    ).toThrow(RangeError);
    expect(() =>
      createSceneViewportTransform({
        viewport: { width: 800, height: 600 },
        sourceSize: { width: 1600, height: 900 },
        parallaxPx: { x: Number.POSITIVE_INFINITY, y: 0 },
      }),
    ).toThrow(RangeError);
  });
});

describe('scene and hotspot projection', () => {
  const transform = createSceneViewportTransform({
    viewport: { width: 1000, height: 1000 },
    sourceSize: { width: 2000, height: 1000 },
    parallaxPx: { x: 10, y: -5 },
  });

  it('applies cover cropping and parallax to normalized scene points', () => {
    expect(projectScenePoint(transform, { x: 0, y: 0 })).toEqual({ x: -490, y: -5 });
    expect(projectScenePoint(transform, { x: 1, y: 1 })).toEqual({ x: 1510, y: 995 });
  });

  it('projects all four normalized rectangle corners into a CSS-pixel bounding box', () => {
    const bounds = normalizedRect(0.2, 0.1, 0.3, 0.4);

    expect(projectSceneRect(transform, bounds)).toEqual({
      x: -90,
      y: 95,
      width: 600,
      height: 400,
    });
  });

  it('expands small hit areas to 44 by 44 without moving the visual anchor', () => {
    const bounds = normalizedRect(0.2, 0.1, 0.01, 0.02);
    const projection = projectHotspot(transform, bounds);

    expect(projection.visualBounds).toEqual({ x: -90, y: 95, width: 20, height: 20 });
    expect(projection.anchor).toEqual({ x: -80, y: 105 });
    expect(projection.hitArea).toEqual({
      x: -102,
      y: 83,
      width: MINIMUM_HIT_AREA_CSS_PX,
      height: MINIMUM_HIT_AREA_CSS_PX,
    });
    expect(Object.isFrozen(projection)).toBe(true);
    expect(Object.isFrozen(projection.hitArea)).toBe(true);
  });

  it('does not shrink visual bounds that already exceed the minimum hit area', () => {
    const bounds = normalizedRect(0.2, 0.1, 0.3, 0.4);
    const projection = projectHotspot(transform, bounds);

    expect(projection.hitArea).toEqual(projection.visualBounds);
  });

  it('rejects a non-positive minimum hit area', () => {
    expect(() => projectHotspot(transform, normalizedRect(0, 0, 0.1, 0.1), 0)).toThrow(
      RangeError,
    );
  });
});
