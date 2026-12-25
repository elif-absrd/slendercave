import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { BACK_TO_HOME_LABEL, useBackToHomeHint } from './BackToHomeHint';

function Backdrop() {
  const hint = useBackToHomeHint();
  return (
    <div data-testid="backdrop" {...hint.handlers}>
      {hint.label}
      <section data-testid="content">Experience</section>
    </div>
  );
}

const label = () => screen.getByTestId('back-to-home-hint');

describe('useBackToHomeHint', () => {
  it('shows [Back to Home] next to the mouse over the backdrop only', () => {
    render(<Backdrop />);

    expect(label()).toHaveTextContent(BACK_TO_HOME_LABEL);
    expect(BACK_TO_HOME_LABEL).toBe('[Back to Home]');
    expect(label()).toHaveAttribute('aria-hidden', 'true');
    expect(label()).toHaveAttribute('data-visible', 'false');
    expect(document.body).toContainElement(label());

    fireEvent.pointerMove(screen.getByTestId('backdrop'), { pointerType: 'mouse', clientX: 40, clientY: 50 });
    expect(label()).toHaveAttribute('data-visible', 'true');
    expect(label().style.transform).toBe('translate(56px, 66px)');

    fireEvent.pointerMove(screen.getByTestId('content'), { pointerType: 'mouse', clientX: 300, clientY: 300 });
    expect(label()).toHaveAttribute('data-visible', 'false');

    fireEvent.pointerMove(screen.getByTestId('backdrop'), { pointerType: 'pen', clientX: 10, clientY: 10 });
    expect(label()).toHaveAttribute('data-visible', 'true');
    fireEvent.pointerLeave(screen.getByTestId('backdrop'));
    expect(label()).toHaveAttribute('data-visible', 'false');
  });

  it('stays hidden for touch, which has no hover', () => {
    render(<Backdrop />);

    fireEvent.pointerMove(screen.getByTestId('backdrop'), { pointerType: 'touch', clientX: 40, clientY: 50 });

    expect(label()).toHaveAttribute('data-visible', 'false');
  });
});
