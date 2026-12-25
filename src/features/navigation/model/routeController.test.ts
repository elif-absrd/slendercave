import { describe, expect, it, vi } from 'vitest';

import { hotspotRegistry } from '../../scene/data/hotspotRegistry';
import { createSceneStore } from '../../scene/model/sceneStore';
import {
  CANONICAL_ROUTES,
  createRouteController,
  parseCanonicalRoute,
} from './routeController';

const createBrowser = (initialPathname: string) => {
  const location = { pathname: initialPathname };
  const listeners = new Set<EventListener>();
  const updatePath = (url: string | URL | null | undefined) => {
    if (url !== null && url !== undefined) {
      location.pathname = new URL(String(url), 'https://portfolio.test').pathname;
    }
  };
  const history = {
    pushState: vi.fn((_data: unknown, _unused: string, url?: string | URL | null) => {
      updatePath(url);
    }),
    replaceState: vi.fn((_data: unknown, _unused: string, url?: string | URL | null) => {
      updatePath(url);
    }),
  };
  const browser = {
    location,
    history,
    addEventListener: vi.fn((type: string, listener: EventListenerOrEventListenerObject) => {
      if (type === 'popstate' && typeof listener === 'function') listeners.add(listener);
    }) as Window['addEventListener'],
    removeEventListener: vi.fn((type: string, listener: EventListenerOrEventListenerObject) => {
      if (type === 'popstate' && typeof listener === 'function') listeners.delete(listener);
    }) as Window['removeEventListener'],
  };

  return {
    browser,
    history,
    navigateByHistory: (pathname: string) => {
      location.pathname = pathname;
      for (const listener of listeners) listener(new PopStateEvent('popstate'));
    },
  };
};

const hotspot = (id: string) => {
  const value = hotspotRegistry.find((entry) => entry.id === id);
  if (value === undefined) throw new Error(`Missing ${id} hotspot fixture.`);
  return value;
};

