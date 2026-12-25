import { useRef, useState } from 'react';

import { useReducedMotion } from '../../shared/hooks/useReducedMotion';
import type { BenchmarkMetric, ProjectBlock, ProjectStat, ProjectStep } from '../data/computerProjects';

/** Big numbers at the top of a project page. */
export function ProjectStats({ stats }: Readonly<{ stats: readonly ProjectStat[] }>) {
  return (
    <dl className="project-stats">
      {stats.map((stat) => (
        <div key={stat.label} className="project-stats__item">
          <dt className="project-stats__label">{stat.label}</dt>
          <dd className="project-stats__value">{stat.value}</dd>
          {stat.note === undefined ? null : <dd className="project-stats__note">{stat.note}</dd>}
        </div>
      ))}
    </dl>
  );
}

function Steps({ label, steps, caption }: Readonly<{ label: string; steps: readonly ProjectStep[]; caption?: string }>) {
  return (
    <figure className="project-steps">
      <figcaption className="project-block__label">{label}</figcaption>
      <ol className="project-steps__list">
        {steps.map((step) => (
          <li key={step.title} className="project-steps__step">
            <span className="project-steps__title">{step.title}</span>
            {step.options === undefined ? null : (
              <ul className="project-steps__options" aria-label={`${step.title} options`}>
                {step.options.map((option) => <li key={option}>{option}</li>)}
              </ul>
            )}
            {step.detail === undefined ? null : <span className="project-steps__detail">{step.detail}</span>}
          </li>
        ))}
      </ol>
      {caption === undefined ? null : <p className="project-block__caption">{caption}</p>}
    </figure>
  );
}

const formatValue = (value: number, decimals = 0) =>
  value.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });

