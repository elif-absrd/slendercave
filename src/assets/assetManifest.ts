import basementRoomUrl from './scene/basement-room.png';

export const BASEMENT_SCENE_WIDTH = 1672;
export const BASEMENT_SCENE_HEIGHT = 941;

export type ImageSize = Readonly<{
  width: number;
  height: number;
}>;

export type RequiredImageAsset = Readonly<{
  kind: 'image';
  url: string;
  expectedSize: ImageSize;
}>;

export type DepthMapConfig =
  | Readonly<{ kind: 'none' }>
  | Readonly<{
      kind: 'placeholder' | 'production';
      url: string;
      expectedSize: ImageSize;
    }>;

export type AssetManifest = Readonly<{
  required: Readonly<{
    mainScene: RequiredImageAsset;
  }>;
  optional: Readonly<{
    depthMap: DepthMapConfig;
  }>;
}>;

const basementSceneSize: ImageSize = Object.freeze({
  width: BASEMENT_SCENE_WIDTH,
  height: BASEMENT_SCENE_HEIGHT,
});

export const mainSceneAsset: RequiredImageAsset = Object.freeze({
  kind: 'image',
  url: basementRoomUrl,
  expectedSize: basementSceneSize,
});

// Add a single static depth image import above and replace this record when an
// approved production depth map becomes available.
export const depthMapConfig: DepthMapConfig = Object.freeze({ kind: 'none' });

export const assetManifest: AssetManifest = Object.freeze({
  required: Object.freeze({
    mainScene: mainSceneAsset,
  }),
  optional: Object.freeze({
    depthMap: depthMapConfig,
  }),
});
