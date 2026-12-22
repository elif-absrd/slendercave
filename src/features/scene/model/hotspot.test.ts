import { describe, expect, it } from 'vitest';

import { createSceneStore } from './sceneStore';
import { hotspotRegistry, HOTSPOT_IDENTIFIERS } from '../data/hotspotRegistry';
import { validateHotspotDefinition, validateHotspotRegistry } from './hotspot';

const validHotspot = {
  id: 'example',
  label: 'Open example',
  bounds: { x: 0.1, y: 0.2, width: 0.3, height: 0.4 },
  target: { kind: 'open-character' },
  availability: 'available',
};

describe('hotspot registry', () => {
  it('contains stable room hotspot identifiers and a labelled chess placeholder', () => {
    expect(hotspotRegistry.map(({ id }) => id)).toEqual([
      HOTSPOT_IDENTIFIERS.character,
      HOTSPOT_IDENTIFIERS.deskComputer,
      HOTSPOT_IDENTIFIERS.arcade,
      HOTSPOT_IDENTIFIERS.basketball,
      HOTSPOT_IDENTIFIERS.chess,
    ]);

    expect(hotspotRegistry.find(({ id }) => id === HOTSPOT_IDENTIFIERS.chess)).toEqual(
      expect.objectContaining({
        label: expect.stringContaining('Chess'),
        availability: 'placeholder',
        target: { kind: 'open-placeholder', messageKey: 'chess-planned' },
      }),
    );
    expect(Object.isFrozen(hotspotRegistry)).toBe(true);
  });

  it('dispatches a replacement chess target entirely from registry configuration', () => {
    const replacement = hotspotRegistry.map((hotspot) =>
      hotspot.id === HOTSPOT_IDENTIFIERS.chess
        ? {
            ...hotspot,
            label: 'Meet the portfolio owner from the chess table',
            target: { kind: 'open-character' as const },
            availability: 'available' as const,
          }
        : hotspot,
    );
    const validation = validateHotspotRegistry(replacement);

    expect(validation.ok).toBe(true);
    if (!validation.ok) throw new Error('Replacement registry should be valid.');

    const store = createSceneStore({ registry: validation.value });
    const chess = validation.value.find(
      ({ id }) => id === HOTSPOT_IDENTIFIERS.chess,
    );
    if (chess === undefined) throw new Error('Replacement chess hotspot is missing.');

    store.getState().activateHotspot(chess.id, 'pointer');

    expect(store.getState().experience.active).toEqual({ kind: 'character' });
  });

  it('uses source-image measurements for each interactive object', () => {
    expect(
      Object.fromEntries(hotspotRegistry.map(({ id, bounds }) => [id, bounds])),
    ).toEqual({
      [HOTSPOT_IDENTIFIERS.character]: {
        x: 0.846,
        y: 0.574,
        width: 0.154,
        height: 0.24,
      },
      [HOTSPOT_IDENTIFIERS.deskComputer]: {
        x: 0.711,
        y: 0.52,
        width: 0.044,
        height: 0.073,
      },
      [HOTSPOT_IDENTIFIERS.arcade]: {
        x: 0.315,
        y: 0.411,
        width: 0.083,
        height: 0.288,
      },
      [HOTSPOT_IDENTIFIERS.basketball]: {
        x: 0.481,
        y: 0.232,
        width: 0.098,
        height: 0.154,
      },
      [HOTSPOT_IDENTIFIERS.chess]: {
        x: 0.756,
        y: 0.69,
        width: 0.105,
        height: 0.057,
      },
    });
  });

  it('accepts supported targets with normalized nonempty bounds', () => {
    expect(validateHotspotDefinition(validHotspot)).toEqual({
      ok: true,
      value: expect.objectContaining({ id: 'example', label: 'Open example' }),
    });
  });

  it('reports invalid labels, bounds, targets, availability, and placeholder dispatch', () => {
    const candidates = [
      { ...validHotspot, id: 'bad-label', label: ' ' },
      { ...validHotspot, id: 'bad-bounds', bounds: { x: 0.9, y: 0, width: 0.2, height: 0.2 } },
      { ...validHotspot, id: 'bad-target', target: { kind: 'execute-script' } },
      { ...validHotspot, id: 'bad-availability', availability: 'hidden' },
      { ...validHotspot, id: 'bad-placeholder', availability: 'placeholder' },
    ];

    const result = validateHotspotRegistry(candidates);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.map(({ code }) => code)).toEqual(expect.arrayContaining([
        'empty-string',
        'outside-normalized-space',
        'unsupported-hotspot-target',
        'unsupported-availability',
        'placeholder-target-required',
      ]));
    }
  });

  it('rejects duplicate hotspot identifiers after trimming', () => {
    const result = validateHotspotRegistry([validHotspot, { ...validHotspot, id: ' example ' }]);

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.at(-1)?.code).toBe('duplicate-identifier');
  });
});
