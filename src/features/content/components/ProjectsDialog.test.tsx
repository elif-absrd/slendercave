import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import {
  projectRegistry,
  validateProjectRegistry,
} from '../data/projectRegistry';
import { ProjectsDialog } from './ProjectsDialog';

const validatedProjects = () => {
  const result = validateProjectRegistry([
    {
      id: 'published-project',
      status: 'final',
      title: 'Published Project',
      summary: 'A finished portfolio project.',
      technologies: ['React', 'TypeScript'],
      links: [
        {
          label: 'View published project',
          href: 'https://example.com/project',
        },
      ],
    },
  ]);

  if (!result.ok) throw new Error('Invalid project test fixture.');
  return result.value;
};

describe('ProjectsDialog', () => {
  it('renders complete project data and validated HTTPS destinations in a monitor surface', () => {
    render(
      <ProjectsDialog
        projects={validatedProjects()}
        onRequestClose={vi.fn()}
      />,
    );

    const surface = screen.getByRole('region', { name: 'Projects' });
    expect(surface).toHaveClass('in-scene-content-surface--monitor');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(within(surface).getByText('Published Project')).toBeInTheDocument();
    expect(within(surface).getByText('A finished portfolio project.')).toBeInTheDocument();
    expect(surface.querySelector('[aria-label="Technologies used for Published Project"]'))
      .toHaveTextContent('ReactTypeScript');
    const link = within(surface).getByText('View published project').closest('a');
    expect(link).toHaveAttribute('href', 'https://example.com/project');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
  });

  it('clearly labels placeholder project data and routes Back through navigation', () => {
    const onRequestClose = vi.fn();
    render(
      <ProjectsDialog
        projects={projectRegistry}
        onRequestClose={onRequestClose}
      />,
    );

    expect(screen.getByText('Placeholder project')).toBeInTheDocument();
    expect(screen.getByText(/Placeholder: project details/)).toBeInTheDocument();
    expect(screen.getByText(/Placeholder: technology list/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Back to room' }));
    expect(onRequestClose).toHaveBeenCalledOnce();
  });
});
