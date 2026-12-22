import {
  Bodies,
  Body,
  Composite,
  Engine,
  Events,
  type IChamferableBodyDefinition,
} from 'matter-js';

import type { BasketballConfig } from '../data/basketballConfig';
import type { Vector2 } from '../../shared/model';
import {
  applyFlightFrame,
  beginAim as beginSessionAim,
  cancelAim as cancelSessionAim,
  closeBasketballSession,
  completeReset,
  openBasketballSession,
  releaseAim as releaseSessionAim,
  requestReset,
  updateAim as updateSessionAim,
  type BasketballFrame,
  type BasketballSessionState,
} from './basketballSession';
import type { TrajectoryPreview } from './force';

export const BASKETBALL_FIXED_STEP_MS = 1000 / 60;
export const BASKETBALL_MAX_ACCUMULATED_STEPS = 5;
export const BASKETBALL_MAX_ACCUMULATED_MS =
  BASKETBALL_FIXED_STEP_MS * BASKETBALL_MAX_ACCUMULATED_STEPS;

const COURT_THICKNESS = 24;
const BALL_LABEL = 'basketball-ball';
const COURT_LABELS = Object.freeze([
  'basketball-floor',
  'basketball-left-wall',
  'basketball-right-wall',
  'basketball-backboard',
  'basketball-left-rim',
  'basketball-right-rim',
] as const);

type CourtLabel = (typeof COURT_LABELS)[number];

export type BasketballPhysicsSnapshot = Readonly<{
  session: BasketballSessionState;
  center: Vector2 | null;
  velocity: Vector2 | null;
  interpolationAlpha: number;
}>;

export type BasketballPhysicsDiagnostics = Readonly<{
  running: boolean;
  destroyed: boolean;
  listenerAttached: boolean;
  scheduledFrame: boolean;
  bodyCount: number;
  bodyLabels: readonly string[];
  accumulatorMs: number;
  fixedUpdates: number;
  observedEngineUpdates: number;
  numericalResets: number;
}>;

export type BasketballPhysicsTestSeams = Readonly<{
  engine: Engine;
  world: Composite;
  ball: Body;
  courtBodies: readonly Body[];
  advanceBy: (deltaMs: number) => BasketballPhysicsSnapshot;
}>;

export type BasketballFrameScheduler = Readonly<{
  requestFrame(callback: FrameRequestCallback): number;
  cancelFrame(handle: number): void;
}>;

export type BasketballPhysicsAdapterOptions = Readonly<{
  scheduler?: BasketballFrameScheduler;
  onFrame?: (snapshot: BasketballPhysicsSnapshot) => void;
  autoStart?: boolean;
}>;

export interface BasketballPhysicsAdapter {
  beginAim(): BasketballSessionState;
  updateAim(pointer: Vector2): TrajectoryPreview | null;
  releaseAim(pointer: Vector2): BasketballSessionState;
  cancelAim(): BasketballSessionState;
  resetBall(): BasketballSessionState;
  advanceBy(deltaMs: number): BasketballPhysicsSnapshot;
  start(): void;
  stop(): void;
  getSnapshot(): BasketballPhysicsSnapshot;
  getDiagnostics(): BasketballPhysicsDiagnostics;
  getTestSeams(): BasketballPhysicsTestSeams;
  destroy(): void;
}

const defaultScheduler: BasketballFrameScheduler = Object.freeze({
  requestFrame(callback) {
    if (typeof globalThis.requestAnimationFrame !== 'function') {
      throw new Error('requestAnimationFrame is unavailable. Provide a frame scheduler.');
    }
    return globalThis.requestAnimationFrame(callback);
  },
  cancelFrame(handle) {
    if (typeof globalThis.cancelAnimationFrame === 'function') {
      globalThis.cancelAnimationFrame(handle);
    }
  },
});

const freezeVector = (value: Vector2): Vector2 =>
  Object.freeze({ x: value.x, y: value.y });

const isFiniteBodyState = (body: Body): boolean =>
  Number.isFinite(body.position.x) &&
  Number.isFinite(body.position.y) &&
  Number.isFinite(body.velocity.x) &&
  Number.isFinite(body.velocity.y) &&
  Number.isFinite(body.speed) &&
  Number.isFinite(body.angle) &&
  Number.isFinite(body.angularVelocity);

