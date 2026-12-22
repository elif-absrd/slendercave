import {
  useCallback,
  useMemo,
  useRef,
  type ReactNode,
} from 'react';

import type { HotspotId } from '../../shared/model';
import {
  FocusRegistryContext,
  type HotspotFocusRegistry,
} from '../model/focusRegistry';

export type FocusRegistryProviderProps = Readonly<{
  children: ReactNode;
}>;

/** Keeps DOM references out of global state while preserving hotspot identity. */
export function FocusRegistryProvider({ children }: FocusRegistryProviderProps) {
  const hotspotsRef = useRef(new Map<HotspotId, HTMLButtonElement>());
  const fallbackRef = useRef<HTMLElement | null>(null);

  const registerHotspot = useCallback(
    (id: HotspotId, element: HTMLButtonElement | null) => {
      if (element === null) {
        hotspotsRef.current.delete(id);
        return;
      }

      hotspotsRef.current.set(id, element);
    },
    [],
  );

  const registerFallback = useCallback((element: HTMLElement | null) => {
    fallbackRef.current = element;
  }, []);

  const focusInvoker = useCallback((id: HotspotId | null): boolean => {
    const invoker = id === null ? undefined : hotspotsRef.current.get(id);
    if (invoker?.isConnected && !invoker.disabled) {
      invoker.focus();
      return document.activeElement === invoker;
    }

    const fallback = fallbackRef.current;
    if (fallback?.isConnected) {
      fallback.focus();
      return document.activeElement === fallback;
    }

    const firstHotspot = [...hotspotsRef.current.values()].find(
      (element) => element.isConnected && !element.disabled,
    );
    firstHotspot?.focus();
    return firstHotspot !== undefined && document.activeElement === firstHotspot;
  }, []);

  const value = useMemo<HotspotFocusRegistry>(
    () => ({ registerHotspot, registerFallback, focusInvoker }),
    [focusInvoker, registerFallback, registerHotspot],
  );

  return (
    <FocusRegistryContext.Provider value={value}>
      {children}
    </FocusRegistryContext.Provider>
  );
}
