import type { StoreApi } from 'zustand/vanilla';

import { projectSlugForPath } from '../../computer/data/computerProjects';
import type { SceneStore } from '../../scene/model/sceneStore';

export const CANONICAL_ROUTES = Object.freeze({
  room: '/',
  about: '/me',
  computer: '/computer',
  project: '/projects',
  resume: '/resume',
  games: '/games',
  snake: '/games/snake',
  breakout: '/games/breakout',
  bat: '/games/basement-bat',
  basketball: '/basketball',
} as const);

/** One project in the CRT Projects app, such as /projects/mock-project. */
export type ProjectDetailRoute = `/projects/${string}`;

export type CanonicalRoute =
  | (typeof CANONICAL_ROUTES)[keyof typeof CANONICAL_ROUTES]
  | ProjectDetailRoute;

export type RouteApplicationSource = 'load' | 'popstate';

const canonicalRouteValues = new Set<string>(Object.values(CANONICAL_ROUTES));

/** Parses exact application paths. Query strings and hashes are supplied separately by Location. */
export const parseCanonicalRoute = (pathname: string): CanonicalRoute | null => {
  if (canonicalRouteValues.has(pathname)) return pathname as CanonicalRoute;
  // Project pages exist only for projects in the registry; others go home.
  return projectSlugForPath(pathname) === undefined ? null : (pathname as ProjectDetailRoute);
};

type RouteStore = Pick<StoreApi<SceneStore>, 'getState' | 'subscribe'>;

type BrowserRouteEnvironment = Readonly<{
  location: Pick<Location, 'pathname'>;
  history: Pick<History, 'pushState' | 'replaceState'>;
  addEventListener: Window['addEventListener'];
  removeEventListener: Window['removeEventListener'];
}>;

export type RouteController = Readonly<{
  destroy: () => void;
}>;

export type RouteControllerOptions = Readonly<{
  store: RouteStore;
  browser?: BrowserRouteEnvironment;
}>;

const replaceUnsupportedPath = (browser: BrowserRouteEnvironment): CanonicalRoute => {
  browser.history.replaceState({ route: CANONICAL_ROUTES.room }, '', CANONICAL_ROUTES.room);
  return CANONICAL_ROUTES.room;
};

/**
 * Keeps canonical store routes and browser history synchronized. Store-driven
 * activation pushes one entry; load and popstate application never push.
 */
export const createRouteController = ({
  store,
  browser = window,
}: RouteControllerOptions): RouteController => {
  let applyingBrowserRoute = false;

  const applyBrowserRoute = (source: RouteApplicationSource) => {
    const route =
      parseCanonicalRoute(browser.location.pathname) ?? replaceUnsupportedPath(browser);

    applyingBrowserRoute = true;
    try {
      store.getState().applyRoute(route, source);
    } finally {
      applyingBrowserRoute = false;
    }
  };

  const unsubscribe = store.subscribe((state, previousState) => {
    if (applyingBrowserRoute || state.route === previousState.route) {
      return;
    }

    if (browser.location.pathname !== state.route) {
      const restoredNavigationFrame =
        state.navigation.stack.length < previousState.navigation.stack.length;
      const updateHistory = restoredNavigationFrame
        ? browser.history.replaceState
        : browser.history.pushState;
      updateHistory.call(
        browser.history,
        { route: state.route },
        '',
        state.route,
      );
    }
  });

  const handlePopState = () => applyBrowserRoute('popstate');
  browser.addEventListener('popstate', handlePopState);
  applyBrowserRoute('load');

  return {
    destroy: () => {
      unsubscribe();
      browser.removeEventListener('popstate', handlePopState);
    },
  };
};
