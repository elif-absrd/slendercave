import { useCallback, useState } from 'react';

import { readHighScore, recordHighScore } from './highScores';

export type ArcadePhase = 'ready' | 'playing' | 'over';

export type ArcadeRound = Readonly<{
  phase: ArcadePhase;
  score: number;
  best: number;
  isNewBest: boolean;
  start: () => void;
  setScore: (score: number) => void;
  finish: (finalScore: number) => void;
}>;

/** Round state shared by every cabinet game: ready → playing → over, plus the saved best. */
export const useArcadeRound = (gameId: string): ArcadeRound => {
  const [phase, setPhase] = useState<ArcadePhase>('ready');
  const [score, setScore] = useState(0);
  const [best, setBest] = useState(() => readHighScore(gameId));
  const [isNewBest, setIsNewBest] = useState(false);

  const start = useCallback(() => {
    setScore(0);
    setIsNewBest(false);
    setPhase('playing');
  }, []);

  const finish = useCallback((finalScore: number) => {
    const result = recordHighScore(gameId, finalScore);
    setScore(finalScore);
    setBest(result.best);
    setIsNewBest(result.isNewBest);
    setPhase('over');
  }, [gameId]);

  return { phase, score, best, isNewBest, start, setScore, finish };
};
