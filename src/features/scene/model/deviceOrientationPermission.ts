import type { OrientationMode } from './sceneTypes';
import {
  normalizeOrientationReading,
  type OrientationReading,
  type SceneInputVector,
} from './sceneInput';

export type OrientationPermissionResponse = 'granted' | 'denied';
export type OrientationInputListener = (input: SceneInputVector) => void;
export type OrientationModeListener = (mode: OrientationMode) => void;

export type DeviceOrientationRuntime = Readonly<{
  requestPermission?: () => Promise<OrientationPermissionResponse>;
  addListener: (listener: (reading: OrientationReading) => void) => void;
  removeListener: (listener: (reading: OrientationReading) => void) => void;
}>;

export type DeviceOrientationPermissionAdapter = Readonly<{
  getMode: () => OrientationMode;
  requestPermission: () => Promise<OrientationMode>;
  subscribeInput: (listener: OrientationInputListener) => () => void;
  subscribeMode: (listener: OrientationModeListener) => () => void;
}>;

const browserRuntime = (): DeviceOrientationRuntime | null => {
  if (
    typeof window === 'undefined' ||
    typeof window.DeviceOrientationEvent === 'undefined'
  ) {
    return null;
  }

  const constructor = window.DeviceOrientationEvent as typeof DeviceOrientationEvent & {
    requestPermission?: () => Promise<OrientationPermissionResponse>;
  };
  const requestPermission = constructor.requestPermission;

  return {
    ...(requestPermission === undefined
      ? {}
      : { requestPermission: () => requestPermission.call(constructor) }),
    addListener: (listener) => {
      window.addEventListener('deviceorientation', listener);
    },
    removeListener: (listener) => {
      window.removeEventListener('deviceorientation', listener);
    },
  };
};

/**
 * Owns orientation capability detection and permission. Permission is requested only
 * through requestPermission(), leaving the later opt-in UI in control of prompting.
 */
export const createDeviceOrientationPermissionAdapter = (
  runtime: DeviceOrientationRuntime | null = browserRuntime(),
): DeviceOrientationPermissionAdapter => {
  let mode: OrientationMode = runtime === null ? 'unsupported' : 'permission-required';
  const inputListeners = new Set<OrientationInputListener>();
  const modeListeners = new Set<OrientationModeListener>();
  let listening = false;
  let pendingRequest: Promise<OrientationMode> | null = null;

  const handleReading = (reading: OrientationReading) => {
    const input = normalizeOrientationReading(reading);
    if (input === null) {
      return;
    }

    inputListeners.forEach((listener) => listener(input));
  };

  const syncRuntimeListener = () => {
    if (runtime === null) {
      return;
    }

    const shouldListen = mode === 'active' && inputListeners.size > 0;
    if (shouldListen && !listening) {
      runtime.addListener(handleReading);
      listening = true;
    } else if (!shouldListen && listening) {
      runtime.removeListener(handleReading);
      listening = false;
    }
  };

  const setMode = (nextMode: OrientationMode) => {
    if (mode === nextMode) {
      return;
    }

    mode = nextMode;
    syncRuntimeListener();
    modeListeners.forEach((listener) => listener(mode));
  };

  return {
    getMode: () => mode,
    requestPermission: () => {
      if (runtime === null) {
        setMode('unsupported');
        return Promise.resolve(mode);
      }

      if (
        mode === 'active' ||
        mode === 'declined' ||
        mode === 'unavailable'
      ) {
        return Promise.resolve(mode);
      }

      if (pendingRequest !== null) {
        return pendingRequest;
      }

      setMode('requesting');
      pendingRequest = (async () => {
        if (runtime.requestPermission === undefined) {
          setMode('active');
          return mode;
        }

        try {
          const response = await runtime.requestPermission();
          setMode(response === 'granted' ? 'active' : 'declined');
        } catch {
          setMode('unavailable');
        }

        return mode;
      })().finally(() => {
        pendingRequest = null;
      });

      return pendingRequest;
    },
    subscribeInput: (listener) => {
      inputListeners.add(listener);
      syncRuntimeListener();
      return () => {
        inputListeners.delete(listener);
        syncRuntimeListener();
      };
    },
    subscribeMode: (listener) => {
      modeListeners.add(listener);
      return () => modeListeners.delete(listener);
    },
  };
};

let sharedAdapter: DeviceOrientationPermissionAdapter | undefined;

export const getDeviceOrientationPermissionAdapter = () => {
  sharedAdapter ??= createDeviceOrientationPermissionAdapter();
  return sharedAdapter;
};
