import { useLoader } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import { SRGBColorSpace, TextureLoader } from 'three';

import { ErrorBoundary } from '../../shared/components/ErrorFallback';
import type { Vector2 } from '../../shared/model';
import type { ManualLayer } from '../data/sceneConfig';
import { calculateParallaxUvOffset } from '../model/parallax';

export type ManualLayersProps = Readonly<{
  layers: readonly ManualLayer[];
  sceneWidth: number;
  sceneHeight: number;
  parallaxInput: Vector2;
  maximumParallaxRatio: number;
}>;

type ManualLayerPlaneProps = Readonly<{
  layer: ManualLayer;
  sceneWidth: number;
  sceneHeight: number;
  parallaxInput: Vector2;
  maximumParallaxRatio: number;
}>;

function ManualLayerPlane({
  layer,
  sceneWidth,
  sceneHeight,
  parallaxInput,
  maximumParallaxRatio,
}: ManualLayerPlaneProps) {
  const loadedTexture = useLoader(TextureLoader, layer.imageUrl);
  const texture = useMemo(() => {
    const clonedTexture = loadedTexture.clone();
    clonedTexture.colorSpace = SRGBColorSpace;
    clonedTexture.needsUpdate = true;
    return clonedTexture;
  }, [loadedTexture]);

  useEffect(() => () => texture.dispose(), [texture]);

  const offset = calculateParallaxUvOffset(
    parallaxInput,
    layer.depth,
    maximumParallaxRatio,
  );
  const width = layer.bounds.width * sceneWidth;
  const height = layer.bounds.height * sceneHeight;
  const centerX = (layer.bounds.x + layer.bounds.width / 2 - 0.5) * sceneWidth;
  const centerY = (0.5 - layer.bounds.y - layer.bounds.height / 2) * sceneHeight;

  return (
    <mesh
      position={[
        centerX - offset.x * sceneWidth,
        centerY - offset.y * sceneHeight,
        0.01,
      ]}
      renderOrder={layer.zOrder}
    >
      <planeGeometry args={[width, height]} />
      <meshBasicMaterial
        map={texture}
        transparent
        depthWrite={false}
        toneMapped={false}
      />
    </mesh>
  );
}

/** Renders configured cutouts without changing or reordering the source registry. */
export function ManualLayers(props: ManualLayersProps) {
  return props.layers.map((layer) => (
    <ErrorBoundary
      key={`${layer.id}:${layer.imageUrl}`}
      diagnosticCode="OPTIONAL_MANUAL_LAYER_LOAD_FAILURE"
      fallback={() => null}
    >
      <ManualLayerPlane
        layer={layer}
        sceneWidth={props.sceneWidth}
        sceneHeight={props.sceneHeight}
        parallaxInput={props.parallaxInput}
        maximumParallaxRatio={props.maximumParallaxRatio}
      />
    </ErrorBoundary>
  ));
}
