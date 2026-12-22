import type { Vector2 } from '../../shared/model';
import type { SceneViewportTransform } from '../../scene/model/viewportTransform';

/**
 * Flick-to-shoot basketball, thrown away from the viewer toward the hoop.
 *
 * The ball starts close to the viewer, directly in front of the hoop. The
 * player can only lift it vertically and flick it. The flick speed sets the
 * launch speed, which splits into an upward part (screen y) and a part that
 * carries the ball away from the viewer (depth). The ball shrinks as it
 * travels in depth, so it is rim-sized when it reaches the hoop.
 *
 * - Make: the ball is falling through rim height when it reaches the hoop depth.
 * - Short: it falls through rim height before reaching the hoop (in front of the rim).
 * - Long: it reaches rim height past the hoop (over the rim, into the backboard).
 *
 * Screen positions are source pixels of the 1672 x 941 storeroom artwork, so
 * the hoop lines up with the painted rim at every viewport size.
 */
export const SCENE_SOURCE_SIZE = Object.freeze({ width: 1672, height: 941 });

export type BasketballGameConfig = Readonly<{
  /** Where the ball rests before each attempt (near the viewer). */
  startPosition: Vector2;
  /** Ball radius at the start point, close to the viewer. */
  nearRadius: number;
  /** Ball radius when it reaches the hoop; must fit the painted rim. */
  hoopRadius: number;
  /** How far above the start point the ball can be lifted. */
  maximumLift: number;
  /** Painted rim, measured from the artwork (x 884..927, y 288..319). */
  rim: Readonly<{ leftX: number; rightX: number; y: number }>;
  /** Distance from the viewer's ball to the hoop, in the same units as screen y. */
  hoopDepth: number;
  /** Floor height (scene y) directly under the hoop, where the wall meets the floor. */
  hoopFloorY: number;
  /**
   * How far in depth from the hoop a falling ball may cross rim height and still
   * count. Throws within it are guided into the rim.
   */
  makeTolerance: number;
  /** Launch angle above the depth axis. */
  launchAngleDegrees: number;
  /** Downward acceleration in scene px per second squared. */
  gravity: number;
  /** Launch speed per unit of upward flick speed. */
  flickGain: number;
  /** Flicks slower than this (scene px per second) just put the ball back. */
  minimumFlickSpeed: number;
  maximumLaunchSpeed: number;
}>;

// The steep angle makes a good throw rise well above the rim and drop in, so
// slightly soft or hard flicks still score. It must satisfy
// tan(angle) > 2 * rise / hoopDepth for every lift height.
export const basketballGameConfig: BasketballGameConfig = Object.freeze({
  // Close to the hoop so the throw is forgiving.
  startPosition: Object.freeze({ x: 905.5, y: 720 }),
  nearRadius: 38,
  hoopRadius: 15,
  maximumLift: 180,
  rim: Object.freeze({ leftX: 884, rightX: 927, y: 297 }),
  hoopDepth: 220,
  hoopFloorY: 655,
  makeTolerance: 80,
  launchAngleDegrees: 81.5,
  gravity: 2200,
  flickGain: 1,
  minimumFlickSpeed: 250,
  maximumLaunchSpeed: 4000,
});

export const rimCenter = (config: BasketballGameConfig): Vector2 =>
  Object.freeze({ x: (config.rim.leftX + config.rim.rightX) / 2, y: config.rim.y });

const clamp = (value: number, min: number, max: number): number =>
  Math.min(Math.max(value, min), max);

/** The ball only moves on the vertical axis, between its floor spot and the lift limit. */
export const liftBall = (pointerY: number, config: BasketballGameConfig): Vector2 =>
  Object.freeze({
    x: config.startPosition.x,
    y: clamp(
      Number.isFinite(pointerY) ? pointerY : config.startPosition.y,
      config.startPosition.y - config.maximumLift,
      config.startPosition.y,
    ),
  });

/** Launch velocity: `depth` is away from the viewer, `y` is screen-down. */
export type LaunchVelocity = Readonly<{ depth: number; y: number }>;

export const launchVelocity = (
  launchSpeed: number,
  config: BasketballGameConfig,
): LaunchVelocity => {
  const angle = (config.launchAngleDegrees * Math.PI) / 180;
  const speed = clamp(Number.isFinite(launchSpeed) ? launchSpeed : 0, 0, config.maximumLaunchSpeed);
  return Object.freeze({ depth: speed * Math.cos(angle), y: -speed * Math.sin(angle) });
};

