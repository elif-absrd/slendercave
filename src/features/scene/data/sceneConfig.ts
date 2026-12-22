import {
  BASEMENT_SCENE_HEIGHT,
  BASEMENT_SCENE_WIDTH,
  assetManifest,
  type DepthMapConfig,
  type ImageSize,
} from '../../../assets/assetManifest';
import {
  createIdentifier,
  createNormalizedRect,
  err,
  ok,
  type ManualLayerId,
  type NormalizedRect,
  type RectInput,
  type ValidationIssue,
  type ValidationPathSegment,
  type ValidationResult,
} from '../../shared/model';

export const SCENE_SOURCE_WIDTH = BASEMENT_SCENE_WIDTH;
export const SCENE_SOURCE_HEIGHT = BASEMENT_SCENE_HEIGHT;
export const MAXIMUM_PARALLAX_RATIO = 0.02;

export type SceneViewId = 'monitor' | 'arcade-screen';

export type { DepthMapConfig, ImageSize } from '../../../assets/assetManifest';

export type ManualLayer = Readonly<{
  id: ManualLayerId;
  imageUrl: string;
  bounds: NormalizedRect;
  depth: number;
  zOrder: number;
}>;

export type SceneConfig = Readonly<{
  sourceSize: ImageSize;
  sceneAlt: string;
  maximumParallaxRatio: number;
  minZoom: number;
  maxZoom: number;
  focusedViews: Readonly<Record<SceneViewId, NormalizedRect>>;
  manualLayers: readonly ManualLayer[];
  depth: DepthMapConfig;
}>;

export type DepthMapConfigInput =
  | Readonly<{ kind: 'none' }>
  | Readonly<{
      kind: 'placeholder' | 'production';
      url: string;
      expectedSize: ImageSize;
    }>;

export type ManualLayerInput = Readonly<{
  id: string;
  imageUrl: string;
  bounds: RectInput;
  depth: number;
  zOrder: number;
}>;

export type SceneConfigInput = Readonly<{
  sourceSize: ImageSize;
  sceneAlt: string;
  maximumParallaxRatio: number;
  minZoom: number;
  maxZoom: number;
  focusedViews: Readonly<Record<SceneViewId, RectInput>>;
  manualLayers: readonly ManualLayerInput[];
  depth: DepthMapConfigInput;
}>;

const validationIssue = (
  code: string,
  path: readonly ValidationPathSegment[],
  message: string,
  received: unknown,
): ValidationIssue => ({ code, path, message, received });

const validateImageSize = (
  value: ImageSize,
  path: readonly ValidationPathSegment[],
): ValidationResult<ImageSize> => {
  const issues: ValidationIssue[] = [];

  for (const field of ['width', 'height'] as const) {
    const dimension = value[field];
    if (!Number.isFinite(dimension)) {
      issues.push(
        validationIssue(
          'not-finite',
          [...path, field],
          'Image dimension must be a finite number.',
          dimension,
        ),
      );
    } else if (!Number.isInteger(dimension) || dimension <= 0) {
      issues.push(
        validationIssue(
          'invalid-image-dimension',
          [...path, field],
          'Image dimension must be a positive integer.',
          dimension,
        ),
      );
    }
  }

  return issues.length > 0
    ? err(issues)
    : ok(Object.freeze({ width: value.width, height: value.height }));
};

const validateDepthMap = (
  value: DepthMapConfigInput,
  path: readonly ValidationPathSegment[],
): ValidationResult<DepthMapConfig> => {
  if (value.kind === 'none') {
    return ok(Object.freeze({ kind: 'none' as const }));
  }

  const issues: ValidationIssue[] = [];
  const url = value.url.trim();
  const sizeResult = validateImageSize(value.expectedSize, [...path, 'expectedSize']);

  if (url.length === 0) {
    issues.push(
      validationIssue(
        'empty-depth-map-url',
        [...path, 'url'],
        'Depth map URL must not be empty.',
        value.url,
      ),
    );
  }

  if (!sizeResult.ok) {
    issues.push(...sizeResult.error);
  }

  if (issues.length > 0 || !sizeResult.ok) {
    return err(issues);
  }

  return ok(
    Object.freeze({
      kind: value.kind,
      url,
      expectedSize: sizeResult.value,
    }),
  );
};

const validateManualLayer = (
  value: ManualLayerInput,
  index: number,
): ValidationResult<ManualLayer> => {
  const path: readonly ValidationPathSegment[] = ['manualLayers', index];
  const issues: ValidationIssue[] = [];
  const idResult = createIdentifier(value.id, 'ManualLayer', [...path, 'id']);
  const boundsResult = createNormalizedRect(value.bounds, [...path, 'bounds']);
  const imageUrl = value.imageUrl.trim();

  if (!idResult.ok) {
    issues.push(...idResult.error);
  }

  if (imageUrl.length === 0) {
    issues.push(
      validationIssue(
        'empty-layer-image-url',
        [...path, 'imageUrl'],
        'Manual layer image URL must not be empty.',
        value.imageUrl,
      ),
    );
  }

  if (!boundsResult.ok) {
    issues.push(...boundsResult.error);
  }

  if (!Number.isFinite(value.depth)) {
    issues.push(
      validationIssue(
        'not-finite',
        [...path, 'depth'],
        'Manual layer depth must be a finite number.',
        value.depth,
      ),
    );
  }

  if (!Number.isFinite(value.zOrder)) {
    issues.push(
      validationIssue(
        'not-finite',
        [...path, 'zOrder'],
        'Manual layer z-order must be a finite number.',
        value.zOrder,
      ),
    );
  }

  if (issues.length > 0 || !idResult.ok || !boundsResult.ok) {
    return err(issues);
  }

  return ok(
    Object.freeze({
      id: idResult.value,
      imageUrl,
      bounds: Object.freeze(boundsResult.value),
      depth: value.depth,
      zOrder: value.zOrder,
    }),
  );
};

