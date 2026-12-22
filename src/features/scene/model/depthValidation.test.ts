import { describe, expect, it, vi } from 'vitest';

import type { DepthMapConfig } from '../../../assets/assetManifest';
import { validateDepthMap, type DepthImageFactory } from './depthValidation';

const configuredDepth: DepthMapConfig = {
  kind: 'production',
  url: '/scene/depth.png',
  expectedSize: { width: 1672, height: 941 },
};

const imageFactory = (
  width: number,
  height: number,
  decode: () => Promise<void> = async () => undefined,
): DepthImageFactory => () => ({
  complete: true,
  decode,
  naturalHeight: height,
  naturalWidth: width,
  onerror: null,
  onload: null,
  src: '',
});

describe('validateDepthMap', () => {
  it('accepts decoded depth data only when dimensions match metadata', async () => {
    await expect(
      validateDepthMap(configuredDepth, imageFactory(1672, 941)),
    ).resolves.toEqual({ kind: 'valid' });
  });

  it('rejects decoded depth data with mismatched dimensions', async () => {
    await expect(
      validateDepthMap(configuredDepth, imageFactory(836, 941)),
    ).resolves.toEqual({ kind: 'invalid', reason: 'dimension-mismatch' });
  });

  it('rejects depth data that cannot be decoded', async () => {
    await expect(
      validateDepthMap(
        configuredDepth,
        imageFactory(1672, 941, async () => {
          throw new Error('invalid image');
        }),
      ),
    ).resolves.toEqual({ kind: 'invalid', reason: 'decode-failed' });
  });

  it('selects missing-depth fallback without creating an image', async () => {
    const createImage = vi.fn<DepthImageFactory>();

    await expect(
      validateDepthMap({ kind: 'none' }, createImage),
    ).resolves.toEqual({ kind: 'invalid', reason: 'missing' });
    expect(createImage).not.toHaveBeenCalled();
  });
});