/** Launch speed whose arc from `from` drops through the rim exactly at the hoop. */
export const idealLaunchSpeed = (from: Vector2, config: BasketballGameConfig): number => {
  const angle = (config.launchAngleDegrees * Math.PI) / 180;
  const distance = config.hoopDepth;
  const rise = from.y - config.rim.y;
  const denominator = 2 * Math.cos(angle) ** 2 * (distance * Math.tan(angle) - rise);
  if (denominator <= 0) return Number.NaN;
  return Math.sqrt((config.gravity * distance * distance) / denominator);
};

export type ShotOutcome = 'make' | 'short' | 'long';

export type ShotPlan = Readonly<{
  origin: Vector2;
  velocity: LaunchVelocity;
  outcome: ShotOutcome;
  /** Seconds until the ball reaches rim height on the way down (makes only). */
  rimTime: number | null;
  /** Total animation length in seconds. */
  duration: number;
}>;

/** What to draw at one moment of a shot. */
export type BallFrame = Readonly<{
  position: Vector2;
  /** 0 at the viewer, `hoopDepth` at the hoop. */
  depth: number;
  radius: number;
  /** Floor point under the ball, for its shadow. */
  shadow: Vector2;
  /** Ball spin in radians. */
  rotation: number;
  opacity: number;
}>;

const MAKE_DROP_SECONDS = 0.4;
const MISS_EXTRA_SECONDS = 0.7;
const NET_DROP = 70;

/** Works out the whole throw at release; rendering just samples it over time. */
export const planShot = (
  origin: Vector2,
  velocity: LaunchVelocity,
  config: BasketballGameConfig,
): ShotPlan => {
  // y(t) = origin.y + vy t + g t^2 / 2 = rim.y; take the later (descending) root.
  const a = config.gravity / 2;
  const b = velocity.y;
  const c = origin.y - config.rim.y;
  const discriminant = b * b - 4 * a * c;

  if (discriminant < 0 || velocity.depth <= 0) {
    // Never reaches rim height: falls back down in front of the hoop.
    const landing = (-b + Math.sqrt(Math.max(0, b * b))) / a;
    return Object.freeze({
      origin,
      velocity,
      outcome: 'short',
      rimTime: null,
      duration: Math.max(0.5, landing) + MISS_EXTRA_SECONDS * 0.5,
    });
  }

  const descendingTime = (-b + Math.sqrt(discriminant)) / (2 * a);
  const depthAtRim = velocity.depth * descendingTime;
  const offset = depthAtRim - config.hoopDepth;

  if (Math.abs(offset) <= config.makeTolerance) {
    return Object.freeze({
      origin,
      velocity,
      outcome: 'make',
      rimTime: descendingTime,
      duration: descendingTime + MAKE_DROP_SECONDS,
    });
  }

  return Object.freeze({
    origin,
    velocity,
    outcome: offset < 0 ? 'short' : 'long',
    rimTime: null,
    duration: descendingTime + MISS_EXTRA_SECONDS,
  });
};

/** Ball radius at a given depth, using a simple perspective falloff. */
export const radiusAtDepth = (depth: number, config: BasketballGameConfig): number => {
  const ratio = config.nearRadius / config.hoopRadius - 1;
  return config.nearRadius / (1 + (Math.max(0, depth) / config.hoopDepth) * ratio);
};

/** Floor height under the ball at a given depth (it recedes toward the wall). */
const floorYAtDepth = (depth: number, config: BasketballGameConfig): number => {
  const startFloor = config.startPosition.y + config.nearRadius;
  const progress = clamp(depth / config.hoopDepth, 0, 1.15);
  return startFloor + (config.hoopFloorY - startFloor) * progress;
};

const frameAt = (
  position: Vector2,
  depth: number,
  rotation: number,
  opacity: number,
  config: BasketballGameConfig,
): BallFrame =>
  Object.freeze({
    position: Object.freeze({ ...position }),
    depth,
    radius: radiusAtDepth(depth, config),
    shadow: Object.freeze({ x: position.x, y: floorYAtDepth(depth, config) }),
    rotation,
    opacity,
  });

