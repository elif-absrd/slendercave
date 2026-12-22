import { describe, expect, it } from 'vitest';

import {
  BASEMENT_SCENE_HEIGHT,
  BASEMENT_SCENE_WIDTH,
  assetManifest,
  depthMapConfig,
  mainSceneAsset,
} from './assetManifest';

describe('asset manifest', () => {
  it('registers the prepared room scene as a required Vite asset', () => {
    expect(assetManifest.required.mainScene).toBe(mainSceneAsset);
    expect(mainSceneAsset).toEqual({
      kind: 'image',
      url: expect.stringContaining('basement-room'),
      expectedSize: {
        width: BASEMENT_SCENE_WIDTH,
        height: BASEMENT_SCENE_HEIGHT,
      },
    });
  });

  it('starts without an optional depth map so the scene uses its static fallback', () => {
    expect(assetManifest.optional.depthMap).toBe(depthMapConfig);
    expect(depthMapConfig).toEqual({ kind: 'none' });
  });

  it('exposes immutable manifest metadata', () => {
    expect(Object.isFrozen(assetManifest)).toBe(true);
    expect(Object.isFrozen(assetManifest.required)).toBe(true);
    expect(Object.isFrozen(assetManifest.optional)).toBe(true);
    expect(Object.isFrozen(mainSceneAsset)).toBe(true);
    expect(Object.isFrozen(mainSceneAsset.expectedSize)).toBe(true);
    expect(Object.isFrozen(depthMapConfig)).toBe(true);
  });
});
