import {
  projectRegistry,
  type ProjectEntry,
} from '../data/projectRegistry';
import { InSceneContentSurface } from './InSceneContentSurface';

export type ProjectsDialogProps = Readonly<{
  onRequestClose: () => void;
  projects?: readonly ProjectEntry[];
}>;

export function ProjectsDialog({
  onRequestClose,
  projects = projectRegistry,
}: ProjectsDialogProps) {
  return (
    <InSceneContentSurface
      title="Projects"
      titleId="projects-content-title"
      context="monitor"
      onRequestClose={onRequestClose}
    >
      <div className="projects-list">
        {projects.map((project) => (
          <article className="project-card" key={project.id}>
            {project.status === 'placeholder' ? (
              <p className="project-card__status">Placeholder project</p>
            ) : null}
            <h3>{project.title}</h3>
            <p>{project.summary}</p>
            <h4>Technologies</h4>
            <ul aria-label={`Technologies used for ${project.title}`}>
              {project.technologies.map((technology) => (
                <li key={technology}>{technology}</li>
              ))}
            </ul>
            {project.links.length > 0 ? (
              <ul aria-label={`Destinations for ${project.title}`}>
                {project.links.map((link) => (
                  <li key={`${link.label}-${link.href}`}>
                    <a
                      href={link.href}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      {link.label}
                    </a>
                  </li>
                ))}
              </ul>
            ) : null}
          </article>
        ))}
      </div>
    </InSceneContentSurface>
  );
}
