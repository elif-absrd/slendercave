import { describe, expect, it, vi } from 'vitest';

import type { RequiredImageAsset } from '../../../assets/assetManifest';
import {
  getRequiredResourceProgress,
  loadRequiredResourceSet,
  type RequiredResourceDefinition,
} from './requiredResources';

const asset: RequiredImageAsset = {
  kind: 'image',
  url: '/required.png',
  expectedSize: { width: 10, height: 10 },
};

const resources: readonly RequiredResourceDefinition[] = [
  { id: 'first', label: 'first resource', asset },
  { id: 'second', label: 'second resource', asset },
];

describe('required resource loading', () => {
  it('derives floored, bounded integer progress from valid totals', () => {
    expect(
      getRequiredResourceProgress({
        kind: 'loading',
        attempt: 1,
        completed: 1,
        total: 3,
      }),
    ).toBe(33);
    expect(
      getRequiredResourceProgress({
        kind: 'loading',
        attempt: 1,
        completed: -2,
        total: 3,
      }),
    ).toBe(0);
    expect(
      getRequiredResourceProgress({
        kind: 'loading',
        attempt: 1,
        completed: 5,
        total: 3,
      }),
    ).toBe(100);
  });

  it.each([undefined, 0, -1, 1.5, Number.POSITIVE_INFINITY])(
    'keeps progress indeterminate for invalid total %s',
    (total) => {
      expect(
        getRequiredResourceProgress({
          kind: 'loading',
          attempt: 1,
          completed: 1,
          ...(total === undefined ? {} : { total }),
        }),
      ).toBeUndefined();
    },
  );

  it('reports each completed required resource before resolving', async () => {
    const onCompleted = vi.fn();
    const failure = await loadRequiredResourceSet(
      resources,
      async () => undefined,
      onCompleted,
    );

    expect(failure).toBeUndefined();
    expect(onCompleted.mock.calls).toEqual([
      [1, 2],
      [2, 2],
    ]);
  });

  it('returns the failed resource label and a usable reason', async () => {
    const failure = await loadRequiredResourceSet(
      resources.slice(0, 1),
      async () => {
        throw new Error('Decode failed.');
      },
      vi.fn(),
    );

    expect(failure).toEqual({
      resource: 'first resource',
      reason: 'Decode failed.',
    });
  });
});
