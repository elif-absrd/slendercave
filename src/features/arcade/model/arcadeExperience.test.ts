import { describe, expect, it } from 'vitest';

import { HOTSPOT_IDENTIFIERS, hotspotRegistry } from '../../scene/data/hotspotRegistry';
import { sceneConfig } from '../../scene/data/sceneConfig';
import { createSceneStore } from '../../scene/model/sceneStore';

const arcadeHotspot = () => {
  const hotspot = hotspotRegistry.find(
    ({ id }) => id === HOTSPOT_IDENTIFIERS.arcade,
  );
  if (hotspot === undefined) throw new Error('Missing arcade hotspot fixture.');
  return hotspot;
};

describe('focused arcade experience', () => {
  it('targets the configured full arcade cabinet bounds and opens after transition completion', () => {
    const store = createSceneStore();
    const hotspot = arcadeHotspot();

    expect(sceneConfig.focusedViews['arcade-screen']).toEqual({
      x: 0.315,
      y: 0.411,
      width: 0.083,
      height: 0.288,
    });

    const result = store.getState().activateHotspot(hotspot.id, 'pointer');

    expect(result).toEqual({
      ok: true,
      value: {
        kind: 'transition-started',
        token: 1,
        viewId: 'arcade-screen',
      },
    });
    expect(store.getState().scene.view).toEqual({
      kind: 'focused',
      viewId: 'arcade-screen',
    });
    expect(store.getState().route).toBe('/games');
    expect(store.getState().experience.active).toEqual({ kind: 'none' });

    store.getState().completeViewTransition(1);

    expect(store.getState().experience.active).toEqual({ kind: 'arcade' });
  });

  it('opens directly in reduced motion and restores the room and invoking hotspot on close', () => {
    const store = createSceneStore();
    const hotspot = arcadeHotspot();
    store.getState().setReducedMotion(true);

    const result = store.getState().activateHotspot(hotspot.id, 'keyboard');

    expect(result).toEqual({
      ok: true,
      value: {
        kind: 'experience-opened',
        experience: { kind: 'arcade' },
      },
    });
    expect(store.getState().scene).toMatchObject({
      view: { kind: 'focused', viewId: 'arcade-screen' },
      transition: { kind: 'idle' },
    });
    expect(store.getState().experience.active).toEqual({ kind: 'arcade' });
    expect(store.getState().route).toBe('/games');

    store.getState().closeActiveExperience();

    expect(store.getState().route).toBe('/');
    expect(store.getState().experience.active).toEqual({ kind: 'none' });
    expect(store.getState().scene.view).toEqual({ kind: 'room' });
    expect(store.getState().navigation.stack).toEqual([]);
    expect(store.getState().navigation.focusRestoreHotspotId).toBe(hotspot.id);
  });

  it('plays a game on top of the list: Back returns to the list, exit returns to the room', () => {
    const store = createSceneStore();
    const hotspot = arcadeHotspot();
    store.getState().setReducedMotion(true);
    store.getState().activateHotspot(hotspot.id, 'keyboard');

    store.getState().openArcadeGame('snake');

    expect(store.getState().route).toBe('/games/snake');
    expect(store.getState().experience.active).toEqual({ kind: 'arcade', game: 'snake' });
    expect(store.getState().scene.view).toEqual({ kind: 'focused', viewId: 'arcade-screen' });

    // Opening the same game again does nothing.
    store.getState().openArcadeGame('snake');
    expect(store.getState().navigation.stack).toHaveLength(2);

    store.getState().closeActiveExperience();
    expect(store.getState().route).toBe('/games');
    expect(store.getState().experience.active).toEqual({ kind: 'arcade' });

    store.getState().openArcadeGame('snake');
    store.getState().exitToRoom();
    expect(store.getState().route).toBe('/');
    expect(store.getState().experience.active).toEqual({ kind: 'none' });
    expect(store.getState().navigation.focusRestoreHotspotId).toBe(hotspot.id);
  });

  it('opens /games/snake directly with the game list underneath it', () => {
    const store = createSceneStore();

    store.getState().applyRoute('/games/snake', 'load');

    expect(store.getState().experience.active).toEqual({ kind: 'arcade', game: 'snake' });
    expect(store.getState().scene.view).toEqual({ kind: 'focused', viewId: 'arcade-screen' });
    expect(store.getState().navigation.stack.map(({ route }) => route)).toEqual(['/', '/games']);

    store.getState().closeActiveExperience();
    expect(store.getState().route).toBe('/games');
    expect(store.getState().experience.active).toEqual({ kind: 'arcade' });
  });

  it.each([
    ['/games/breakout', 'breakout'],
    ['/games/basement-bat', 'bat'],
  ] as const)('opens %s directly', (route, game) => {
    const store = createSceneStore();

    store.getState().applyRoute(route, 'load');

    expect(store.getState().experience.active).toEqual({ kind: 'arcade', game });
    store.getState().closeActiveExperience();
    expect(store.getState().route).toBe('/games');
  });

  it('only opens games from the arcade list', () => {
    const store = createSceneStore();

    store.getState().openArcadeGame('snake');

    expect(store.getState().route).toBe('/');
    expect(store.getState().experience.active).toEqual({ kind: 'none' });
  });
});
