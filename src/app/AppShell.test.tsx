import { fireEvent, render, screen } from '@testing-library/react';
import { useLayoutEffect, type ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../features/scene/components/RequiredResourceGate', () => ({
  RequiredResourceGate: ({ children }: Readonly<{ children: ReactNode }>) => children,
}));

vi.mock('../features/scene/components/BasementCanvas', () => ({
  BasementCanvas: ({
    onTransformChange,
  }: Readonly<{
    onTransformChange?: (transform: {
      viewport: { width: number; height: number };
      fittedScene: { x: number; y: number; width: number; height: number };
      focusCenter: { x: number; y: number };
      zoom: number;
      parallaxPx: { x: number; y: number };
    }) => void;
  }>) => {
    useLayoutEffect(() => {
      onTransformChange?.({
        viewport: { width: 1000, height: 600 },
        fittedScene: { x: 0, y: 0, width: 1000, height: 600 },
        focusCenter: { x: 0.3695, y: 0.541 },
        zoom: 4,
        parallaxPx: { x: 0, y: 0 },
      });
    }, [onTransformChange]);

    return <button type="button">Unaffected hotspot</button>;
  },
}));

vi.mock('../features/basketball/components/BasketballRoomLayer', () => ({
  BasketballRoomLayer: ({
    transform,
    onRequestClose,
  }: Readonly<{
    transform: { viewport: { width: number; height: number } };
    onRequestClose: () => void;
  }>) => (
    <section
      role="region"
      aria-label="Basketball"
      className="basketball-room-layer"
      style={{
        width: `${transform.viewport.width}px`,
        height: `${transform.viewport.height}px`,
      }}
    >
      <div data-testid="basketball-backdrop" onClick={onRequestClose} />
      <button type="button" aria-label="Basketball: lift and flick it up to shoot">
        Ball
      </button>
    </section>
  ),
}));

vi.mock('../features/content/components/ChessPlaceholderDialog', () => ({
  ChessPlaceholderDialog: () => {
    throw new Error('untrusted optional content failure');
  },
}));

import { hotspotRegistry } from '../features/scene/data/hotspotRegistry';
import { useSceneStore } from '../features/scene/model/sceneStore';
import { AppShell } from './AppShell';