const containsPoint = (config: BasketballConfig, point: Vector2): boolean =>
  point.x >= config.launchArea.x &&
  point.x <= config.launchArea.x + config.launchArea.width &&
  point.y >= config.launchArea.y &&
  point.y <= config.launchArea.y + config.launchArea.height;

const staticBodyOptions = (label: CourtLabel): IChamferableBodyDefinition => ({
  label,
  isStatic: true,
  restitution: 0.45,
  friction: 0.25,
});

const createBallBody = (config: BasketballConfig): Body =>
  Bodies.circle(
    config.launchPosition.x,
    config.launchPosition.y,
    config.ballRadius,
    {
      label: BALL_LABEL,
      isStatic: true,
      restitution: 0.72,
      friction: 0.02,
      frictionAir: 0.008,
      density: 0.002,
    },
  );

const createCourtBodies = (config: BasketballConfig): readonly Body[] => {
  const { playBounds, scoringZone, ballRadius } = config;
  const halfThickness = COURT_THICKNESS / 2;
  const rimRadius = Math.max(3, ballRadius * 0.22);
  const scoringRight = scoringZone.x + scoringZone.width;
  const backboardHeight = Math.max(scoringZone.height * 3, ballRadius * 4);

  return Object.freeze([
    Bodies.rectangle(
      playBounds.x + playBounds.width / 2,
      playBounds.y + playBounds.height + halfThickness,
      playBounds.width + COURT_THICKNESS * 2,
      COURT_THICKNESS,
      staticBodyOptions('basketball-floor'),
    ),
    Bodies.rectangle(
      playBounds.x - halfThickness,
      playBounds.y + playBounds.height / 2,
      COURT_THICKNESS,
      playBounds.height + COURT_THICKNESS * 2,
      staticBodyOptions('basketball-left-wall'),
    ),
    Bodies.rectangle(
      playBounds.x + playBounds.width + halfThickness,
      playBounds.y + playBounds.height / 2,
      COURT_THICKNESS,
      playBounds.height + COURT_THICKNESS * 2,
      staticBodyOptions('basketball-right-wall'),
    ),
    Bodies.rectangle(
      scoringRight + halfThickness,
      scoringZone.y - backboardHeight / 3,
      COURT_THICKNESS,
      backboardHeight,
      staticBodyOptions('basketball-backboard'),
    ),
    Bodies.circle(
      scoringZone.x,
      scoringZone.y,
      rimRadius,
      staticBodyOptions('basketball-left-rim'),
    ),
    Bodies.circle(
      scoringRight,
      scoringZone.y,
      rimRadius,
      staticBodyOptions('basketball-right-rim'),
    ),
  ]);
};

class MatterBasketballPhysicsAdapter implements BasketballPhysicsAdapter {
  private readonly engine: Engine;
  private readonly world: Composite;
  private readonly courtBodies: readonly Body[];
  private readonly scheduler: BasketballFrameScheduler;
  private readonly onFrame: ((snapshot: BasketballPhysicsSnapshot) => void) | null;
  private ball: Body;
  private session: BasketballSessionState;
  private accumulatorMs = 0;
  private restingOutsideLaunchMs = 0;
  private fixedUpdates = 0;
  private observedEngineUpdates = 0;
  private numericalResets = 0;
  private shotSequence = 0;
  private animationFrameHandle: number | null = null;
  private previousFrameTimestamp: number | null = null;
  private running = false;
  private destroyed = false;
  private listenerAttached = true;

  private readonly engineUpdateListener = (): void => {
    this.observedEngineUpdates += 1;
  };

  private readonly animationFrame = (timestamp: number): void => {
    if (!this.running || this.destroyed) {
      return;
    }

    const deltaMs =
      this.previousFrameTimestamp === null ? 0 : timestamp - this.previousFrameTimestamp;
    this.previousFrameTimestamp = timestamp;
    const snapshot = this.advanceBy(deltaMs);
    this.onFrame?.(snapshot);

    if (this.running && !this.destroyed) {
      this.animationFrameHandle = this.scheduler.requestFrame(this.animationFrame);
    }
  };

  constructor(
    private readonly config: BasketballConfig,
    options: BasketballPhysicsAdapterOptions,
  ) {
    this.scheduler = options.scheduler ?? defaultScheduler;
    this.onFrame = options.onFrame ?? null;
    this.engine = Engine.create();
    this.world = this.engine.world;
    this.engine.gravity.x = config.gravity.x;
    this.engine.gravity.y = config.gravity.y;
    this.engine.gravity.scale = 0.001;
    this.ball = createBallBody(config);
    this.courtBodies = createCourtBodies(config);
    Composite.add(this.world, [this.ball, ...this.courtBodies]);
    this.session = openBasketballSession(config);
    Events.on(this.engine, 'afterUpdate', this.engineUpdateListener);

    if (options.autoStart === true) {
      this.start();
    }
  }

