import { projectRouteFor, projectSlugForPath } from '../../computer/data/computerProjects';
import { create } from 'zustand';
import { createStore, type StoreApi } from 'zustand/vanilla';
import type { StateCreator } from 'zustand/vanilla';

import {
  CANONICAL_ROUTES,
  type CanonicalRoute,
  type RouteApplicationSource,
} from '../../navigation/model/routeController';

import {
  createIdentifier,
  err,
  ok,
  type HotspotId,
  type Result,
  type SessionId,
  type ShotId,
} from '../../shared/model';
import { hotspotRegistry } from '../data/hotspotRegistry';
import type { HotspotDefinition } from './hotspot';
import type {
  ActivationError,
  ActivationSuccess,
  ActiveExperience,
  ArcadeGameId,
  BasketballSession,
  BasketballSessionSlice,
  ComputerApp,
  ExperienceSlice,
  InputMethod,
  NavigationFrame,
  NavigationSlice,
  OrientationMode,
  OrientationSlice,
  PendingFocusedExperience,
  ReducedMotionSlice,
  RequiredResourceStatus,
  ResourceSlice,
  SceneSlice,
} from './sceneTypes';

export type ActivationResult = Result<ActivationSuccess, ActivationError>;

export type SceneStoreActions = Readonly<{
  activateHotspot: (id: HotspotId, method: InputMethod) => ActivationResult;
  applyRoute: (route: CanonicalRoute, source: RouteApplicationSource) => void;
  completeViewTransition: (token: number) => void;
  closeActiveExperience: () => void;
  /** Opens an app from the CRT desktop; Back returns to the desktop. */
  openComputerApp: (app: Exclude<ComputerApp, 'desktop'>) => void;
  /** Opens a project from the CRT Projects list; Back returns to the list. */
  openComputerProject: (slug: string) => void;
  /** Starts a game from the arcade list; Back returns to the list. */
  openArcadeGame: (game: ArcadeGameId) => void;
  /** Leaves every open layer and returns to the room in one step. */
  exitToRoom: () => void;
  beginRequiredResourceLoad: (total?: number) => number;
  reportRequiredResourceProgress: (
    attempt: number,
    completed: number,
    total?: number,
  ) => void;
  markRequiredResourcesReady: (attempt: number) => void;
  markRequiredResourceError: (
    attempt: number,
    resource: string,
    reason: string,
  ) => void;
  retryRequiredResources: (total?: number) => number;
  setOrientationMode: (mode: OrientationMode) => void;
  setReducedMotion: (enabled: boolean) => void;
  startBasketballSession: () => SessionId;
  recordBasket: (shotId: ShotId) => void;
  endBasketballSession: () => void;
}>;

export type SceneStore = Readonly<{
  route: CanonicalRoute;
  scene: SceneSlice;
  experience: ExperienceSlice;
  navigation: NavigationSlice;
  resources: ResourceSlice;
  orientation: OrientationSlice;
  reducedMotion: ReducedMotionSlice;
  basketball: BasketballSessionSlice;
}> &
  SceneStoreActions;

export type SceneStoreOptions = Readonly<{
  registry?: readonly HotspotDefinition[];
  createSessionId?: (sequence: number) => SessionId;
}>;

const ROOM_VIEW = Object.freeze({ kind: 'room' as const });
const NO_EXPERIENCE = Object.freeze({ kind: 'none' as const });
const IDLE_TRANSITION = Object.freeze({ kind: 'idle' as const });
const IDLE_RESOURCE_STATUS = Object.freeze({ kind: 'idle' as const });
const IDLE_BASKETBALL_SESSION = Object.freeze({ kind: 'idle' as const });

const defaultSessionId = (sequence: number): SessionId => {
  const result = createIdentifier(`basketball-${sequence}`, 'Session');

  if (!result.ok) {
    throw new Error('Failed to create a basketball session identifier.');
  }

  return result.value;
};

const currentResourceAttempt = (status: RequiredResourceStatus): number =>
  status.kind === 'idle' ? 0 : status.attempt;

const normalizeResourceCount = (value: number): number =>
  Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;

const normalizeResourceTotal = (value: number | undefined): number | undefined =>
  value !== undefined &&
  Number.isFinite(value) &&
  Number.isInteger(value) &&
  value > 0
    ? value
    : undefined;

