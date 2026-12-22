import { useEffect, useRef } from 'react';

import type { HotspotId } from '../../shared/model';
import { useFocusRegistry } from '../model/focusRegistry';

export type FocusRestorationProps = Readonly<{
  hotspotId: HotspotId | null;
  experienceOpen: boolean;
}>;

/** Restores focus after React has committed the closed experience. */
export function FocusRestoration({
  hotspotId,
  experienceOpen,
}: FocusRestorationProps) {
  const { focusInvoker } = useFocusRegistry();
  const previousExperienceOpen = useRef(experienceOpen);
  const previousHotspotId = useRef<HotspotId | null>(hotspotId);

  useEffect(() => {
    const experienceClosed = previousExperienceOpen.current && !experienceOpen;
    const invokerChanged =
      !experienceOpen &&
      hotspotId !== null &&
      hotspotId !== previousHotspotId.current;

    previousExperienceOpen.current = experienceOpen;
    previousHotspotId.current = hotspotId;

    if (!experienceClosed && !invokerChanged) {
      return;
    }

    const frame = window.requestAnimationFrame(() => {
      focusInvoker(hotspotId);
    });

    return () => window.cancelAnimationFrame(frame);
  }, [experienceOpen, focusInvoker, hotspotId]);

  return null;
}
