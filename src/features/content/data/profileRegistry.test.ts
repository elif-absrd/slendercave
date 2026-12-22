import { describe, expect, it } from 'vitest';

import { profileRegistry, validateProfileContent } from './profileRegistry';

describe('profile registry', () => {
  it('provides clearly labelled About and Skills placeholders with stable identifiers', () => {
    expect(profileRegistry.about).toEqual(expect.objectContaining({
      id: 'about',
      status: 'placeholder',
      heading: 'About',
    }));
    expect(profileRegistry.about.body[0]).toContain('Placeholder:');
    expect(profileRegistry.skills).toEqual(expect.objectContaining({
      id: 'skills',
      status: 'placeholder',
      heading: 'Skills',
    }));
    expect(profileRegistry.skills.groups[0]?.skills[0]).toContain('Placeholder:');
    expect(Object.isFrozen(profileRegistry)).toBe(true);
  });

  it('rejects replacement content that changes stable section identifiers', () => {
    const result = validateProfileContent({
      about: { id: 'biography', status: 'final', heading: 'About', body: ['Biography'] },
      skills: { id: 'skills', status: 'final', heading: 'Skills', groups: [] },
    });

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error[0]?.code).toBe('invalid-section-identifier');
  });

  it('rejects empty profile headings, body entries, and duplicate skill group identifiers', () => {
    const result = validateProfileContent({
      about: { id: 'about', status: 'placeholder', heading: '', body: [''] },
      skills: {
        id: 'skills',
        status: 'placeholder',
        heading: 'Skills',
        groups: [
          { id: 'group', heading: 'One', skills: ['TypeScript'] },
          { id: 'group', heading: 'Two', skills: ['React'] },
        ],
      },
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.map(({ code }) => code)).toEqual(expect.arrayContaining([
        'empty-string',
        'duplicate-identifier',
      ]));
    }
  });
});
