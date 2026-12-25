import { useLayoutEffect, useRef, type KeyboardEvent, type MouseEvent } from 'react';
import { useBackToHomeHint } from '../../shared/components/BackToHomeHint';
import { useReducedMotion } from '../../shared/hooks/useReducedMotion';

import crtFrameUrl from '../../../assets/computer/crt-frame.webp';
import type { ComputerApp } from '../../scene/model/sceneTypes';
import {
  COMPUTER_DESKTOP_SLOTS,
  computerApps,
  type ComputerAppIcon,
  type LaunchableComputerApp,
} from '../data/computerApps';
import { computerProjects, type ComputerProject } from '../data/computerProjects';
import { resumeContent, type ResumeContent, type ResumeSocial } from '../data/resumeContent';
import { GitHubMark, ProjectDetail, ProjectGlyph, ProjectList } from './ComputerProjects';

export type ComputerContentProps = Readonly<{
  app: ComputerApp;
  /** Slug of the open project; without it the Projects app shows the list. */
  project?: string;
  onOpenApp: (app: LaunchableComputerApp) => void;
  onOpenProject?: (slug: string) => void;
  /** Steps back one level: project → list → desktop. */
  onBack: () => void;
  /** Leaves the computer entirely (click outside the monitor). */
  onExit: () => void;
  projects?: readonly ComputerProject[];
  resume?: ResumeContent;
}>;

/**
 * On the project list, Up and Down select a project even before focus is in
 * the list (it starts on the screen title): Down selects the first project,
 * Up the last. Once a row has focus, the list moves between rows itself.
 */
const selectProjectWithKeys = (event: KeyboardEvent<HTMLElement>) => {
  if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
  if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
  const rows = event.currentTarget.querySelectorAll<HTMLButtonElement>('.computer-project-row');
  if (rows.length === 0) return;
  event.preventDefault();
  rows[event.key === 'ArrowDown' ? 0 : rows.length - 1]?.focus();
};

/** Keys that scroll an open project, as a fraction of the visible height (Infinity = to the end). */
const SCROLL_KEYS: Readonly<Record<string, number>> = {
  ArrowDown: 0.15,
  ArrowUp: -0.15,
  PageDown: 0.85,
  PageUp: -0.85,
  ' ': 0.85,
  End: Infinity,
  Home: -Infinity,
};

/**
 * On an open project, the keyboard scrolls the page even while focus sits on
 * the screen title or the Back button, which are outside the scrolling area.
 * Keys pressed inside the scrolling area are left to the browser.
 */
const scrollScreenWithKeys = (
  event: KeyboardEvent<HTMLElement>,
  body: HTMLElement | null,
  reducedMotion: boolean,
) => {
  const step = SCROLL_KEYS[event.key];
  if (step === undefined || body === null || event.defaultPrevented) return;
  if (event.altKey || event.ctrlKey || event.metaKey || typeof body.scrollBy !== 'function') return;
  const target = event.target as HTMLElement;
  if (body.contains(target)) return;
  if (event.key === ' ' && target.closest('button, a') !== null) return;
  event.preventDefault();
  const behavior = reducedMotion ? 'auto' : 'smooth';
  if (Number.isFinite(step)) {
    body.scrollBy({ top: step * body.clientHeight, behavior });
  } else {
    // Home and End jump straight to the start or end of the page.
    body.scrollTo({ top: step > 0 ? body.scrollHeight : 0, behavior: 'auto' });
  }
};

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

const SOCIAL_PATHS: Readonly<Record<Exclude<ResumeSocial['kind'], 'github'>, string>> = {
  linkedin:
    'M20.45 20.45h-3.56v-5.57c0-1.33-.02-3.04-1.85-3.04-1.85 0-2.14 1.45-2.14 2.94v5.67H9.35V9h3.41v1.56h.05c.48-.9 1.64-1.85 3.37-1.85 3.6 0 4.27 2.37 4.27 5.46v6.28zM5.34 7.43a2.06 2.06 0 1 1 0-4.13 2.06 2.06 0 0 1 0 4.13zM7.12 20.45H3.56V9h3.56v11.45zM22.22 0H1.77C.79 0 0 .77 0 1.73v20.54C0 23.23.79 24 1.77 24h20.45c.98 0 1.78-.77 1.78-1.73V1.73C24 .77 23.2 0 22.22 0z',
  email:
    'M3 4.5h18A1.5 1.5 0 0 1 22.5 6v12a1.5 1.5 0 0 1-1.5 1.5H3A1.5 1.5 0 0 1 1.5 18V6A1.5 1.5 0 0 1 3 4.5zm.5 2.6V17.5h17V7.1L12 13.2zM5.6 6.5 12 11.1l6.4-4.6z',
};

