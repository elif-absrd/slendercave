import { useRef, type KeyboardEvent } from 'react';

import type { ComputerProject, ProjectIcon } from '../data/computerProjects';
import { ProjectBlockView, ProjectStats } from './ProjectBlocks';

/** Line icons drawn in the screen's phosphor green (currentColor). */
const ICON_PATHS: Readonly<Record<ProjectIcon | 'check' | 'arrow', string>> = {
  cube: 'M12 2.5 3.5 7.2v9.6L12 21.5l8.5-4.7V7.2zM3.5 7.2 12 12l8.5-4.8M12 12v9.5',
  gamepad:
    'M7 8h10a4.5 4.5 0 0 1 4.4 5.4l-.5 2.4a2.6 2.6 0 0 1-4.6 1L14.8 15H9.2l-1.5 1.8a2.6 2.6 0 0 1-4.6-1l-.5-2.4A4.5 4.5 0 0 1 7 8zM7.5 10.5v3M6 12h3M15.5 11.5h.01M17.5 13h.01',
  globe: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c2.5 2.6 3.6 5.6 3.6 9s-1.1 6.4-3.6 9M12 3c-2.5 2.6-3.6 5.6-3.6 9s1.1 6.4 3.6 9',
  terminal: 'M3.5 4.5h17v15h-17zM7 9.5l3 2.5-3 2.5M12 15h5',
  chart: 'M5 20v-7M10 20V8M15 20v-4M20 20V4M3 20.5h18',
  bolt: 'M13.5 2.5 5 13.5h6l-1 8 8.5-11h-6z',
  check: 'M4.5 12.5 9.5 17.5 19.5 6.5',
  arrow: 'M4.5 12h15M13.5 6l6 6-6 6',
};

export function ProjectGlyph({
  icon,
  className,
}: Readonly<{ icon: ProjectIcon | 'check' | 'arrow'; className?: string }>) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d={ICON_PATHS[icon]} />
    </svg>
  );
}

export function GitHubMark() {
  return (
    <svg className="computer-project__repo-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d="M12 .5a11.5 11.5 0 0 0-3.64 22.41c.58.1.79-.25.79-.56v-2c-3.2.7-3.88-1.37-3.88-1.37-.52-1.33-1.28-1.69-1.28-1.69-1.05-.71.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.7 1.26 3.36.96.1-.75.4-1.26.73-1.55-2.55-.29-5.24-1.28-5.24-5.68 0-1.26.45-2.28 1.19-3.09-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.17 1.18a11 11 0 0 1 5.77 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.76.11 3.05.74.81 1.19 1.83 1.19 3.09 0 4.41-2.69 5.38-5.26 5.67.41.36.78 1.06.78 2.14v3.17c0 .31.21.67.8.56A11.5 11.5 0 0 0 12 .5z" />
    </svg>
  );
}

/** GitHub button in the top-right corner of a project; greyed out until the repository is public. */
function RepoButton({ project }: Readonly<{ project: ComputerProject }>) {
  if (project.repoHref === undefined) {
    return (
      <span className="computer-project__repo" data-pending="true" title="Repository coming soon">
        <GitHubMark />
        <span className="visually-hidden">{project.title} repository coming soon</span>
      </span>
    );
  }
  return (
    <a
      className="computer-project__repo"
      href={project.repoHref}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`${project.title} on GitHub`}
      title="View on GitHub"
    >
      <GitHubMark />
    </a>
  );
}

export type ProjectListProps = Readonly<{
  projects: readonly ComputerProject[];
  onOpenProject: (slug: string) => void;
}>;

/** One row per project; Up and Down move between rows, Enter or a click opens one. */
export function ProjectList({ projects, onOpenProject }: ProjectListProps) {
  const rowRefs = useRef<(HTMLButtonElement | null)[]>([]);

  if (projects.length === 0) {
    return <p className="computer-project-list__empty">No projects yet.</p>;
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLUListElement>) => {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    event.preventDefault();
    const rows = rowRefs.current.filter((row): row is HTMLButtonElement => row !== null);
    const current = rows.indexOf(document.activeElement as HTMLButtonElement);
    const step = event.key === 'ArrowDown' ? 1 : -1;
    const next = current === -1 ? 0 : Math.min(rows.length - 1, Math.max(0, current + step));
    rows[next]?.focus();
  };

  return (
    <ul className="computer-project-list" aria-label="Project list" onKeyDown={handleKeyDown}>
      {projects.map((project, index) => (
        <li key={project.slug}>
          <button
            ref={(element) => {
              rowRefs.current[index] = element;
            }}
            type="button"
            className="computer-project-row"
            onClick={() => onOpenProject(project.slug)}
          >
            <ProjectGlyph icon={project.icon} className="computer-project-row__icon" />
            <span className="computer-project-row__text">
              <span className="computer-project-row__title">{project.title}</span>
              <span className="computer-project-row__tagline">{project.tagline}</span>
            </span>
            <ProjectGlyph icon="arrow" className="computer-project-row__arrow" />
          </button>
        </li>
      ))}
    </ul>
  );
}

/** One project as a short case study: context, title, stack and repository, the problem, what was built, key numbers and sections. */
export function ProjectDetail({ project }: Readonly<{ project: ComputerProject }>) {
  const titleId = `computer-project-${project.slug}`;

  return (
    <article className="computer-project" aria-labelledby={titleId}>
      <header className="computer-project__head">
        <div className="computer-project__heading">
          <p className="computer-project__context">{project.context}</p>
          <h3 id={titleId} className="computer-project__title">{project.title}</h3>
          {project.tags.length > 0 ? (
            <ul className="computer-project__tags" aria-label="Categories">
              {project.tags.map((tag) => <li key={tag}>{tag}</li>)}
            </ul>
          ) : null}
          <ul className="computer-project__chips" aria-label="Technologies">
            {project.technologies.map((technology) => (
              <li key={technology} className="computer-project__chip">{technology}</li>
            ))}
          </ul>
        </div>
        <RepoButton project={project} />
      </header>

      <section className="computer-project__problem" aria-labelledby={`${titleId}-problem`}>
        <h4 id={`${titleId}-problem`} className="computer-project__problem-title">The problem</h4>
        <p className="computer-project__problem-text">{project.problem}</p>
      </section>

      <p className="computer-project__summary">{project.summary}</p>

      {project.stats === undefined || project.stats.length === 0 ? null : <ProjectStats stats={project.stats} />}

      {project.sections.map((section, index) => {
        const headingId = `${titleId}-section-${index}`;
        return (
          <section key={section.heading} className="computer-project__section" aria-labelledby={headingId}>
            <h4 id={headingId} className="computer-project__section-title">
              <span className="computer-project__section-number" aria-hidden="true">
                {String(index + 1).padStart(2, '0')}
              </span>
              {section.heading}
            </h4>
            <div className="computer-project__section-body">
              {section.blocks.map((block, blockIndex) => (
                <ProjectBlockView key={`${block.kind}-${blockIndex}`} block={block} />
              ))}
            </div>
          </section>
        );
      })}
    </article>
  );
}
