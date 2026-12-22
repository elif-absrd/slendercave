import { Canvas, useThree, type RootState } from '@react-three/fiber';
import {
  Suspense,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { OrthographicCamera } from 'three';

import { assetManifest } from '../../../assets/assetManifest';
import { useReducedMotion } from '../../shared/hooks/useReducedMotion';
import { hotspotRegistry } from '../data/hotspotRegistry';
import { sceneConfig } from '../data/sceneConfig';
import {
  getDeviceOrientationPermissionAdapter,
  type DeviceOrientationPermissionAdapter,
} from '../model/deviceOrientationPermission';
import { normalizePointerInput } from '../model/parallax';
import { ZERO_SCENE_INPUT, type SceneInputVector } from '../model/sceneInput';
import {
  selectActivateHotspot,
  selectCompleteViewTransition,
  selectOrientationMode,
  selectSceneTransition,
  selectSceneView,
  selectSetOrientationMode,
  selectSetReducedMotion,
} from '../model/sceneSelectors';
import { useSceneStore } from '../model/sceneStore';
import {
  createSceneViewportTransform,
  interpolateSceneViewportTransform,
  type CssPixelSize,
  type SceneViewportTransform,
} from '../model/viewportTransform';
import { DeviceOrientationControl } from './DeviceOrientationControl';
import {
  HotspotOverlay,
  type HotspotRegistrationHandler,
} from './HotspotOverlay';
import { ManualLayers } from './ManualLayers';
import { ScenePlane } from './ScenePlane';
import {
  SceneCanvasErrorBoundary,
  SceneFeatureFallback,
  StaticSceneFallback,
} from './StaticSceneFallback';

export type BasementCanvasProps = Readonly<{
  orientationAdapter?: DeviceOrientationPermissionAdapter;
  registerHotspot?: HotspotRegistrationHandler;
  onTransformChange?: (transform: SceneViewportTransform | null) => void;
}>;

type CameraFrameProps = Readonly<{
  width: number;
  height: number;
}>;

const FOCUS_TRANSITION_DURATION_MS = 360;

const clampProgress = (progress: number): number =>
  Math.min(Math.max(progress, 0), 1);

function CameraFrame({ width, height }: CameraFrameProps) {
  const set = useThree(({ set: updateThreeState }) => updateThreeState);
  const invalidate = useThree(({ invalidate: requestFrame }) => requestFrame);

  useLayoutEffect(() => {
    const camera = new OrthographicCamera(
      -width / 2,
      width / 2,
      height / 2,
      -height / 2,
      0.1,
      10,
    );
    camera.position.set(0, 0, 1);
    set({ camera });
    invalidate();
  }, [height, invalidate, set, width]);

  return null;
}

type DemandFrameInvalidatorProps = Readonly<{
  enabled: boolean;
  inputX: number;
  inputY: number;
}>;

function DemandFrameInvalidator({
  enabled,
  inputX,
  inputY,
}: DemandFrameInvalidatorProps) {
  const invalidate = useThree(({ invalidate: requestFrame }) => requestFrame);

  useEffect(() => {
    if (enabled) {
      invalidate();
    }
  }, [enabled, inputX, inputY, invalidate]);

  return null;
}

const readElementSize = (element: HTMLElement): CssPixelSize | null => {
  const { width, height } = element.getBoundingClientRect();

  if (width <= 0 || height <= 0) {
    return null;
  }

  return { width, height };
};

/**
 * Sizes the scene viewport inside the available frame.
 *
 * Frames wider than the artwork use the whole frame; the scene transform then
 * covers it, cropping a little from the top and bottom instead of showing
 * side bars. Narrower (portrait) frames keep the full artwork visible so no
 * hotspot is cropped off the sides.
 */
const fitSceneViewport = (
  frame: CssPixelSize,
  source: CssPixelSize,
): CssPixelSize => {
  if (frame.width / frame.height >= source.width / source.height) {
    return { width: frame.width, height: frame.height };
  }

  const scale = Math.min(
    frame.width / source.width,
    frame.height / source.height,
  );

  return {
    width: source.width * scale,
    height: source.height * scale,
  };
};

export function BasementCanvas({
  orientationAdapter,
  registerHotspot,
  onTransformChange,
}: BasementCanvasProps = {}) {
  const frameRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const webGlCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [viewport, setViewport] = useState<CssPixelSize | null>(null);
  const [webGlFailed, setWebGlFailed] = useState(false);
  const [pointerInput, setPointerInput] = useState<SceneInputVector>(ZERO_SCENE_INPUT);
  const [orientationInput, setOrientationInput] = useState<SceneInputVector | null>(null);
  const [focusAnimation, setFocusAnimation] = useState(
    () => ({ token: -1, progress: 0 }),
  );
  const activateHotspot = useSceneStore(selectActivateHotspot);
  const completeViewTransition = useSceneStore(selectCompleteViewTransition);
  const sceneTransition = useSceneStore(selectSceneTransition);
  const sceneView = useSceneStore(selectSceneView);
  const reducedMotion = useReducedMotion();
  const orientationMode = useSceneStore(selectOrientationMode);
  const setOrientationMode = useSceneStore(selectSetOrientationMode);
  const setReducedMotion = useSceneStore(selectSetReducedMotion);
  const adapter = useMemo(
    () => orientationAdapter ?? getDeviceOrientationPermissionAdapter(),
    [orientationAdapter],
  );
  const parallaxEnabled =
    !reducedMotion &&
    (sceneConfig.depth.kind !== 'none' || sceneConfig.manualLayers.length > 0);
  const parallaxInput =
    parallaxEnabled && orientationMode === 'active' && orientationInput !== null
      ? orientationInput
      : parallaxEnabled
        ? pointerInput
        : ZERO_SCENE_INPUT;

  useEffect(() => {
    setReducedMotion(reducedMotion);
  }, [reducedMotion, setReducedMotion]);

  const focusProgress =
    sceneView.kind === 'room'
      ? 0
      : sceneTransition.kind === 'pending'
        ? focusAnimation.token === sceneTransition.token
          ? focusAnimation.progress
          : 0
        : 1;

  useEffect(() => {
    if (sceneTransition.kind !== 'pending') {
      return;
    }

    let animationFrame = 0;
    let startedAt: number | null = null;
    const transitionToken = sceneTransition.token;

    const advanceTransition = (timestamp: number) => {
      startedAt ??= timestamp;
      const progress = clampProgress(
        (timestamp - startedAt) / FOCUS_TRANSITION_DURATION_MS,
      );
      setFocusAnimation({ token: transitionToken, progress });

      if (progress < 1) {
        animationFrame = window.requestAnimationFrame(advanceTransition);
      } else {
        completeViewTransition(transitionToken);
      }
    };

    animationFrame = window.requestAnimationFrame(advanceTransition);
    return () => window.cancelAnimationFrame(animationFrame);
  }, [completeViewTransition, sceneTransition]);

  useEffect(() => {
    const updateMode = (mode: ReturnType<typeof adapter.getMode>) => {
      setOrientationMode(mode);
      if (mode !== 'active') {
        setOrientationInput(null);
      }
    };

    updateMode(adapter.getMode());
    const unsubscribeMode = adapter.subscribeMode(updateMode);
    const unsubscribeInput = adapter.subscribeInput(setOrientationInput);

    return () => {
      unsubscribeInput();
      unsubscribeMode();
    };
  }, [adapter, setOrientationMode]);

  const requestOrientationAccess = useCallback(() => {
    void adapter.requestPermission()
      .then(setOrientationMode)
      .catch(() => setOrientationMode('unavailable'));
  }, [adapter, setOrientationMode]);

  const handleWebGlFailure = useCallback((event?: Event) => {
    event?.preventDefault();
    setWebGlFailed(true);
  }, []);

  const handleCanvasCreated = useCallback(
    (state: RootState) => {
      webGlCanvasRef.current?.removeEventListener(
        'webglcontextlost',
        handleWebGlFailure,
      );
      webGlCanvasRef.current = state.gl.domElement;
      webGlCanvasRef.current.addEventListener(
        'webglcontextlost',
        handleWebGlFailure,
      );
    },
    [handleWebGlFailure],
  );

  useEffect(
    () => () => {
      webGlCanvasRef.current?.removeEventListener(
        'webglcontextlost',
        handleWebGlFailure,
      );
      webGlCanvasRef.current = null;
    },
    [handleWebGlFailure],
  );

  useLayoutEffect(() => {
    const frame = frameRef.current;
    if (frame === null) {
      return;
    }

    const updateViewport = (frameSize: CssPixelSize | null) => {
      if (frameSize === null) {
        return;
      }

      const nextSize = fitSceneViewport(frameSize, sceneConfig.sourceSize);
      setViewport((currentSize) =>
        currentSize?.width === nextSize.width && currentSize.height === nextSize.height
          ? currentSize
          : nextSize,
      );
    };

    updateViewport(readElementSize(frame));

    const observer = new ResizeObserver(([entry]) => {
      if (entry === undefined) {
        return;
      }

      updateViewport({
        width: entry.contentRect.width,
        height: entry.contentRect.height,
      });
    });

    observer.observe(frame);
    return () => observer.disconnect();
  }, []);

  const transform = useMemo(() => {
    if (viewport === null) {
      return null;
    }

    const roomTransform = createSceneViewportTransform({
      viewport,
      sourceSize: sceneConfig.sourceSize,
    });

    if (sceneView.kind === 'room') {
      return roomTransform;
    }

    const focusedTransform = createSceneViewportTransform({
      viewport,
      sourceSize: sceneConfig.sourceSize,
      focus: {
        target: sceneConfig.focusedViews[sceneView.viewId],
        minZoom: sceneConfig.minZoom,
        maxZoom: sceneConfig.maxZoom,
      },
    });
    return interpolateSceneViewportTransform(
      roomTransform,
      focusedTransform,
      focusProgress,
    );
  }, [focusProgress, sceneView, viewport]);

  useEffect(() => {
    onTransformChange?.(transform);
  }, [onTransformChange, transform]);

  const updatePointerInput = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      if (!parallaxEnabled || transform === null) {
        return;
      }

      const bounds = event.currentTarget.getBoundingClientRect();
      setPointerInput(
        normalizePointerInput(
          { x: event.clientX, y: event.clientY },
          {
            left: bounds.left + transform.fittedScene.x,
            top: bounds.top + transform.fittedScene.y,
            width: transform.fittedScene.width,
            height: transform.fittedScene.height,
          },
        ),
      );
    },
    [parallaxEnabled, transform],
  );

  const resetPointerInput = useCallback(() => {
    setPointerInput(ZERO_SCENE_INPUT);
  }, []);

  const sceneGroupTransform = {
    position: [
      transform === null
        ? 0
        : -(transform.focusCenter.x - 0.5) *
          transform.fittedScene.width *
          transform.zoom,
      transform === null
        ? 0
        : (transform.focusCenter.y - 0.5) *
          transform.fittedScene.height *
          transform.zoom,
      0,
    ] as const,
    scale: [
      transform?.zoom ?? 1,
      transform?.zoom ?? 1,
      1,
    ] as const,
  };

  const staticFallback =
    transform === null ? null : (
      <SceneFeatureFallback
        alt={sceneConfig.sceneAlt}
        imageUrl={assetManifest.required.mainScene.url}
        transform={transform}
      />
    );

  return (
    <div ref={frameRef} className="basement-canvas">
      <div
        ref={containerRef}
        className="basement-canvas__viewport"
        style={{
          width: viewport?.width ?? '100%',
          height: viewport?.height ?? '100%',
        }}
        onPointerMove={updatePointerInput}
        onPointerLeave={resetPointerInput}
      >
        {transform === null ? null : (
          <StaticSceneFallback
            alt=""
            imageUrl={assetManifest.required.mainScene.url}
            transform={transform}
          />
        )}
        <DeviceOrientationControl
          mode={orientationMode}
          onRequestAccess={requestOrientationAccess}
        />
        {transform === null ? null : (
          <>
            {webGlFailed ? (
              staticFallback
            ) : (
              <SceneCanvasErrorBoundary fallback={staticFallback}>
                <Canvas
                  orthographic
                  frameloop="demand"
                  role="img"
                  aria-label={sceneConfig.sceneAlt}
                  fallback={staticFallback}
                  onCreated={handleCanvasCreated}
                  camera={{
                    left: -transform.viewport.width / 2,
                    right: transform.viewport.width / 2,
                    top: transform.viewport.height / 2,
                    bottom: -transform.viewport.height / 2,
                    near: 0.1,
                    far: 10,
                    position: [0, 0, 1],
                  }}
                >
                  <CameraFrame
                    width={transform.viewport.width}
                    height={transform.viewport.height}
                  />
                  <DemandFrameInvalidator
                    enabled={parallaxEnabled}
                    inputX={parallaxInput.x}
                    inputY={parallaxInput.y}
                  />
                  <Suspense fallback={null}>
                    <group
                      {...(sceneGroupTransform?.position === undefined
                        ? {}
                        : { position: sceneGroupTransform.position })}
                      {...(sceneGroupTransform?.scale === undefined
                        ? {}
                        : { scale: sceneGroupTransform.scale })}
                    >
                      <ScenePlane
                        textureUrl={assetManifest.required.mainScene.url}
                        width={transform.fittedScene.width}
                        height={transform.fittedScene.height}
                        depth={sceneConfig.depth}
                        parallaxInput={parallaxInput}
                        maximumParallaxRatio={sceneConfig.maximumParallaxRatio}
                      />
                      <ManualLayers
                        layers={sceneConfig.manualLayers}
                        sceneWidth={transform.fittedScene.width}
                        sceneHeight={transform.fittedScene.height}
                        parallaxInput={parallaxInput}
                        maximumParallaxRatio={sceneConfig.maximumParallaxRatio}
                      />
                    </group>
                  </Suspense>
                </Canvas>
              </SceneCanvasErrorBoundary>
            )}
            <HotspotOverlay
              registry={hotspotRegistry}
              transform={transform}
              onActivate={activateHotspot}
              {...(registerHotspot === undefined ? {} : { registerHotspot })}
            />
          </>
        )}
      </div>
    </div>
  );
}
