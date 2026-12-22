import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { REDUCED_MOTION_QUERY, useReducedMotion } from './useReducedMotion';

const installMatchMedia = (initialMatches: boolean) => {
  let matches = initialMatches;
  const listeners = new Set<(event: MediaQueryListEvent) => void>();
  const mediaQuery = {
    get matches() {
      return matches;
    },
    media: REDUCED_MOTION_QUERY,
    onchange: null,
    addEventListener: vi.fn((_type: string, listener: (event: MediaQueryListEvent) => void) => {
      listeners.add(listener);
    }),
    removeEventListener: vi.fn((_type: string, listener: (event: MediaQueryListEvent) => void) => {
      listeners.delete(listener);
    }),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(),
  } as unknown as MediaQueryList;

  vi.stubGlobal('matchMedia', vi.fn(() => mediaQuery));

  return {
    mediaQuery,
    change(nextMatches: boolean) {
      matches = nextMatches;
      listeners.forEach((listener) =>
        listener({ matches: nextMatches } as MediaQueryListEvent),
      );
    },
  };
};

describe('useReducedMotion', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('reads, subscribes to, and cleans up the reduced-motion preference', () => {
    const matchMedia = installMatchMedia(false);
    const { result, unmount } = renderHook(() => useReducedMotion());

    expect(window.matchMedia).toHaveBeenCalledWith(REDUCED_MOTION_QUERY);
    expect(result.current).toBe(false);

    act(() => matchMedia.change(true));
    expect(result.current).toBe(true);

    unmount();
    expect(matchMedia.mediaQuery.removeEventListener).toHaveBeenCalledOnce();
  });
});
