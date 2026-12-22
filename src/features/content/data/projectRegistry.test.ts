import { describe, expect, it } from 'vitest';

import {
  PLACEHOLDER_PROJECT_ID,
  projectRegistry,
  validateProjectRegistry,
} from './projectRegistry';

const validProject = {
  id: 'project-one',
  status: 'final',
  title: 'Project One',
  summary: 'A complete project.',
  technologies: ['TypeScript'],
  links: [{ label: 'View project', href: 'https://example.com/project' }],
};

describe('project registry', () => {
  it('provides a structurally complete placeholder with a stable identifier', () => {
    expect(projectRegistry).toEqual([
      expect.objectContaining({
        id: PLACEHOLDER_PROJECT_ID,
        status: 'placeholder',
        title: expect.any(String),
        summary: expect.stringContaining('Placeholder:'),
        technologies: [expect.stringContaining('Placeholder:')],
        links: [],
      }),
    ]);
    expect(Object.isFrozen(projectRegistry)).toBe(true);
  });

  it('accepts project entries with HTTPS destinations', () => {
    const result = validateProjectRegistry([validProject]);

    expect(result).toEqual({
      ok: true,
      value: [expect.objectContaining({ id: 'project-one', links: validProject.links })],
    });
  });

  it.each(['javascript:alert(1)', 'data:text/html,unsafe', 'http://example.com/project'])(
    'rejects project destination %s',
    (href) => {
      const result = validateProjectRegistry([{
        ...validProject,
        links: [{ label: 'Unsafe', href }],
      }]);

      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.error.some(({ code }) => code === 'unsupported-url-scheme')).toBe(true);
    },
  );

  it('rejects duplicate project identifiers', () => {
    const result = validateProjectRegistry([validProject, validProject]);

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.at(-1)?.code).toBe('duplicate-identifier');
  });
});
