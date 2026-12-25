import { useLayoutEffect, useRef, type ReactNode } from 'react';

export const IN_SCENE_CLOSE_HINT = 'Click outside or press Esc to close';

export type InSceneContentSurfaceProps = Readonly<{
  title: string;
  titleId: string;
  children: ReactNode;
  context?: 'room' | 'monitor';
}>;

/**
 * A named, non-modal content region rendered inside the persistent scene.
 * Focus enters at the heading, but remains free to move back into the room.
 * There is no Back button: the surrounding layer closes it on an outside click,
 * and Escape or browser Back also close it.
 */
export function InSceneContentSurface({
  title,
  titleId,
  children,
  context = 'room',
}: InSceneContentSurfaceProps) {
  const titleRef = useRef<HTMLHeadingElement>(null);

  useLayoutEffect(() => {
    titleRef.current?.focus();
  }, []);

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
        <p className="in-scene-content-surface__close-hint">{IN_SCENE_CLOSE_HINT}</p>
      </header>
      <div className="in-scene-content-surface__scroll-region">
        {children}
      </div>
    </section>
  );
}
