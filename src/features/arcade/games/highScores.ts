/**
 * Best scores for the arcade games, kept in this browser only (localStorage).
 * Storage can be missing or blocked (private mode, disabled cookies), so every
 * read and write fails quietly and the game keeps working without a saved best.
 */

export type HighScoreStorage = Pick<Storage, 'getItem' | 'setItem'>;

const KEY_PREFIX = 'basement.highscore.';

export const highScoreKey = (gameId: string): string => `${KEY_PREFIX}${gameId}`;

const defaultStorage = (): HighScoreStorage | null => {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
};

export const readHighScore = (
  gameId: string,
  storage: HighScoreStorage | null = defaultStorage(),
): number => {
  try {
    const value = Number(storage?.getItem(highScoreKey(gameId)) ?? 0);
    return Number.isSafeInteger(value) && value > 0 ? value : 0;
  } catch {
    return 0;
  }
};

export type HighScoreResult = Readonly<{ best: number; isNewBest: boolean }>;

/** Saves `score` when it beats the stored best and reports the best afterwards. */
export const recordHighScore = (
  gameId: string,
  score: number,
  storage: HighScoreStorage | null = defaultStorage(),
): HighScoreResult => {
  const previous = readHighScore(gameId, storage);
  if (!Number.isSafeInteger(score) || score <= previous) {
    return { best: previous, isNewBest: false };
  }
  try {
    storage?.setItem(highScoreKey(gameId), String(score));
  } catch {
    // Quota or privacy errors: the new best still shows for this visit.
  }
  return { best: score, isNewBest: true };
};
