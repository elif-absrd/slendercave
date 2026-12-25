import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import {
  profileRegistry,
  validateProfileContent,
  type ProfileContent,
} from '../data/profileRegistry';
import { CharacterContentDialog } from './CharacterContentDialog';

function CharacterContentHarness({
  content,
}: Readonly<{
  content?: ProfileContent;
}>) {
  return (
    <>
      <main>Basement scene</main>
      <CharacterContentDialog {...(content === undefined ? {} : { content })} />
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
    render(<CharacterContentHarness />);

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

  it('keeps the same named surface without a Back button for final replacement content', () => {
    render(<CharacterContentHarness content={finalProfile.value} />);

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

    expect(screen.queryByRole('button', { name: /back/i })).not.toBeInTheDocument();
  });
});
