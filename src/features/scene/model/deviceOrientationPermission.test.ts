import { describe, expect, it, vi } from 'vitest';

import { createDeviceOrientationPermissionAdapter } from './deviceOrientationPermission';
import type { OrientationReading } from './sceneInput';

const createRuntime = (requestPermission?: () => Promise<'granted' | 'denied'>) => {
  let listener: ((reading: OrientationReading) => void) | undefined;
  return {
    runtime: {
      ...(requestPermission === undefined ? {} : { requestPermission }),
      addListener: vi.fn((nextListener: (reading: OrientationReading) => void) => {
        listener = nextListener;
      }),
      removeListener: vi.fn(() => {
        listener = undefined;
      }),
    },
    emit: (reading: OrientationReading) => listener?.(reading),
  };
};

describe('device orientation permission adapter', () => {
  it('reports unsupported capability without requesting permission', async () => {
    const adapter = createDeviceOrientationPermissionAdapter(null);

    expect(adapter.getMode()).toBe('unsupported');
    await expect(adapter.requestPermission()).resolves.toBe('unsupported');
  });

  it('waits for explicit opt-in when the browser does not require permission', async () => {
    const { runtime, emit } = createRuntime();
    const adapter = createDeviceOrientationPermissionAdapter(runtime);
    const inputs = vi.fn();
    const unsubscribe = adapter.subscribeInput(inputs);

    expect(adapter.getMode()).toBe('permission-required');
    expect(runtime.addListener).not.toHaveBeenCalled();

    await expect(adapter.requestPermission()).resolves.toBe('active');
    expect(runtime.addListener).toHaveBeenCalledOnce();
    emit({ beta: 22.5, gamma: -22.5 });
    expect(inputs).toHaveBeenCalledWith({ x: -0.5, y: 0.5 });

    unsubscribe();
    expect(runtime.removeListener).toHaveBeenCalledOnce();
  });

  it('waits for an explicit grant before subscribing to readings', async () => {
    const requestPermission = vi.fn(async () => 'granted' as const);
    const { runtime, emit } = createRuntime(requestPermission);
    const adapter = createDeviceOrientationPermissionAdapter(runtime);
    const modes = vi.fn();
    const inputs = vi.fn();
    adapter.subscribeMode(modes);
    adapter.subscribeInput(inputs);

    expect(adapter.getMode()).toBe('permission-required');
    expect(runtime.addListener).not.toHaveBeenCalled();

    await expect(adapter.requestPermission()).resolves.toBe('active');
    expect(modes.mock.calls).toEqual([["requesting"], ["active"]]);
    expect(runtime.addListener).toHaveBeenCalledOnce();
    emit({ beta: 0, gamma: 45 });
    expect(inputs).toHaveBeenCalledWith({ x: 1, y: 0 });
  });

  it('persists a granted choice and does not prompt again in the same session', async () => {
    const requestPermission = vi.fn(async () => 'granted' as const);
    const adapter = createDeviceOrientationPermissionAdapter(
      createRuntime(requestPermission).runtime,
    );

    await expect(adapter.requestPermission()).resolves.toBe('active');
    await expect(adapter.requestPermission()).resolves.toBe('active');

    expect(adapter.getMode()).toBe('active');
    expect(requestPermission).toHaveBeenCalledOnce();
  });

  it('distinguishes denial from a temporarily unavailable permission request', async () => {
    const deniedRequest = vi.fn(async () => 'denied' as const);
    const denied = createDeviceOrientationPermissionAdapter(
      createRuntime(deniedRequest).runtime,
    );
    const failedRequest = vi.fn(async () => {
      throw new Error('permission unavailable');
    });
    const failed = createDeviceOrientationPermissionAdapter(
      createRuntime(failedRequest).runtime,
    );

    await expect(denied.requestPermission()).resolves.toBe('declined');
    await expect(failed.requestPermission()).resolves.toBe('unavailable');
    await expect(denied.requestPermission()).resolves.toBe('declined');
    await expect(failed.requestPermission()).resolves.toBe('unavailable');
    expect(deniedRequest).toHaveBeenCalledOnce();
    expect(failedRequest).toHaveBeenCalledOnce();
  });
});
