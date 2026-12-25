import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axe } from 'jest-axe';
import { useLayoutEffect, type ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../features/scene/components/RequiredResourceGate', () => ({
  RequiredResourceGate: ({ children }: Readonly<{ children: ReactNode }>) => children,
}));

vi.mock('../features/scene/components/BasementCanvas', () => ({
  BasementCanvas: ({
    registerHotspot,
    onTransformChange,
  }: Readonly<{
    registerHotspot?: (id: string, element: HTMLButtonElement | null) => void;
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
        focusCenter: { x: 0.5, y: 0.5 },
        zoom: 1,
        parallaxPx: { x: 0, y: 0 },
      });
    }, [onTransformChange]);

    return (
      <div aria-label="Room hotspots">
        {['character', 'desk-computer', 'arcade', 'basketball', 'chess'].map((id) => (
          <button
            key={id}
            ref={(element) => registerHotspot?.(id, element)}
            type="button"
            data-room-hotspot={id}
          >
            Room {id}
          </button>
        ))}
      </div>
    );
  },
}));

import { hotspotRegistry } from '../features/scene/data/hotspotRegistry';
import { useSceneStore } from '../features/scene/model/sceneStore';
import { AppShell } from './AppShell';

const chromeLabels = {
  character: 'Meet the portfolio owner',
  'desk-computer': 'View projects on the desk computer',
  arcade: 'Browse user-created arcade games',
  basketball: 'Play the basketball game',
} as const;

type ChromeHotspotId = keyof typeof chromeLabels;
type ExperienceFixture = Readonly<{
  hotspotId: 'character' | 'desk-computer' | 'arcade' | 'basketball' | 'chess';
  regionName: string;
  initialFocusName: string;
  initialFocusRole: 'button' | 'heading';
}>;

const experienceFixtures: readonly ExperienceFixture[] = [
  {
    hotspotId: 'character',
    regionName: 'About and Skills',
    initialFocusName: 'About and Skills',
    initialFocusRole: 'heading',
  },
  {
    hotspotId: 'desk-computer',
    regionName: 'Computer',
    initialFocusName: 'Computer',
    initialFocusRole: 'heading',
  },
  {
    hotspotId: 'arcade',
    regionName: 'User-created arcade games',
    initialFocusName: 'User-created arcade games',
    initialFocusRole: 'heading',
  },
  {
    hotspotId: 'chess',
    regionName: 'Chess interaction planned',
    initialFocusName: 'Chess interaction planned',
    initialFocusRole: 'heading',
  },
  {
    hotspotId: 'basketball',
    regionName: 'Basketball',
    initialFocusName: 'Basketball: lift and flick it up to shoot',
    initialFocusRole: 'button',
  },
];

const getRoomHotspot = (id: ExperienceFixture['hotspotId']): HTMLButtonElement => {
  const element = document.querySelector<HTMLButtonElement>(`[data-room-hotspot="${id}"]`);
  if (element === null) throw new Error(`Missing room hotspot ${id}.`);
  return element;
};

const activateExperience = async (
  id: ExperienceFixture['hotspotId'],
  user: ReturnType<typeof userEvent.setup>,
): Promise<void> => {
  if (id === 'chess') {
    const hotspot = hotspotRegistry.find((entry) => entry.id === id);
    if (hotspot === undefined) throw new Error('Missing chess hotspot fixture.');
    getRoomHotspot(id).focus();
    act(() => {
      useSceneStore.getState().activateHotspot(hotspot.id, 'keyboard');
    });
    return;
  }

  await user.click(screen.getByRole('button', { name: chromeLabels[id as ChromeHotspotId] }));
};

describe('AppShell in-scene experience validation', () => {
  beforeEach(() => {
    window.history.replaceState({}, '', '/');
    useSceneStore.setState({
      route: '/',
      scene: {
        view: { kind: 'room' },
        transition: { kind: 'idle' },
        transitionToken: 0,
      },
      experience: { active: { kind: 'none' } },
      navigation: { stack: [], focusRestoreHotspotId: null },
      reducedMotion: { enabled: true },
      basketball: { session: { kind: 'idle' } },
    });
  });

  it.each(experienceFixtures)(
    '$regionName stays non-modal, accessible, and restores its room invoker',
    async ({ hotspotId, regionName, initialFocusName, initialFocusRole }) => {
      const user = userEvent.setup();
      const { container } = render(<AppShell />);
      const scene = screen.getByRole('main', { name: 'Interactive basement scene' });
      const invoker = getRoomHotspot(hotspotId);

      await activateExperience(hotspotId, user);

      const region = await screen.findByRole('region', { name: regionName });
      const initialFocus = await screen.findByRole(initialFocusRole, {
        name: initialFocusName,
      });

      const fullScreenOverlay = hotspotId === 'arcade' || hotspotId === 'desk-computer';
      if (fullScreenOverlay) {
        // The arcade cabinet and CRT computer are full-screen overlays above the scene.
        expect(document.body).toContainElement(region);
      } else {
        expect(scene).toContainElement(region);
      }
      expect(scene).not.toHaveAttribute('inert');
      expect(scene).not.toHaveAttribute('aria-hidden');
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      await waitFor(() => expect(initialFocus).toHaveFocus());

      await user.tab();
      expect(initialFocus).not.toHaveFocus();
      if (hotspotId === 'arcade' || hotspotId === 'desk-computer') {
        expect(document.activeElement).not.toBe(document.body);
      } else {
        // Room panels have no buttons, so Tab leaves them instead of being trapped.
        expect(region).not.toContainElement(document.activeElement as HTMLElement | null);
      }

      expect((await axe(fullScreenOverlay ? document.body : container)).violations).toEqual([]);

      if (hotspotId === 'arcade') {
        await user.click(screen.getByTestId('arcade-backdrop'));
      } else if (hotspotId === 'desk-computer') {
        await user.click(screen.getByTestId('computer-backdrop'));
      } else if (hotspotId === 'basketball') {
        // Basketball has no Back button; clicking the room around the ball leaves it.
        expect(within(region).queryByRole('button', { name: 'Back to room' })).not.toBeInTheDocument();
        await user.click(within(region).getByTestId('basketball-backdrop'));
      } else {
        // Panels have no Back button; clicking the room around them closes them.
        expect(within(region).queryByRole('button', { name: 'Back to room' })).not.toBeInTheDocument();
        await user.click(screen.getByTestId('in-scene-backdrop'));
      }

      await waitFor(() => expect(invoker).toHaveFocus());
      expect(screen.queryByRole('region', { name: regionName })).not.toBeInTheDocument();
      expect(scene).toBeInTheDocument();
      expect(useSceneStore.getState().route).toBe('/');
    },
    20_000,
  );

  it('Escape closes an in-scene route and restores the invoking hotspot', async () => {
    const user = userEvent.setup();
    render(<AppShell />);
    const invoker = getRoomHotspot('character');

    await activateExperience('character', user);
    expect(await screen.findByRole('region', { name: 'About and Skills' })).toBeVisible();

    await user.keyboard('{Escape}');

    await waitFor(() => expect(invoker).toHaveFocus());
    expect(screen.queryByRole('region', { name: 'About and Skills' })).not.toBeInTheDocument();
    expect(useSceneStore.getState().route).toBe('/');
  });
});
