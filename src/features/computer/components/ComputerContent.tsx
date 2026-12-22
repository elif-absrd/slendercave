import { useLayoutEffect, useRef, type MouseEvent } from 'react';

import crtFrameUrl from '../../../assets/computer/crt-frame.webp';
import { projectRegistry, type ProjectEntry } from '../../content/data/projectRegistry';
import type { ComputerApp } from '../../scene/model/sceneTypes';
import {
  COMPUTER_DESKTOP_SLOTS,
  computerApps,
  type ComputerAppIcon,
  type LaunchableComputerApp,
} from '../data/computerApps';
import { resumeContent, type ResumeContent } from '../data/resumeContent';

export type ComputerContentProps = Readonly<{
  app: ComputerApp;
  onOpenApp: (app: LaunchableComputerApp) => void;
  /** Returns from an app to the desktop. */
  onBack: () => void;
  /** Leaves the computer entirely (click outside the monitor). */
  onExit: () => void;
  projects?: readonly ProjectEntry[];
  resume?: ResumeContent;
}>;

function AppIcon({ icon }: Readonly<{ icon: ComputerAppIcon }>) {
  return (
    <svg className="computer-icon__art" viewBox="0 0 48 48" aria-hidden="true">
      {icon === 'folder' ? (
        <>
          <path d="M4 12h15l4 5h21v23H4z" className="computer-icon__fill" />
          <path d="M4 12h15l4 5h21v23H4zM4 21h40" className="computer-icon__line" />
        </>
      ) : (
        <>
          <path d="M11 4h18l9 9v31H11z" className="computer-icon__fill" />
          <path d="M11 4h18l9 9v31H11zM29 4v9h9M17 22h15M17 28h15M17 34h10" className="computer-icon__line" />
        </>
      )}
    </svg>
  );
}

function Desktop({ onOpenApp }: Readonly<{ onOpenApp: ComputerContentProps['onOpenApp'] }>) {
  const freeSlots = Math.max(0, COMPUTER_DESKTOP_SLOTS - computerApps.length);
  return (
    <ul className="computer-desktop" aria-label="Desktop apps">
      {computerApps.map((entry) => (
        <li key={entry.app}>
          <button
            type="button"
            className="computer-icon"
            onClick={() => onOpenApp(entry.app)}
          >
            <AppIcon icon={entry.icon} />
            <span className="computer-icon__label">{entry.label}</span>
          </button>
        </li>
      ))}
      {Array.from({ length: freeSlots }, (_, index) => (
        <li key={`free-${index}`} className="computer-desktop__free-slot" aria-hidden="true" />
      ))}
    </ul>
  );
}

function ProjectsApp({ projects }: Readonly<{ projects: readonly ProjectEntry[] }>) {
  return (
    <div className="computer-projects">
      {projects.map((project) => (
        <article className="computer-card" key={project.id}>
          {project.status === 'placeholder' ? (
            <p className="computer-card__status">Placeholder project</p>
          ) : null}
          <h3>{project.title}</h3>
          <p>{project.summary}</p>
          <ul
            className="computer-card__tags"
            aria-label={`Technologies used for ${project.title}`}
          >
            {project.technologies.map((technology) => (
              <li key={technology}>{technology}</li>
            ))}
          </ul>
          {project.links.length > 0 ? (
            <ul className="computer-card__links" aria-label={`Destinations for ${project.title}`}>
              {project.links.map((link) => (
                <li key={`${link.label}-${link.href}`}>
                  <a href={link.href} target="_blank" rel="noopener noreferrer">
                    {link.label}
                  </a>
                </li>
              ))}
            </ul>
          ) : null}
        </article>
      ))}
    </div>
  );
}

function ResumeApp({ resume }: Readonly<{ resume: ResumeContent }>) {
  return (
    <div className="computer-resume">
      {resume.status === 'placeholder' ? (
        <p className="computer-card__status">Placeholder resume</p>
      ) : null}
      <h3 className="computer-resume__name">{resume.name}</h3>
      <p className="computer-resume__headline">{resume.headline}</p>
      {resume.sections.map((section) => (
        <section key={section.heading} aria-label={section.heading}>
          <h4>{section.heading}</h4>
          <ul>
            {section.items.map((item) => (
              <li key={item.title}>
                <strong>{item.title}</strong>
                {item.meta === undefined ? null : <span> · {item.meta}</span>}
                {item.detail === undefined ? null : <p>{item.detail}</p>}
              </li>
            ))}
          </ul>
        </section>
      ))}
      {resume.downloadHref === undefined ? null : (
        <a
          className="computer-resume__download"
          href={resume.downloadHref}
          target="_blank"
          rel="noopener noreferrer"
        >
          Download resume
        </a>
      )}
    </div>
  );
}

const TITLES: Readonly<Record<ComputerApp, string>> = {
  desktop: 'Computer',
  projects: 'Projects',
  resume: 'Resume',
};

/** Full-screen CRT monitor. The screen shows the desktop or the open app. */
export function ComputerContent({
  app,
  onOpenApp,
  onBack,
  onExit,
  projects = projectRegistry,
  resume = resumeContent,
}: ComputerContentProps) {
  const titleRef = useRef<HTMLHeadingElement>(null);

  useLayoutEffect(() => {
    titleRef.current?.focus();
  }, [app]);

  const handleBackdropClick = (event: MouseEvent<HTMLDivElement>) => {
    if (event.target === event.currentTarget) {
      onExit();
    }
  };

  const title = TITLES[app];

  return (
    <div
      className="computer-layer"
      data-testid="computer-backdrop"
      onClick={handleBackdropClick}
    >
      <section
        className="computer-monitor"
        role="region"
        aria-labelledby="computer-screen-title"
        data-computer-app={app}
      >
        <img className="computer-monitor__frame" src={crtFrameUrl} alt="" draggable={false} />
        <div className="computer-screen">
          <header className="computer-screen__bar">
            <h2
              ref={titleRef}
              id="computer-screen-title"
              className="computer-screen__title"
              tabIndex={-1}
            >
              {title}
            </h2>
            {app === 'desktop' ? (
              <span className="computer-screen__hint" aria-hidden="true">
                Click outside the monitor to leave
              </span>
            ) : (
              <button type="button" className="computer-screen__desktop" onClick={onBack}>
                ← Desktop
              </button>
            )}
          </header>
          <div className="computer-screen__body">
            {app === 'desktop' ? <Desktop onOpenApp={onOpenApp} /> : null}
            {app === 'projects' ? <ProjectsApp projects={projects} /> : null}
            {app === 'resume' ? <ResumeApp resume={resume} /> : null}
          </div>
        </div>
      </section>
    </div>
  );
}