const loadingStatus = (
  attempt: number,
  completed: number,
  total: number | undefined,
): RequiredResourceStatus =>
  total === undefined
    ? { kind: 'loading', attempt, completed }
    : { kind: 'loading', attempt, completed, total };

const routeForComputerApp = (app: ComputerApp): CanonicalRoute =>
  app === 'projects'
    ? CANONICAL_ROUTES.project
    : app === 'resume'
      ? CANONICAL_ROUTES.resume
      : CANONICAL_ROUTES.computer;

const computerAppForRoute = (route: CanonicalRoute): ComputerApp =>
  route === CANONICAL_ROUTES.project
    ? 'projects'
    : route === CANONICAL_ROUTES.resume
      ? 'resume'
      : 'desktop';

const projectSlugForRoute = (route: CanonicalRoute): string | undefined =>
  projectSlugForPath(route);

const ARCADE_GAME_ROUTES: Readonly<Record<ArcadeGameId, CanonicalRoute>> = Object.freeze({
  snake: CANONICAL_ROUTES.snake,
  breakout: CANONICAL_ROUTES.breakout,
  bat: CANONICAL_ROUTES.bat,
});

const arcadeGameForRoute = (route: CanonicalRoute): ArcadeGameId | undefined =>
  (Object.keys(ARCADE_GAME_ROUTES) as ArcadeGameId[]).find(
    (game) => ARCADE_GAME_ROUTES[game] === route,
  );

const activeExperienceError = (id: HotspotId): ActivationError => ({
  code: 'experience-active',
  hotspotId: id,
  message: 'Close the active experience before opening another hotspot.',
});

const unknownHotspotError = (id: HotspotId): ActivationError => ({
  code: 'unknown-hotspot',
  hotspotId: id,
  message: `No configured hotspot exists for "${id}".`,
});

const disabledHotspotError = (id: HotspotId): ActivationError => ({
  code: 'disabled-hotspot',
  hotspotId: id,
  message: `The hotspot "${id}" is disabled.`,
});

