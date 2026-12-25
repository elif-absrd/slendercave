import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { InSceneContentLayer } from './InSceneContentLayer';
import { InSceneContentSurface } from './InSceneContentSurface';

const renderLayer = () => {
  const onRequestClose = vi.fn();
  render(
    <InSceneContentLayer onRequestClose={onRequestClose}>
      <InSceneContentSurface title="Surface title" titleId="surface-title">
        <p>Panel text</p>
      </InSceneContentSurface>
    </InSceneContentLayer>,
  );
  return onRequestClose;
};

describe('InSceneContentLayer', () => {
  it('closes once when the room around the panel is clicked', () => {
    const onRequestClose = renderLayer();

    fireEvent.click(screen.getByTestId('in-scene-backdrop'));
    fireEvent.click(screen.getByTestId('in-scene-backdrop'));

    expect(onRequestClose).toHaveBeenCalledOnce();
  });

  it('stays open when the panel itself is clicked', () => {
    const onRequestClose = renderLayer();

    fireEvent.click(screen.getByText('Panel text'));
    fireEvent.click(screen.getByRole('region', { name: 'Surface title' }));

    expect(onRequestClose).not.toHaveBeenCalled();
  });

  it('shows [Back to Home] over the room around the panel, not over the panel', () => {
    renderLayer();
    const hint = screen.getByTestId('back-to-home-hint');

    fireEvent.pointerMove(screen.getByTestId('in-scene-backdrop'), { pointerType: 'mouse', clientX: 5, clientY: 5 });
    expect(hint).toHaveAttribute('data-visible', 'true');

    fireEvent.pointerMove(screen.getByText('Panel text'), { pointerType: 'mouse', clientX: 50, clientY: 50 });
    expect(hint).toHaveAttribute('data-visible', 'false');
  });
});