describe('routeController', () => {
  it('parses only the approved exact canonical paths', () => {
    expect(parseCanonicalRoute('/')).toBe(CANONICAL_ROUTES.room);
    expect(parseCanonicalRoute('/me')).toBe(CANONICAL_ROUTES.about);
    expect(parseCanonicalRoute('/projects')).toBe(CANONICAL_ROUTES.project);
    expect(parseCanonicalRoute('/games')).toBe(CANONICAL_ROUTES.games);
    expect(parseCanonicalRoute('/basketball')).toBe(CANONICAL_ROUTES.basketball);
    expect(parseCanonicalRoute('/about me')).toBeNull();
    expect(parseCanonicalRoute('/project')).toBeNull();
  });

  it('replaces an unsupported initial path with the base storeroom route', () => {
    const store = createSceneStore();
    const { browser, history } = createBrowser('/unsupported');

    const controller = createRouteController({ store, browser });

    expect(history.replaceState).toHaveBeenCalledOnce();
    expect(history.replaceState).toHaveBeenCalledWith(
      { route: '/' },
      '',
      '/',
    );
    expect(store.getState().route).toBe('/');
    expect(store.getState().scene.view).toEqual({ kind: 'room' });
    controller.destroy();
  });

  it.each([
    ['character', '/me'],
    ['desk-computer', '/computer'],
    ['arcade', '/games'],
    ['basketball', '/basketball'],
  ] as const)('pushes the canonical route for %s hotspot activation', (id, route) => {
    const store = createSceneStore();
    store.getState().setReducedMotion(true);
    const { browser, history } = createBrowser('/');
    const controller = createRouteController({ store, browser });

    store.getState().activateHotspot(hotspot(id).id, 'keyboard');

    expect(store.getState().route).toBe(route);
    expect(history.pushState).toHaveBeenCalledOnce();
    expect(history.pushState).toHaveBeenCalledWith({ route }, '', route);
    controller.destroy();
  });

  it('applies popstate routes without pushing duplicate history entries', () => {
    const store = createSceneStore();
    const { browser, history, navigateByHistory } = createBrowser('/');
    const controller = createRouteController({ store, browser });

    navigateByHistory('/me');

    expect(store.getState().route).toBe('/me');
    expect(store.getState().scene.view).toEqual({ kind: 'room' });
    expect(store.getState().experience.active).toEqual({ kind: 'character' });
    expect(history.pushState).not.toHaveBeenCalled();

    navigateByHistory('/projects');

    expect(store.getState().route).toBe('/projects');
    expect(store.getState().scene.view).toEqual({ kind: 'focused', viewId: 'monitor' });
    expect(store.getState().experience.active).toEqual({ kind: 'computer', app: 'projects' });
    expect(history.pushState).not.toHaveBeenCalled();

    navigateByHistory('/games');

    expect(store.getState().route).toBe('/games');
    expect(store.getState().scene.view).toEqual({
      kind: 'focused',
      viewId: 'arcade-screen',
    });
    expect(store.getState().experience.active).toEqual({ kind: 'arcade' });
    expect(history.pushState).not.toHaveBeenCalled();

    navigateByHistory('/basketball');

    expect(store.getState().route).toBe('/basketball');
    expect(store.getState().scene.view).toEqual({ kind: 'room' });
    expect(store.getState().experience.active.kind).toBe('basketball');
    expect(store.getState().basketball.session.kind).toBe('active');
    expect(history.pushState).not.toHaveBeenCalled();

    navigateByHistory('/');

    expect(store.getState().route).toBe('/');
    expect(store.getState().scene.view).toEqual({ kind: 'room' });
    expect(store.getState().experience.active).toEqual({ kind: 'none' });
    expect(history.pushState).not.toHaveBeenCalled();
    controller.destroy();
  });

  it.each([
    ['/me', { kind: 'room' }, 'character'],
    ['/computer', { kind: 'focused', viewId: 'monitor' }, 'computer'],
    ['/projects', { kind: 'focused', viewId: 'monitor' }, 'computer'],
    ['/resume', { kind: 'focused', viewId: 'monitor' }, 'computer'],
    ['/games', { kind: 'focused', viewId: 'arcade-screen' }, 'arcade'],
    ['/basketball', { kind: 'room' }, 'basketball'],
  ] as const)(
    'applies direct canonical load %s without adding a duplicate history entry',
    (route, expectedView, expectedExperience) => {
      const store = createSceneStore();
      const { browser, history } = createBrowser(route);
      const controller = createRouteController({ store, browser });
      const firstState = store.getState();

      expect(firstState.route).toBe(route);
      expect(firstState.scene.view).toEqual(expectedView);
      expect(firstState.experience.active.kind).toBe(expectedExperience);
      expect(history.pushState).not.toHaveBeenCalled();
      expect(history.replaceState).not.toHaveBeenCalled();

      const firstSession = firstState.basketball.session;
      firstState.applyRoute(route, 'popstate');
      expect(store.getState().basketball.session).toEqual(firstSession);
      expect(history.pushState).not.toHaveBeenCalled();
      controller.destroy();
    },
  );

  it('replaces the active history entry when visible Back closes the games route', () => {
    const store = createSceneStore();
    store.getState().setReducedMotion(true);
    const { browser, history } = createBrowser('/');
    const controller = createRouteController({ store, browser });

    store.getState().activateHotspot(hotspot('arcade').id, 'keyboard');
    expect(store.getState().route).toBe('/games');
    store.getState().closeActiveExperience();

    expect(store.getState().route).toBe('/');
    expect(store.getState().scene.view).toEqual({ kind: 'room' });
    expect(store.getState().experience.active).toEqual({ kind: 'none' });
    expect(history.replaceState).toHaveBeenLastCalledWith({ route: '/' }, '', '/');
    expect(history.pushState).toHaveBeenCalledOnce();
    controller.destroy();
  });

  it('accepts /projects/<slug> only for projects that exist', () => {
    expect(parseCanonicalRoute('/projects/cloudarmour')).toBe('/projects/cloudarmour');
    expect(parseCanonicalRoute('/projects/not-a-project')).toBeNull();
    expect(parseCanonicalRoute('/projects/')).toBeNull();
    expect(parseCanonicalRoute('/projects/CloudArmour')).toBeNull();
  });

  it('opens a project page directly with the list and desktop underneath it', () => {
    const store = createSceneStore();
    const { browser } = createBrowser('/projects/cloudarmour');
    const controller = createRouteController({ store, browser });

    expect(store.getState().experience.active).toEqual({
      kind: 'computer',
      app: 'projects',
      project: 'cloudarmour',
    });
    expect(store.getState().navigation.stack.map(({ route }) => route)).toEqual([
      '/',
      '/computer',
      '/projects',
    ]);

    store.getState().closeActiveExperience();
    expect(browser.location.pathname).toBe('/projects');
    expect(store.getState().experience.active).toEqual({ kind: 'computer', app: 'projects' });
    controller.destroy();
  });
});