  beginAim(): BasketballSessionState {
    this.assertActive();
    this.session = beginSessionAim(this.session, this.config);
    if (this.session.kind === 'aiming') {
      this.resetMatterBall(this.session.origin);
    }
    return this.session;
  }

  updateAim(pointer: Vector2): TrajectoryPreview | null {
    this.assertActive();
    this.session = updateSessionAim(this.session, pointer, this.config);
    return this.session.kind === 'aiming' ? this.session.preview : null;
  }

  releaseAim(pointer: Vector2): BasketballSessionState {
    this.assertActive();
    this.shotSequence += 1;
    const release = releaseSessionAim(
      this.session,
      pointer,
      `matter-shot-${this.shotSequence}`,
      this.config,
    );
    this.session = release.session;

    if (release.launch === null || this.session.kind !== 'in-flight') {
      this.resetMatterBall(this.config.launchPosition);
      return this.session;
    }

    Body.setStatic(this.ball, false);
    Body.setPosition(this.ball, this.config.launchPosition);
    Body.setVelocity(this.ball, { x: 0, y: 0 });
    Body.setAngularVelocity(this.ball, 0);
    this.ball.force.x = 0;
    this.ball.force.y = 0;
    this.ball.torque = 0;
    Body.applyForce(this.ball, this.ball.position, release.launch.force);
    this.restingOutsideLaunchMs = 0;
    return this.session;
  }

  cancelAim(): BasketballSessionState {
    this.assertActive();
    this.session = cancelSessionAim(this.session);
    this.resetMatterBall(this.config.launchPosition);
    return this.session;
  }

  resetBall(): BasketballSessionState {
    this.assertActive();

    if (this.session.kind === 'in-flight') {
      this.session = completeReset(requestReset(this.session, 'out-of-bounds', this.config));
    } else if (this.session.kind === 'aiming') {
      this.session = cancelSessionAim(this.session);
    }

    this.resetMatterBall(this.config.launchPosition);
    return this.session;
  }

  advanceBy(deltaMs: number): BasketballPhysicsSnapshot {
    this.assertActive();

    if (Number.isFinite(deltaMs) && deltaMs > 0) {
      this.accumulatorMs = Math.min(
        this.accumulatorMs + deltaMs,
        BASKETBALL_MAX_ACCUMULATED_MS,
      );
    }

    const availableSteps = Math.min(
      BASKETBALL_MAX_ACCUMULATED_STEPS,
      Math.floor((this.accumulatorMs + 1e-9) / BASKETBALL_FIXED_STEP_MS),
    );
    for (let step = 0; step < availableSteps; step += 1) {
      Engine.update(this.engine, BASKETBALL_FIXED_STEP_MS);
      this.fixedUpdates += 1;
      this.synchronizeDomainAfterStep();
    }
    this.accumulatorMs -= availableSteps * BASKETBALL_FIXED_STEP_MS;

    if (this.accumulatorMs < 0) {
      this.accumulatorMs = 0;
    }

    return this.getSnapshot();
  }

  start(): void {
    this.assertActive();
    if (this.running) {
      return;
    }

    this.running = true;
    this.previousFrameTimestamp = null;
    this.animationFrameHandle = this.scheduler.requestFrame(this.animationFrame);
  }

  stop(): void {
    if (!this.running && this.animationFrameHandle === null) {
      return;
    }

    this.running = false;
    this.previousFrameTimestamp = null;
    if (this.animationFrameHandle !== null) {
      this.scheduler.cancelFrame(this.animationFrameHandle);
      this.animationFrameHandle = null;
    }
  }

  getSnapshot(): BasketballPhysicsSnapshot {
    const hasBall = !this.destroyed;
    const center = hasBall
      ? freezeVector({ x: this.ball.position.x, y: this.ball.position.y })
      : null;
    const velocity = hasBall
      ? freezeVector({ x: this.ball.velocity.x, y: this.ball.velocity.y })
      : null;

    return Object.freeze({
      session: this.session,
      center,
      velocity,
      interpolationAlpha: this.destroyed
        ? 0
        : Math.min(1, Math.max(0, this.accumulatorMs / BASKETBALL_FIXED_STEP_MS)),
    });
  }

