import type { SceneStore } from './sceneStore';

export const selectCanonicalRoute = (state: SceneStore) => state.route;
export const selectSceneView = (state: SceneStore) => state.scene.view;
export const selectSceneTransition = (state: SceneStore) => state.scene.transition;
export const selectTransitionToken = (state: SceneStore) => state.scene.transitionToken;

export const selectActiveExperience = (state: SceneStore) => state.experience.active;
export const selectHasActiveExperience = (state: SceneStore): boolean =>
  state.experience.active.kind !== 'none' || state.scene.transition.kind === 'pending';

export const selectNavigationStack = (state: SceneStore) => state.navigation.stack;
export const selectCanNavigateBack = (state: SceneStore): boolean =>
  state.navigation.stack.length > 0 &&
  (state.experience.active.kind !== 'none' || state.scene.transition.kind === 'pending');
export const selectFocusRestoreHotspotId = (state: SceneStore) =>
  state.navigation.focusRestoreHotspotId;

export const selectRequiredResourceStatus = (state: SceneStore) =>
  state.resources.required;
export const selectOrientationMode = (state: SceneStore) => state.orientation.mode;
export const selectReducedMotion = (state: SceneStore): boolean =>
  state.reducedMotion.enabled;

export const selectBasketballSession = (state: SceneStore) => state.basketball.session;
export const selectBasketballScore = (state: SceneStore): number =>
  state.basketball.session.kind === 'active' ? state.basketball.session.score : 0;

export const selectActivateHotspot = (state: SceneStore) => state.activateHotspot;
export const selectApplyRoute = (state: SceneStore) => state.applyRoute;
export const selectCompleteViewTransition = (state: SceneStore) =>
  state.completeViewTransition;
export const selectCloseActiveExperience = (state: SceneStore) =>
  state.closeActiveExperience;
export const selectBeginRequiredResourceLoad = (state: SceneStore) =>
  state.beginRequiredResourceLoad;
export const selectReportRequiredResourceProgress = (state: SceneStore) =>
  state.reportRequiredResourceProgress;
export const selectMarkRequiredResourcesReady = (state: SceneStore) =>
  state.markRequiredResourcesReady;
export const selectMarkRequiredResourceError = (state: SceneStore) =>
  state.markRequiredResourceError;
export const selectRetryRequiredResources = (state: SceneStore) =>
  state.retryRequiredResources;
export const selectSetOrientationMode = (state: SceneStore) => state.setOrientationMode;
export const selectSetReducedMotion = (state: SceneStore) => state.setReducedMotion;
export const selectStartBasketballSession = (state: SceneStore) =>
  state.startBasketballSession;
export const selectRecordBasket = (state: SceneStore) => state.recordBasket;
export const selectEndBasketballSession = (state: SceneStore) =>
  state.endBasketballSession;
export const selectOpenComputerApp = (state: SceneStore) => state.openComputerApp;
export const selectExitToRoom = (state: SceneStore) => state.exitToRoom;
export const selectOpenArcadeGame = (state: SceneStore) => state.openArcadeGame;
export const selectOpenComputerProject = (state: SceneStore) => state.openComputerProject;
