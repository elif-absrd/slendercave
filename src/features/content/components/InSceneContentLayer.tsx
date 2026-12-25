import { useRef, type MouseEvent, type ReactNode } from 'react';

import { useBackToHomeHint } from '../../shared/components/BackToHomeHint';

export type InSceneContentLayerProps = Readonly<{
  onRequestClose: () => void;
  children: ReactNode;
}>;

/**
 * Covers the room around an in-scene panel. Clicking outside the panel closes
 * it, so panels need no Back button.
 */
export function InSceneContentLayer({ onRequestClose, children }: InSceneContentLayerProps) {
  const closeRequestedRef = useRef(false);
  const backToHome = useBackToHomeHint();

  const handleClick = (event: MouseEvent<HTMLDivElement>) => {
    if (event.target !== event.currentTarget || closeRequestedRef.current) return;
    closeRequestedRef.current = true;
    onRequestClose();
  };

  return (
    <div
      className="in-scene-content-layer in-scene-content-layer--room"
      data-testid="in-scene-backdrop"
      onClick={handleClick}
      {...backToHome.handlers}
    >
      {backToHome.label}
      {children}
    </div>
  );
}