function BenchmarkTable({ metric, models }: Readonly<{ metric: BenchmarkMetric; models: readonly string[] }>) {
  const max = Math.max(...metric.values);
  const best = metric.better === 'lower' ? Math.min(...metric.values) : max;
  return (
    <table className="project-bench__metric">
      <caption>
        {metric.label}
        <span className="project-bench__hint">{metric.better} is better</span>
      </caption>
      <tbody>
        {models.map((model, index) => {
          const value = metric.values[index] ?? 0;
          const isBest = value === best;
          return (
            <tr key={model} data-best={isBest || undefined}>
              <th scope="row">{model}</th>
              <td>
                <span className="project-bench__cell">
                <span className="project-bench__bar" aria-hidden="true">
                  <span style={{ width: `${(value / max) * 100}%` }} />
                </span>
                <span className="project-bench__value">
                  {formatValue(value, metric.decimals)}
                  {metric.unit === '' ? null : ` ${metric.unit}`}
                  {isBest ? <span className="project-bench__best"> best</span> : null}
                </span>
                </span>
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

const MASK_CELLS = 32; // 1,024 tokens at 32 tokens per cell
const WINDOW_CELLS = 4; // 128 tokens
const GLOBAL_EVERY = 4; // every 128th token

const MASKS: readonly Readonly<{ name: string; allowed: (row: number, col: number) => boolean }>[] = [
  { name: 'Full attention', allowed: () => true },
  { name: 'Window 128', allowed: (row, col) => row - col < WINDOW_CELLS },
  {
    name: 'Window 128 + global',
    allowed: (row, col) => row - col < WINDOW_CELLS || row % GLOBAL_EVERY === 0 || col % GLOBAL_EVERY === 0,
  },
];

/** Causal attention masks: row = query token, column = the earlier token it may attend to. */
function AttentionMasks({ caption }: Readonly<{ caption: string }>) {
  return (
    <figure className="project-masks">
      <div className="project-masks__grid">
        {MASKS.map((mask) => {
          const cells: string[] = [];
          for (let row = 0; row < MASK_CELLS; row += 1) {
            for (let col = 0; col <= row; col += 1) {
              if (mask.allowed(row, col)) cells.push(`M${col} ${row}h1v1h-1z`);
            }
          }
          return (
            <div key={mask.name} className="project-masks__item">
              <svg
                className="project-masks__svg"
                viewBox={`0 0 ${MASK_CELLS} ${MASK_CELLS}`}
                role="img"
                aria-label={`${mask.name} mask`}
                shapeRendering="crispEdges"
              >
                <path className="project-masks__frame" d={`M0 0L${MASK_CELLS} ${MASK_CELLS}H0z`} />
                <path className="project-masks__cells" d={cells.join('')} />
              </svg>
              <span className="project-masks__name" aria-hidden="true">{mask.name}</span>
            </div>
          );
        })}
      </div>
      <figcaption className="project-block__caption">{caption}</figcaption>
    </figure>
  );
}

type VideoBlock = Extract<ProjectBlock, { kind: 'video' }>;

/**
 * A short silent clip that loops like a GIF. It does not start on its own
 * when the visitor prefers reduced motion, and can always be paused.
 */
function LoopingClip({ block }: Readonly<{ block: VideoBlock }>) {
  const reducedMotion = useReducedMotion();
  const videoRef = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(!reducedMotion);

  const toggle = () => {
    const video = videoRef.current;
    if (video === null) return;
    if (playing) {
      video.pause();
      setPlaying(false);
    } else {
      setPlaying(true);
      video.play()?.catch(() => setPlaying(false));
    }
  };

  return (
    <figure className="project-video">
      <video
        ref={videoRef}
        src={block.src}
        poster={block.poster}
        width={block.width}
        height={block.height}
        autoPlay={!reducedMotion}
        loop
        muted
        playsInline
        preload="metadata"
        aria-label={block.description}
      />
      <div className="project-video__bar">
        {block.caption === undefined ? <span /> : <figcaption className="project-block__caption">{block.caption}</figcaption>}
        <button type="button" className="project-video__toggle" onClick={toggle} aria-pressed={!playing}>
          {playing ? 'Pause' : 'Play'}
        </button>
      </div>
    </figure>
  );
}

/** Renders one content block of a project section. */
export function ProjectBlockView({ block }: Readonly<{ block: ProjectBlock }>) {
  switch (block.kind) {
    case 'text':
      return <p className="project-text">{block.text}</p>;
    case 'list':
      return (
        <ul className="project-list">
          {block.items.map((item) => <li key={item}>{item}</li>)}
        </ul>
      );
    case 'steps':
      return <Steps {...block} />;
    case 'timeline':
      return (
        <ol className="project-timeline">
          {block.items.map((item) => (
            <li key={item.title}>
              <span className="project-timeline__title">{item.title}</span>
              <span className="project-timeline__detail">{item.detail}</span>
            </li>
          ))}
        </ol>
      );
    case 'table':
      return (
        <figure className="project-table">
          <table>
            <caption className="project-block__label">{block.label}</caption>
            <thead>
              <tr>{block.columns.map((column) => <th key={column} scope="col">{column}</th>)}</tr>
            </thead>
            <tbody>
              {block.rows.map((row) => (
                <tr key={row.join('|')}>
                  {row.map((cell, index) =>
                    index === 0 ? <th key={cell} scope="row">{cell}</th> : <td key={`${index}-${cell}`}>{cell}</td>,
                  )}
                </tr>
              ))}
            </tbody>
          </table>
          {block.caption === undefined ? null : <figcaption className="project-block__caption">{block.caption}</figcaption>}
        </figure>
      );
    case 'benchmark':
      return (
        <figure className="project-bench" aria-label={block.label}>
          <div className="project-bench__grid">
            {block.metrics.map((metric) => <BenchmarkTable key={metric.label} metric={metric} models={block.models} />)}
          </div>
          {block.caption === undefined ? null : <figcaption className="project-block__caption">{block.caption}</figcaption>}
        </figure>
      );
    case 'attention-masks':
      return <AttentionMasks caption={block.caption} />;
    case 'video':
      return <LoopingClip block={block} />;
    case 'code':
      return (
        <figure className="project-code">
          <figcaption className="project-block__label">{block.label}</figcaption>
          <pre tabIndex={0}><code>{block.code}</code></pre>
          {block.caption === undefined ? null : <p className="project-block__caption">{block.caption}</p>}
        </figure>
      );
  }
}
