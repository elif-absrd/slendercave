import { type CSSProperties, type ReactNode } from 'react';

import { ErrorBoundary } from '../../shared/components/ErrorFallback';
import {
  getSceneVisualFrame,
  type SceneViewportTransform,
} from '../model/viewportTransform';

export type StaticSceneFallbackProps = Readonly<{
  alt: string;
  imageUrl: string;
  transform: SceneViewportTransform;
}>;

/** Uses the shared cover transform so the static image and semantic hotspots stay aligned. */
export function StaticSceneFallback({
  alt,
  imageUrl,
  transform,
}: StaticSceneFallbackProps) {
  const frame = getSceneVisualFrame(transform);
  const style: CSSProperties = {
    left: frame.x,
    top: frame.y,
    width: frame.width,
    height: frame.height,
  };

  return (
    <img
      className="basement-canvas__static-fallback"
      src={imageUrl}
      alt={alt}
      style={style}
      draggable={false}
    />
  );
}

/** Explains the localized visual fallback while leaving the hotspot overlay mounted. */
export function SceneFeatureFallback(props: StaticSceneFallbackProps) {
  return (
    <>
      <StaticSceneFallback {...props} />
      <p className="basement-canvas__fallback-notice" role="status">
        The interactive room view is unavailable. A static room view is shown instead.
      </p>
    </>
  );
}

type SceneCanvasErrorBoundaryProps = Readonly<{
  children: ReactNode;
  fallback: ReactNode;
}>;

/** Limits WebGL render failures to the visual scene; sibling HTML controls remain mounted. */
export function SceneCanvasErrorBoundary({
  children,
  fallback,
}: SceneCanvasErrorBoundaryProps) {
  return (
    <ErrorBoundary
      diagnosticCode="SCENE_WEBGL_RENDER_FAILURE"
      fallback={() => fallback}
    >
      {children}
    </ErrorBoundary>
  );
}
