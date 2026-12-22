import {
  useCallback,
  useLayoutEffect,
  useRef,
  type ReactNode,
} from 'react';

export type InSceneContentSurfaceProps = Readonly<{
  title: string;
  titleId: string;
  onRequestClose: () => void;
  children: ReactNode;
  backLabel?: string;
  context?: 'room' | 'monitor';
}>;

/**
 * A named, non-modal content region rendered inside the persistent scene.
 * Focus enters at the heading, but remains free to move back into the room.
 */
export function InSceneContentSurface({
  title,
  titleId,
  onRequestClose,
  children,
  backLabel = 'Back to room',
  context = 'room',
}: InSceneContentSurfaceProps) {
  const titleRef = useRef<HTMLHeadingElement>(null);
  const closeRequestedRef = useRef(false);

  useLayoutEffect(() => {
    titleRef.current?.focus();
  }, []);

  const requestClose = useCallback(() => {
    if (closeRequestedRef.current) {
      return;
    }

    closeRequestedRef.current = true;
    onRequestClose();
  }, [onRequestClose]);

  return (
    <section
      className={`in-scene-content-surface in-scene-content-surface--${context}`}
      role="region"
      aria-labelledby={titleId}
    >
      <header className="in-scene-content-surface__header">
        <h2 ref={titleRef} id={titleId} tabIndex={-1}>
          {title}
        </h2>
        <button
          type="button"
          className="in-scene-content-surface__back"
          onClick={requestClose}
        >
          {backLabel}
        </button>
      </header>
      <div className="in-scene-content-surface__scroll-region">
        {children}
      </div>
    </section>
  );
}
