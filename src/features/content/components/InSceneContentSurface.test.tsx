import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { IN_SCENE_CLOSE_HINT, InSceneContentSurface } from './InSceneContentSurface';

describe('InSceneContentSurface', () => {
  it('renders a named non-modal region and moves focus to its heading', () => {
    render(
      <>
        <main>Persistent basement scene</main>
        <InSceneContentSurface
          title="Surface title"
          titleId="surface-title"
        >
          <a href="https://example.com">Surface destination</a>
        </InSceneContentSurface>
      </>,
    );

    const surface = screen.getByRole('region', { name: 'Surface title' });
    const heading = screen.getByRole('heading', { name: 'Surface title' });

    expect(surface.tagName).toBe('SECTION');
    expect(heading).toHaveFocus();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('main')).not.toHaveAttribute('inert');
    expect(screen.getByRole('main')).not.toHaveAttribute('aria-hidden');
  });

  it('has no Back button, explains how to close and does not trap Tab', () => {
    render(
      <InSceneContentSurface title="Surface title" titleId="surface-title">
        <button type="button">Content action</button>
      </InSceneContentSurface>,
    );

    const tabEvent = new KeyboardEvent('keydown', {
      key: 'Tab',
      bubbles: true,
      cancelable: true,
    });
    screen.getByRole('button', { name: 'Content action' }).dispatchEvent(tabEvent);
    expect(tabEvent.defaultPrevented).toBe(false);

    expect(screen.queryByRole('button', { name: /back/i })).not.toBeInTheDocument();
    expect(screen.getByText(IN_SCENE_CLOSE_HINT)).toBeVisible();
  });
});
