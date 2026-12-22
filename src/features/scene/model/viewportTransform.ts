import type { NormalizedRect, Rect, Vector2 } from '../../shared/model';

export const MINIMUM_HIT_AREA_CSS_PX = 44;

export type CssPixelSize = Readonly<{
  width: number;
  height: number;
}>;

export type SceneFocus = Readonly<{
  target: NormalizedRect;
  minZoom: number;
  maxZoom: number;
}>;

/**
 * Shared CSS-pixel scene geometry for both the WebGL camera and HTML overlay.
 * WebGL device-pixel ratio deliberately does not participate in this contract.
 */
export type SceneViewportTransform = Readonly<{
  viewport: CssPixelSize;
  fittedScene: Rect;
  focusCenter: Vector2;
  zoom: number;
  parallaxPx: Vector2;
}>;

export type SceneViewportTransformInput = Readonly<{
  viewport: CssPixelSize;
  sourceSize: CssPixelSize;
  focus?: SceneFocus | null;
  parallaxPx?: Vector2;
}>;

export type ProjectedHotspot = Readonly<{
  visualBounds: Rect;
  hitArea: Rect;
  anchor: Vector2;
}>;

const freezeSize = (size: CssPixelSize): CssPixelSize =>
  Object.freeze({ width: size.width, height: size.height });

const freezeVector = (vector: Vector2): Vector2 =>
  Object.freeze({ x: vector.x, y: vector.y });

const freezeRect = (rect: Rect): Rect =>
  Object.freeze({ x: rect.x, y: rect.y, width: rect.width, height: rect.height });

const assertPositiveSize = (size: CssPixelSize, name: string): void => {
  if (!Number.isFinite(size.width) || size.width <= 0) {
    throw new RangeError(`${name} width must be a positive finite CSS-pixel value.`);
  }

  if (!Number.isFinite(size.height) || size.height <= 0) {
    throw new RangeError(`${name} height must be a positive finite CSS-pixel value.`);
  }
};

const assertFiniteVector = (vector: Vector2, name: string): void => {
  if (!Number.isFinite(vector.x) || !Number.isFinite(vector.y)) {
    throw new RangeError(`${name} must contain finite CSS-pixel values.`);
  }
};

const assertZoomRange = (minZoom: number, maxZoom: number): void => {
  if (!Number.isFinite(minZoom) || minZoom <= 0) {
    throw new RangeError('Minimum zoom must be a positive finite value.');
  }

  if (!Number.isFinite(maxZoom) || maxZoom < minZoom) {
    throw new RangeError('Maximum zoom must be finite and at least the minimum zoom.');
  }
};

const clamp = (value: number, minimum: number, maximum: number): number =>
  Math.min(Math.max(value, minimum), maximum);

export const fitSceneCover = (
  viewport: CssPixelSize,
  sourceSize: CssPixelSize,
): Rect => {
  assertPositiveSize(viewport, 'Viewport');
  assertPositiveSize(sourceSize, 'Scene source');

  const scale = Math.max(
    viewport.width / sourceSize.width,
    viewport.height / sourceSize.height,
  );
  const width = sourceSize.width * scale;
  const height = sourceSize.height * scale;

  return freezeRect({
    x: (viewport.width - width) / 2,
    y: (viewport.height - height) / 2,
    width,
    height,
  });
};

export const createSceneViewportTransform = ({
  viewport,
  sourceSize,
  focus = null,
  parallaxPx = { x: 0, y: 0 },
}: SceneViewportTransformInput): SceneViewportTransform => {
  const fittedScene = fitSceneCover(viewport, sourceSize);
  assertFiniteVector(parallaxPx, 'Parallax offset');

  let focusCenter: Vector2 = { x: 0.5, y: 0.5 };
  let zoom = 1;

  if (focus !== null) {
    assertZoomRange(focus.minZoom, focus.maxZoom);

    const targetWidthPx = fittedScene.width * focus.target.width;
    const targetHeightPx = fittedScene.height * focus.target.height;
    const requestedZoom = Math.min(
      viewport.width / targetWidthPx,
      viewport.height / targetHeightPx,
    );

    zoom = clamp(requestedZoom, focus.minZoom, focus.maxZoom);
    focusCenter = {
      x: focus.target.x + focus.target.width / 2,
      y: focus.target.y + focus.target.height / 2,
    };
  }

  return Object.freeze({
    viewport: freezeSize(viewport),
    fittedScene,
    focusCenter: freezeVector(focusCenter),
    zoom,
    parallaxPx: freezeVector(parallaxPx),
  });
};

