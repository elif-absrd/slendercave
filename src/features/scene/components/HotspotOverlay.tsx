import {
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent,
  type PointerEvent,
} from 'react';

import type { HotspotId } from '../../shared/model';
import type { HotspotDefinition } from '../model/hotspot';
import type { InputMethod } from '../model/sceneTypes';
import {
  projectHotspot,
  type SceneViewportTransform,
} from '../model/viewportTransform';

export type HotspotActivationHandler = (
  id: HotspotId,
  method: InputMethod,
) => void;

export type HotspotRegistrationHandler = (
  id: HotspotId,
  element: HTMLButtonElement | null,
) => void;

export type HotspotOverlayProps = Readonly<{
  registry: readonly HotspotDefinition[];
  transform: SceneViewportTransform;
  onActivate: HotspotActivationHandler;
  registerHotspot?: HotspotRegistrationHandler;
}>;

const projectedStyles = (
  transform: SceneViewportTransform,
  hotspot: HotspotDefinition,
): Readonly<{ hitArea: CSSProperties; visualBounds: CSSProperties }> => {
  const { hitArea, visualBounds } = projectHotspot(transform, hotspot.bounds);

  return {
    hitArea: {
      left: hitArea.x,
      top: hitArea.y,
      width: hitArea.width,
      height: hitArea.height,
    },
    visualBounds: {
      left: visualBounds.x - hitArea.x,
      top: visualBounds.y - hitArea.y,
      width: visualBounds.width,
      height: visualBounds.height,
    },
  };
};

const inputMethodFromPointer = (event: PointerEvent<HTMLButtonElement>): InputMethod =>
  event.pointerType === 'touch' ? 'touch' : 'pointer';

/**
 * Projects the typed registry into semantic controls. Target interpretation remains
 * in the scene store, where dispatch switches on HotspotTarget.kind rather than IDs.
 */
export function HotspotOverlay({
  registry,
  transform,
  onActivate,
  registerHotspot,
}: HotspotOverlayProps) {
  const lastPointerMethod = useRef<InputMethod>('pointer');
  const [hoveredHotspotId, setHoveredHotspotId] = useState<HotspotId | null>(null);
  const [focusedHotspotId, setFocusedHotspotId] = useState<HotspotId | null>(null);

  const handleClick = (
    event: MouseEvent<HTMLButtonElement>,
    hotspot: HotspotDefinition,
  ) => {
    const method = event.detail === 0 ? 'keyboard' : lastPointerMethod.current;
    onActivate(hotspot.id, method);
  };

  return (
    <div className="hotspot-overlay" role="group" aria-label="Room interactions">
      {registry.map((hotspot) => {
        const styles = projectedStyles(transform, hotspot);
        const showVisualLabel =
          hoveredHotspotId === hotspot.id || focusedHotspotId === hotspot.id;

        return (
          <button
            ref={(element) => registerHotspot?.(hotspot.id, element)}
            key={hotspot.id}
            type="button"
            className="hotspot-overlay__button"
            aria-label={hotspot.label}
            style={styles.hitArea}
            data-hotspot-id={hotspot.id}
            data-availability={hotspot.availability}
            disabled={hotspot.availability === 'disabled'}
            onPointerEnter={() => setHoveredHotspotId(hotspot.id)}
            onPointerLeave={() => setHoveredHotspotId(null)}
            onFocus={() => setFocusedHotspotId(hotspot.id)}
            onBlur={() => setFocusedHotspotId(null)}
            onPointerDown={(event) => {
              lastPointerMethod.current = inputMethodFromPointer(event);
            }}
            onClick={(event) => handleClick(event, hotspot)}
          >
            <span
              aria-hidden="true"
              className="hotspot-overlay__visual-bounds"
              style={styles.visualBounds}
            />
            {showVisualLabel ? (
              <span aria-hidden="true" className="hotspot-overlay__label">
                {hotspot.label}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