  getDiagnostics(): BasketballPhysicsDiagnostics {
    return Object.freeze({
      running: this.running,
      destroyed: this.destroyed,
      listenerAttached: this.listenerAttached,
      scheduledFrame: this.animationFrameHandle !== null,
      bodyCount: Composite.allBodies(this.world).length,
      bodyLabels: Object.freeze(
        Composite.allBodies(this.world).map((body) => body.label),
      ),
      accumulatorMs: this.accumulatorMs,
      fixedUpdates: this.fixedUpdates,
      observedEngineUpdates: this.observedEngineUpdates,
      numericalResets: this.numericalResets,
    });
  }

  getTestSeams(): BasketballPhysicsTestSeams {
    return Object.freeze({
      engine: this.engine,
      world: this.world,
      ball: this.ball,
      courtBodies: this.courtBodies,
      advanceBy: (deltaMs: number) => this.advanceBy(deltaMs),
    });
  }

  destroy(): void {
    if (this.destroyed) {
      return;
    }

    this.stop();
    Events.off(this.engine, 'afterUpdate', this.engineUpdateListener);
    this.listenerAttached = false;
    Composite.clear(this.world, false, true);
    Engine.clear(this.engine);
    this.session = closeBasketballSession();
    this.accumulatorMs = 0;
    this.restingOutsideLaunchMs = 0;
    this.destroyed = true;
  }

  private synchronizeDomainAfterStep(): void {
    if (!isFiniteBodyState(this.ball)) {
      this.numericalResets += 1;
      this.resetAfterNumericalAnomaly();
      return;
    }

    if (this.session.kind !== 'in-flight') {
      return;
    }

    const center = { x: this.ball.position.x, y: this.ball.position.y };
    const velocity = { x: this.ball.velocity.x, y: this.ball.velocity.y };
    const speed = Math.hypot(velocity.x, velocity.y);
    if (speed <= this.config.restSpeedThreshold && !containsPoint(this.config, center)) {
      this.restingOutsideLaunchMs += BASKETBALL_FIXED_STEP_MS;
    } else {
      this.restingOutsideLaunchMs = 0;
    }

    const frame: BasketballFrame = {
      center,
      velocity,
      restingOutsideLaunchMs: this.restingOutsideLaunchMs,
    };
    const nextSession = applyFlightFrame(this.session, frame, this.config);
    this.session = nextSession;

    if (nextSession.kind === 'ready') {
      this.resetMatterBall(this.config.launchPosition);
    }
  }

  private resetAfterNumericalAnomaly(): void {
    if (this.session.kind === 'in-flight') {
      const invalidFrame: BasketballFrame = {
        center: { x: Number.NaN, y: Number.NaN },
        velocity: { x: Number.NaN, y: Number.NaN },
        restingOutsideLaunchMs: 0,
      };
      this.session = applyFlightFrame(this.session, invalidFrame, this.config);
    } else if (this.session.kind === 'aiming') {
      this.session = cancelSessionAim(this.session);
    }

    Composite.remove(this.world, this.ball, true);
    this.ball = createBallBody(this.config);
    Composite.add(this.world, this.ball);
    this.restingOutsideLaunchMs = 0;
  }

  private resetMatterBall(position: Vector2): void {
    if (!isFiniteBodyState(this.ball)) {
      Composite.remove(this.world, this.ball, true);
      this.ball = createBallBody(this.config);
      Composite.add(this.world, this.ball);
      this.restingOutsideLaunchMs = 0;
      return;
    }

    Body.setStatic(this.ball, true);
    Body.setPosition(this.ball, position);
    Body.setVelocity(this.ball, { x: 0, y: 0 });
    Body.setAngularVelocity(this.ball, 0);
    Body.setAngle(this.ball, 0);
    this.ball.force.x = 0;
    this.ball.force.y = 0;
    this.ball.torque = 0;
    this.restingOutsideLaunchMs = 0;
  }

  private assertActive(): void {
    if (this.destroyed) {
      throw new Error('Basketball physics adapter has been destroyed.');
    }
  }
}

export const createBasketballPhysicsAdapter = (
  config: BasketballConfig,
  options: BasketballPhysicsAdapterOptions = {},
): BasketballPhysicsAdapter => new MatterBasketballPhysicsAdapter(config, options);

export const basketballCourtBodyLabels: readonly string[] = COURT_LABELS;
