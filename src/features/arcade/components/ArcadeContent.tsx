import {
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent,
  type WheelEvent,
} from 'react';

import arcadeCabinetUrl from '../../../assets/arcade/arcade-cabinet.webp';
import { gameRegistry, type GameEntry } from '../data/gameRegistry';
import { filterUserCreatedGames } from '../model/filterUserCreatedGames';

const EMPTY_GAME_LIST_MESSAGE =
  'Placeholder: user-created game details and playable destinations are being prepared.';

/** Number of list rows drawn on the cabinet screen artwork. */
export const ARCADE_VISIBLE_ROWS = 8;

export type ArcadeContentProps = Readonly<{
  onRequestClose: () => void;
  registry?: readonly GameEntry[];
}>;

export type ArcadeTerminalSurfaceProps = Readonly<{
  games: readonly GameEntry[];
  onRequestClose: () => void;
}>;

const clamp = (value: number, min: number, max: number) =>
  Math.min(Math.max(value, min), max);

const formatCounter = (index: number, total: number) =>
  index < 0
    ? '00 / 00'
    : `${String(index + 1).padStart(2, '0')} / ${String(total).padStart(2, '0')}`;

const openGame = (game: GameEntry | undefined) => {
  if (game?.destination !== undefined) {
    window.open(game.destination.href, '_blank', 'noopener,noreferrer');
  }
};

export function ArcadeTerminalSurface({
  games,
  onRequestClose,
}: ArcadeTerminalSurfaceProps) {
  const titleRef = useRef<HTMLHeadingElement>(null);
  const rowRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const [selectedGameId, setSelectedGameId] = useState(games[0]?.id);
  const [scrollOffset, setScrollOffset] = useState(0);
  const selectedGame =
    games.find(({ id }) => id === selectedGameId) ?? games[0];
  const selectedIndex = selectedGame === undefined
    ? -1
    : games.findIndex(({ id }) => id === selectedGame.id);
  const maxOffset = Math.max(0, games.length - ARCADE_VISIBLE_ROWS);
  const offset = clamp(scrollOffset, 0, maxOffset);
  const visibleGames = games.slice(offset, offset + ARCADE_VISIBLE_ROWS);
  const thumbStyle: CSSProperties = {
    height: `${Math.min(1, ARCADE_VISIBLE_ROWS / Math.max(games.length, 1)) * 100}%`,
    top: maxOffset === 0
      ? '0%'
      : `${(offset / maxOffset) * (1 - ARCADE_VISIBLE_ROWS / games.length) * 100}%`,
  };

  useLayoutEffect(() => {
    titleRef.current?.focus();
  }, []);

  const selectIndex = (index: number) => {
    const next = games[clamp(index, 0, games.length - 1)];
    if (next === undefined) return;
    const nextIndex = games.indexOf(next);
    setSelectedGameId(next.id);
    const nextOffset = nextIndex < offset
      ? nextIndex
      : nextIndex >= offset + ARCADE_VISIBLE_ROWS
        ? nextIndex - ARCADE_VISIBLE_ROWS + 1
        : offset;
    setScrollOffset(nextOffset);
    requestAnimationFrame(() => rowRefs.current[nextIndex - nextOffset]?.focus());
  };

  const handleListKeyDown = (event: KeyboardEvent<HTMLUListElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      selectIndex(selectedIndex + 1);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      selectIndex(selectedIndex - 1);
    }
  };

  const handleListWheel = (event: WheelEvent<HTMLElement>) => {
    if (maxOffset === 0 || event.deltaY === 0) return;
    setScrollOffset(clamp(offset + Math.sign(event.deltaY), 0, maxOffset));
  };

  const handleBackdropClick = (event: MouseEvent<HTMLDivElement>) => {
    if (event.target === event.currentTarget) {
      onRequestClose();
    }
  };

  return (
    <div
      className="arcade-terminal-layer"
      data-testid="arcade-backdrop"
      onClick={handleBackdropClick}
    >
      <section
        className="arcade-terminal-surface"
        role="region"
        aria-labelledby="arcade-terminal-title"
      >
        <img
          className="arcade-terminal-surface__cabinet"
          src={arcadeCabinetUrl}
          alt=""
          draggable={false}
        />

        <h2
          ref={titleRef}
          id="arcade-terminal-title"
          className="arcade-terminal-surface__title"
          tabIndex={-1}
        >
          User-created arcade games
        </h2>

        <section
          className="arcade-terminal-surface__game-list"
          aria-labelledby="arcade-game-list-title"
          onWheel={handleListWheel}
        >
          <h3 id="arcade-game-list-title" className="visually-hidden">Games</h3>
          {games.length === 0 ? (
            <p className="arcade-content__empty" role="status">
              {EMPTY_GAME_LIST_MESSAGE}
            </p>
          ) : (
            <ul
              className="arcade-content__list"
              aria-label="User-created games"
              onKeyDown={handleListKeyDown}
            >
              {visibleGames.map((game, rowIndex) => {
                const selected = game.id === selectedGame?.id;

                return (
                  <li
                    key={game.id}
                    className="arcade-content__game"
                    style={{ '--arcade-row': rowIndex } as CSSProperties}
                  >
                    <button
                      ref={(element) => {
                        rowRefs.current[rowIndex] = element;
                      }}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => setSelectedGameId(game.id)}
                      onDoubleClick={() => openGame(game)}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter' && selected && game.destination !== undefined) {
                          event.preventDefault();
                          openGame(game);
                        }
                      }}
                    >
                      <span aria-hidden="true" className="arcade-content__marker">
                        {selected ? '▶' : ''}
                      </span>
                      <span className="arcade-content__title">{game.title}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <div className="arcade-terminal-surface__scrollbar" aria-hidden="true">
          <span className="arcade-terminal-surface__scrollbar-thumb" style={thumbStyle} />
        </div>

        <section
          className="arcade-terminal-surface__preview"
          aria-labelledby="arcade-preview-title"
        >
          <h3 id="arcade-preview-title" className="visually-hidden">Preview</h3>
          {selectedGame === undefined ? (
            <p className="arcade-terminal-surface__preview-empty">
              Select a user-created game when one becomes available.
            </p>
          ) : (
            <article aria-labelledby={`arcade-game-${selectedGame.id}`}>
              <h4 id={`arcade-game-${selectedGame.id}`}>{selectedGame.title}</h4>
              <p>{selectedGame.summary}</p>
            </article>
          )}
        </section>

        <nav className="arcade-terminal-surface__shortcuts" aria-label="Arcade shortcuts">
          <div className="arcade-terminal-surface__status">
            <span className="arcade-terminal-surface__counter">
              {formatCounter(selectedIndex, games.length)}
            </span>
            <span className="arcade-terminal-surface__hint">
              ↑ ↓ Select · Enter Play
            </span>
          </div>
          <div className="arcade-terminal-surface__action">
            {selectedGame?.destination === undefined ? (
              <span>Playable destination coming soon</span>
            ) : (
              <a
                href={selectedGame.destination.href}
                target="_blank"
                rel="noopener noreferrer"
              >
                {selectedGame.destination.label}
              </a>
            )}
          </div>
        </nav>
      </section>
    </div>
  );
}

export function ArcadeContent({
  onRequestClose,
  registry = gameRegistry,
}: ArcadeContentProps) {
  const games = filterUserCreatedGames(registry);

  return (
    <ArcadeTerminalSurface
      games={games}
      onRequestClose={onRequestClose}
    />
  );
}
