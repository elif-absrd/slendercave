import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { COMPUTER_DESKTOP_SLOTS, computerApps } from '../data/computerApps';
import { ComputerContent, type ComputerContentProps } from './ComputerContent';

const renderComputer = (overrides: Partial<ComputerContentProps> = {}) => {
  const props = {
    app: 'desktop' as const,
    onOpenApp: vi.fn(),
    onBack: vi.fn(),
    onExit: vi.fn(),
    ...overrides,
  };
  render(<ComputerContent {...props} />);
  return props;
};

describe('ComputerContent', () => {
  it('shows the CRT desktop with app icons and free slots for future apps', () => {
    const { container } = render(
      <ComputerContent app="desktop" onOpenApp={vi.fn()} onBack={vi.fn()} onExit={vi.fn()} />,
    );

    const monitor = screen.getByRole('region', { name: 'Computer' });
    expect(monitor.querySelector('img.computer-monitor__frame')).not.toBeNull();
    expect(screen.getByRole('heading', { name: 'Computer' })).toHaveFocus();

    const desktop = screen.getByRole('list', { name: 'Desktop apps' });
    expect(within(desktop).getByRole('button', { name: 'Projects' })).toBeVisible();
    expect(within(desktop).getByRole('button', { name: 'Resume' })).toBeVisible();
    expect(container.querySelectorAll('.computer-desktop__free-slot')).toHaveLength(
      COMPUTER_DESKTOP_SLOTS - computerApps.length,
    );
    expect(screen.queryByRole('button', { name: /Desktop/ })).not.toBeInTheDocument();
  });

  it('opens apps from their icons', () => {
    const { onOpenApp } = renderComputer();

    fireEvent.click(screen.getByRole('button', { name: 'Projects' }));
    fireEvent.click(screen.getByRole('button', { name: 'Resume' }));

    expect(onOpenApp).toHaveBeenNthCalledWith(1, 'projects');
    expect(onOpenApp).toHaveBeenNthCalledWith(2, 'resume');
  });

  it('shows projects and resume inside the screen with a way back to the desktop', () => {
    const { onBack } = renderComputer({ app: 'projects' });

    expect(screen.getByRole('region', { name: 'Projects' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '← Desktop' }));
    expect(onBack).toHaveBeenCalledOnce();
  });

  it('renders the resume app', () => {
    renderComputer({ app: 'resume' });

    expect(screen.getByRole('region', { name: 'Resume' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Experience' })).toBeInTheDocument();
  });

  it('exits only when the click lands outside the monitor', () => {
    const { onExit } = renderComputer();

    fireEvent.click(screen.getByRole('region', { name: 'Computer' }));
    expect(onExit).not.toHaveBeenCalled();

    fireEvent.click(screen.getByTestId('computer-backdrop'));
    expect(onExit).toHaveBeenCalledOnce();
  });
});