function SocialIcon({ kind }: Readonly<{ kind: ResumeSocial['kind'] }>) {
  if (kind === 'github') return <GitHubMark />;
  return (
    <svg className="computer-project__repo-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d={SOCIAL_PATHS[kind]} fillRule="evenodd" />
    </svg>
  );
}

function ResumeApp({ resume }: Readonly<{ resume: ResumeContent }>) {
  return (
    <div className="computer-resume">
      {resume.status === 'placeholder' ? (
        <p className="computer-card__status">Placeholder resume</p>
      ) : null}
      <header className="computer-resume__head">
        <div>
          <h3 className="computer-resume__name">{resume.name}</h3>
          <p className="computer-resume__headline">{resume.headline}</p>
        </div>
        {resume.socials === undefined || resume.socials.length === 0 ? null : (
          <ul className="computer-resume__socials" aria-label="Profiles and contact">
            {resume.socials.map((social) => (
              <li key={social.kind}>
                <a
                  className="computer-project__repo"
                  href={social.href}
                  {...(social.kind === 'email' ? {} : { target: '_blank', rel: 'noopener noreferrer' })}
                  aria-label={social.label}
                  title={social.label}
                >
                  <SocialIcon kind={social.kind} />
                </a>
              </li>
            ))}
          </ul>
        )}
      </header>
      {resume.sections.map((section) => (
        <section key={section.heading} aria-label={section.heading}>
          <h4>{section.heading}</h4>
          <ul>
            {section.items.map((item) => (
              <li key={item.title}>
                <strong>{item.title}</strong>
                {item.meta === undefined ? null : <span> · {item.meta}</span>}
                {item.detail === undefined ? null : <p>{item.detail}</p>}
                {item.points === undefined ? null : (
                  <ul className="computer-resume__points">
                    {item.points.map((point) => (
                      <li key={point}>{point}</li>
                    ))}
                  </ul>
                )}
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
  project,
  onOpenApp,
  onOpenProject,
  onBack,
  onExit,
  projects = computerProjects,
  resume = resumeContent,
}: ComputerContentProps) {
  const titleRef = useRef<HTMLHeadingElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const reducedMotion = useReducedMotion();
  const openProject = app === 'projects' && project !== undefined
    ? projects.find(({ slug }) => slug === project)
    : undefined;

  useLayoutEffect(() => {
    titleRef.current?.focus();
    // A new page starts at the top.
    if (bodyRef.current !== null) bodyRef.current.scrollTop = 0;
  }, [app, project]);

  const handleBackdropClick = (event: MouseEvent<HTMLDivElement>) => {
    if (event.target === event.currentTarget) {
      onExit();
    }
  };

  const title = TITLES[app];
  const backToHome = useBackToHomeHint();

  return (
    <div
      className="computer-layer"
      data-testid="computer-backdrop"
      onClick={handleBackdropClick}
      {...backToHome.handlers}
    >
      {backToHome.label}
      <section
        className="computer-monitor"
        role="region"
        aria-labelledby="computer-screen-title"
        data-computer-app={app}
        onKeyDown={(event) => {
          if (app !== 'projects') return;
          // The list: Up and Down select a project. An open project: the keys scroll it.
          if (openProject === undefined) selectProjectWithKeys(event);
          else scrollScreenWithKeys(event, bodyRef.current, reducedMotion);
        }}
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
              <span className="computer-screen__hint" aria-hidden="true">
                Click outside to go home
              </span>
            )}
          </header>
          <div ref={bodyRef} className="computer-screen__body">
            {app === 'desktop' ? <Desktop onOpenApp={onOpenApp} /> : null}
            {app === 'projects' && openProject !== undefined ? (
              <ProjectDetail project={openProject} />
            ) : null}
            {app === 'projects' && openProject === undefined ? (
              <ProjectList projects={projects} onOpenProject={(slug) => onOpenProject?.(slug)} />
            ) : null}
            {app === 'resume' ? <ResumeApp resume={resume} /> : null}
          </div>
          {app !== 'desktop' ? (
            <footer className="computer-screen__footer">
              <button type="button" className="computer-screen__back" onClick={onBack}>
                <ProjectGlyph icon="arrow" className="computer-screen__back-icon" />
                Back
              </button>
            </footer>
          ) : null}
        </div>
      </section>
    </div>
  );
}
