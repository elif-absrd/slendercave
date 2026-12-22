import { useLoader } from '@react-three/fiber';
import { useEffect, useMemo, useState } from 'react';
import {
  SRGBColorSpace,
  Texture,
  TextureLoader,
  Vector2 as ThreeVector2,
} from 'three';

import type { DepthMapConfig } from '../../../assets/assetManifest';
import { ErrorBoundary } from '../../shared/components/ErrorFallback';
import type { Vector2 } from '../../shared/model';
import { validateDepthMap } from '../model/depthValidation';
import {
  HARD_MAXIMUM_PARALLAX_RATIO,
  clampParallaxInput,
} from '../model/parallax';

const STATIC_DEPTH_CONFIG: DepthMapConfig = Object.freeze({ kind: 'none' });
const ZERO_INPUT: Vector2 = Object.freeze({ x: 0, y: 0 });

export const DEPTH_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;

  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const DEPTH_FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D roomTexture;
  uniform sampler2D depthTexture;
  uniform vec2 parallaxInput;
  uniform float maximumUvOffset;
  varying vec2 vUv;

  #include <colorspace_pars_fragment>

  void main() {
    vec2 boundedInput = clamp(parallaxInput, vec2(-1.0), vec2(1.0));
    float boundedMaximum = clamp(maximumUvOffset, 0.0, 0.02);
    float sampledDepth = clamp(texture2D(depthTexture, vUv).r, 0.0, 1.0);
    float signedDepth = sampledDepth * 2.0 - 1.0;
    vec2 uvOffset = clamp(
      boundedInput * signedDepth * boundedMaximum,
      vec2(-0.02),
      vec2(0.02)
    );
    vec2 sampleUv = clamp(vUv + uvOffset, vec2(0.0), vec2(1.0));

    gl_FragColor = texture2D(roomTexture, sampleUv);
    #include <colorspace_fragment>
  }
`;

export type ScenePlaneProps = Readonly<{
  textureUrl: string;
  width: number;
  height: number;
  depth?: DepthMapConfig;
  parallaxInput?: Vector2;
  maximumParallaxRatio?: number;
}>;

const useClonedTexture = (textureUrl: string, colorTexture: boolean): Texture => {
  const loadedTexture = useLoader(TextureLoader, textureUrl);
  const texture = useMemo(() => {
    const clonedTexture = loadedTexture.clone();
    if (colorTexture) {
      clonedTexture.colorSpace = SRGBColorSpace;
    }
    clonedTexture.needsUpdate = true;
    return clonedTexture;
  }, [colorTexture, loadedTexture]);

  useEffect(() => () => texture.dispose(), [texture]);
  return texture;
};

type SizedPlaneProps = Pick<ScenePlaneProps, 'textureUrl' | 'width' | 'height'>;

/** Keeps the no-depth path byte-for-byte equivalent to the original basic material. */
function StaticScenePlane({ textureUrl, width, height }: SizedPlaneProps) {
  const roomTexture = useClonedTexture(textureUrl, true);

  return (
    <mesh position={[0, 0, 0]}>
      <planeGeometry args={[width, height]} />
      <meshBasicMaterial map={roomTexture} toneMapped={false} />
    </mesh>
  );
}

type DepthMappedScenePlaneProps = SizedPlaneProps &
  Readonly<{
    depthUrl: string;
    parallaxInput: Vector2;
    maximumParallaxRatio: number;
  }>;

function DepthMappedScenePlane({
  textureUrl,
  depthUrl,
  width,
  height,
  parallaxInput,
  maximumParallaxRatio,
}: DepthMappedScenePlaneProps) {
  const roomTexture = useClonedTexture(textureUrl, true);
  const depthTexture = useClonedTexture(depthUrl, false);
  const boundedInput = clampParallaxInput(parallaxInput);
  const boundedMaximum = Math.min(
    Math.max(Number.isFinite(maximumParallaxRatio) ? maximumParallaxRatio : 0, 0),
    HARD_MAXIMUM_PARALLAX_RATIO,
  );
  const uniforms = useMemo(
    () => ({
      roomTexture: { value: roomTexture },
      depthTexture: { value: depthTexture },
      parallaxInput: {
        value: new ThreeVector2(boundedInput.x, boundedInput.y),
      },
      maximumUvOffset: { value: boundedMaximum },
    }),
    [
      boundedInput.x,
      boundedInput.y,
      boundedMaximum,
      depthTexture,
      roomTexture,
    ],
  );

  return (
    <mesh position={[0, 0, 0]}>
      <planeGeometry args={[width, height]} />
      <shaderMaterial
        uniforms={uniforms}
        vertexShader={DEPTH_VERTEX_SHADER}
        fragmentShader={DEPTH_FRAGMENT_SHADER}
        toneMapped={false}
      />
    </mesh>
  );
}

/** Selects the exact static material until configured depth data decodes and matches the scene. */
export function ScenePlane({
  textureUrl,
  width,
  height,
  depth = STATIC_DEPTH_CONFIG,
  parallaxInput = ZERO_INPUT,
  maximumParallaxRatio = 0,
}: ScenePlaneProps) {
  const [validatedDepth, setValidatedDepth] = useState<DepthMapConfig | null>(null);

  useEffect(() => {
    let current = true;

    if (depth.kind === 'none') {
      return () => {
        current = false;
      };
    }

    void validateDepthMap(depth).then((result) => {
      if (current && result.kind === 'valid') {
        setValidatedDepth(depth);
      }
    });

    return () => {
      current = false;
    };
  }, [depth]);

  const usableDepth =
    depth.kind !== 'none' && validatedDepth === depth
      ? validatedDepth
      : STATIC_DEPTH_CONFIG;

  if (usableDepth.kind === 'none') {
    return <StaticScenePlane textureUrl={textureUrl} width={width} height={height} />;
  }

  return (
    <ErrorBoundary
      key={usableDepth.url}
      diagnosticCode="OPTIONAL_DEPTH_MAP_LOAD_FAILURE"
      fallback={() => (
        <StaticScenePlane textureUrl={textureUrl} width={width} height={height} />
      )}
    >
      <DepthMappedScenePlane
        textureUrl={textureUrl}
        depthUrl={usableDepth.url}
        width={width}
        height={height}
        parallaxInput={parallaxInput}
        maximumParallaxRatio={maximumParallaxRatio}
      />
    </ErrorBoundary>
  );
}
