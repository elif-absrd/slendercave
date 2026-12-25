import type { ReactNode } from 'react';

import type { ArcadeRound } from './useArcadeRound';

export type ArcadeGameFrameProps = Readonly<{
  title: string;
  round: ArcadeRound;
  /** One short line shown on the start screen, e.g. "Arrow keys, WASD or swipe". */
  controls: string;
  children: ReactNode;
}>;

/**
 * Screen layout shared by the cabinet games: title, score and best at the top,
 * the game in the middle and start or game-over text over it. There are no
 * buttons: the game itself listens for Space, Enter or a tap to start.
 */
export function ArcadeGameFrame({ title, round, controls, children }: ArcadeGameFrameProps) {
  const { phase, score, best, isNewBest } = round;

  return (
    <section className="arcade-game" role="region" aria-labelledby="arcade-game-title">
      <header className="arcade-game__hud">
        <h2 id="arcade-game-title" className="arcade-game__title">{title}</h2>
        <p className="arcade-game__score" data-testid="arcade-game-score">Score {score}</p>
        <p className="arcade-game__best" data-testid="arcade-game-best">Best {best}</p>
      </header>
      <div className="arcade-game__stage" data-phase={phase}>
        {children}
        <div className="arcade-game__overlay" aria-live="polite" aria-atomic="true">
          {phase === 'ready' ? (
            <>
              <p className="arcade-game__message">Press Space or tap to start</p>
              <p className="arcade-game__detail">{controls}</p>
            </>
          ) : null}
          {phase === 'over' ? (
            <>
              <p className="arcade-game__message">Game over · Score {score}</p>
              {isNewBest ? <p className="arcade-game__new-best">New best!</p> : null}
              <p className="arcade-game__detail">Press Space or tap to play again</p>
            </>
          ) : null}
        </div>
      </div>
      <p className="arcade-game__hint">Esc: game list · Click outside the cabinet to leave</p>
    </section>
  );
}
