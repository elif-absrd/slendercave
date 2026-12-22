import type { BasketballConfig } from '../data/basketballConfig';
import type { Vector2 } from '../../shared/model';
import {
  calculateLaunch,
  createTrajectoryPreview,
  type LaunchCalculation,
  type TrajectoryPreview,
} from './force';
import { advanceShot, createShot, type ShotState } from './scoring';

export type ResetReason = 'out-of-bounds' | 'resting';

export type BasketballFrame = Readonly<{
  center: Vector2;
  velocity: Vector2;
  restingOutsideLaunchMs: number;
}>;

export type BasketballSessionState =
  | Readonly<{ kind: 'idle' }>
  | Readonly<{ kind: 'ready'; score: number; ball: Vector2 }>
  | Readonly<{
      kind: 'aiming';
      score: number;
      origin: Vector2;
      pointer: Vector2;
      preview: TrajectoryPreview;
    }>
  | Readonly<{ kind: 'in-flight'; score: number; shot: ShotState }>
  | Readonly<{
      kind: 'resetting';
      score: number;
      reason: ResetReason;
      ball: Vector2;
    }>;

export type ReleaseResult = Readonly<{
  session: BasketballSessionState;
  launch: LaunchCalculation | null;
}>;

const frozenVector = (value: Vector2): Vector2 => Object.freeze({ ...value });

export const createIdleSession = (): BasketballSessionState =>
  Object.freeze({ kind: 'idle' as const });

export const openBasketballSession = (
  config: BasketballConfig,
): BasketballSessionState =>
  Object.freeze({
    kind: 'ready' as const,
    score: 0,
    ball: frozenVector(config.launchPosition),
  });

export const closeBasketballSession = (): BasketballSessionState => createIdleSession();

export const beginAim = (
  session: BasketballSessionState,
  config: BasketballConfig,
): BasketballSessionState => {
  if (session.kind !== 'ready') {
    return session;
  }

  const origin = frozenVector(session.ball);
  return Object.freeze({
    kind: 'aiming' as const,
    score: session.score,
    origin,
    pointer: origin,
    preview: createTrajectoryPreview(origin, origin, config),
  });
};

export const updateAim = (
  session: BasketballSessionState,
  pointer: Vector2,
  config: BasketballConfig,
): BasketballSessionState => {
  if (session.kind !== 'aiming') {
    return session;
  }

  return Object.freeze({
    ...session,
    pointer: frozenVector(pointer),
    preview: createTrajectoryPreview(session.origin, pointer, config),
  });
};

export const cancelAim = (
  session: BasketballSessionState,
): BasketballSessionState => {
  if (session.kind !== 'aiming') {
    return session;
  }

  return Object.freeze({
    kind: 'ready' as const,
    score: session.score,
    ball: session.origin,
  });
};

export const releaseAim = (
  session: BasketballSessionState,
  pointer: Vector2,
  shotId: string,
  config: BasketballConfig,
): ReleaseResult => {
  if (session.kind !== 'aiming') {
    return Object.freeze({ session, launch: null });
  }

  const launch = calculateLaunch(session.origin, pointer, config);
  if (!launch.canLaunch || shotId.trim().length === 0) {
    return Object.freeze({ session: cancelAim(session), launch: null });
  }

  return Object.freeze({
    session: Object.freeze({
      kind: 'in-flight' as const,
      score: session.score,
      shot: createShot(shotId, session.origin, launch.force),
    }),
    launch,
  });
};

const containsPoint = (rect: BasketballConfig['playBounds'], point: Vector2): boolean =>
  point.x >= rect.x &&
  point.x <= rect.x + rect.width &&
  point.y >= rect.y &&
  point.y <= rect.y + rect.height;

const isFiniteFrame = (frame: BasketballFrame): boolean =>
  Number.isFinite(frame.center.x) &&
  Number.isFinite(frame.center.y) &&
  Number.isFinite(frame.velocity.x) &&
  Number.isFinite(frame.velocity.y) &&
  Number.isFinite(frame.restingOutsideLaunchMs);

const ballIsOutsidePlayBounds = (
  center: Vector2,
  config: BasketballConfig,
): boolean =>
  center.x - config.ballRadius < config.playBounds.x ||
  center.x + config.ballRadius > config.playBounds.x + config.playBounds.width ||
  center.y - config.ballRadius < config.playBounds.y ||
  center.y + config.ballRadius > config.playBounds.y + config.playBounds.height;

export const getResetReason = (
  frame: BasketballFrame,
  config: BasketballConfig,
): ResetReason | null => {
  // Numerical anomalies use the canonical out-of-bounds reset transition. This
  // keeps the approved state machine limited to its two reset reasons.
  if (!isFiniteFrame(frame) || ballIsOutsidePlayBounds(frame.center, config)) {
    return 'out-of-bounds';
  }

  const speed = Math.hypot(frame.velocity.x, frame.velocity.y);
  const isRestingOutsideLaunch =
    speed <= config.restSpeedThreshold &&
    !containsPoint(config.launchArea, frame.center) &&
    frame.restingOutsideLaunchMs >= config.restDwellMs;

  return isRestingOutsideLaunch ? 'resting' : null;
};

export const requestReset = (
  session: BasketballSessionState,
  reason: ResetReason,
  config: BasketballConfig,
): BasketballSessionState => {
  if (session.kind !== 'in-flight') {
    return session;
  }

  return Object.freeze({
    kind: 'resetting' as const,
    score: session.score,
    reason,
    ball: frozenVector(config.launchPosition),
  });
};

export const completeReset = (
  session: BasketballSessionState,
): BasketballSessionState => {
  if (session.kind !== 'resetting') {
    return session;
  }

  return Object.freeze({
    kind: 'ready' as const,
    score: session.score,
    ball: session.ball,
  });
};

/** Applies one physics frame, including scoring and immediate canonical reset. */
export const applyFlightFrame = (
  session: BasketballSessionState,
  frame: BasketballFrame,
  config: BasketballConfig,
): BasketballSessionState => {
  if (session.kind !== 'in-flight') {
    return session;
  }

  const resetReason = getResetReason(frame, config);
  if (resetReason !== null) {
    return completeReset(requestReset(session, resetReason, config));
  }

  const advanced = advanceShot(session.shot, frame.center, frame.velocity, config);
  return Object.freeze({
    kind: 'in-flight' as const,
    score: session.score + (advanced.scoredNow ? 1 : 0),
    shot: advanced.shot,
  });
};

export const getBallPosition = (
  session: BasketballSessionState,
): Vector2 | null => {
  switch (session.kind) {
    case 'idle':
      return null;
    case 'ready':
    case 'resetting':
      return session.ball;
    case 'aiming':
      return session.origin;
    case 'in-flight':
      return session.shot.currentCenter;
  }
};
