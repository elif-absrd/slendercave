import { describe, expect, it } from 'vitest';

import {
  computerProjects,
  findComputerProject,
  projectRouteFor,
  projectSlugForPath,
  validateComputerProjects,
  type ComputerProject,
} from './computerProjects';

const project = (overrides: Partial<ComputerProject> = {}): ComputerProject => ({
  slug: 'demo',
  title: 'Demo',
  tagline: 'Tagline',
  context: 'Context',
  problem: 'Problem',
  summary: 'Summary',
  icon: 'cube',
  tags: [],
  sections: [],
  technologies: [],
  ...overrides,
});

describe('computer projects', () => {
  it('lists the portfolio projects in the chosen order, with GitHub links where they exist', () => {
    expect(computerProjects.map(({ slug }) => slug)).toEqual([
      'noc-csoc',
      'gpt2-longformer-attention',
      'ai-firewall',
      'rust-bare-metal-os',
      'image-captioning',
      'cloudarmour',
    ]);
    expect(findComputerProject('gpt2-longformer-attention')).not.toHaveProperty('repoHref');
    expect(findComputerProject('cloudarmour')?.repoHref).toBe('https://github.com/elif-absrd/CloudArmour');
    expect(computerProjects.every((project) => project.sections.length > 0)).toBe(true);
    // Every page opens with a short problem statement.
    expect(computerProjects.every((project) => project.problem.length > 0 && project.problem.length <= 240)).toBe(true);
    expect(Object.isFrozen(computerProjects)).toBe(true);
  });

  it('maps slugs to /projects/<slug> and back', () => {
    expect(projectRouteFor('cloudarmour')).toBe('/projects/cloudarmour');
    expect(projectSlugForPath('/projects/cloudarmour')).toBe('cloudarmour');
    expect(projectSlugForPath('/projects/unknown')).toBeUndefined();
    expect(projectSlugForPath('/projects')).toBeUndefined();
  });

  it('rejects bad slugs, duplicates and non-https links', () => {
    expect(() => validateComputerProjects([project({ slug: 'Bad Slug' })])).toThrow(/lowercase/);
    expect(() => validateComputerProjects([project(), project()])).toThrow(/twice/);
    expect(() => validateComputerProjects([project({ repoHref: 'http://example.com' })])).toThrow(/https/);
    expect(validateComputerProjects([project({ repoHref: 'https://github.com/x/y' })])).toHaveLength(1);
    const benchmark = { kind: 'benchmark', label: 'B', models: ['a', 'b'], metrics: [{ label: 'm', unit: '', better: 'lower', values: [1] }] } as const;
    expect(() => validateComputerProjects([project({ sections: [{ heading: 'H', blocks: [benchmark] }] })])).toThrow(/one value per model/);
    const table = { kind: 'table', label: 'T', columns: ['a', 'b'], rows: [['1']] } as const;
    expect(() => validateComputerProjects([project({ sections: [{ heading: 'H', blocks: [table] }] })])).toThrow(/one cell per column/);
  });
});
