import { createContext, useContext } from 'react';

import type { HotspotId } from '../../shared/model';

export type HotspotFocusRegistry = Readonly<{
  registerHotspot: (id: HotspotId, element: HTMLButtonElement | null) => void;
  registerFallback: (element: HTMLElement | null) => void;
  focusInvoker: (id: HotspotId | null) => boolean;
}>;

export const FocusRegistryContext = createContext<HotspotFocusRegistry | null>(null);

export function useFocusRegistry(): HotspotFocusRegistry {
  const registry = useContext(FocusRegistryContext);
  if (registry === null) {
    throw new Error('useFocusRegistry must be used within FocusRegistryProvider.');
  }

  return registry;
}
