import { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

import { CharacterContentDialog } from '../features/content/components/CharacterContentDialog';
import { BasketballRoomLayer } from '../features/basketball/components/BasketballRoomLayer';
import { ArcadeContent } from '../features/arcade/components/ArcadeContent';
import { ChessPlaceholderDialog } from '../features/content/components/ChessPlaceholderDialog';
import { ComputerContent } from '../features/computer/components/ComputerContent';
import { InSceneContentSurface } from '../features/content/components/InSceneContentSurface';
import { FocusRegistryProvider } from '../features/navigation/components/FocusRegistryProvider';
import { FocusRestoration } from '../features/navigation/components/FocusRestoration';
import { useFocusRegistry } from '../features/navigation/model/focusRegistry';
import { createRouteController } from '../features/navigation/model/routeController';
import { BasementCanvas } from '../features/scene/components/BasementCanvas';
import { RequiredResourceGate } from '../features/scene/components/RequiredResourceGate';
import { ErrorBoundary, ErrorFallback } from '../features/shared/components/ErrorFallback';
import { hotspotRegistry } from '../features/scene/data/hotspotRegistry';
import {
  selectActivateHotspot,
  selectActiveExperience,
  selectCanNavigateBack,
  selectCloseActiveExperience,
  selectExitToRoom,
  selectOpenComputerApp,
  selectFocusRestoreHotspotId,
  selectHasActiveExperience,
  selectSceneTransition,
} from '../features/scene/model/sceneSelectors';
import { useSceneStore } from '../features/scene/model/sceneStore';
import type { SceneViewportTransform } from '../features/scene/model/viewportTransform';
import { PortfolioChrome } from './PortfolioChrome';

function AppShellContent() {
  const [sceneElement, setSceneElement] = useState<HTMLElement | null>(null);
  const [sceneViewportTransform, setSceneViewportTransform] =
    useState<SceneViewportTransform | null>(null);
  const experienceOpen = useSceneStore(selectHasActiveExperience);
  const activeExperience = useSceneStore(selectActiveExperience);
  const sceneTransition = useSceneStore(selectSceneTransition);
  const activateHotspot = useSceneStore(selectActivateHotspot);
  const closeActiveExperience = useSceneStore(selectCloseActiveExperience);
  const exitToRoom = useSceneStore(selectExitToRoom);
  const openComputerApp = useSceneStore(selectOpenComputerApp);
  const canNavigateBack = useSceneStore(selectCanNavigateBack);
  const focusRestoreHotspotId = useSceneStore(selectFocusRestoreHotspotId);
  const { registerFallback, registerHotspot } = useFocusRegistry();
  const registerSceneElement = useCallback((element: HTMLElement | null) => {
    setSceneElement(element);
  }, []);

  useEffect(() => {
    if (!canNavigateBack) {
      return;
    }

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') {
        return;
      }

      event.preventDefault();
      closeActiveExperience();
    };

    document.addEventListener('keydown', handleEscape);
    return () => document.removeEventListener('keydown', handleEscape);
  }, [canNavigateBack, closeActiveExperience]);
  const inSceneContent = activeExperience.kind === 'character' ? (
    <CharacterContentDialog onRequestClose={closeActiveExperience} />
  ) : activeExperience.kind === 'chess-placeholder' ? (
    <ChessPlaceholderDialog
      messageKey={activeExperience.messageKey}
      onRequestClose={closeActiveExperience}
    />
  ) : null;

  return (
    <>
      <div className="app-shell">
        <PortfolioChrome
          registry={hotspotRegistry}
          activeExperience={activeExperience}
          transition={sceneTransition}
          onActivate={activateHotspot}
        />
        <main
          ref={registerSceneElement}
          className="app-shell__scene app-shell__scene-frame"
          aria-label="Interactive basement scene"
        >
          <h1
            ref={registerFallback}
            className="visually-hidden"
            tabIndex={-1}
          >
            Interactive basement portfolio
          </h1>
          <BasementCanvas
            registerHotspot={registerHotspot}
            onTransformChange={setSceneViewportTransform}
          />
          {sceneTransition.kind === 'pending' && canNavigateBack ? (
            <button
              type="button"
              className="scene-transition-back"
              onClick={closeActiveExperience}
            >
              Back to room
            </button>
          ) : null}
        </main>
      </div>
      {activeExperience.kind !== 'none' ? (
        <ErrorBoundary
          key={activeExperience.kind === 'chess-placeholder'
            ? `${activeExperience.kind}:${activeExperience.messageKey}`
            : activeExperience.kind}
          diagnosticCode="FEATURE_EXPERIENCE_RENDER_FAILURE"
          fallback={(error) => sceneElement === null
            ? null
            : createPortal(
                <div className="in-scene-content-layer in-scene-content-layer--room">
                  <InSceneContentSurface
                    title="Experience unavailable"
                    titleId="experience-error-title"
                    onRequestClose={closeActiveExperience}
                  >
                    <ErrorFallback
                      title="This experience could not load"
                      message="The rest of the portfolio is still available. Go back to the room and choose another object."
                      diagnosticCode="FEATURE_EXPERIENCE_RENDER_FAILURE"
                      error={error}
                    />
                  </InSceneContentSurface>
                </div>,
                sceneElement,
              )}
        >
          {inSceneContent !== null && sceneElement !== null
            ? createPortal(
                <div className="in-scene-content-layer in-scene-content-layer--room">
                  {inSceneContent}
                </div>,
                sceneElement,
              )
            : null}
          {activeExperience.kind === 'computer'
            ? createPortal(
                <ComputerContent
                  app={activeExperience.app}
                  onOpenApp={openComputerApp}
                  onBack={closeActiveExperience}
                  onExit={exitToRoom}
                />,
                document.body,
              )
            : null}
          {activeExperience.kind === 'arcade'
            ? createPortal(
                <ArcadeContent onRequestClose={closeActiveExperience} />,
                document.body,
              )
            : null}
          {activeExperience.kind === 'basketball' &&
          sceneElement !== null &&
          sceneViewportTransform !== null
            ? createPortal(
                <BasketballRoomLayer
                  key={activeExperience.sessionId}
                  transform={sceneViewportTransform}
                  onRequestClose={closeActiveExperience}
                />,
                sceneElement,
              )
            : null}
        </ErrorBoundary>
      ) : null}
      <FocusRestoration
        hotspotId={focusRestoreHotspotId}
        experienceOpen={experienceOpen}
      />
    </>
  );
}

export function AppShell() {
  useEffect(() => {
    const routeController = createRouteController({ store: useSceneStore });
    return routeController.destroy;
  }, []);

  return (
    <FocusRegistryProvider>
      <RequiredResourceGate>
        <AppShellContent />
      </RequiredResourceGate>
    </FocusRegistryProvider>
  );
}
