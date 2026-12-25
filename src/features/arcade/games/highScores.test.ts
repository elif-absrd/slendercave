import { describe, expect, it } from 'vitest';

import { highScoreKey, readHighScore, recordHighScore, type HighScoreStorage } from './highScores';

const memoryStorage = (initial: Record<string, string> = {}): HighScoreStorage & {
  values: Record<string, string>;
} => {
  const values = { ...initial };
  return {
    values,
    getItem: (key) => values[key] ?? null,
    setItem: (key, value) => {
      values[key] = value;
    },
  };
};

const brokenStorage: HighScoreStorage = {
  getItem: () => {
    throw new Error('blocked');
  },
  setItem: () => {
    throw new Error('blocked');
  },
};

describe('arcade high scores', () => {
  it('stores one best score per game under a namespaced key', () => {
    const storage = memoryStorage();

    expect(readHighScore('snake', storage)).toBe(0);
    expect(recordHighScore('snake', 7, storage)).toEqual({ best: 7, isNewBest: true });
    expect(storage.values[highScoreKey('snake')]).toBe('7');
    expect(readHighScore('snake', storage)).toBe(7);
    expect(readHighScore('breakout', storage)).toBe(0);
  });

  it('keeps the old best when a score does not beat it', () => {
    const storage = memoryStorage({ [highScoreKey('snake')]: '9' });

    expect(recordHighScore('snake', 9, storage)).toEqual({ best: 9, isNewBest: false });
    expect(recordHighScore('snake', 3, storage)).toEqual({ best: 9, isNewBest: false });
    expect(storage.values[highScoreKey('snake')]).toBe('9');
  });

  it('ignores corrupted stored values', () => {
    expect(readHighScore('snake', memoryStorage({ [highScoreKey('snake')]: 'lots' }))).toBe(0);
    expect(readHighScore('snake', memoryStorage({ [highScoreKey('snake')]: '-4' }))).toBe(0);
  });

  it('keeps working when storage is missing or blocked', () => {
    expect(readHighScore('snake', null)).toBe(0);
    expect(recordHighScore('snake', 4, null)).toEqual({ best: 4, isNewBest: true });
    expect(readHighScore('snake', brokenStorage)).toBe(0);
    expect(recordHighScore('snake', 4, brokenStorage)).toEqual({ best: 4, isNewBest: true });
  });
});
