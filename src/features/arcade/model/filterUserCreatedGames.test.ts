import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import type { GameEntry, GameId } from '../data/gameRegistry';
import { filterUserCreatedGames } from './filterUserCreatedGames';

const game = (
  id: string,
  authorship: GameEntry['authorship'],
): GameEntry => ({
  id: id as GameId,
  status: 'final',
  authorship,
  title: `Game ${id}`,
  summary: `Summary for ${id}`,
});

describe('filterUserCreatedGames', () => {
  it('keeps only user-created games in registry order without mutating the registry', () => {
    const registry = [
      game('first', 'user-created'),
      game('external', 'external'),
      game('second', 'user-created'),
    ];

    expect(filterUserCreatedGames(registry)).toEqual([registry[0], registry[2]]);
    expect(registry.map(({ id }) => id)).toEqual(['first', 'external', 'second']);
  });

  // Feature: interactive-basement-portfolio, Property 7: Arcade filtering is complete and stable
  // **Validates: Requirements 7.3, 7.4**
  it('returns every and only user-created record while preserving relative order and appended entries', () => {
    const entryArbitrary = fc.record({
      id: fc.uuid(),
      authorship: fc.constantFrom<GameEntry['authorship']>('user-created', 'external'),
      title: fc.string({ minLength: 1 }),
      summary: fc.string({ minLength: 1 }),
    }).map(({ id, authorship, title, summary }): GameEntry => ({
      id: id as GameId,
      status: 'final',
      authorship,
      title,
      summary,
    }));

    fc.assert(
      fc.property(
        fc.array(entryArbitrary),
        entryArbitrary.filter(({ authorship }) => authorship === 'user-created'),
        (registry, appended) => {
          const expected = registry.filter(
            ({ authorship }) => authorship === 'user-created',
          );
          const filtered = filterUserCreatedGames(registry);
          const withAppended = filterUserCreatedGames([...registry, appended]);

          expect(filtered).toEqual(expected);
          expect(filtered.every(({ authorship }) => authorship === 'user-created')).toBe(true);
          expect(withAppended).toEqual([...expected, appended]);
        },
      ),
      { numRuns: 100 },
    );
  });
});
