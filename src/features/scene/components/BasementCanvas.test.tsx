import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ComponentProps, ReactNode } from 'react';
import { OrthographicCamera } from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { DeviceOrientationPermissionAdapter } from '../model/deviceOrientationPermission';
import { useSceneStore } from '../model/sceneStore';
import type { ScenePlaneProps } from './ScenePlane';

const invalidate = vi.fn();
const set = vi.fn<(state: { camera: OrthographicCamera }) => void>();
let canvasRenderError: Error | null = null;
let canvasProps: ComponentProps<'div'> & {
  orthographic?: boolean;
  frameloop?: string;
  camera?: Record<string, unknown>;
  fallback?: ReactNode;
  onCreated?: (state: { gl: { domElement: HTMLCanvasElement } }) => void;
} = {};
let scenePlaneProps: ScenePlaneProps | null = null;

vi.mock('@react-three/fiber', () => ({
  Canvas: ({ children, ...props }: { children: ReactNode } & typeof canvasProps) => {
    if (canvasRenderError !== null) {
      throw canvasRenderError;
    }
    canvasProps = props;
    return <div data-testid="r3f-canvas">{children}</div>;
  },
  useThree: (
    selector: (state: { invalidate: typeof invalidate; set: typeof set }) => unknown,
  ) => selector({ invalidate, set }),
}));

vi.mock('./ScenePlane', () => ({
  ScenePlane: (props: ScenePlaneProps) => {
    scenePlaneProps = props;
    return <div data-testid="scene-plane" />;
  },
}));

import { BasementCanvas } from './BasementCanvas';

class ResizeObserverStub implements ResizeObserver {
  static instances: ResizeObserverStub[] = [];

  readonly observe = vi.fn();
  readonly unobserve = vi.fn();
  readonly disconnect = vi.fn();
  private readonly callback: ResizeObserverCallback;

  constructor(callback: ResizeObserverCallback) {
    this.callback = callback;
    ResizeObserverStub.instances.push(this);
  }

  resize(width: number, height: number) {
    this.callback(
      [{ contentRect: { width, height } } as ResizeObserverEntry],
      this,
    );
  }
}

