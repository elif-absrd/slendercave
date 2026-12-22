import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { InSceneContentSurface } from './InSceneContentSurface';

describe('InSceneContentSurface', () => {
  it('renders a named non-modal region and moves focus to its heading', () => {
    render(
      <>
        <main>Persistent basement scene</main>
        <InSceneContentSurface
          title="Surface title"
          titleId="surface-title"
          onRequestClose={vi.fn()}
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

  it('provides a visible Back path without trapping Tab', () => {
    const onRequestClose = vi.fn();
    render(
      <InSceneContentSurface
        title="Surface title"
        titleId="surface-title"
        onRequestClose={onRequestClose}
      >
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

    fireEvent.click(screen.getByRole('button', { name: 'Back to room' }));

    expect(onRequestClose).toHaveBeenCalledOnce();
  });
});
