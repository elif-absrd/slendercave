import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from 'react';

import basketballImageUrl from '../../../assets/basketball/basketball.webp';
import { useBackToHomeHint } from '../../shared/components/BackToHomeHint';
import type { SceneViewportTransform } from '../../scene/model/viewportTransform';
import {
  basketballGameConfig,
  idealLaunchSpeed,
  launchVelocity,
  liftBall,
  planShot,
  restingFrame,
  rimCenter,
  sceneScale,
  sceneToViewport,
  shotFrameAt,
  upwardFlickSpeed,
  viewportToScene,
  type BallFrame,
  type BasketballGameConfig,
  type ShotOutcome,
  type ShotPlan,
} from '../model/dragThrow';

export const BASKETBALL_BALL_LABEL = 'Basketball: lift and flick it up to shoot';

/** Length of one round. The clock starts the first time the ball is touched. */
export const BASKETBALL_ROUND_SECONDS = 28;

export type BasketballRoomLayerProps = Readonly<{
  transform: SceneViewportTransform;
  /** Called when the visitor clicks anywhere in the room outside the ball. */
  onRequestClose: () => void;
  config?: BasketballGameConfig;
}>;

type BallMode = 'resting' | 'held' | 'flying' | 'returning';
type RoundState =
  | Readonly<{ phase: 'ready' }>
  | Readonly<{ phase: 'playing'; endsAt: number }>
  | Readonly<{ phase: 'over' }>;

const TIMER_TICK_MS = 200;

const FEEDBACK_MS = 900;
const RETURN_MS = 350;
const MINIMUM_HIT_TARGET_PX = 44;
const KEYBOARD_LIFT_STEP = 25;
const SCORE_ANCHOR = Object.freeze({ x: 0.7 * 1672, y: 0.08 * 941 });

const FEEDBACK_TEXT: Record<ShotOutcome, string> = {
  make: 'Swish!',
  short: 'Too short',
  long: 'Too long',
};

const now = (): number =>
  typeof performance !== 'undefined' ? performance.now() : Date.now();

