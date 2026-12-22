import { render } from '@testing-library/react';
import { useLoader } from '@react-three/fiber';
import { SRGBColorSpace, Texture } from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createSceneConfig } from '../data/sceneConfig';

vi.mock('@react-three/fiber', () => ({ useLoader: vi.fn() }));

import { ManualLayers } from './ManualLayers';

const useLoaderMock = vi.mocked(useLoader);

const createLayer = () => {
  const result = createSceneConfig({
    sourceSize: { width: 1672, height: 941 },
    sceneAlt: 'Test basement scene.',
    maximumParallaxRatio: 0.02,
    minZoom: 1,
    maxZoom: 4,
    focusedViews: {
      monitor: { x: 0.7, y: 0.5, width: 0.1, height: 0.1 },
      'arcade-screen': { x: 0.3, y: 0.4, width: 0.1, height: 0.1 },
    },
    depth: { kind: 'none' },
    manualLayers: [
      {
        id: 'foreground-layer',
        imageUrl: '/foreground.png',
        bounds: { x: 0.25, y: 0.25, width: 0.5, height: 0.5 },
        depth: 1,
        zOrder: 3,
      },
    ],
  });

  if (!result.ok || result.value.manualLayers[0] === undefined) {
    throw new Error('Expected valid manual layer fixture.');
  }

  return result.value.manualLayers[0];
};

describe('ManualLayers', () => {
  beforeEach(() => {
    useLoaderMock.mockReset();
  });

  it('renders configured normalized bounds and applies the shared bounded offset', () => {
    const sourceTexture = new Texture();
    const renderedTexture = new Texture();
    const dispose = vi.spyOn(renderedTexture, 'dispose');
    vi.spyOn(sourceTexture, 'clone').mockReturnValue(renderedTexture);
    useLoaderMock.mockReturnValue(sourceTexture);
    const layer = createLayer();

    const { container, unmount } = render(
      <ManualLayers
        layers={[layer]}
        sceneWidth={1000}
        sceneHeight={500}
        parallaxInput={{ x: 1, y: -1 }}
        maximumParallaxRatio={0.02}
      />,
    );

    expect(useLoader).toHaveBeenCalledWith(expect.any(Function), '/foreground.png');
    expect(renderedTexture.colorSpace).toBe(SRGBColorSpace);
    expect(container.querySelector('mesh')).toHaveAttribute('position', '-20,10,0.01');
    expect(container.querySelector('mesh')).toHaveAttribute('renderorder', '3');
    expect(container.querySelector('planegeometry')).toHaveAttribute('args', '500,250');
    expect(container.querySelector('meshbasicmaterial')).toBeInTheDocument();

    unmount();
    expect(dispose).toHaveBeenCalledOnce();
  });

  it('omits only the failed optional layer and keeps healthy layers rendered', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const sourceTexture = new Texture();
    vi.spyOn(sourceTexture, 'clone').mockReturnValue(new Texture());
    useLoaderMock.mockImplementation((_loader, url) => {
      if (url === '/broken.png') {
        throw new Error('untrusted optional layer failure');
      }
      return sourceTexture;
    });
    const result = createSceneConfig({
      sourceSize: { width: 1672, height: 941 },
      sceneAlt: 'Test basement scene.',
      maximumParallaxRatio: 0.02,
      minZoom: 1,
      maxZoom: 4,
      focusedViews: {
        monitor: { x: 0.7, y: 0.5, width: 0.1, height: 0.1 },
        'arcade-screen': { x: 0.3, y: 0.4, width: 0.1, height: 0.1 },
      },
      depth: { kind: 'none' },
      manualLayers: [
        {
          id: 'broken-layer',
          imageUrl: '/broken.png',
          bounds: { x: 0.1, y: 0.1, width: 0.2, height: 0.2 },
          depth: 0.5,
          zOrder: 1,
        },
        {
          id: 'healthy-layer',
          imageUrl: '/healthy.png',
          bounds: { x: 0.4, y: 0.4, width: 0.2, height: 0.2 },
          depth: 0.5,
          zOrder: 2,
        },
      ],
    });
    if (!result.ok) throw new Error('Expected valid manual-layer fixture.');

    const { container } = render(
      <ManualLayers
        layers={result.value.manualLayers}
        sceneWidth={1000}
        sceneHeight={500}
        parallaxInput={{ x: 0, y: 0 }}
        maximumParallaxRatio={0.02}
      />,
    );

    expect(container.querySelectorAll('mesh')).toHaveLength(1);
    expect(container.querySelector('mesh')).toHaveAttribute('renderorder', '2');
    expect(useLoader).toHaveBeenCalledWith(expect.any(Function), '/broken.png');
    expect(useLoader).toHaveBeenCalledWith(expect.any(Function), '/healthy.png');
  });
});
