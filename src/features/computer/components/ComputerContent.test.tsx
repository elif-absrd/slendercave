import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { COMPUTER_DESKTOP_SLOTS, computerApps } from '../data/computerApps';
import { computerProjects, type ComputerProject } from '../data/computerProjects';
import { ComputerContent, type ComputerContentProps } from './ComputerContent';

const projectFixture = (slug: string, title: string): ComputerProject => ({
  slug,
  title,
  tagline: `${title} tagline`,
  context: 'Course project',
  problem: `${title} problem`,
  summary: `${title} summary`,
  icon: 'cube',
  tags: ['Web'],
  stats: [{ value: '+48%', label: 'throughput', note: 'vs. baseline' }],
  sections: [
    {
      heading: 'Results',
      blocks: [
        { kind: 'text', text: 'Fast' },
        {
          kind: 'benchmark',
          label: 'Benchmark',
          models: ['Base', 'New'],
          metrics: [{ label: 'Memory', unit: 'GB', better: 'lower', values: [9.4, 6], decimals: 1 }],
        },
        { kind: 'steps', label: 'Pipeline', steps: [{ title: 'Input' }, { title: 'Output', detail: 'Done' }] },
      ],
    },
  ],
  technologies: ['TypeScript'],
});

const renderComputer = (overrides: Partial<ComputerContentProps> = {}) => {
  const props = {
    app: 'desktop' as const,
    onOpenApp: vi.fn(),
    onBack: vi.fn(),
    onExit: vi.fn(),
    ...overrides,
  };
  render(<ComputerContent {...props} />);
  return props;
};

