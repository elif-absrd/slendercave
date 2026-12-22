import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { hotspotRegistry } from '../data/hotspotRegistry';
import { sceneConfig } from '../data/sceneConfig';
import { createSceneStore } from '../model/sceneStore';
import {
  createSceneViewportTransform,
  projectHotspot,
} from '../model/viewportTransform';
import { HotspotOverlay } from './HotspotOverlay';

const transform = createSceneViewportTransform({
  viewport: { width: 1000, height: 1000 },
  sourceSize: sceneConfig.sourceSize,
});

describe('HotspotOverlay', () => {
  it('renders only registry entries as native buttons in registry order', () => {
    render(
      <HotspotOverlay
        registry={hotspotRegistry}
        transform={transform}
        onActivate={vi.fn()}
      />,
    );

    const buttons = screen.getAllByRole('button');
    expect(buttons).toHaveLength(hotspotRegistry.length);
    expect(buttons.map((button) => button.dataset['hotspotId'])).toEqual(
      hotspotRegistry.map(({ id }) => id),
    );
    expect(buttons.map((button) => button.getAttribute('aria-label'))).toEqual(
      hotspotRegistry.map(({ label }) => label),
    );
    expect(buttons.every((button) => button.tagName === 'BUTTON')).toBe(true);
  });

  it.each([
    ['desktop', 1440, 900],
    ['tablet', 768, 1024],
    ['mobile', 390, 844],
  ] as const)(
    'preserves all semantic controls and cover alignment at the %s viewport',
    (_name, width, height) => {
      const responsiveTransform = createSceneViewportTransform({
        viewport: { width, height },
        sourceSize: sceneConfig.sourceSize,
      });

      render(
        <HotspotOverlay
          registry={hotspotRegistry}
          transform={responsiveTransform}
          onActivate={vi.fn()}
        />,
      );

      expect(responsiveTransform.fittedScene.width).toBeGreaterThanOrEqual(
        width - 0.001,
      );
      expect(responsiveTransform.fittedScene.height).toBeGreaterThanOrEqual(
        height - 0.001,
      );

      const buttons = screen.getAllByRole('button');
      expect(buttons).toHaveLength(hotspotRegistry.length);
      for (const [index, button] of buttons.entries()) {
        expect(button).toHaveAccessibleName(hotspotRegistry[index]?.label);
        expect(Number.parseFloat(button.style.width)).toBeGreaterThanOrEqual(44);
        expect(Number.parseFloat(button.style.height)).toBeGreaterThanOrEqual(44);
      }

      expect(screen.queryByText('Chess interaction planned')).not.toBeInTheDocument();
    },
  );

  it('projects each registry bound through the shared CSS-pixel transform', () => {
    render(
      <HotspotOverlay
        registry={hotspotRegistry}
        transform={transform}
        onActivate={vi.fn()}
      />,
    );

    const character = hotspotRegistry[0];
    if (character === undefined) throw new Error('Missing character hotspot fixture.');
    const { hitArea, visualBounds } = projectHotspot(transform, character.bounds);
    const button = screen.getByRole('button', { name: character.label });
    const indicator = button.querySelector('.hotspot-overlay__visual-bounds');

    expect(button).toHaveStyle({
      left: `${hitArea.x}px`,
      top: `${hitArea.y}px`,
      width: `${hitArea.width}px`,
      height: `${hitArea.height}px`,
    });
    expect(indicator).toHaveStyle({
      left: `${visualBounds.x - hitArea.x}px`,
      top: `${visualBounds.y - hitArea.y}px`,
      width: `${visualBounds.width}px`,
      height: `${visualBounds.height}px`,
    });
  });

  it('keeps placeholder entries accessible without persistent default text', () => {
    render(
      <HotspotOverlay
        registry={hotspotRegistry}
        transform={transform}
        onActivate={vi.fn()}
      />,
    );

    const placeholder = hotspotRegistry.find(
      ({ availability }) => availability === 'placeholder',
    );
    if (placeholder === undefined) throw new Error('Missing placeholder hotspot fixture.');
    const button = screen.getByRole('button', { name: placeholder.label });

    expect(button).toBeEnabled();
    expect(button).toHaveAttribute('data-availability', 'placeholder');
    expect(button).toHaveAccessibleName(placeholder.label);
    expect(screen.queryByText(placeholder.label)).not.toBeInTheDocument();

    fireEvent.pointerEnter(button);
    expect(screen.getByText(placeholder.label)).toBeInTheDocument();

    fireEvent.pointerLeave(button);
    expect(screen.queryByText(placeholder.label)).not.toBeInTheDocument();

    fireEvent.focus(button);
    expect(screen.getByText(placeholder.label)).toBeInTheDocument();
  });

  it('uses native click activation for pointer, touch, Enter, and Space input', async () => {
    const user = userEvent.setup();
    const onActivate = vi.fn();
    render(
      <HotspotOverlay
        registry={hotspotRegistry}
        transform={transform}
        onActivate={onActivate}
      />,
    );

    const hotspot = hotspotRegistry[0];
    if (hotspot === undefined) throw new Error('Missing hotspot fixture.');
    const button = screen.getByRole('button', { name: hotspot.label });

    await user.click(button);
    fireEvent.pointerDown(button, { pointerType: 'touch' });
    fireEvent.click(button, { detail: 1 });
    button.focus();
    await user.keyboard('{Enter}');
    await user.keyboard(' ');

    expect(onActivate.mock.calls).toEqual([
      [hotspot.id, 'pointer'],
      [hotspot.id, 'touch'],
      [hotspot.id, 'keyboard'],
      [hotspot.id, 'keyboard'],
    ]);
  });

  it('routes the arcade room hotspot to the canonical games experience', () => {
    const store = createSceneStore({ registry: hotspotRegistry });
    store.getState().setReducedMotion(true);
    render(
      <HotspotOverlay
        registry={hotspotRegistry}
        transform={transform}
        onActivate={store.getState().activateHotspot}
      />,
    );

    const arcade = hotspotRegistry.find(({ id }) => id === 'arcade');
    if (arcade === undefined) throw new Error('Missing arcade hotspot fixture.');
    fireEvent.click(screen.getByRole('button', { name: arcade.label }), { detail: 1 });

    expect(store.getState().route).toBe('/games');
    expect(store.getState().scene.view).toEqual({
      kind: 'focused',
      viewId: 'arcade-screen',
    });
    expect(store.getState().experience.active).toEqual({ kind: 'arcade' });
  });

  it('routes activation to the store target-kind dispatcher', () => {
    const store = createSceneStore({ registry: hotspotRegistry });
    render(
      <HotspotOverlay
        registry={hotspotRegistry}
        transform={transform}
        onActivate={store.getState().activateHotspot}
      />,
    );

    const chess = hotspotRegistry.find(({ id }) => id === 'chess');
    if (chess === undefined) throw new Error('Missing chess hotspot fixture.');
    fireEvent.click(screen.getByRole('button', { name: chess.label }), { detail: 1 });

    expect(store.getState().experience.active).toEqual({
      kind: 'chess-placeholder',
      messageKey: 'chess-planned',
    });
  });
});
