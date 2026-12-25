import '@fontsource/montserrat/600.css';

import { useCallback, useMemo, useRef, type PointerEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

export const BACK_TO_HOME_LABEL = '[Back to Home]';

/** Gap between the cursor and the label, in CSS pixels. */
const CURSOR_OFFSET = 16;

export type BackToHomeHint = Readonly<{
  /** Spread onto the element whose own area means "outside": the backdrop. */
  handlers: Readonly<{
    onPointerMove: (event: PointerEvent<HTMLElement>) => void;
    onPointerLeave: () => void;
  }>;
  /** Shows the label at a viewport point, for areas the handlers cannot cover. */
  showAt: (clientX: number, clientY: number) => void;
  hide: () => void;
  /** Render once; it is portaled to the page body. */
  label: ReactNode;
}>;

/**
 * A "[Back to Home]" label that follows a mouse or pen while it is over the
 * area around an experience, where a click returns to the room. Touch has no
 * hover, so taps outside still work without the label. The label moves by
 * updating its style directly, so pointer movement never re-renders the game.
 */
export const useBackToHomeHint = (): BackToHomeHint => {
  const labelRef = useRef<HTMLSpanElement>(null);

  const hide = useCallback(() => {
    labelRef.current?.setAttribute('data-visible', 'false');
  }, []);

  const showAt = useCallback((clientX: number, clientY: number) => {
    const label = labelRef.current;
    if (label === null) return;
    // Flip to the other side of the cursor near the right and bottom edges.
    const width = label.offsetWidth;
    const height = label.offsetHeight;
    const x = clientX + CURSOR_OFFSET + width > window.innerWidth
      ? clientX - CURSOR_OFFSET - width
      : clientX + CURSOR_OFFSET;
    const y = clientY + CURSOR_OFFSET + height > window.innerHeight
      ? clientY - CURSOR_OFFSET - height
      : clientY + CURSOR_OFFSET;
    label.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
    label.setAttribute('data-visible', 'true');
  }, []);

  const handlers = useMemo(() => ({
    onPointerMove: (event: PointerEvent<HTMLElement>) => {
      if (event.pointerType === 'touch') return;
      if (event.target === event.currentTarget) {
        showAt(event.clientX, event.clientY);
      } else {
        hide();
      }
    },
    onPointerLeave: hide,
  }), [hide, showAt]);

  const label = typeof document === 'undefined'
    ? null
    : createPortal(
        <span
          ref={labelRef}
          className="back-to-home-hint"
          data-testid="back-to-home-hint"
          data-visible="false"
          aria-hidden="true"
        >
          {BACK_TO_HOME_LABEL}
        </span>,
        document.body,
      );

  return { handlers, showAt, hide, label };
};