const createSceneState = (
  options: SceneStoreOptions = {},
): StateCreator<SceneStore> => {
  const registry = options.registry ?? hotspotRegistry;
  const sessionIdFactory = options.createSessionId ?? defaultSessionId;
  let sessionSequence = 0;

  const nextSessionId = (): SessionId => {
    sessionSequence += 1;
    return sessionIdFactory(sessionSequence);
  };

  return (set, get) => ({
    route: CANONICAL_ROUTES.room,
    scene: {
      view: ROOM_VIEW,
      transition: IDLE_TRANSITION,
      transitionToken: 0,
    },
    experience: { active: NO_EXPERIENCE },
    navigation: {
      stack: [],
      focusRestoreHotspotId: null,
    },
    resources: { required: IDLE_RESOURCE_STATUS },
    orientation: { mode: 'pointer' },
    reducedMotion: { enabled: false },
    basketball: { session: IDLE_BASKETBALL_SESSION },

    activateHotspot: (id, method) => {
      void method;
      const state = get();

      if (
        state.experience.active.kind !== 'none' ||
        state.scene.transition.kind === 'pending'
      ) {
        return err(activeExperienceError(id));
      }

      const hotspot = registry.find((entry) => entry.id === id);
      if (hotspot === undefined) {
        return err(unknownHotspotError(id));
      }

      if (hotspot.availability === 'disabled') {
        return err(disabledHotspotError(id));
      }

      const navigationFrame: NavigationFrame = {
        view: state.scene.view,
        experience: state.experience.active,
        route: state.route,
        invokerHotspotId: hotspot.id,
      };
      const navigation: NavigationSlice = {
        stack: [...state.navigation.stack, navigationFrame],
        focusRestoreHotspotId: null,
      };

      switch (hotspot.target.kind) {
        case 'open-character': {
          const experience: ActiveExperience = { kind: 'character' };
          set({
            route: CANONICAL_ROUTES.about,
            experience: { active: experience },
            navigation,
          });
          return ok({ kind: 'experience-opened', experience });
        }
        case 'open-placeholder': {
          const experience: ActiveExperience = {
            kind: 'chess-placeholder',
            messageKey: hotspot.target.messageKey,
          };
          set({ experience: { active: experience }, navigation });
          return ok({ kind: 'experience-opened', experience });
        }
        case 'open-basketball': {
          const sessionId = nextSessionId();
          const experience: ActiveExperience = { kind: 'basketball', sessionId };
          const session: BasketballSession = {
            kind: 'active',
            sessionId,
            score: 0,
            scoredShotIds: [],
          };
          set({
            route: CANONICAL_ROUTES.basketball,
            experience: { active: experience },
            navigation,
            basketball: { session },
          });
          return ok({ kind: 'experience-opened', experience });
        }
        case 'focus-projects':
        case 'focus-arcade': {
          const experience: PendingFocusedExperience =
            hotspot.target.kind === 'focus-projects'
              ? { kind: 'computer', app: 'desktop' }
              : { kind: 'arcade' };
          const token = state.scene.transitionToken + 1;
          const view = { kind: 'focused' as const, viewId: hotspot.target.viewId };
          const route =
            hotspot.target.kind === 'focus-projects'
              ? CANONICAL_ROUTES.computer
              : CANONICAL_ROUTES.games;

          if (state.reducedMotion.enabled) {
            set({
              route,
              scene: {
                view,
                transition: IDLE_TRANSITION,
                transitionToken: token,
              },
              experience: { active: experience },
              navigation,
            });
            return ok({ kind: 'experience-opened', experience });
          }

          set({
            route,
            scene: {
              view,
              transition: {
                kind: 'pending',
                token,
                viewId: hotspot.target.viewId,
                experience,
              },
              transitionToken: token,
            },
            navigation,
          });
          return ok({
            kind: 'transition-started',
            token,
            viewId: hotspot.target.viewId,
          });
        }
      }
    },

    applyRoute: (route, source) => {
      void source;
      const state = get();

      if (state.route === route) {
        return;
      }

      if (route === CANONICAL_ROUTES.room) {
        if (
          state.navigation.stack.length > 0 &&
          (state.experience.active.kind !== 'none' ||
            state.scene.transition.kind === 'pending')
        ) {
          get().closeActiveExperience();
        }
        return;
      }

      const transitionToken =
        state.scene.transition.kind === 'pending'
          ? state.scene.transitionToken + 1
          : state.scene.transitionToken;
      const baseFrame: NavigationFrame = {
        view: ROOM_VIEW,
        experience: NO_EXPERIENCE,
        route: CANONICAL_ROUTES.room,
        invokerHotspotId: null,
      };

      if (route === CANONICAL_ROUTES.about) {
        set({
          route,
          scene: {
            view: ROOM_VIEW,
            transition: IDLE_TRANSITION,
            transitionToken,
          },
          experience: { active: { kind: 'character' } },
          navigation: { stack: [baseFrame], focusRestoreHotspotId: null },
          basketball: { session: IDLE_BASKETBALL_SESSION },
        });
        return;
      }

      const projectSlug = projectSlugForRoute(route);
      if (
        route === CANONICAL_ROUTES.computer ||
        route === CANONICAL_ROUTES.project ||
        route === CANONICAL_ROUTES.resume ||
        projectSlug !== undefined
      ) {
        const app = projectSlug === undefined ? computerAppForRoute(route) : 'projects';
        const monitorView = { kind: 'focused' as const, viewId: 'monitor' as const };
        const frame = (experience: ActiveExperience, frameRoute: CanonicalRoute): NavigationFrame => ({
          view: monitorView,
          experience,
          route: frameRoute,
          invokerHotspotId: null,
        });
        // Apps sit on top of the desktop, and a project on top of the
        // Projects list, so Back steps out one level at a time.
        const stack: NavigationFrame[] = app === 'desktop'
          ? [baseFrame]
          : [baseFrame, frame({ kind: 'computer', app: 'desktop' }, CANONICAL_ROUTES.computer)];
        if (projectSlug !== undefined) {
          stack.push(frame({ kind: 'computer', app: 'projects' }, CANONICAL_ROUTES.project));
        }
        set({
          route,
          scene: {
            view: monitorView,
            transition: IDLE_TRANSITION,
            transitionToken,
          },
          experience: {
            active: projectSlug === undefined
              ? { kind: 'computer', app }
              : { kind: 'computer', app: 'projects', project: projectSlug },
          },
          navigation: { stack, focusRestoreHotspotId: null },
          basketball: { session: IDLE_BASKETBALL_SESSION },
        });
        return;
      }

      const game = arcadeGameForRoute(route);
      if (route === CANONICAL_ROUTES.games || game !== undefined) {
        const arcadeView = { kind: 'focused' as const, viewId: 'arcade-screen' as const };
        // A game sits on top of the game list so Back returns to the list.
        const stack: NavigationFrame[] = game === undefined
          ? [baseFrame]
          : [
              baseFrame,
              {
                view: arcadeView,
                experience: { kind: 'arcade' },
                route: CANONICAL_ROUTES.games,
                invokerHotspotId: null,
              },
            ];
        set({
          route,
          scene: {
            view: arcadeView,
            transition: IDLE_TRANSITION,
            transitionToken,
          },
          experience: { active: game === undefined ? { kind: 'arcade' } : { kind: 'arcade', game } },
          navigation: { stack, focusRestoreHotspotId: null },
          basketball: { session: IDLE_BASKETBALL_SESSION },
        });
        return;
      }

      const sessionId = nextSessionId();
      const experience: ActiveExperience = { kind: 'basketball', sessionId };
      set({
        route,
        scene: {
          view: ROOM_VIEW,
          transition: IDLE_TRANSITION,
          transitionToken,
        },
        experience: { active: experience },
        navigation: { stack: [baseFrame], focusRestoreHotspotId: null },
        basketball: {
          session: {
            kind: 'active',
            sessionId,
            score: 0,
            scoredShotIds: [],
          },
        },
      });
    },

    completeViewTransition: (token) => {
      const state = get();
      const transition = state.scene.transition;

      if (transition.kind !== 'pending' || transition.token !== token) {
        return;
      }

      set({
        scene: {
          ...state.scene,
          transition: IDLE_TRANSITION,
        },
        experience: { active: transition.experience },
      });
    },

    closeActiveExperience: () => {
      const state = get();
      const frame = state.navigation.stack.at(-1);

      if (frame === undefined) {
        return;
      }

      const invalidatedToken =
        state.scene.transition.kind === 'pending'
          ? state.scene.transitionToken + 1
          : state.scene.transitionToken;

      set({
        route: frame.route,
        scene: {
          view: frame.view,
          transition: IDLE_TRANSITION,
          transitionToken: invalidatedToken,
        },
        experience: { active: frame.experience },
        navigation: {
          stack: state.navigation.stack.slice(0, -1),
          focusRestoreHotspotId: frame.invokerHotspotId,
        },
        basketball:
          state.experience.active.kind === 'basketball'
            ? { session: IDLE_BASKETBALL_SESSION }
            : state.basketball,
      });
    },

    openComputerApp: (app) => {
      const state = get();
      const active = state.experience.active;
      if (active.kind !== 'computer' || active.app === app) {
        return;
      }

      set({
        route: routeForComputerApp(app),
        experience: { active: { kind: 'computer', app } },
        navigation: {
          stack: [
            ...state.navigation.stack,
            {
              view: state.scene.view,
              experience: active,
              route: state.route,
              invokerHotspotId: null,
            },
          ],
          focusRestoreHotspotId: null,
        },
      });
    },

    openComputerProject: (slug) => {
      const state = get();
      const active = state.experience.active;
      if (
        active.kind !== 'computer' ||
        active.app !== 'projects' ||
        active.project !== undefined ||
        projectSlugForPath(projectRouteFor(slug)) === undefined
      ) {
        return;
      }

      set({
        route: projectRouteFor(slug),
        experience: { active: { kind: 'computer', app: 'projects', project: slug } },
        navigation: {
          stack: [
            ...state.navigation.stack,
            {
              view: state.scene.view,
              experience: active,
              route: state.route,
              invokerHotspotId: null,
            },
          ],
          focusRestoreHotspotId: null,
        },
      });
    },

    openArcadeGame: (game) => {
      const state = get();
      const active = state.experience.active;
      if (active.kind !== 'arcade' || active.game !== undefined) {
        return;
      }

      set({
        route: ARCADE_GAME_ROUTES[game],
        experience: { active: { kind: 'arcade', game } },
        navigation: {
          stack: [
            ...state.navigation.stack,
            {
              view: state.scene.view,
              experience: active,
              route: state.route,
              invokerHotspotId: null,
            },
          ],
          focusRestoreHotspotId: null,
        },
      });
    },

    exitToRoom: () => {
      const state = get();
      const base = state.navigation.stack[0];
      if (base === undefined) {
        return;
      }

      const invoker =
        state.navigation.stack.find((frame) => frame.invokerHotspotId !== null)
          ?.invokerHotspotId ?? null;
      set({
        route: base.route,
        scene: {
          view: base.view,
          transition: IDLE_TRANSITION,
          transitionToken:
            state.scene.transition.kind === 'pending'
              ? state.scene.transitionToken + 1
              : state.scene.transitionToken,
        },
        experience: { active: base.experience },
        navigation: { stack: [], focusRestoreHotspotId: invoker },
        basketball:
          state.experience.active.kind === 'basketball'
            ? { session: IDLE_BASKETBALL_SESSION }
            : state.basketball,
      });
    },

    beginRequiredResourceLoad: (total) => {
      const attempt = currentResourceAttempt(get().resources.required) + 1;
      set({
        resources: {
          required: loadingStatus(attempt, 0, normalizeResourceTotal(total)),
        },
      });
      return attempt;
    },

    reportRequiredResourceProgress: (attempt, completed, total) => {
      const status = get().resources.required;
      if (status.kind !== 'loading' || status.attempt !== attempt) {
        return;
      }

      const normalizedTotal =
        total === undefined ? status.total : normalizeResourceTotal(total);
      set({
        resources: {
          required: loadingStatus(
            attempt,
            normalizeResourceCount(completed),
            normalizedTotal,
          ),
        },
      });
    },

    markRequiredResourcesReady: (attempt) => {
      const status = get().resources.required;
      if (status.kind !== 'loading' || status.attempt !== attempt) {
        return;
      }

      set({ resources: { required: { kind: 'ready', attempt } } });
    },

    markRequiredResourceError: (attempt, resource, reason) => {
      const status = get().resources.required;
      if (status.kind !== 'loading' || status.attempt !== attempt) {
        return;
      }

      set({
        resources: {
          required: {
            kind: 'required-error',
            attempt,
            resource,
            reason,
          },
        },
      });
    },

    retryRequiredResources: (total) => get().beginRequiredResourceLoad(total),

    setOrientationMode: (mode) => {
      if (get().orientation.mode !== mode) {
        set({ orientation: { mode } });
      }
    },

    setReducedMotion: (enabled) => {
      const state = get();
      if (state.reducedMotion.enabled === enabled) {
        return;
      }

      if (enabled && state.scene.transition.kind === 'pending') {
        set({
          reducedMotion: { enabled },
          scene: {
            ...state.scene,
            transition: IDLE_TRANSITION,
          },
          experience: { active: state.scene.transition.experience },
        });
        return;
      }

      set({ reducedMotion: { enabled } });
    },

    startBasketballSession: () => {
      const sessionId = nextSessionId();
      set({
        basketball: {
          session: {
            kind: 'active',
            sessionId,
            score: 0,
            scoredShotIds: [],
          },
        },
      });
      return sessionId;
    },

    recordBasket: (shotId) => {
      const session = get().basketball.session;
      if (session.kind !== 'active' || session.scoredShotIds.includes(shotId)) {
        return;
      }

      set({
        basketball: {
          session: {
            ...session,
            score: session.score + 1,
            scoredShotIds: [...session.scoredShotIds, shotId],
          },
        },
      });
    },

    endBasketballSession: () => {
      if (get().basketball.session.kind !== 'idle') {
        set({ basketball: { session: IDLE_BASKETBALL_SESSION } });
      }
    },
  });
};

export const createSceneStore = (
  options: SceneStoreOptions = {},
): StoreApi<SceneStore> => createStore<SceneStore>(createSceneState(options));

export const useSceneStore = create<SceneStore>(createSceneState());
