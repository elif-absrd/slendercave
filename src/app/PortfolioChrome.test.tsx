import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { hotspotRegistry } from '../features/scene/data/hotspotRegistry';
import type {
  ActiveExperience,
  SceneTransition,
} from '../features/scene/model/sceneTypes';
import { PortfolioChrome } from './PortfolioChrome';

const noExperience: ActiveExperience = { kind: 'none' };
const idleTransition: SceneTransition = { kind: 'idle' };

describe('PortfolioChrome', () => {
  it('renders the brand and only the four existing experience shortcuts', () => {
    const { container } = render(
      <PortfolioChrome
        registry={hotspotRegistry}
        activeExperience={noExperience}
        transition={idleTransition}
        onActivate={vi.fn()}
      />,
    );

    expect(screen.getByText('slendercave.')).toBeVisible();
    expect(screen.getByRole('navigation', { name: 'Portfolio experiences' })).toBeVisible();
    expect(screen.getAllByRole('button')).toHaveLength(4);
    expect(screen.getByRole('button', { name: 'Meet the portfolio owner' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'View projects on the desk computer' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Browse user-created arcade games' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Play the basketball game' })).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Chess interaction planned' })).not.toBeInTheDocument();
    expect(container.querySelector('a')).not.toBeInTheDocument();
  });

  it('dispatches keyboard controls through the typed hotspot activation handler', async () => {
    const user = userEvent.setup();
    const onActivate = vi.fn();
    render(
      <PortfolioChrome
        registry={hotspotRegistry}
        activeExperience={noExperience}
        transition={idleTransition}
        onActivate={onActivate}
      />,
    );

    await user.tab();
    const aboutControl = screen.getByRole('button', {
      name: 'Meet the portfolio owner',
    });
    expect(aboutControl).toHaveFocus();
    await user.keyboard('{Enter}');

    expect(onActivate).toHaveBeenCalledWith(
      hotspotRegistry.find((hotspot) => hotspot.target.kind === 'open-character')?.id,
      'keyboard',
    );
  });

  it('dispatches every shortcut to its corresponding existing hotspot', () => {
    const onActivate = vi.fn();
    render(
      <PortfolioChrome
        registry={hotspotRegistry}
        activeExperience={noExperience}
        transition={idleTransition}
        onActivate={onActivate}
      />,
    );

    for (const button of screen.getAllByRole('button')) {
      fireEvent.click(button, { detail: 0 });
    }

    expect(onActivate.mock.calls).toEqual([
      ['character', 'keyboard'],
      ['desk-computer', 'keyboard'],
      ['arcade', 'keyboard'],
      ['basketball', 'keyboard'],
    ]);
  });

  it('marks an open or transitioning experience as active', () => {
    const { rerender } = render(
      <PortfolioChrome
        registry={hotspotRegistry}
        activeExperience={{ kind: 'character' }}
        transition={idleTransition}
        onActivate={vi.fn()}
      />,
    );

    expect(screen.getByRole('button', { name: 'Meet the portfolio owner' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    rerender(
      <PortfolioChrome
        registry={hotspotRegistry}
        activeExperience={noExperience}
        transition={{
          kind: 'pending',
          token: 1,
          viewId: 'monitor',
          experience: { kind: 'computer', app: 'desktop' },
        }}
        onActivate={vi.fn()}
      />,
    );

    expect(
      screen.getByRole('button', { name: 'View projects on the desk computer' }),
    ).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Play the basketball game' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
  });
});