export const interpolateSceneViewportTransform = (
  from: SceneViewportTransform,
  to: SceneViewportTransform,
  progress: number,
): SceneViewportTransform => {
  if (!Number.isFinite(progress)) {
    throw new RangeError('Transition progress must be finite.');
  }

  const amount = clamp(progress, 0, 1);
  const interpolate = (start: number, end: number): number =>
    start + (end - start) * amount;

  return Object.freeze({
    viewport: freezeSize({
      width: interpolate(from.viewport.width, to.viewport.width),
      height: interpolate(from.viewport.height, to.viewport.height),
    }),
    fittedScene: freezeRect({
      x: interpolate(from.fittedScene.x, to.fittedScene.x),
      y: interpolate(from.fittedScene.y, to.fittedScene.y),
      width: interpolate(from.fittedScene.width, to.fittedScene.width),
      height: interpolate(from.fittedScene.height, to.fittedScene.height),
    }),
    focusCenter: freezeVector({
      x: interpolate(from.focusCenter.x, to.focusCenter.x),
      y: interpolate(from.focusCenter.y, to.focusCenter.y),
    }),
    zoom: interpolate(from.zoom, to.zoom),
    parallaxPx: freezeVector({
      x: interpolate(from.parallaxPx.x, to.parallaxPx.x),
      y: interpolate(from.parallaxPx.y, to.parallaxPx.y),
    }),
  });
};

/** Returns the transformed full-scene rectangle shared by WebGL and image fallback renderers. */
export const getSceneVisualFrame = (
  transform: SceneViewportTransform,
): Rect => {
  const topLeft = projectScenePoint(transform, { x: 0, y: 0 });
  const bottomRight = projectScenePoint(transform, { x: 1, y: 1 });

  return freezeRect({
    x: topLeft.x,
    y: topLeft.y,
    width: bottomRight.x - topLeft.x,
    height: bottomRight.y - topLeft.y,
  });
};

export const projectScenePoint = (
  transform: SceneViewportTransform,
  normalizedPoint: Vector2,
): Vector2 => {
  assertFiniteVector(normalizedPoint, 'Normalized point');

  const focusX =
    transform.fittedScene.x + transform.focusCenter.x * transform.fittedScene.width;
  const focusY =
    transform.fittedScene.y + transform.focusCenter.y * transform.fittedScene.height;
  const sceneX =
    transform.fittedScene.x + normalizedPoint.x * transform.fittedScene.width;
  const sceneY =
    transform.fittedScene.y + normalizedPoint.y * transform.fittedScene.height;

  return freezeVector({
    x:
      transform.viewport.width / 2 +
      (sceneX - focusX) * transform.zoom +
      transform.parallaxPx.x,
    y:
      transform.viewport.height / 2 +
      (sceneY - focusY) * transform.zoom +
      transform.parallaxPx.y,
  });
};

/** Projects all four corners so callers do not depend on axis-aligned transform assumptions. */
export const projectSceneRect = (
  transform: SceneViewportTransform,
  normalizedRect: NormalizedRect,
): Rect => {
  const left = normalizedRect.x;
  const top = normalizedRect.y;
  const right = normalizedRect.x + normalizedRect.width;
  const bottom = normalizedRect.y + normalizedRect.height;
  const corners = [
    projectScenePoint(transform, { x: left, y: top }),
    projectScenePoint(transform, { x: right, y: top }),
    projectScenePoint(transform, { x: right, y: bottom }),
    projectScenePoint(transform, { x: left, y: bottom }),
  ];
  const xValues = corners.map(({ x }) => x);
  const yValues = corners.map(({ y }) => y);
  const minimumX = Math.min(...xValues);
  const maximumX = Math.max(...xValues);
  const minimumY = Math.min(...yValues);
  const maximumY = Math.max(...yValues);

  return freezeRect({
    x: minimumX,
    y: minimumY,
    width: maximumX - minimumX,
    height: maximumY - minimumY,
  });
};

export const projectHotspot = (
  transform: SceneViewportTransform,
  normalizedBounds: NormalizedRect,
  minimumHitAreaCssPx = MINIMUM_HIT_AREA_CSS_PX,
): ProjectedHotspot => {
  if (!Number.isFinite(minimumHitAreaCssPx) || minimumHitAreaCssPx <= 0) {
    throw new RangeError('Minimum hit area must be a positive finite CSS-pixel value.');
  }

  const visualBounds = projectSceneRect(transform, normalizedBounds);
  const anchor = freezeVector({
    x: visualBounds.x + visualBounds.width / 2,
    y: visualBounds.y + visualBounds.height / 2,
  });
  const hitWidth = Math.max(visualBounds.width, minimumHitAreaCssPx);
  const hitHeight = Math.max(visualBounds.height, minimumHitAreaCssPx);
  const hitArea = freezeRect({
    x: anchor.x - hitWidth / 2,
    y: anchor.y - hitHeight / 2,
    width: hitWidth,
    height: hitHeight,
  });

  return Object.freeze({ visualBounds, hitArea, anchor });
};