describe('BasementCanvas', () => {
  beforeEach(() => {
    vi.stubGlobal('ResizeObserver', ResizeObserverStub);
    ResizeObserverStub.instances = [];
    canvasProps = {};
    canvasRenderError = null;
    scenePlaneProps = null;
    invalidate.mockClear();
    set.mockClear();
    useSceneStore.setState({
      scene: {
        view: { kind: 'room' },
        transition: { kind: 'idle' },
        transitionToken: 0,
      },
      experience: { active: { kind: 'none' } },
      navigation: { stack: [], focusRestoreHotspotId: null },
      orientation: { mode: 'pointer' },
      reducedMotion: { enabled: false },
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('uses an orthographic, demand-driven canvas and contain-fits the full room artwork', () => {
    const { container } = render(<BasementCanvas />);

    expect(screen.queryByTestId('r3f-canvas')).not.toBeInTheDocument();
    const observer = ResizeObserverStub.instances[0];
    expect(observer).toBeDefined();

    act(() => observer?.resize(1000, 1000));

    expect(screen.getByTestId('r3f-canvas')).toBeInTheDocument();
    expect(
      container.querySelector('.basement-canvas__static-fallback'),
    ).toHaveAttribute('alt', '');
    expect(canvasProps.orthographic).toBe(true);
    expect(canvasProps.frameloop).toBe('demand');
    expect(scenePlaneProps).toMatchObject({
      textureUrl: expect.stringContaining('basement-room'),
      depth: { kind: 'none' },
      parallaxInput: { x: 0, y: 0 },
      maximumParallaxRatio: 0.02,
    });
    expect(scenePlaneProps?.width).toBeCloseTo(1000);
    expect(scenePlaneProps?.height).toBeCloseTo((1000 * 941) / 1672);
    const fittedCamera = set.mock.calls.at(-1)?.[0].camera;
    expect(fittedCamera).toBeInstanceOf(OrthographicCamera);
    expect(fittedCamera?.left).toBe(-500);
    expect(fittedCamera?.right).toBe(500);
    expect(fittedCamera?.top).toBeCloseTo((500 * 941) / 1672);
    expect(fittedCamera?.bottom).toBeCloseTo((-500 * 941) / 1672);
    expect(fittedCamera?.position.toArray()).toEqual([0, 0, 1]);
    expect(invalidate).toHaveBeenCalled();
  });

  it('fills frames wider than the artwork edge to edge, cropping top and bottom', () => {
    const { container } = render(<BasementCanvas />);
    const observer = ResizeObserverStub.instances[0];

    act(() => observer?.resize(2000, 800));

    const viewport = container.querySelector<HTMLElement>('.basement-canvas__viewport');
    expect(viewport).toHaveStyle({ width: '2000px', height: '800px' });
    // The scene covers the full width; its height overflows and is cropped.
    expect(scenePlaneProps?.width).toBeCloseTo(2000);
    expect(scenePlaneProps?.height).toBeCloseTo((2000 * 941) / 1672);
  });

  it('recomputes the fitted plane after the observed container resizes', () => {
    const { unmount } = render(<BasementCanvas />);
    const observer = ResizeObserverStub.instances[0];

    act(() => observer?.resize(600, 1000));

    expect(scenePlaneProps?.width).toBeCloseTo(600);
    expect(scenePlaneProps?.height).toBeCloseTo((600 * 941) / 1672);

    unmount();
    expect(observer?.disconnect).toHaveBeenCalledOnce();
  });

  it('coordinates orientation capability and cleanup with the scene store', () => {
    const unsubscribeMode = vi.fn();
    const unsubscribeInput = vi.fn();
    const adapter: DeviceOrientationPermissionAdapter = {
      getMode: () => 'permission-required',
      requestPermission: vi.fn(async () => 'permission-required' as const),
      subscribeMode: vi.fn(() => unsubscribeMode),
      subscribeInput: vi.fn(() => unsubscribeInput),
    };

    const { unmount } = render(<BasementCanvas orientationAdapter={adapter} />);

    expect(useSceneStore.getState().orientation.mode).toBe('permission-required');
    expect(adapter.requestPermission).not.toHaveBeenCalled();
    expect(adapter.subscribeInput).toHaveBeenCalledOnce();

    unmount();
    expect(unsubscribeInput).toHaveBeenCalledOnce();
    expect(unsubscribeMode).toHaveBeenCalledOnce();
  });

  it('requests orientation from the adapter only when the opt-in button is activated', async () => {
    let mode: ReturnType<DeviceOrientationPermissionAdapter['getMode']> =
      'permission-required';
    let notifyMode: ((nextMode: typeof mode) => void) | undefined;
    const requestPermission = vi.fn(async () => {
      mode = 'requesting';
      notifyMode?.(mode);
      mode = 'declined';
      notifyMode?.(mode);
      return mode;
    });
    const adapter: DeviceOrientationPermissionAdapter = {
      getMode: () => mode,
      requestPermission,
      subscribeMode: vi.fn((listener) => {
        notifyMode = listener;
        return () => {
          notifyMode = undefined;
        };
      }),
      subscribeInput: vi.fn(() => () => undefined),
    };

    render(<BasementCanvas orientationAdapter={adapter} />);

    expect(requestPermission).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Enable motion controls' }));

    await waitFor(() => {
      expect(requestPermission).toHaveBeenCalledOnce();
      expect(useSceneStore.getState().orientation.mode).toBe('declined');
      expect(screen.getByRole('status')).toHaveTextContent('was declined');
    });
  });

  it('switches to an aligned accessible image after WebGL context loss without removing hotspots', () => {
    const { container } = render(<BasementCanvas />);
    const observer = ResizeObserverStub.instances[0];
    act(() => observer?.resize(1000, 1000));

    const character = container.querySelector<HTMLButtonElement>(
      '[data-hotspot-id="character"]',
    );
    const characterStyle = character?.getAttribute('style');
    const webGlCanvas = document.createElement('canvas');

    act(() => {
      canvasProps.onCreated?.({ gl: { domElement: webGlCanvas } });
    });

    const contextLoss = new Event('webglcontextlost', { cancelable: true });
    act(() => {
      webGlCanvas.dispatchEvent(contextLoss);
    });

    expect(contextLoss.defaultPrevented).toBe(true);
    expect(screen.queryByTestId('r3f-canvas')).not.toBeInTheDocument();
    const fallback = screen.getByRole('img', {
      name: /warm industrial basement room/i,
    });
    expect(fallback).toHaveClass('basement-canvas__static-fallback');
    expect(Number.parseFloat(fallback.style.left)).toBeCloseTo(0);
    expect(Number.parseFloat(fallback.style.top)).toBeCloseTo(0);
    expect(Number.parseFloat(fallback.style.width)).toBeCloseTo(1000);
    expect(Number.parseFloat(fallback.style.height)).toBeCloseTo(
      (1000 * 941) / 1672,
    );
    expect(
      screen.getByRole('group', { name: 'Room interactions' }).querySelectorAll('button'),
    ).toHaveLength(5);
    expect(character).toHaveAttribute('style', characterStyle);
  });

  it('provides the same accessible image to the Canvas initialization fallback', () => {
    render(<BasementCanvas />);
    const observer = ResizeObserverStub.instances[0];
    act(() => observer?.resize(600, 1000));

    const { getByRole } = render(<>{canvasProps.fallback}</>);
    const fallback = getByRole('img', {
      name: /warm industrial basement room/i,
    });
    expect(fallback).toHaveAttribute('src', expect.stringContaining('basement-room'));
    expect(Number.parseFloat(fallback.style.left)).toBeCloseTo(0);
    expect(Number.parseFloat(fallback.style.top)).toBeCloseTo(0);
    expect(Number.parseFloat(fallback.style.width)).toBeCloseTo(600);
    expect(Number.parseFloat(fallback.style.height)).toBeCloseTo(
      (600 * 941) / 1672,
    );
  });

  it('transitions to the monitor bounds and opens Projects only on completion', () => {
    let animationCallback: FrameRequestCallback | undefined;
    vi.stubGlobal(
      'requestAnimationFrame',
      vi.fn((callback: FrameRequestCallback) => {
        animationCallback = callback;
        return 1;
      }),
    );
    vi.stubGlobal('cancelAnimationFrame', vi.fn());

    render(<BasementCanvas />);
    act(() => ResizeObserverStub.instances[0]?.resize(1000, 1000));

    fireEvent.click(
      screen.getByRole('button', { name: 'View projects on the desk computer' }),
    );

    expect(useSceneStore.getState().scene.transition).toMatchObject({
      kind: 'pending',
      viewId: 'monitor',
      experience: { kind: 'computer', app: 'desktop' },
    });
    expect(useSceneStore.getState().experience.active).toEqual({ kind: 'none' });

    act(() => animationCallback?.(0));
    expect(useSceneStore.getState().experience.active).toEqual({ kind: 'none' });

    act(() => animationCallback?.(400));
    expect(useSceneStore.getState().scene.transition).toEqual({ kind: 'idle' });
    expect(useSceneStore.getState().experience.active).toEqual({ kind: 'computer', app: 'desktop' });

    const computer = screen.getByRole('button', {
      name: 'View projects on the desk computer',
    });
    const left = Number.parseFloat(computer.style.left);
    const width = Number.parseFloat(computer.style.width);
    expect(left + width / 2).toBeLessThan(500);
    expect(width).toBeGreaterThan(150);
  });

  it('crops the existing room scene toward the full arcade booth without replacing it', () => {
    let animationCallback: FrameRequestCallback | undefined;
    const onTransformChange = vi.fn();
    vi.stubGlobal(
      'requestAnimationFrame',
      vi.fn((callback: FrameRequestCallback) => {
        animationCallback = callback;
        return 1;
      }),
    );
    vi.stubGlobal('cancelAnimationFrame', vi.fn());

    render(<BasementCanvas onTransformChange={onTransformChange} />);
    act(() => ResizeObserverStub.instances[0]?.resize(1200, 800));

    const roomTextureUrl = scenePlaneProps?.textureUrl;
    fireEvent.click(
      screen.getByRole('button', { name: 'Browse user-created arcade games' }),
    );

    expect(useSceneStore.getState().scene.transition).toMatchObject({
      kind: 'pending',
      viewId: 'arcade-screen',
      experience: { kind: 'arcade' },
    });
    expect(useSceneStore.getState().experience.active).toEqual({ kind: 'none' });

    act(() => animationCallback?.(0));
    act(() => animationCallback?.(400));

    const focusedTransform = onTransformChange.mock.calls.at(-1)?.[0];
    expect(focusedTransform?.focusCenter.x).toBeCloseTo(0.3565);
    expect(focusedTransform?.focusCenter.y).toBeCloseTo(0.555);
    expect(focusedTransform?.zoom).toBeCloseTo(3.4722);
    expect(scenePlaneProps?.textureUrl).toBe(roomTextureUrl);
    expect(useSceneStore.getState().experience.active).toEqual({ kind: 'arcade' });
  });

  it('contains scene render failures without removing hotspot navigation', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    canvasRenderError = new Error('untrusted WebGL failure');

    render(<BasementCanvas />);
    const observer = ResizeObserverStub.instances[0];
    act(() => observer?.resize(1000, 1000));

    expect(screen.getByRole('img', {
      name: /warm industrial basement room/i,
    })).toHaveClass('basement-canvas__static-fallback');
    expect(screen.getByText(
      'The interactive room view is unavailable. A static room view is shown instead.',
    )).toHaveAttribute('role', 'status');
    expect(
      screen.getByRole('group', { name: 'Room interactions' }).querySelectorAll('button'),
    ).toHaveLength(5);
  });

  it('synchronizes reduced motion, skips monitor animation, and keeps displacement neutral', () => {
    const mediaQuery = {
      matches: true,
      media: '(prefers-reduced-motion: reduce)',
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    } as unknown as MediaQueryList;
    vi.stubGlobal('matchMedia', vi.fn(() => mediaQuery));

    render(<BasementCanvas />);
    const observer = ResizeObserverStub.instances[0];
    act(() => observer?.resize(1000, 1000));

    expect(useSceneStore.getState().reducedMotion.enabled).toBe(true);
    expect(scenePlaneProps?.parallaxInput).toEqual({ x: 0, y: 0 });

    fireEvent.click(
      screen.getByRole('button', { name: 'View projects on the desk computer' }),
    );

    expect(useSceneStore.getState().scene.transition).toEqual({ kind: 'idle' });
    expect(useSceneStore.getState().scene.view).toEqual({
      kind: 'focused',
      viewId: 'monitor',
    });
    expect(useSceneStore.getState().experience.active).toEqual({ kind: 'computer', app: 'desktop' });
  });
});