export const createSceneConfig = (
  value: SceneConfigInput,
): ValidationResult<SceneConfig> => {
  const issues: ValidationIssue[] = [];
  const sourceSizeResult = validateImageSize(value.sourceSize, ['sourceSize']);
  const monitorResult = createNormalizedRect(value.focusedViews.monitor, [
    'focusedViews',
    'monitor',
  ]);
  const arcadeResult = createNormalizedRect(value.focusedViews['arcade-screen'], [
    'focusedViews',
    'arcade-screen',
  ]);
  const depthResult = validateDepthMap(value.depth, ['depth']);
  const manualLayers: ManualLayer[] = [];

  if (!sourceSizeResult.ok) {
    issues.push(...sourceSizeResult.error);
  }

  if (value.sceneAlt.trim().length === 0) {
    issues.push(
      validationIssue(
        'empty-scene-alt',
        ['sceneAlt'],
        'Scene alternative text must not be empty.',
        value.sceneAlt,
      ),
    );
  }

  if (!Number.isFinite(value.maximumParallaxRatio)) {
    issues.push(
      validationIssue(
        'not-finite',
        ['maximumParallaxRatio'],
        'Maximum parallax ratio must be a finite number.',
        value.maximumParallaxRatio,
      ),
    );
  } else if (
    value.maximumParallaxRatio < 0 ||
    value.maximumParallaxRatio > MAXIMUM_PARALLAX_RATIO
  ) {
    issues.push(
      validationIssue(
        'parallax-out-of-range',
        ['maximumParallaxRatio'],
        `Maximum parallax ratio must be between 0 and ${MAXIMUM_PARALLAX_RATIO} inclusive.`,
        value.maximumParallaxRatio,
      ),
    );
  }

  if (!Number.isFinite(value.minZoom)) {
    issues.push(
      validationIssue('not-finite', ['minZoom'], 'Minimum zoom must be finite.', value.minZoom),
    );
  } else if (value.minZoom < 1) {
    issues.push(
      validationIssue(
        'zoom-out-of-range',
        ['minZoom'],
        'Minimum zoom must be at least 1.',
        value.minZoom,
      ),
    );
  }

  if (!Number.isFinite(value.maxZoom)) {
    issues.push(
      validationIssue('not-finite', ['maxZoom'], 'Maximum zoom must be finite.', value.maxZoom),
    );
  } else if (value.maxZoom < 1) {
    issues.push(
      validationIssue(
        'zoom-out-of-range',
        ['maxZoom'],
        'Maximum zoom must be at least 1.',
        value.maxZoom,
      ),
    );
  }

  if (
    Number.isFinite(value.minZoom) &&
    Number.isFinite(value.maxZoom) &&
    value.maxZoom < value.minZoom
  ) {
    issues.push(
      validationIssue(
        'invalid-zoom-range',
        ['maxZoom'],
        'Maximum zoom must be greater than or equal to minimum zoom.',
        value.maxZoom,
      ),
    );
  }

  if (!monitorResult.ok) {
    issues.push(...monitorResult.error);
  }

  if (!arcadeResult.ok) {
    issues.push(...arcadeResult.error);
  }

  for (const [index, layer] of value.manualLayers.entries()) {
    const layerResult = validateManualLayer(layer, index);
    if (layerResult.ok) {
      manualLayers.push(layerResult.value);
    } else {
      issues.push(...layerResult.error);
    }
  }

  if (!depthResult.ok) {
    issues.push(...depthResult.error);
  }

  if (
    issues.length > 0 ||
    !sourceSizeResult.ok ||
    !monitorResult.ok ||
    !arcadeResult.ok ||
    !depthResult.ok
  ) {
    return err(issues);
  }

  return ok(
    Object.freeze({
      sourceSize: sourceSizeResult.value,
      sceneAlt: value.sceneAlt.trim(),
      maximumParallaxRatio: value.maximumParallaxRatio,
      minZoom: value.minZoom,
      maxZoom: value.maxZoom,
      focusedViews: Object.freeze({
        monitor: Object.freeze(monitorResult.value),
        'arcade-screen': Object.freeze(arcadeResult.value),
      }),
      manualLayers: Object.freeze(manualLayers),
      depth: depthResult.value,
    }),
  );
};

const initialSceneConfigResult = createSceneConfig({
  sourceSize: assetManifest.required.mainScene.expectedSize,
  sceneAlt:
    'Warm industrial basement room with an arcade cabinet, basketball hoop, computer desk, seated person, dog, and chess table.',
  maximumParallaxRatio: MAXIMUM_PARALLAX_RATIO,
  minZoom: 1,
  maxZoom: 4,
  focusedViews: {
    monitor: { x: 0.727, y: 0.526, width: 0.055, height: 0.09 },
    'arcade-screen': { x: 0.315, y: 0.411, width: 0.083, height: 0.288 },
  },
  manualLayers: [],
  depth: assetManifest.optional.depthMap,
});

if (!initialSceneConfigResult.ok) {
  throw new Error(
    `Invalid initial scene configuration: ${initialSceneConfigResult.error
      .map(({ path, message }) => `${path.join('.')}: ${message}`)
      .join('; ')}`,
  );
}

export const sceneConfig: SceneConfig = initialSceneConfigResult.value;