/** The ball at rest or held, before a throw. */
export const restingFrame = (position: Vector2, config: BasketballGameConfig): BallFrame =>
  frameAt(position, 0, 0, 1, config);

/** What to draw `t` seconds into a planned shot. */
export const shotFrameAt = (
  plan: ShotPlan,
  t: number,
  config: BasketballGameConfig,
): BallFrame => {
  const time = clamp(t, 0, plan.duration);
  // Backspin, slowing slightly as the ball gets smaller.
  const rotation = -time * 9;
  const arcAt = (seconds: number) => ({
    depth: plan.velocity.depth * seconds,
    y: plan.origin.y + plan.velocity.y * seconds + (config.gravity * seconds * seconds) / 2,
  });

  if (plan.outcome === 'make' && plan.rimTime !== null && time > plan.rimTime) {
    // Guide the ball into the rim and drop it through the net, fading behind it.
    const progress = (time - plan.rimTime) / MAKE_DROP_SECONDS;
    const atRim = arcAt(plan.rimTime);
    const depth = atRim.depth + (config.hoopDepth - atRim.depth) * Math.min(1, progress * 2);
    return frameAt(
      { x: rimCenter(config).x, y: config.rim.y + progress * NET_DROP },
      depth,
      rotation,
      1 - progress * 0.75,
      config,
    );
  }

  const arc = arcAt(time);
  const floor = floorYAtDepth(arc.depth, config) - radiusAtDepth(arc.depth, config);
  // Misses fall to the floor instead of through it.
  const y = Math.min(arc.y, floor);
  const fade = plan.outcome === 'make'
    ? 1
    : 1 - clamp((time - (plan.duration - 0.3)) / 0.3, 0, 1) * 0.6;
  return frameAt({ x: config.startPosition.x, y }, arc.depth, rotation, fade, config);
};

/** Upward flick speed (scene px per second) from recent pointer samples. */
export const upwardFlickSpeed = (
  samples: readonly Readonly<{ time: number; y: number }>[],
  windowMs = 100,
): number => {
  const last = samples.at(-1);
  if (last === undefined) return 0;
  const first = samples.find((sample) => last.time - sample.time <= windowMs) ?? last;
  const seconds = (last.time - first.time) / 1000;
  if (seconds <= 0) return 0;
  return Math.max(0, (first.y - last.y) / seconds);
};

/* Conversions between scene source pixels and viewport CSS pixels. */

const focusPoint = (transform: SceneViewportTransform): Vector2 => ({
  x: transform.fittedScene.x + transform.focusCenter.x * transform.fittedScene.width,
  y: transform.fittedScene.y + transform.focusCenter.y * transform.fittedScene.height,
});

export const sceneToViewport = (
  transform: SceneViewportTransform,
  point: Vector2,
): Vector2 => {
  const { fittedScene, zoom, parallaxPx, viewport } = transform;
  const focus = focusPoint(transform);
  const sceneX = fittedScene.x + (point.x / SCENE_SOURCE_SIZE.width) * fittedScene.width;
  const sceneY = fittedScene.y + (point.y / SCENE_SOURCE_SIZE.height) * fittedScene.height;
  return Object.freeze({
    x: viewport.width / 2 + (sceneX - focus.x) * zoom + parallaxPx.x,
    y: viewport.height / 2 + (sceneY - focus.y) * zoom + parallaxPx.y,
  });
};

export const viewportToScene = (
  transform: SceneViewportTransform,
  point: Vector2,
): Vector2 => {
  const { fittedScene, zoom, parallaxPx, viewport } = transform;
  const focus = focusPoint(transform);
  const sceneX = (point.x - viewport.width / 2 - parallaxPx.x) / zoom + focus.x;
  const sceneY = (point.y - viewport.height / 2 - parallaxPx.y) / zoom + focus.y;
  return Object.freeze({
    x: ((sceneX - fittedScene.x) / fittedScene.width) * SCENE_SOURCE_SIZE.width,
    y: ((sceneY - fittedScene.y) / fittedScene.height) * SCENE_SOURCE_SIZE.height,
  });
};

/** CSS pixels per scene source pixel. */
export const sceneScale = (transform: SceneViewportTransform): number =>
  (transform.fittedScene.width / SCENE_SOURCE_SIZE.width) * transform.zoom;
