import type { RequiredImageAsset } from '../../../assets/assetManifest';
import { assetManifest } from '../../../assets/assetManifest';
import type { RequiredResourceStatus } from './sceneTypes';

export type RequiredResourceDefinition = Readonly<{
  id: string;
  label: string;
  asset: RequiredImageAsset;
}>;

export type RequiredResourceLoader = (
  resource: RequiredResourceDefinition,
) => Promise<void>;

export type RequiredResourceFailure = Readonly<{
  resource: string;
  reason: string;
}>;

export const requiredResourceDefinitions: readonly RequiredResourceDefinition[] =
  Object.freeze([
    Object.freeze({
      id: 'main-scene',
      label: 'basement scene',
      asset: assetManifest.required.mainScene,
    }),
  ]);

export const getRequiredResourceProgress = (
  status: RequiredResourceStatus,
): number | undefined => {
  if (
    status.kind !== 'loading' ||
    !Number.isFinite(status.completed) ||
    status.total === undefined ||
    !Number.isFinite(status.total) ||
    !Number.isInteger(status.total) ||
    status.total <= 0
  ) {
    return undefined;
  }

  const ratio = Math.min(Math.max(status.completed / status.total, 0), 1);
  return Math.floor(ratio * 100);
};

export const loadRequiredImage: RequiredResourceLoader = (resource) =>
  new Promise((resolve, reject) => {
    const image = new Image();

    image.onload = () => {
      const { width, height } = resource.asset.expectedSize;
      if (image.naturalWidth !== width || image.naturalHeight !== height) {
        reject(
          new Error(
            `The image dimensions did not match the expected ${width} by ${height} pixels.`,
          ),
        );
        return;
      }

      resolve();
    };
    image.onerror = () => {
      reject(new Error('The image could not be loaded.'));
    };
    image.src = resource.asset.url;
  });

const failureReason = (cause: unknown): string =>
  cause instanceof Error && cause.message.trim().length > 0
    ? cause.message
    : 'The resource could not be loaded.';

export const loadRequiredResourceSet = async (
  resources: readonly RequiredResourceDefinition[],
  loader: RequiredResourceLoader,
  onCompleted: (completed: number, total: number) => void,
): Promise<RequiredResourceFailure | undefined> => {
  let completed = 0;

  try {
    await Promise.all(
      resources.map(async (resource) => {
        try {
          await loader(resource);
        } catch (cause) {
          throw {
            resource: resource.label,
            reason: failureReason(cause),
          } satisfies RequiredResourceFailure;
        }

        completed += 1;
        onCompleted(completed, resources.length);
      }),
    );
    return undefined;
  } catch (failure) {
    return failure as RequiredResourceFailure;
  }
};
