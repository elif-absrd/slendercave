import { act } from '@testing-library/react';
import { vi } from 'vitest';

/** Fake animation frames and a no-op canvas so game components run in jsdom. */
export const installGameTestHarness = () => {
  let frameCallbacks: FrameRequestCallback[] = [];
  let clock = 0;

  vi.spyOn(globalThis, 'requestAnimationFrame').mockImplementation((callback) => {
    frameCallbacks.push(callback);
    return frameCallbacks.length;
  });
  vi.spyOn(globalThis, 'cancelAnimationFrame').mockImplementation(() => undefined);
  const context = new Proxy({}, { get: () => () => undefined });
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
    () => context as unknown as CanvasRenderingContext2D,
  );

  /** Advances the animation loop by `ms` in 60 fps frames. */
  const runFor = (ms: number) => {
    const frames = Math.ceil(ms / (1000 / 60));
    for (let index = 0; index < frames; index += 1) {
      const callbacks = frameCallbacks;
      frameCallbacks = [];
      clock += 1000 / 60;
      act(() => callbacks.forEach((callback) => callback(clock)));
    }
  };

  return { runFor };
};
