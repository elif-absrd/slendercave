import { render, waitFor } from '@testing-library/react';
import { useLoader } from '@react-three/fiber';
import { SRGBColorSpace, Texture, TextureLoader } from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@react-three/fiber', () => ({ useLoader: vi.fn() }));
vi.mock('../model/depthValidation', () => ({ validateDepthMap: vi.fn() }));

import { validateDepthMap } from '../model/depthValidation';
import {
  DEPTH_FRAGMENT_SHADER,
  ScenePlane,
} from './ScenePlane';

let loadedTexture: Texture;
let renderedTexture: Texture;
const useLoaderMock = vi.mocked(useLoader);
const validateDepthMapMock = vi.mocked(validateDepthMap);

describe('ScenePlane', () => {
  beforeEach(() => {
    useLoaderMock.mockReset();
    validateDepthMapMock.mockReset();
    validateDepthMapMock.mockResolvedValue({ kind: 'valid' });
    loadedTexture = new Texture();
    renderedTexture = new Texture();
    vi.spyOn(loadedTexture, 'clone').mockReturnValue(renderedTexture);
    useLoaderMock.mockReturnValue(loadedTexture);
  });

  it('keeps the prepared image on the exact static basic-material path when depth is none', () => {
    const dispose = vi.spyOn(renderedTexture, 'dispose');
    const { container, unmount } = render(
      <ScenePlane
        textureUrl="/scene/basement-room.png"
        width={1672}
        height={941}
        depth={{ kind: 'none' }}
        parallaxInput={{ x: 1, y: 1 }}
        maximumParallaxRatio={0.02}
      />,
    );

    expect(useLoader).toHaveBeenCalledOnce();
    expect(useLoader).toHaveBeenCalledWith(
      TextureLoader,
      '/scene/basement-room.png',
    );
    expect(loadedTexture.clone).toHaveBeenCalledOnce();
    expect(loadedTexture.colorSpace).toBe('');
    expect(renderedTexture.colorSpace).toBe(SRGBColorSpace);
    expect(container.querySelector('planegeometry')).toHaveAttribute(
      'args',
      '1672,941',
    );
    expect(container.querySelector('meshbasicmaterial')).toBeInTheDocument();
    expect(container.querySelector('shadermaterial')).not.toBeInTheDocument();

    unmount();
    expect(dispose).toHaveBeenCalledOnce();
  });

  it('loads configured depth data only after decoding and dimension validation', async () => {
    const roomSource = new Texture();
    const depthSource = new Texture();
    const roomClone = new Texture();
    const depthClone = new Texture();
    vi.spyOn(roomSource, 'clone').mockReturnValue(roomClone);
    vi.spyOn(depthSource, 'clone').mockReturnValue(depthClone);
    useLoaderMock.mockImplementation((_loader, url) =>
      url === '/scene/basement-depth.png' ? depthSource : roomSource,
    );

    const depth = {
      kind: 'production' as const,
      url: '/scene/basement-depth.png',
      expectedSize: { width: 1672, height: 941 },
    };
    const { container } = render(
      <ScenePlane
        textureUrl="/scene/basement-room.png"
        width={1672}
        height={941}
        depth={depth}
        parallaxInput={{ x: 4, y: -3 }}
        maximumParallaxRatio={1}
      />,
    );

    expect(container.querySelector('meshbasicmaterial')).toBeInTheDocument();
    expect(container.querySelector('shadermaterial')).not.toBeInTheDocument();

    await waitFor(() => {
      expect(container.querySelector('shadermaterial')).toBeInTheDocument();
    });

    expect(validateDepthMap).toHaveBeenCalledWith(depth);
    expect(useLoader).toHaveBeenCalledWith(
      TextureLoader,
      '/scene/basement-depth.png',
    );
    expect(container.querySelector('meshbasicmaterial')).not.toBeInTheDocument();
    expect(DEPTH_FRAGMENT_SHADER).toContain('texture2D(depthTexture, vUv)');
    expect(DEPTH_FRAGMENT_SHADER).toContain('clamp(vUv + uvOffset');
    expect(DEPTH_FRAGMENT_SHADER).toContain('vec2(-0.02)');
    expect(DEPTH_FRAGMENT_SHADER).toContain('vec2(0.02)');
  });

  it('keeps the static material when configured depth data is invalid', async () => {
    validateDepthMapMock.mockResolvedValue({
      kind: 'invalid',
      reason: 'dimension-mismatch',
    });

    const { container } = render(
      <ScenePlane
        textureUrl="/scene/basement-room.png"
        width={1672}
        height={941}
        depth={{
          kind: 'placeholder',
          url: '/scene/invalid-depth.png',
          expectedSize: { width: 1672, height: 941 },
        }}
      />,
    );

    await waitFor(() => expect(validateDepthMap).toHaveBeenCalledOnce());
    expect(container.querySelector('meshbasicmaterial')).toBeInTheDocument();
    expect(container.querySelector('shadermaterial')).not.toBeInTheDocument();
    expect(useLoader).not.toHaveBeenCalledWith(
      TextureLoader,
      '/scene/invalid-depth.png',
    );
  });

  it('keeps the static scene when a validated optional depth texture fails to load', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const roomSource = new Texture();
    const roomClone = new Texture();
    vi.spyOn(roomSource, 'clone').mockReturnValue(roomClone);
    useLoaderMock.mockImplementation((_loader, url) => {
      if (url === '/scene/broken-depth.png') {
        throw new Error('untrusted depth loader failure');
      }
      return roomSource;
    });

    const { container } = render(
      <ScenePlane
        textureUrl="/scene/basement-room.png"
        width={1672}
        height={941}
        depth={{
          kind: 'production',
          url: '/scene/broken-depth.png',
          expectedSize: { width: 1672, height: 941 },
        }}
      />,
    );

    await waitFor(() => {
      expect(useLoader).toHaveBeenCalledWith(
        TextureLoader,
        '/scene/broken-depth.png',
      );
    });
    expect(container.querySelector('meshbasicmaterial')).toBeInTheDocument();
    expect(container.querySelector('shadermaterial')).not.toBeInTheDocument();
  });
});
