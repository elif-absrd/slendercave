import {
  lazy,
  Suspense,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentType,
  type CSSProperties,
  type LazyExoticComponent,
  type MouseEvent,
  type WheelEvent,
} from 'react';

// The cabinet with its left joystick painted out. The stick is drawn on top in two
// pieces, knob and shaft, so it can lean and the knob can slide without distorting.
import arcadeCabinetUrl from '../../../assets/arcade/arcade-cabinet-base.webp';
import joystickKnobUrl from '../../../assets/arcade/joystick-knob.webp';
import joystickShaftUrl from '../../../assets/arcade/joystick-shaft.webp';
import type { ArcadeGameId } from '../../scene/model/sceneTypes';
import { useBackToHomeHint } from '../../shared/components/BackToHomeHint';
import { gameRegistry, type GameEntry } from '../data/gameRegistry';
import { readHighScore } from '../games/highScores';
import { filterUserCreatedGames } from '../model/filterUserCreatedGames';

/** Each game loads only when it is opened, so the room stays fast. */
const GAME_SCREENS: Readonly<Record<ArcadeGameId, LazyExoticComponent<ComponentType>>> = {
  snake: lazy(async () => ({ default: (await import('../games/snake/SnakeGame')).SnakeGame })),
  breakout: lazy(async () => ({
    default: (await import('../games/breakout/BreakoutGame')).BreakoutGame,
  })),
  bat: lazy(async () => ({ default: (await import('../games/bat/BatGame')).BatGame })),
};

const EMPTY_GAME_LIST_MESSAGE =
  'Placeholder: user-created game details and playable destinations are being prepared.';

/** Number of list rows drawn on the cabinet screen artwork. */
export const ARCADE_VISIBLE_ROWS = 8;

/** How long the joystick stays leaned after a key press before it springs back. */
const JOYSTICK_HOLD_MS = 170;

type JoystickTilt = 'left' | 'right' | 'up' | 'down' | null;

export type ArcadeContentProps = Readonly<{
  onRequestClose: () => void;
  /** The game playing on the cabinet screen; without it the screen shows the game list. */
  game?: ArcadeGameId;
  onOpenGame?: (game: ArcadeGameId) => void;
  registry?: readonly GameEntry[];
}>;

export type ArcadeTerminalSurfaceProps = Readonly<{
  games: readonly GameEntry[];
  onRequestClose: () => void;
  game?: ArcadeGameId;
  onOpenGame?: (game: ArcadeGameId) => void;
}>;

const clamp = (value: number, min: number, max: number) =>
  Math.min(Math.max(value, min), max);

const formatCounter = (index: number, total: number) =>
  index < 0
    ? '00 / 00'
    : `${String(index + 1).padStart(2, '0')} / ${String(total).padStart(2, '0')}`;

