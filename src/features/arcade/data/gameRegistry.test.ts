import { describe, expect, it } from 'vitest';

import { gameRegistry, PLACEHOLDER_GAME_ID, validateGameRegistry } from './gameRegistry';

const validGame = {
  id: 'game-one',
  status: 'final',
  authorship: 'user-created',
  title: 'Game One',
  summary: 'A user-created game.',
  destination: { label: 'Play game', href: 'https://example.com/game' },
};

describe('game registry', () => {
  it('provides a clearly labelled user-created placeholder with a stable identifier', () => {
    expect(gameRegistry).toEqual([
      expect.objectContaining({
        id: PLACEHOLDER_GAME_ID,
        status: 'placeholder',
        authorship: 'user-created',
        summary: expect.stringContaining('Placeholder:'),
      }),
    ]);
    expect(Object.isFrozen(gameRegistry)).toBe(true);
  });

  it('accepts optional HTTPS destinations', () => {
    expect(validateGameRegistry([validGame])).toEqual({
      ok: true,
      value: [expect.objectContaining({ id: 'game-one', destination: validGame.destination })],
    });
    expect(validateGameRegistry([{ ...validGame, id: 'game-without-link', destination: undefined }]).ok).toBe(true);
  });

  it('rejects executable destination schemes and unsupported authorship', () => {
    const result = validateGameRegistry([{
      ...validGame,
      authorship: 'unknown',
      destination: { label: 'Unsafe', href: 'javascript:alert(1)' },
    }]);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.map(({ code }) => code)).toEqual(expect.arrayContaining([
        'unsupported-authorship',
        'unsupported-url-scheme',
      ]));
    }
  });

  it('rejects duplicate game identifiers', () => {
    const result = validateGameRegistry([validGame, validGame]);

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.at(-1)?.code).toBe('duplicate-identifier');
  });
});
