import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react';

/** Longest frame gap counted, so a background tab does not jump the game ahead. */
export const MAX_FRAME_MS = 250;

export type CanvasLoopHandlers = Readonly<{
  /** Runs every animation frame with the time since the last frame, capped at MAX_FRAME_MS. */
  onFrame: (deltaMs: number) => void;
  /** Runs after the canvas is resized to its on-screen size. */
  onResize?: (canvas: HTMLCanvasElement) => void;
}>;

/**
 * Keeps the canvas sharp at its on-screen size and runs one animation loop for
 * as long as the game is mounted. Handlers may change between renders.
 */
export const useCanvasLoop = (
  canvasRef: RefObject<HTMLCanvasElement | null>,
  handlers: CanvasLoopHandlers,
): void => {
  const handlersRef = useRef(handlers);

  useLayoutEffect(() => {
    handlersRef.current = handlers;
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (canvas === null) return;
    const resize = () => {
      const ratio = window.devicePixelRatio || 1;
      canvas.width = Math.max(1, Math.round(canvas.clientWidth * ratio));
      canvas.height = Math.max(1, Math.round(canvas.clientHeight * ratio));
      handlersRef.current.onResize?.(canvas);
    };
    resize();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [canvasRef]);

  useEffect(() => {
    let frame = 0;
    let last: number | null = null;
    const tick = (time: number) => {
      const delta = last === null ? 0 : Math.min(MAX_FRAME_MS, Math.max(0, time - last));
      last = time;
      handlersRef.current.onFrame(delta);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, []);
};

/** Reads colors from CSS custom properties so the theme stays in app.css. */
export const readCssColors = <Name extends string>(
  element: HTMLElement,
  properties: Readonly<Record<Name, readonly [property: string, fallback: string]>>,
): Record<Name, string> => {
  const style = getComputedStyle(element);
  const colors = {} as Record<Name, string>;
  for (const name of Object.keys(properties) as Name[]) {
    const [property, fallback] = properties[name];
    colors[name] = style.getPropertyValue(property).trim() || fallback;
  }
  return colors;
};

export type FieldFit = Readonly<{ scale: number; left: number; top: number }>;

/** Scales a fixed-size game field to fit the canvas, centered. */
export const fitField = (canvas: HTMLCanvasElement, width: number, height: number): FieldFit => {
  const scale = Math.min(canvas.width / width, canvas.height / height);
  return {
    scale,
    left: (canvas.width - width * scale) / 2,
    top: (canvas.height - height * scale) / 2,
  };
};

/** Converts a pointer position to field coordinates, using the canvas's CSS box. */
export const pointerToField = (
  canvas: HTMLCanvasElement,
  clientX: number,
  clientY: number,
  width: number,
  height: number,
): Readonly<{ x: number; y: number }> => {
  const rect = canvas.getBoundingClientRect();
  const scale = Math.min(rect.width / width, rect.height / height) || 1;
  const left = rect.left + (rect.width - width * scale) / 2;
  const top = rect.top + (rect.height - height * scale) / 2;
  return { x: (clientX - left) / scale, y: (clientY - top) / scale };
};

/** Keys that start a round or perform a game's main action. */
export const isActionKey = (key: string): boolean => key === ' ' || key === 'Enter';
