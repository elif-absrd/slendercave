import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { validateGameRegistry, type GameEntry } from '../data/gameRegistry';
import { ArcadeContent } from './ArcadeContent';


const registryFixture = (entries: readonly unknown[]): readonly GameEntry[] => {
  const result = validateGameRegistry(entries);
  if (!result.ok) throw new Error('Invalid arcade component test registry.');
  return result.value;
};

const renderArcade = (
  registry: readonly GameEntry[],
  onRequestClose = vi.fn(),
) => render(
  <ArcadeContent
    registry={registry}
    onRequestClose={onRequestClose}
  />,
);

describe('ArcadeContent', () => {
  it('renders user-created games in a named terminal and previews the selection', () => {
    const registry = registryFixture([
      {
        id: 'owner-game-one',
        status: 'final',
        authorship: 'user-created',
        title: 'Owner Game One',
        summary: 'First owner-created game.',
      },
      {
        id: 'external-game',
        status: 'final',
        authorship: 'external',
        title: 'External Game',
        summary: 'A game by someone else.',
      },
      {
        id: 'owner-game-two',
        status: 'final',
        authorship: 'user-created',
        title: 'Owner Game Two',
        summary: 'Second owner-created game.',
        destination: {
          label: 'View game',
          href: 'https://example.com/owner-game-two',
        },
      },
    ]);

    renderArcade(registry);

    expect(
      screen.getByRole('region', { name: 'User-created arcade games' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Games' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Preview' })).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Arcade shortcuts' })).toHaveTextContent(
      '01 / 02',
    );
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
    expect(screen.queryByText('External Game')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Owner Game One' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Owner Game Two' }));

    expect(screen.getByRole('heading', { name: 'Owner Game Two' })).toBeInTheDocument();
    expect(screen.getByText('Second owner-created game.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'View game' })).toHaveAttribute(
      'href',
      'https://example.com/owner-game-two',
    );
    expect(screen.getByRole('link', { name: 'View game' })).toHaveAttribute(
      'target',
      '_blank',
    );
    expect(screen.getByRole('link', { name: 'View game' })).toHaveAttribute(
      'rel',
      'noopener noreferrer',
    );
    expect(screen.getByRole('navigation', { name: 'Arcade shortcuts' })).toHaveTextContent(
      '02 / 02',
    );
  }, 10_000);

  it('shows a dedicated placeholder when filtering leaves no user-created games', () => {
    const registry = registryFixture([
      {
        id: 'external-only',
        status: 'final',
        authorship: 'external',
        title: 'External Only',
        summary: 'Not authored by the portfolio owner.',
      },
    ]);

    renderArcade(registry);

    expect(screen.getByRole('status')).toHaveTextContent(
      'Placeholder: user-created game details and playable destinations are being prepared.',
    );
    expect(screen.queryByRole('list')).not.toBeInTheDocument();
    expect(screen.getByText('Playable destination coming soon')).toBeInTheDocument();
  });

  it('renders the cabinet as a non-modal full-screen layer without a Back button', () => {
    renderArcade([]);

    const surface = screen.getByRole('region', {
      name: 'User-created arcade games',
    });
    expect(surface.parentElement).toHaveClass('arcade-terminal-layer');
    expect(surface.querySelector('img.arcade-terminal-surface__cabinet')).not.toBeNull();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Back to room' })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'User-created arcade games' })).toHaveFocus();
  });

  it('closes only when the click lands outside the cabinet', () => {
    const onRequestClose = vi.fn();
    renderArcade([], onRequestClose);

    fireEvent.click(screen.getByRole('region', { name: 'User-created arcade games' }));
    fireEvent.click(screen.getByRole('heading', { name: 'User-created arcade games' }));
    expect(onRequestClose).not.toHaveBeenCalled();

    fireEvent.click(screen.getByTestId('arcade-backdrop'));
    expect(onRequestClose).toHaveBeenCalledOnce();
  });

  it('shows eight rows at a time and pages the list with the keyboard', () => {
    const registry = registryFixture(
      Array.from({ length: 10 }, (_, index) => ({
        id: `game-${index + 1}`,
        status: 'final',
        authorship: 'user-created',
        title: `Game ${index + 1}`,
        summary: `Summary ${index + 1}`,
      })),
    );

    renderArcade(registry);

    expect(screen.getAllByRole('listitem')).toHaveLength(8);
    expect(screen.queryByRole('button', { name: 'Game 9' })).not.toBeInTheDocument();

    const list = screen.getByRole('list', { name: 'User-created games' });
    for (let step = 0; step < 8; step += 1) {
      fireEvent.keyDown(list, { key: 'ArrowDown' });
    }

    expect(screen.getByRole('button', { name: 'Game 9' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryByRole('button', { name: 'Game 1' })).not.toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Arcade shortcuts' })).toHaveTextContent(
      '09 / 10',
    );
  });
});