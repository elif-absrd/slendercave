import type { DepthMapConfig, ImageSize } from '../../../assets/assetManifest';

export type DepthValidationResult =
  | Readonly<{ kind: 'valid' }>
  | Readonly<{
      kind: 'invalid';
      reason: 'missing' | 'decode-failed' | 'dimension-mismatch';
    }>;

type DecodableImage = Pick<
  HTMLImageElement,
  'complete' | 'decode' | 'naturalHeight' | 'naturalWidth' | 'onerror' | 'onload' | 'src'
>;

export type DepthImageFactory = () => DecodableImage;

const dimensionsMatch = (actual: ImageSize, expected: ImageSize): boolean =>
  actual.width === expected.width && actual.height === expected.height;

const decodeImage = async (image: DecodableImage, url: string): Promise<void> => {
  if (typeof image.decode === 'function') {
    image.src = url;
    await image.decode();
    return;
  }

  await new Promise<void>((resolve, reject) => {
    image.onload = () => resolve();
    image.onerror = () => reject(new Error('Depth image decoding failed.'));
    image.src = url;

    if (image.complete && image.naturalWidth > 0 && image.naturalHeight > 0) {
      resolve();
    }
  });
};

/** Decodes optional depth data before the renderer is allowed to select its shader. */
export const validateDepthMap = async (
  depth: DepthMapConfig,
  createImage: DepthImageFactory = () => new Image(),
): Promise<DepthValidationResult> => {
  if (depth.kind === 'none') {
    return Object.freeze({ kind: 'invalid', reason: 'missing' });
  }

  let image: DecodableImage;
  try {
    image = createImage();
    await decodeImage(image, depth.url);
  } catch {
    return Object.freeze({ kind: 'invalid', reason: 'decode-failed' });
  }

  if (
    !dimensionsMatch(
      { width: image.naturalWidth, height: image.naturalHeight },
      depth.expectedSize,
    )
  ) {
    return Object.freeze({ kind: 'invalid', reason: 'dimension-mismatch' });
  }

  return Object.freeze({ kind: 'valid' });
};
