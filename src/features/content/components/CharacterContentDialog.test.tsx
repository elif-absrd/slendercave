import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import {
  profileRegistry,
  validateProfileContent,
  type ProfileContent,
} from '../data/profileRegistry';
import { CharacterContentDialog } from './CharacterContentDialog';

function CharacterContentHarness({
  content,
  onRequestClose,
}: Readonly<{
  content?: ProfileContent;
  onRequestClose: () => void;
}>) {
  return (
    <>
      <main>Basement scene</main>
      <CharacterContentDialog
        onRequestClose={onRequestClose}
        {...(content === undefined ? {} : { content })}
      />
    </>
  );
}

const finalProfile = validateProfileContent({
  about: {
    id: 'about',
    status: 'final',
    heading: 'About',
    body: ['A final biography.'],
  },
  skills: {
    id: 'skills',
    status: 'final',
    heading: 'Skills',
    groups: [{
      id: 'frontend',
      heading: 'Frontend development',
      skills: ['TypeScript', 'React'],
    }],
  },
});

if (!finalProfile.ok) throw new Error('Invalid final profile test fixture.');

describe('CharacterContentDialog', () => {
  it('renders one named in-scene surface with separately headed placeholder sections', () => {
    render(<CharacterContentHarness onRequestClose={vi.fn()} />);

    expect(
      screen.getByRole('region', { name: 'About and Skills' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'About' })).toHaveAttribute(
      'data-content-status',
      'placeholder',
    );
    expect(screen.getByRole('region', { name: 'Skills' })).toHaveAttribute(
      'data-content-status',
      'placeholder',
    );
    expect(screen.getByText(profileRegistry.about.body[0] ?? '')).toBeVisible();
    expect(
      screen.getByText(profileRegistry.skills.groups[0]?.skills[0] ?? ''),
    ).toBeVisible();
    expect(screen.getByRole('main')).not.toHaveAttribute('inert');
    expect(screen.getByRole('heading', { name: 'About and Skills' })).toHaveFocus();
  });

  it('keeps the same named surface and Back contract for final replacement content', () => {
    const onRequestClose = vi.fn();
    render(
      <CharacterContentHarness
        content={finalProfile.value}
        onRequestClose={onRequestClose}
      />,
    );

    expect(
      screen.getByRole('region', { name: 'About and Skills' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'About' })).toHaveAttribute(
      'data-content-status',
      'final',
    );
    expect(screen.getByRole('region', { name: 'Skills' })).toHaveAttribute(
      'data-content-status',
      'final',
    );
    expect(screen.getByText('A final biography.')).toBeVisible();
    expect(screen.getByText('TypeScript')).toBeVisible();

    fireEvent.click(screen.getByRole('button', { name: 'Back to room' }));
    expect(onRequestClose).toHaveBeenCalledTimes(1);
  });
});
