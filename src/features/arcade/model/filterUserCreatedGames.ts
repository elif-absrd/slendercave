import type { GameEntry } from '../data/gameRegistry';

/** Keeps registry order while projecting only games authored by the portfolio owner. */
export const filterUserCreatedGames = (
  registry: readonly GameEntry[],
): readonly GameEntry[] =>
  Object.freeze(registry.filter(({ authorship }) => authorship === 'user-created'));
