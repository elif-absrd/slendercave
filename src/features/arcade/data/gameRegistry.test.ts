import { describe, expect, it } from 'vitest';

import { gameRegistry, validateGameRegistry } from './gameRegistry';

const validGame = {
  id: 'game-one',
  status: 'final',
  authorship: 'user-created',
  title: 'Game One',
  summary: 'A user-created game.',
  destination: { label: 'Play game', href: 'https://example.com/game' },
};

describe('game registry', () => {
  it('lists the three playable cabinet games', () => {
    expect(gameRegistry).toEqual([
      expect.objectContaining({ id: 'snake', status: 'final', title: 'Snake', play: 'snake' }),
      expect.objectContaining({ id: 'breakout', status: 'final', title: 'Breakout', play: 'breakout' }),
      expect.objectContaining({ id: 'basement-bat', status: 'final', title: 'Basement Bat', play: 'bat' }),
    ]);
    expect(Object.isFrozen(gameRegistry)).toBe(true);
  });

  it('only accepts built-in games as playable', () => {
    expect(validateGameRegistry([{ ...validGame, play: 'snake' }]).ok).toBe(true);
    const result = validateGameRegistry([{ ...validGame, play: 'pong' }]);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error[0]?.code).toBe('unsupported-game');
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
