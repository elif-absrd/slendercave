import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { RequiredImageAsset } from '../../../assets/assetManifest';
import type {
  RequiredResourceDefinition,
  RequiredResourceLoader,
} from '../model/requiredResources';
import { useSceneStore } from '../model/sceneStore';
import { RequiredResourceGate } from './RequiredResourceGate';

type Deferred = Readonly<{
  promise: Promise<void>;
  resolve: () => void;
  reject: (reason: Error) => void;
}>;

const deferred = (): Deferred => {
  let resolvePromise!: () => void;
  let rejectPromise!: (reason: Error) => void;
  const promise = new Promise<void>((resolve, reject) => {
    resolvePromise = resolve;
    rejectPromise = reject;
  });
  return { promise, resolve: resolvePromise, reject: rejectPromise };
};

const asset: RequiredImageAsset = {
  kind: 'image',
  url: '/required.png',
  expectedSize: { width: 10, height: 10 },
};
const resources: readonly RequiredResourceDefinition[] = [
  { id: 'scene', label: 'basement scene', asset },
  { id: 'entry', label: 'application entry', asset },
];

const resetRequiredResources = () => {
  useSceneStore.setState({ resources: { required: { kind: 'idle' } } });
};

describe('RequiredResourceGate', () => {
  beforeEach(resetRequiredResources);

  it('blocks interaction until every required resource is ready', async () => {
    const first = deferred();
    const second = deferred();
    const loader = vi
      .fn<RequiredResourceLoader>()
      .mockReturnValueOnce(first.promise)
      .mockReturnValueOnce(second.promise);

    render(
      <RequiredResourceGate resources={resources} loader={loader}>
        <button type="button">Explore room</button>
      </RequiredResourceGate>,
    );

    expect(screen.queryByRole('button', { name: 'Explore room' })).toBeNull();
    expect(screen.getByRole('status')).toHaveTextContent('0%');

    await act(async () => first.resolve());
    expect(screen.getByRole('status')).toHaveTextContent('50%');

    await act(async () => second.resolve());
    expect(
      await screen.findByRole('button', { name: 'Explore room' }),
    ).toBeInTheDocument();
  });

  it('uses a new attempt token and ignores stale completion after Retry', async () => {
    const user = userEvent.setup();
    const firstAttemptScene = deferred();
    const staleFirstAttemptEntry = deferred();
    const retryScene = deferred();
    const retryEntry = deferred();
    const loader = vi
      .fn<RequiredResourceLoader>()
      .mockReturnValueOnce(firstAttemptScene.promise)
      .mockReturnValueOnce(staleFirstAttemptEntry.promise)
      .mockReturnValueOnce(retryScene.promise)
      .mockReturnValueOnce(retryEntry.promise);

    render(
      <RequiredResourceGate resources={resources} loader={loader}>
        <button type="button">Explore room</button>
      </RequiredResourceGate>,
    );

    await act(async () => firstAttemptScene.reject(new Error('Scene failed.')));
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(useSceneStore.getState().resources.required).toMatchObject({
      kind: 'required-error',
      attempt: 1,
    });

    await user.click(screen.getByRole('button', { name: 'Retry' }));
    expect(useSceneStore.getState().resources.required).toEqual({
      kind: 'loading',
      attempt: 2,
      completed: 0,
      total: 2,
    });

    await act(async () => staleFirstAttemptEntry.resolve());
    expect(useSceneStore.getState().resources.required).toEqual({
      kind: 'loading',
      attempt: 2,
      completed: 0,
      total: 2,
    });
    expect(screen.queryByRole('button', { name: 'Explore room' })).toBeNull();

    await act(async () => {
      retryScene.resolve();
      retryEntry.resolve();
    });

    await waitFor(() => {
      expect(useSceneStore.getState().resources.required).toEqual({
        kind: 'ready',
        attempt: 2,
      });
    });
    expect(screen.getByRole('button', { name: 'Explore room' })).toBeInTheDocument();
  });
});