describe('ComputerContent', () => {
  it('shows the CRT desktop with app icons and free slots for future apps', () => {
    const { container } = render(
      <ComputerContent app="desktop" onOpenApp={vi.fn()} onBack={vi.fn()} onExit={vi.fn()} />,
    );

    const monitor = screen.getByRole('region', { name: 'Computer' });
    expect(monitor.querySelector('img.computer-monitor__frame')).not.toBeNull();
    expect(screen.getByRole('heading', { name: 'Computer' })).toHaveFocus();

    const desktop = screen.getByRole('list', { name: 'Desktop apps' });
    expect(within(desktop).getByRole('button', { name: 'Projects' })).toBeVisible();
    expect(within(desktop).getByRole('button', { name: 'Resume' })).toBeVisible();
    expect(container.querySelectorAll('.computer-desktop__free-slot')).toHaveLength(
      COMPUTER_DESKTOP_SLOTS - computerApps.length,
    );
    expect(screen.queryByRole('button', { name: /Desktop/ })).not.toBeInTheDocument();
  });

  it('opens apps from their icons', () => {
    const { onOpenApp } = renderComputer();

    fireEvent.click(screen.getByRole('button', { name: 'Projects' }));
    fireEvent.click(screen.getByRole('button', { name: 'Resume' }));

    expect(onOpenApp).toHaveBeenNthCalledWith(1, 'projects');
    expect(onOpenApp).toHaveBeenNthCalledWith(2, 'resume');
  });

  it('lists projects with a Back button, and opens one with a click', () => {
    const { onBack, onOpenProject } = renderComputer({ app: 'projects', onOpenProject: vi.fn() });

    expect(screen.getByRole('region', { name: 'Projects' })).toBeInTheDocument();
    expect(screen.getByText('Click outside to go home')).toBeInTheDocument();
    const list = screen.getByRole('list', { name: 'Project list' });
    const row = within(list).getByRole('button', { name: /CloudArmour/ });
    expect(row).toHaveTextContent(computerProjects.find(({ slug }) => slug === 'cloudarmour')?.tagline ?? '');

    fireEvent.click(row);
    expect(onOpenProject).toHaveBeenCalledWith('cloudarmour');

    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(onBack).toHaveBeenCalledOnce();
  });

  it('moves between project rows with the arrow keys', () => {
    renderComputer({
      app: 'projects',
      projects: [
        projectFixture('first-project', 'First Project'),
        projectFixture('second-project', 'Second Project'),
      ],
    });
    const list = screen.getByRole('list', { name: 'Project list' });

    fireEvent.keyDown(list, { key: 'ArrowDown' });
    expect(screen.getByRole('button', { name: /First Project/ })).toHaveFocus();
    fireEvent.keyDown(list, { key: 'ArrowDown' });
    expect(screen.getByRole('button', { name: /Second Project/ })).toHaveFocus();
    fireEvent.keyDown(list, { key: 'ArrowDown' });
    expect(screen.getByRole('button', { name: /Second Project/ })).toHaveFocus();
    fireEvent.keyDown(list, { key: 'ArrowUp' });
    expect(screen.getByRole('button', { name: /First Project/ })).toHaveFocus();
  });

  it('shows one project as a case study with its numbers, sections, stack and GitHub link', () => {
    const { onBack } = renderComputer({
      app: 'projects',
      project: 'first-project',
      projects: [{ ...projectFixture('first-project', 'First Project'), repoHref: 'https://github.com/example/first' }],
    });

    expect(screen.getByRole('heading', { name: 'Projects' })).toHaveFocus();
    const detail = screen.getByRole('article', { name: 'First Project' });
    expect(within(detail).getByRole('list', { name: 'Categories' })).toHaveTextContent('Web');
    expect(within(detail).getByText('Course project')).toBeInTheDocument();
    expect(within(detail).getByRole('region', { name: 'The problem' })).toHaveTextContent('First Project problem');
    expect(within(detail).getByText('First Project summary')).toBeInTheDocument();
    expect(within(detail).getByText('+48%')).toBeInTheDocument();
    expect(within(detail).getByRole('region', { name: /Results/ })).toBeInTheDocument();
    expect(within(detail).getByText('Fast')).toBeInTheDocument();
    const memory = within(detail).getByRole('table', { name: /Memory/ });
    expect(within(memory).getByRole('row', { name: /New/ })).toHaveTextContent('6.0 GB best');
    expect(within(detail).getByText('Pipeline').closest('figure')).toHaveTextContent('InputOutputDone');
    expect(within(detail).getByRole('list', { name: 'Technologies' })).toHaveTextContent('TypeScript');
    const repo = within(detail).getByRole('link', { name: 'First Project on GitHub' });
    expect(repo).toHaveAttribute('href', 'https://github.com/example/first');
    expect(repo).toHaveAttribute('rel', 'noopener noreferrer');
    expect(screen.queryByRole('list', { name: 'Project list' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(onBack).toHaveBeenCalledOnce();
  });

  it('shows a greyed-out GitHub button when a project has no repository yet', () => {
    renderComputer({ app: 'projects', project: 'gpt2-longformer-attention' });

    const detail = screen.getByRole('article', { name: 'GPT-2 vs. Longformer Attention' });
    expect(within(detail).queryByRole('link', { name: /GitHub/ })).not.toBeInTheDocument();
    expect(within(detail).getByText(/repository coming soon/)).toBeInTheDocument();
    expect(within(detail).getAllByRole('img', { name: /mask$/ })).toHaveLength(3);
  });

  it('loops the NOC architecture clip silently, with a pause button', () => {
    renderComputer({ app: 'projects', project: 'noc-csoc' });

    const detail = screen.getByRole('article', { name: 'NOC/CSOC Video Stream Monitoring' });
    const clip = detail.querySelector('video');
    expect(clip).not.toBeNull();
    expect(clip).toHaveAttribute('loop');
    expect(clip?.muted).toBe(true);
    expect(clip).toHaveAccessibleName(/RTMP input goes to Node Media Server/);
    expect(detail.querySelector('img')).toBeNull();
    const pause = within(detail).getByRole('button', { name: 'Pause' });
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => undefined);
    fireEvent.click(pause);
    expect(within(detail).getByRole('button', { name: 'Play' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('selects projects with Up and Down straight after opening the list', () => {
    renderComputer({ app: 'projects', onOpenProject: vi.fn() });
    const title = screen.getByRole('heading', { name: 'Projects' });
    expect(title).toHaveFocus();

    fireEvent.keyDown(title, { key: 'ArrowDown' });
    expect(screen.getByRole('button', { name: /NOC\/CSOC/ })).toHaveFocus();
    fireEvent.keyDown(document.activeElement as HTMLElement, { key: 'ArrowDown' });
    expect(screen.getByRole('button', { name: /GPT-2 vs. Longformer/ })).toHaveFocus();
    fireEvent.keyDown(document.activeElement as HTMLElement, { key: 'ArrowUp' });
    expect(screen.getByRole('button', { name: /NOC\/CSOC/ })).toHaveFocus();

    title.focus();
    fireEvent.keyDown(title, { key: 'ArrowUp' });
    expect(screen.getByRole('button', { name: /CloudArmour/ })).toHaveFocus();
  });

  it('scrolls an open project with the arrow and page keys', () => {
    const scrollBy = vi.fn();
    const scrollTo = vi.fn();
    Object.assign(HTMLElement.prototype, { scrollBy, scrollTo });
    renderComputer({ app: 'projects', project: 'cloudarmour' });
    const title = screen.getByRole('heading', { name: 'Projects' });
    expect(title).toHaveFocus();

    fireEvent.keyDown(title, { key: 'ArrowDown' });
    fireEvent.keyDown(title, { key: 'PageUp' });
    fireEvent.keyDown(title, { key: 'End' });

    expect(scrollBy).toHaveBeenCalledTimes(2);
    expect(scrollTo).toHaveBeenCalledOnce();
    Reflect.deleteProperty(HTMLElement.prototype, 'scrollBy');
    Reflect.deleteProperty(HTMLElement.prototype, 'scrollTo');
  });

  it('puts the GitHub button in the project header', () => {
    renderComputer({ app: 'projects', project: 'cloudarmour' });

    const repo = screen.getByRole('link', { name: 'CloudArmour on GitHub' });
    expect(repo.closest('header')).toHaveClass('computer-project__head');
  });

  it('steps back from the resume with the Back button', () => {
    const { onBack } = renderComputer({ app: 'resume' });

    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(onBack).toHaveBeenCalledOnce();
  });

  it('renders the resume app', () => {
    renderComputer({ app: 'resume' });

    expect(screen.getByRole('region', { name: 'Resume' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Experience' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Vinay Lunawat' })).toBeInTheDocument();
    const sections = screen.getAllByRole('heading', { level: 4 }).map((heading) => heading.textContent);
    expect(sections[0]).toBe('Technical Skills');
    const socials = screen.getByRole('list', { name: 'Profiles and contact' });
    expect(within(socials).getByRole('link', { name: 'GitHub' })).toHaveAttribute('href', 'https://github.com/elif-absrd');
    expect(within(socials).getByRole('link', { name: 'LinkedIn' })).toHaveAttribute(
      'href',
      'https://www.linkedin.com/in/vinay-lunawat-944a93287/',
    );
    expect(within(socials).getByRole('link', { name: 'Email' })).toHaveAttribute('href', 'mailto:lunawatvinay8@gmail.com');
    expect(within(socials).getByRole('link', { name: 'LinkedIn' })).toHaveAttribute('rel', 'noopener noreferrer');
  });

  it('exits only when the click lands outside the monitor', () => {
    const { onExit } = renderComputer();

    fireEvent.click(screen.getByRole('region', { name: 'Computer' }));
    expect(onExit).not.toHaveBeenCalled();

    fireEvent.click(screen.getByTestId('computer-backdrop'));
    expect(onExit).toHaveBeenCalledOnce();
  });

  it('shows [Back to Home] while the mouse is outside the monitor', () => {
    renderComputer();
    const hint = screen.getByTestId('back-to-home-hint');

    fireEvent.pointerMove(screen.getByTestId('computer-backdrop'), { pointerType: 'mouse', clientX: 5, clientY: 5 });
    expect(hint).toHaveAttribute('data-visible', 'true');
    expect(hint).toHaveTextContent('[Back to Home]');

    fireEvent.pointerMove(screen.getByRole('region', { name: 'Computer' }), { pointerType: 'mouse', clientX: 400, clientY: 300 });
    expect(hint).toHaveAttribute('data-visible', 'false');
  });
});