export function ArcadeTerminalSurface({
  games,
  onRequestClose,
  game,
  onOpenGame,
}: ArcadeTerminalSurfaceProps) {
  const openGame = (entry: GameEntry | undefined) => {
    if (entry?.play !== undefined) {
      onOpenGame?.(entry.play);
    } else if (entry?.destination !== undefined) {
      window.open(entry.destination.href, '_blank', 'noopener,noreferrer');
    }
  };
  const titleRef = useRef<HTMLHeadingElement>(null);
  const rowRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const [selectedGameId, setSelectedGameId] = useState(games[0]?.id);
  const [scrollOffset, setScrollOffset] = useState(0);
  const [joystickTilt, setJoystickTilt] = useState<JoystickTilt>(null);
  const backToHome = useBackToHomeHint();
  const joystickTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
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
    if (game === undefined) titleRef.current?.focus();
  }, [game]);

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

  /** Pushes the left joystick the way the arrow key points, then lets it spring back. */
  const nudgeJoysticks = (tilt: Exclude<JoystickTilt, null>) => {
    setJoystickTilt(tilt);
    if (joystickTimerRef.current !== null) clearTimeout(joystickTimerRef.current);
    joystickTimerRef.current = setTimeout(() => {
      joystickTimerRef.current = null;
      setJoystickTilt(null);
    }, JOYSTICK_HOLD_MS);
  };

  useEffect(() => () => {
    if (joystickTimerRef.current !== null) clearTimeout(joystickTimerRef.current);
  }, []);

  // The list answers the keyboard as soon as the cabinet opens, wherever focus is:
  // Up and Down move the highlight and Enter plays the highlighted game.
  const keyboardRef = useRef({ selectIndex, openGame, selectedIndex, selectedGame, nudgeJoysticks });
  useLayoutEffect(() => {
    keyboardRef.current = { selectIndex, openGame, selectedIndex, selectedGame, nudgeJoysticks };
  });
  useEffect(() => {
    if (game !== undefined) return;
    const handleKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
      const keyboard = keyboardRef.current;
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        const down = event.key === 'ArrowDown';
        keyboard.selectIndex(keyboard.selectedIndex + (down ? 1 : -1));
        keyboard.nudgeJoysticks(down ? 'down' : 'up');
        return;
      }
      // Left and Right only move the stick; the list is vertical.
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        event.preventDefault();
        keyboard.nudgeJoysticks(event.key === 'ArrowLeft' ? 'left' : 'right');
        return;
      }
      // A focused row or link already handles Enter itself.
      const target = event.target as Element | null;
      if (event.key === 'Enter' && target?.closest('button, a') == null) {
        event.preventDefault();
        keyboard.openGame(keyboard.selectedGame);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [game]);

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
      {...backToHome.handlers}
    >
      {backToHome.label}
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
        <div
          className="arcade-terminal-surface__joystick"
          aria-hidden="true"
          data-testid="arcade-joystick"
          data-tilt={joystickTilt ?? 'center'}
        >
          <img
            className="arcade-terminal-surface__joystick-shaft"
            src={joystickShaftUrl}
            alt=""
            draggable={false}
          />
          <img
            className="arcade-terminal-surface__joystick-knob"
            src={joystickKnobUrl}
            alt=""
            draggable={false}
          />
        </div>

        {game !== undefined ? (
          <div className="arcade-terminal-surface__game-screen">
            <Suspense fallback={<p className="arcade-game__loading" role="status">Loading game…</p>}>
              <GameScreen game={game} />
            </Suspense>
          </div>
        ) : (
        <>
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
                      aria-current={selected ? 'true' : undefined}
                      onMouseEnter={() => setSelectedGameId(game.id)}
                      onFocus={() => setSelectedGameId(game.id)}
                      onClick={() => {
                        setSelectedGameId(game.id);
                        openGame(game);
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
              {selectedGame.play !== undefined ? (
                <p className="arcade-terminal-surface__best">
                  Best: {readHighScore(selectedGame.play)}
                </p>
              ) : null}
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
            {selectedGame?.play !== undefined ? (
              <span>Click a game or press Enter to play</span>
            ) : selectedGame?.destination !== undefined ? (
              <a
                href={selectedGame.destination.href}
                target="_blank"
                rel="noopener noreferrer"
              >
                {selectedGame.destination.label}
              </a>
            ) : (
              <span>Coming soon</span>
            )}
          </div>
        </nav>
        </>
        )}
      </section>
    </div>
  );
}

function GameScreen({ game }: Readonly<{ game: ArcadeGameId }>) {
  const Screen = GAME_SCREENS[game];
  return <Screen />;
}

export function ArcadeContent({
  onRequestClose,
  game,
  onOpenGame,
  registry = gameRegistry,
}: ArcadeContentProps) {
  const games = filterUserCreatedGames(registry);

  return (
    <ArcadeTerminalSurface
      games={games}
      onRequestClose={onRequestClose}
      {...(game === undefined ? {} : { game })}
      {...(onOpenGame === undefined ? {} : { onOpenGame })}
    />
  );
}