export function BasketballRoomLayer({
  transform,
  onRequestClose,
  config = basketballGameConfig,
}: BasketballRoomLayerProps) {
  const layerRef = useRef<HTMLElement>(null);
  const ballRef = useRef<HTMLButtonElement>(null);
  const closeRequestedRef = useRef(false);
  const backToHome = useBackToHomeHint();
  const { showAt: showBackToHome, hide: hideBackToHome } = backToHome;
  const dragRef = useRef<{
    pointerId: number;
    grabOffsetY: number;
    samples: { time: number; y: number }[];
  } | null>(null);
  const frameRef = useRef<number | null>(null);
  const [frame, setFrame] = useState<BallFrame>(() => restingFrame(config.startPosition, config));
  const [mode, setMode] = useState<BallMode>('resting');
  const [score, setScore] = useState(0);
  const [feedback, setFeedback] = useState<{ id: number; outcome: ShotOutcome } | null>(null);
  const [hasThrown, setHasThrown] = useState(false);
  const [round, setRound] = useState<RoundState>({ phase: 'ready' });
  const [secondsLeft, setSecondsLeft] = useState(BASKETBALL_ROUND_SECONDS);
  const position = frame.position;
  const roundOver = round.phase === 'over';

  const stopFlight = useCallback(() => {
    if (frameRef.current !== null) {
      cancelAnimationFrame(frameRef.current);
      frameRef.current = null;
    }
  }, []);

  useEffect(() => stopFlight, [stopFlight]);

  useEffect(() => {
    ballRef.current?.focus();
  }, []);

  const requestClose = useCallback(() => {
    if (closeRequestedRef.current) return;
    closeRequestedRef.current = true;
    onRequestClose();
  }, [onRequestClose]);

  // On narrow screens the room is letterboxed. Clicks on the bands around the
  // layer land on the scene element, and they leave the game too.
  useEffect(() => {
    const layer = layerRef.current;
    const scene = layer?.parentElement;
    if (layer == null || scene == null) return;
    const outsideLayer = (event: Event) =>
      event.target instanceof Node && !layer.contains(event.target);
    const handleClick = (event: MouseEvent) => {
      if (outsideLayer(event)) requestClose();
    };
    const handlePointerMove = (event: globalThis.PointerEvent) => {
      if (event.pointerType !== 'touch' && outsideLayer(event)) {
        showBackToHome(event.clientX, event.clientY);
      }
    };
    scene.addEventListener('click', handleClick);
    scene.addEventListener('pointermove', handlePointerMove);
    scene.addEventListener('pointerleave', hideBackToHome);
    return () => {
      scene.removeEventListener('click', handleClick);
      scene.removeEventListener('pointermove', handlePointerMove);
      scene.removeEventListener('pointerleave', hideBackToHome);
    };
  }, [hideBackToHome, requestClose, showBackToHome]);

  /** Starts the clock on the first touch; after time is up, the next touch starts a new round. */
  const startRound = () => {
    if (round.phase === 'playing') return;
    if (round.phase === 'over') {
      setScore(0);
      setFeedback(null);
    }
    setSecondsLeft(BASKETBALL_ROUND_SECONDS);
    setRound({ phase: 'playing', endsAt: Date.now() + BASKETBALL_ROUND_SECONDS * 1000 });
  };

  useEffect(() => {
    if (mode !== 'returning') return;
    const timer = setTimeout(() => setMode('resting'), RETURN_MS);
    return () => clearTimeout(timer);
  }, [mode]);

  useEffect(() => {
    if (feedback === null) return;
    const timer = setTimeout(() => setFeedback(null), FEEDBACK_MS);
    return () => clearTimeout(timer);
  }, [feedback]);

  const returnToStart = useCallback(() => {
    setFrame(restingFrame(config.startPosition, config));
    setMode('returning');
  }, [config]);

  // Count down from the deadline so a slow or throttled tab cannot stretch the round.
  // A shot already in the air when time runs out still counts.
  useEffect(() => {
    if (round.phase !== 'playing') return;
    const tick = () => {
      const remaining = Math.max(0, Math.ceil((round.endsAt - Date.now()) / 1000));
      setSecondsLeft(remaining);
      if (remaining > 0) return;
      setRound({ phase: 'over' });
      dragRef.current = null;
      if (frameRef.current === null) returnToStart();
    };
    const timer = setInterval(tick, TIMER_TICK_MS);
    return () => clearInterval(timer);
  }, [round, returnToStart]);

  const fly = useCallback((plan: ShotPlan) => {
    stopFlight();
    setHasThrown(true);
    setMode('flying');
    const startedAt = now();
    const step = () => {
      const elapsed = (now() - startedAt) / 1000;
      setFrame(shotFrameAt(plan, elapsed, config));
      if (elapsed < plan.duration) {
        frameRef.current = requestAnimationFrame(step);
        return;
      }
      frameRef.current = null;
      if (plan.outcome === 'make') setScore((value) => value + 1);
      setFeedback((current) => ({ id: (current?.id ?? 0) + 1, outcome: plan.outcome }));
      returnToStart();
    };
    frameRef.current = requestAnimationFrame(step);
  }, [config, returnToStart, stopFlight]);

  const throwFrom = (originY: number, launchSpeed: number) => {
    const speed = launchSpeed * config.flickGain;
    if (!(speed >= config.minimumFlickSpeed)) {
      returnToStart();
      return;
    }
    fly(planShot(liftBall(originY, config), launchVelocity(speed, config), config));
  };

  const pointerSceneY = (event: PointerEvent<HTMLElement>): number => {
    const rect = layerRef.current?.getBoundingClientRect();
    const local = rect === undefined
      ? { x: event.clientX, y: event.clientY }
      : { x: event.clientX - rect.left, y: event.clientY - rect.top };
    return viewportToScene(transform, local).y;
  };

  const canGrab = mode === 'resting' || mode === 'returning';

  const handlePointerDown = (event: PointerEvent<HTMLButtonElement>) => {
    if (dragRef.current !== null || !canGrab) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    event.preventDefault();
    startRound();
    const y = pointerSceneY(event);
    dragRef.current = {
      pointerId: event.pointerId,
      grabOffsetY: config.startPosition.y - y,
      samples: [{ time: now(), y }],
    };
    event.currentTarget.setPointerCapture?.(event.pointerId);
    setFrame(restingFrame(config.startPosition, config));
    setMode('held');
  };

  const handlePointerMove = (event: PointerEvent<HTMLButtonElement>) => {
    const drag = dragRef.current;
    if (drag === null || drag.pointerId !== event.pointerId) return;
    event.preventDefault();
    const y = pointerSceneY(event);
    drag.samples.push({ time: now(), y });
    if (drag.samples.length > 16) drag.samples.shift();
    setFrame(restingFrame(liftBall(y + drag.grabOffsetY, config), config));
  };

  const handlePointerEnd = (event: PointerEvent<HTMLButtonElement>, cancelled: boolean) => {
    const drag = dragRef.current;
    if (drag === null || drag.pointerId !== event.pointerId) return;
    dragRef.current = null;
    if (event.currentTarget.hasPointerCapture?.(event.pointerId) === true) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    if (cancelled) {
      returnToStart();
      return;
    }
    const y = pointerSceneY(event);
    drag.samples.push({ time: now(), y });
    throwFrom(y + drag.grabOffsetY, upwardFlickSpeed(drag.samples));
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (dragRef.current !== null || mode === 'flying') return;
    if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      event.preventDefault();
      startRound();
      const direction = event.key === 'ArrowUp' ? -1 : 1;
      setMode('held');
      setFrame((current) =>
        restingFrame(liftBall(current.position.y + direction * KEYBOARD_LIFT_STEP, config), config),
      );
      return;
    }
    if ((event.key === 'Enter' || event.key === ' ') && !event.repeat) {
      event.preventDefault();
      startRound();
      // Keyboard players get a clean shot from the current lift height.
      const origin = liftBall(position.y, config);
      throwFrom(origin.y, idealLaunchSpeed(origin, config) / config.flickGain);
    }
  };

  const scale = sceneScale(transform);
  const diameter = frame.radius * 2 * scale;
  const hitSize = Math.max(MINIMUM_HIT_TARGET_PX, diameter);
  const ballCenter = sceneToViewport(transform, position);
  const shadowCenter = sceneToViewport(transform, frame.shadow);
  const heightAboveFloor = Math.max(0, frame.shadow.y - frame.radius - position.y);
  const shadowWidth = frame.radius * 2 * scale * (1.05 - Math.min(0.5, heightAboveFloor / 600));
  const shadowOpacity = 0.55 * (1 - Math.min(0.85, heightAboveFloor / 500)) * frame.opacity;
  // Wide screens crop the top of the artwork, so keep the controls on screen.
  const keepOnScreen = (point: { x: number; y: number }, margin: number) => ({
    x: Math.min(Math.max(point.x, margin), transform.viewport.width - margin),
    y: Math.min(Math.max(point.y, margin), transform.viewport.height - margin),
  });
  const scoreAnchor = keepOnScreen(sceneToViewport(transform, SCORE_ANCHOR), 32);
  const rim = sceneToViewport(transform, rimCenter(config));
  const liftTop = sceneToViewport(transform, {
    x: config.startPosition.x,
    y: config.startPosition.y - config.maximumLift,
  });
  const liftBottom = sceneToViewport(transform, config.startPosition);

  return (
    <section
      ref={layerRef}
      className="basketball-room-layer"
      style={{
        width: `${transform.viewport.width}px`,
        height: `${transform.viewport.height}px`,
      }}
      role="region"
      aria-labelledby="basketball-room-title"
      data-rim-x={rim.x.toFixed(1)}
      data-rim-y={rim.y.toFixed(1)}
    >
      <h2 id="basketball-room-title" className="visually-hidden">
        Basketball
      </h2>
      <p id="basketball-instructions" className="visually-hidden">
        Drag the ball up and let go while moving to throw it at the hoop. A faster
        flick throws harder. With the ball focused, Up and Down Arrow lift the ball
        and Space or Enter shoots. You have {BASKETBALL_ROUND_SECONDS} seconds,
        starting from your first touch. Click anywhere outside the ball or press
        Escape to go back to the room.
      </p>
      {/* Clicking the room around the game leaves it, like the arcade and computer. */}
      <div
        className="basketball-room-layer__backdrop"
        data-testid="basketball-backdrop"
        aria-hidden="true"
        onClick={requestClose}
        {...backToHome.handlers}
      />
      {backToHome.label}
      <div
        className="basketball-room-layer__hud"
        style={{ left: `${scoreAnchor.x}px`, top: `${scoreAnchor.y}px` }}
      >
        <p
          className="basketball-room-layer__timer"
          role="timer"
          aria-label="Time left"
          data-round-phase={round.phase}
        >
          0:{String(secondsLeft).padStart(2, '0')}
        </p>
        <p
          className="basketball-ball-interaction__score"
          role="status"
          aria-live="polite"
          aria-atomic="true"
        >
          Score: {score}
        </p>
      </div>
      <p
        className="basketball-room-layer__exit-hint"
        aria-hidden="true"
        style={{ left: `${scoreAnchor.x}px`, top: `${scoreAnchor.y + 30}px` }}
      >
        Click outside the ball or press Esc to leave
      </p>
      {roundOver ? (
        <p className="basketball-room-layer__round-over" role="alert">
          {`Time's up! Final score: ${score}. Flick the ball to play again.`}
        </p>
      ) : null}
      {feedback !== null ? (
        <p
          key={feedback.id}
          className={`basketball-room-layer__swish basketball-room-layer__swish--${feedback.outcome}`}
          aria-hidden="true"
          style={{ left: `${rim.x}px`, top: `${rim.y - 60 * scale}px` }}
        >
          {FEEDBACK_TEXT[feedback.outcome]}
        </p>
      ) : null}
      {mode === 'held' ? (
        <span
          className="basketball-room-layer__lift-track"
          aria-hidden="true"
          style={{
            left: `${liftTop.x}px`,
            top: `${liftTop.y}px`,
            height: `${liftBottom.y - liftTop.y}px`,
          }}
        />
      ) : null}
      <span
        className={`basketball-room-layer__shadow basketball-room-layer__shadow--${mode}`}
        aria-hidden="true"
        style={{
          width: `${shadowWidth}px`,
          height: `${shadowWidth * 0.28}px`,
          opacity: shadowOpacity,
          transform: `translate(${shadowCenter.x - shadowWidth / 2}px, ${shadowCenter.y - shadowWidth * 0.14}px)`,
        }}
      />
      {!hasThrown && mode !== 'flying' ? (
        <p
          className="basketball-room-layer__hint"
          aria-hidden="true"
          style={{ left: `${liftBottom.x}px`, top: `${liftBottom.y + (config.nearRadius + 18) * scale}px` }}
        >
          Flick the ball up to shoot
        </p>
      ) : null}
      <button
        ref={ballRef}
        type="button"
        className={`basketball-room-layer__ball basketball-room-layer__ball--${mode}`}
        aria-label={BASKETBALL_BALL_LABEL}
        aria-describedby="basketball-instructions"
        data-basketball-ball="true"
        data-ball-mode={mode}
        data-scene-x={position.x.toFixed(1)}
        data-scene-y={position.y.toFixed(1)}
        data-ball-radius={frame.radius.toFixed(1)}
        style={{
          width: `${hitSize}px`,
          height: `${hitSize}px`,
          opacity: frame.opacity,
          transform: `translate(${ballCenter.x - hitSize / 2}px, ${ballCenter.y - hitSize / 2}px)`,
        }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={(event) => handlePointerEnd(event, false)}
        onPointerCancel={(event) => handlePointerEnd(event, true)}
        onKeyDown={handleKeyDown}
      >
        <img
          className="basketball-room-layer__ball-art"
          src={basketballImageUrl}
          alt=""
          width={diameter}
          height={diameter}
          draggable={false}
          style={{ transform: `rotate(${frame.rotation}rad)` }}
        />
      </button>
    </section>
  );
}
