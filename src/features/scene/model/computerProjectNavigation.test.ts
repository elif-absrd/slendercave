import { describe, expect, it } from 'vitest';

import { createSceneStore } from './sceneStore';

const openProjectsList = () => {
  const store = createSceneStore();
  store.getState().applyRoute('/computer', 'load');
  store.getState().openComputerApp('projects');
  return store;
};

describe('CRT project navigation', () => {
  it('opens a project on top of the list; Back returns to the list, then the desktop', () => {
    const store = openProjectsList();

    store.getState().openComputerProject('cloudarmour');
    expect(store.getState().route).toBe('/projects/cloudarmour');
    expect(store.getState().experience.active).toEqual({
      kind: 'computer',
      app: 'projects',
      project: 'cloudarmour',
    });

    store.getState().closeActiveExperience();
    expect(store.getState().route).toBe('/projects');
    expect(store.getState().experience.active).toEqual({ kind: 'computer', app: 'projects' });

    store.getState().closeActiveExperience();
    expect(store.getState().route).toBe('/computer');
  });

  it('leaves the whole computer in one step from a project', () => {
    const store = openProjectsList();
    store.getState().openComputerProject('cloudarmour');

    store.getState().exitToRoom();

    expect(store.getState().route).toBe('/');
    expect(store.getState().experience.active).toEqual({ kind: 'none' });
  });

  it('ignores unknown projects and requests from outside the Projects list', () => {
    const store = openProjectsList();
    store.getState().openComputerProject('missing');
    expect(store.getState().route).toBe('/projects');

    const desktop = createSceneStore();
    desktop.getState().applyRoute('/computer', 'load');
    desktop.getState().openComputerProject('cloudarmour');
    expect(desktop.getState().route).toBe('/computer');
  });
});
