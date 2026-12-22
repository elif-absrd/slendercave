import { describe, expect, it } from 'vitest';

import { createIdentifier } from '../../shared/model';
import { hotspotRegistry } from '../../scene/data/hotspotRegistry';
import { createSceneStore } from '../../scene/model/sceneStore';

describe('navigation close transition', () => {
  it('restores exactly one frame and remains idempotent', () => {
    const store = createSceneStore();
    const character = hotspotRegistry.find(({ id }) => id === 'character');
    if (character === undefined) throw new Error('Missing character hotspot fixture.');

    store.getState().activateHotspot(character.id, 'keyboard');
    expect(store.getState().navigation.stack).toHaveLength(1);

    store.getState().closeActiveExperience();
    const restored = store.getState();
    expect(restored.scene.view).toEqual({ kind: 'room' });
    expect(restored.experience.active).toEqual({ kind: 'none' });
    expect(restored.navigation.stack).toHaveLength(0);
    expect(restored.navigation.focusRestoreHotspotId).toBe(character.id);

    store.getState().closeActiveExperience();
    expect(store.getState()).toEqual(restored);
  });

  it('restores the room and arcade invoker when the terminal Back action closes', () => {
    const store = createSceneStore();
    const arcade = hotspotRegistry.find(({ id }) => id === 'arcade');
    if (arcade === undefined) throw new Error('Missing arcade hotspot fixture.');
    store.getState().setReducedMotion(true);

    const activation = store.getState().activateHotspot(arcade.id, 'keyboard');

    expect(activation).toEqual({
      ok: true,
      value: { kind: 'experience-opened', experience: { kind: 'arcade' } },
    });
    expect(store.getState().scene.view).toEqual({
      kind: 'focused',
      viewId: 'arcade-screen',
    });
    expect(store.getState().route).toBe('/games');

    store.getState().closeActiveExperience();

    expect(store.getState().route).toBe('/');
    expect(store.getState().scene.view).toEqual({ kind: 'room' });
    expect(store.getState().experience.active).toEqual({ kind: 'none' });
    expect(store.getState().navigation.focusRestoreHotspotId).toBe(arcade.id);
  });

  it.each([
    ['/me', { kind: 'room' }, { kind: 'character' }],
    ['/computer', { kind: 'focused', viewId: 'monitor' }, { kind: 'computer', app: 'desktop' }],
    ['/games', { kind: 'focused', viewId: 'arcade-screen' }, { kind: 'arcade' }],
    ['/basketball', { kind: 'room' }, { kind: 'basketball' }],
  ] as const)(
    'applies direct route %s and restores the base storeroom on close',
    (route, expectedView, expectedExperience) => {
      const store = createSceneStore();

      store.getState().applyRoute(route, 'load');

      expect(store.getState().route).toBe(route);
      expect(store.getState().scene.view).toEqual(expectedView);
      expect(store.getState().experience.active).toMatchObject(expectedExperience);
      expect(store.getState().navigation.stack).toHaveLength(1);

      store.getState().closeActiveExperience();

      expect(store.getState().route).toBe('/');
      expect(store.getState().scene.view).toEqual({ kind: 'room' });
      expect(store.getState().experience.active).toEqual({ kind: 'none' });
      expect(store.getState().navigation.stack).toHaveLength(0);
    },
  );

  it('creates a fresh canonical basketball session after closing and reopening', () => {
    const store = createSceneStore();
    const basketball = hotspotRegistry.find(({ id }) => id === 'basketball');
    const shotId = createIdentifier('scored-shot', 'Shot');
    if (basketball === undefined) throw new Error('Missing basketball hotspot fixture.');
    if (!shotId.ok) throw new Error('Expected a valid shot identifier fixture.');

    const firstActivation = store
      .getState()
      .activateHotspot(basketball.id, 'pointer');
    if (
      !firstActivation.ok ||
      firstActivation.value.kind !== 'experience-opened' ||
      firstActivation.value.experience.kind !== 'basketball'
    ) {
      throw new Error('Expected basketball to open from its hotspot.');
    }
    const firstSessionId = firstActivation.value.experience.sessionId;

    expect(store.getState().basketball.session).toEqual({
      kind: 'active',
      sessionId: firstSessionId,
      score: 0,
      scoredShotIds: [],
    });

    store.getState().recordBasket(shotId.value);
    expect(store.getState().basketball.session).toMatchObject({ score: 1 });

    store.getState().closeActiveExperience();
    expect(store.getState().basketball.session).toEqual({ kind: 'idle' });

    const secondActivation = store
      .getState()
      .activateHotspot(basketball.id, 'keyboard');
    if (
      !secondActivation.ok ||
      secondActivation.value.kind !== 'experience-opened' ||
      secondActivation.value.experience.kind !== 'basketball'
    ) {
      throw new Error('Expected basketball to reopen from its hotspot.');
    }

    expect(secondActivation.value.experience.sessionId).not.toBe(firstSessionId);
    expect(store.getState().basketball.session).toEqual({
      kind: 'active',
      sessionId: secondActivation.value.experience.sessionId,
      score: 0,
      scoredShotIds: [],
    });
  });

  it('opens Projects only after the current monitor transition completes', () => {
    const store = createSceneStore();
    const projects = hotspotRegistry.find(({ id }) => id === 'desk-computer');
    if (projects === undefined) throw new Error('Missing projects hotspot fixture.');

    const activation = store.getState().activateHotspot(projects.id, 'pointer');
    if (!activation.ok || activation.value.kind !== 'transition-started') {
      throw new Error('Expected a focused transition fixture.');
    }

    expect(store.getState().scene.view).toEqual({ kind: 'focused', viewId: 'monitor' });
    expect(store.getState().experience.active).toEqual({ kind: 'none' });

    store.getState().completeViewTransition(activation.value.token + 1);
    expect(store.getState().experience.active).toEqual({ kind: 'none' });

    store.getState().completeViewTransition(activation.value.token);
    expect(store.getState().experience.active).toEqual({ kind: 'computer', app: 'desktop' });
  });

  it('opens Projects immediately at the monitor view when reduced motion is enabled', () => {
    const store = createSceneStore();
    const projects = hotspotRegistry.find(({ id }) => id === 'desk-computer');
    if (projects === undefined) throw new Error('Missing projects hotspot fixture.');
    store.getState().setReducedMotion(true);

    const activation = store.getState().activateHotspot(projects.id, 'keyboard');

    expect(activation).toEqual({
      ok: true,
      value: { kind: 'experience-opened', experience: { kind: 'computer', app: 'desktop' } },
    });
    expect(store.getState().scene.view).toEqual({ kind: 'focused', viewId: 'monitor' });
    expect(store.getState().scene.transition).toEqual({ kind: 'idle' });
  });

  it('cancels a pending focused transition and ignores its stale completion', () => {
    const store = createSceneStore();
    const projects = hotspotRegistry.find(({ id }) => id === 'desk-computer');
    if (projects === undefined) throw new Error('Missing projects hotspot fixture.');

    const activation = store.getState().activateHotspot(projects.id, 'pointer');
    if (!activation.ok || activation.value.kind !== 'transition-started') {
      throw new Error('Expected a focused transition fixture.');
    }

    store.getState().closeActiveExperience();
    store.getState().completeViewTransition(activation.value.token);

    expect(store.getState().scene.view).toEqual({ kind: 'room' });
    expect(store.getState().experience.active).toEqual({ kind: 'none' });
    expect(store.getState().navigation.stack).toHaveLength(0);
    expect(store.getState().navigation.focusRestoreHotspotId).toBe(projects.id);
  });
});