describe('AppShell feature error isolation', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    const state = useSceneStore.getState();
    if (state.navigation.stack.length > 0) {
      state.closeActiveExperience();
    }
    useSceneStore.setState({
      route: '/',
      scene: {
        view: { kind: 'room' },
        transition: { kind: 'idle' },
        transitionToken: 0,
      },
      experience: { active: { kind: 'none' } },
      navigation: { stack: [], focusRestoreHotspotId: null },
      reducedMotion: { enabled: false },
    });
    window.history.replaceState({}, '', '/');
  });

  it('keeps room navigation mounted and closes a failed experience on an outside click', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const chess = hotspotRegistry.find((entry) => entry.id === 'chess');
    if (chess === undefined) throw new Error('Expected chess hotspot fixture.');
    const activation = useSceneStore.getState().activateHotspot(chess.id, 'keyboard');
    if (!activation.ok) throw new Error('Expected chess hotspot activation.');

    render(<AppShell />);

    expect(screen.getByText('Unaffected hotspot')).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Experience unavailable' })).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Back to room' })).not.toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent(
      'The rest of the portfolio is still available.',
    );

    fireEvent.click(screen.getByTestId('in-scene-backdrop'));
    expect(useSceneStore.getState().experience.active.kind).toBe('none');
  }, 15_000);

  it.each([
    ['/me', 'About and Skills', { kind: 'room' }],
  ] as const)(
    'renders direct %s content as an in-scene surface over the persistent storeroom',
    (path, surfaceName, expectedView) => {
      window.history.replaceState({}, '', path);

      render(<AppShell />);

      const scene = screen.getByRole('main', { name: 'Interactive basement scene' });
      const surface = screen.getByRole('region', { name: surfaceName });

      expect(scene).toContainElement(surface);
      expect(scene).not.toHaveAttribute('inert');
      expect(scene).not.toHaveAttribute('aria-hidden');
      expect(screen.queryByRole('dialog', { name: surfaceName })).not.toBeInTheDocument();
      expect(useSceneStore.getState().scene.view).toEqual(expectedView);

      expect(screen.queryByRole('button', { name: 'Back to room' })).not.toBeInTheDocument();
      fireEvent.click(screen.getByTestId('in-scene-backdrop'));

      expect(useSceneStore.getState().route).toBe('/');
      expect(useSceneStore.getState().scene.view).toEqual({ kind: 'room' });
      expect(useSceneStore.getState().experience.active).toEqual({ kind: 'none' });
    },
  );

  it('routes the CRT desktop, its apps, Back, Escape and outside clicks', () => {
    useSceneStore.setState({ reducedMotion: { enabled: true } });
    render(<AppShell />);

    fireEvent.click(
      screen.getByRole('button', { name: 'View projects on the desk computer' }),
      { detail: 0 },
    );
    expect(window.location.pathname).toBe('/computer');
    expect(screen.getByRole('region', { name: 'Computer' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Projects' }));
    expect(window.location.pathname).toBe('/projects');
    expect(useSceneStore.getState().experience.active).toEqual({
      kind: 'computer',
      app: 'projects',
    });

    // A project opens on its own route; Back steps out to the list, then the desktop.
    fireEvent.click(screen.getByRole('button', { name: /CloudArmour/ }));
    expect(window.location.pathname).toBe('/projects/cloudarmour');
    expect(screen.getByRole('article', { name: 'CloudArmour' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(window.location.pathname).toBe('/projects');
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(window.location.pathname).toBe('/computer');

    fireEvent.click(screen.getByRole('button', { name: 'Resume' }));
    expect(window.location.pathname).toBe('/resume');

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(window.location.pathname).toBe('/computer');

    fireEvent.click(screen.getByRole('button', { name: 'Resume' }));
    fireEvent.click(screen.getByTestId('computer-backdrop'));
    expect(window.location.pathname).toBe('/');
    expect(useSceneStore.getState().experience.active).toEqual({ kind: 'none' });
    expect(useSceneStore.getState().navigation.stack).toHaveLength(0);
  }, 15_000);

  it('opens direct /resume inside the CRT with Back leading to the desktop', () => {
    window.history.replaceState({}, '', '/resume');
    render(<AppShell />);

    expect(screen.getByRole('region', { name: 'Resume' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(window.location.pathname).toBe('/computer');
    expect(screen.getByRole('region', { name: 'Computer' })).toBeInTheDocument();
  });

  it('renders direct /games content in the focused cabinet over the persistent storeroom', () => {
    window.history.replaceState({}, '', '/games');

    render(<AppShell />);

    const scene = screen.getByRole('main', { name: 'Interactive basement scene' });
    const surface = screen.getByRole('region', { name: 'User-created arcade games' });

    expect(scene).not.toContainElement(surface);
    expect(document.body).toContainElement(surface);
    expect(scene).not.toHaveAttribute('inert');
    expect(scene).not.toHaveAttribute('aria-hidden');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Back to room' })).not.toBeInTheDocument();
    expect(useSceneStore.getState().route).toBe('/games');
    expect(useSceneStore.getState().scene.view).toEqual({
      kind: 'focused',
      viewId: 'arcade-screen',
    });
    expect(useSceneStore.getState().experience.active).toEqual({ kind: 'arcade' });

    // Clicking inside the cabinet keeps the arcade open.
    fireEvent.click(surface);
    expect(useSceneStore.getState().route).toBe('/games');

    // Clicking outside the cabinet returns to the room.
    fireEvent.click(screen.getByTestId('arcade-backdrop'));

    expect(window.location.pathname).toBe('/');
    expect(useSceneStore.getState().route).toBe('/');
    expect(useSceneStore.getState().scene.view).toEqual({ kind: 'room' });
    expect(useSceneStore.getState().experience.active).toEqual({ kind: 'none' });
  });

  it('renders direct /basketball gameplay inside the persistent storeroom scene', () => {
    window.history.replaceState({}, '', '/basketball');

    render(<AppShell />);

    const scene = screen.getByRole('main', { name: 'Interactive basement scene' });
    const layer = screen.getByRole('region', { name: 'Basketball' });

    expect(scene).toContainElement(layer);
    expect(layer).toHaveClass('basketball-room-layer');
    expect(layer).toHaveStyle({ width: '1000px', height: '600px' });
    expect(scene).not.toHaveAttribute('inert');
    expect(scene).not.toHaveAttribute('aria-hidden');
    expect(screen.queryByRole('dialog', { name: 'Basketball' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', {
      name: 'Basketball: lift and flick it up to shoot',
    })).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Back to room' })).not.toBeInTheDocument();

    // Basketball has no Back button; Escape leaves the game.
    fireEvent.keyDown(document, { key: 'Escape' });

    expect(useSceneStore.getState().route).toBe('/');
    expect(useSceneStore.getState().scene.view).toEqual({ kind: 'room' });
    expect(useSceneStore.getState().experience.active).toEqual({ kind: 'none' });
  });

  it('dispatches chrome navigation to the matching arcade target without unmounting the room', () => {
    useSceneStore.setState({ reducedMotion: { enabled: true } });

    render(<AppShell />);

    expect(screen.getByText('slendercave.')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Meet the portfolio owner' })).toHaveTextContent(
      'About',
    );
    expect(
      screen.getByRole('button', { name: 'View projects on the desk computer' }),
    ).toHaveTextContent('Computer');
    const arcadeControl = screen.getByRole('button', {
      name: 'Browse user-created arcade games',
    });
    expect(arcadeControl).toHaveTextContent('Arcade');
    expect(screen.getByRole('button', { name: 'Play the basketball game' })).toHaveTextContent(
      'Basketball',
    );
    expect(arcadeControl).toHaveAttribute('data-hotspot-id', 'arcade');
    expect(arcadeControl).toHaveAttribute('aria-pressed', 'false');

    fireEvent.click(arcadeControl, { detail: 0 });

    const unaffectedHotspot = screen.getByText('Unaffected hotspot');
    const scene = screen.getByRole('main', { name: 'Interactive basement scene' });
    const surface = screen.getByRole('region', {
      name: 'User-created arcade games',
    });
    const layer = surface.parentElement;

    expect(useSceneStore.getState().scene.view).toEqual({
      kind: 'focused',
      viewId: 'arcade-screen',
    });
    expect(useSceneStore.getState().experience.active).toEqual({ kind: 'arcade' });
    expect(useSceneStore.getState().route).toBe('/games');
    expect(window.location.pathname).toBe('/games');
    expect(arcadeControl).toHaveAttribute('aria-pressed', 'true');
    expect(unaffectedHotspot).toBeInTheDocument();
    expect(unaffectedHotspot).toBeEnabled();
    expect(scene).not.toHaveAttribute('inert');
    expect(scene).not.toHaveAttribute('aria-hidden');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(layer).toHaveClass('arcade-terminal-layer');
    expect(layer?.parentElement).toBe(document.body);

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(useSceneStore.getState().route).toBe('/');
    expect(window.location.pathname).toBe('/');
    expect(useSceneStore.getState().scene.view).toEqual({ kind: 'room' });
    expect(useSceneStore.getState().experience.active).toEqual({ kind: 'none' });
  });
});
