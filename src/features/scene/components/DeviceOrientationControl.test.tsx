import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { DeviceOrientationControl } from './DeviceOrientationControl';

describe('DeviceOrientationControl', () => {
  it('requests access only after the visitor activates the control', () => {
    const requestAccess = vi.fn();

    render(
      <DeviceOrientationControl
        mode="permission-required"
        onRequestAccess={requestAccess}
      />,
    );

    expect(requestAccess).not.toHaveBeenCalled();
    expect(screen.getByRole('status')).toHaveTextContent('Motion controls are off');

    fireEvent.click(screen.getByRole('button', { name: 'Enable motion controls' }));

    expect(requestAccess).toHaveBeenCalledOnce();
  });

  it('disables repeat activation while a permission request is pending', () => {
    const requestAccess = vi.fn();

    render(
      <DeviceOrientationControl mode="requesting" onRequestAccess={requestAccess} />,
    );

    expect(screen.getByRole('button', { name: 'Requesting motion access…' }))
      .toBeDisabled();
    fireEvent.click(screen.getByRole('button'));
    expect(requestAccess).not.toHaveBeenCalled();
  });

  it.each([
    ['active', 'enabled for this session'],
    ['declined', 'was declined'],
    ['unavailable', 'currently unavailable'],
    ['unsupported', 'not supported on this device'],
  ] as const)('announces the nonblocking %s state', (mode, message) => {
    render(<DeviceOrientationControl mode={mode} onRequestAccess={vi.fn()} />);

    expect(screen.getByRole('status')).toHaveTextContent(message);
    expect(screen.getByRole('status')).toHaveTextContent(
      mode === 'active' ? 'this session' : 'keep using the room',
    );
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});
