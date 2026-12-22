import { useRef, type KeyboardEvent, type PointerEvent } from 'react';

import type { BasketballConfig } from '../data/basketballConfig';
import type { BasketballPhysicsSnapshot } from '../model/physicsAdapter';
import {
  projectBasketballCourtPoint,
  unprojectBasketballCourtPoint,
  type BasketballRoomProjection,
} from '../model/basketballRoomProjection';
import type { Vector2 } from '../../shared/model';

type BasketballCanvasProps = Readonly<{
  config: BasketballConfig;
  snapshot: BasketballPhysicsSnapshot;
  instructionsId: string;
  roomProjection?: BasketballRoomProjection;
  onBeginPointerAim: () => boolean;
  onUpdatePointerAim: (pointer: Vector2) => void;
  onReleasePointerAim: (pointer: Vector2) => void;
  onCancelPointerAim: () => void;
  onKeyboardControl: (event: KeyboardEvent<SVGCircleElement>) => void;
}>;

const isPrimaryActivation = (event: PointerEvent<SVGCircleElement>): boolean =>
  event.isPrimary !== false &&
  (event.pointerType !== 'mouse' || event.button === 0);

export function BasketballCanvas({
  config,
  snapshot,
  instructionsId,
  roomProjection,
  onBeginPointerAim,
  onUpdatePointerAim,
  onReleasePointerAim,
  onCancelPointerAim,
  onKeyboardControl,
}: BasketballCanvasProps) {
  const svgRef = useRef<SVGSVGElement>(null);
  const captureTargetRef = useRef<SVGCircleElement | null>(null);
  const activePointerIdRef = useRef<number | null>(null);
  const { playBounds, scoringZone, ballRadius } = config;
  const courtBallCenter = snapshot.center ?? config.launchPosition;
  const preview =
    snapshot.session.kind === 'aiming' ? snapshot.session.preview : null;
  const roomMode = roomProjection !== undefined;
  const ballCenter = roomMode
    ? projectBasketballCourtPoint(roomProjection, config, courtBallCenter)
    : courtBallCenter;
  const renderedScoringZone = roomProjection?.scoringZone ?? scoringZone;
  const renderedBallRadius = roomProjection?.ballRadius ?? ballRadius;
  const viewBox = roomMode
    ? `0 0 ${roomProjection.viewport.width} ${roomProjection.viewport.height}`
    : `${playBounds.x} ${playBounds.y} ${playBounds.width} ${playBounds.height}`;

  const toCourtPoint = (clientX: number, clientY: number): Vector2 => {
    const rect = svgRef.current?.getBoundingClientRect();
    if (rect === undefined || rect.width <= 0 || rect.height <= 0) {
      return Object.freeze({ x: clientX, y: clientY });
    }

    if (roomProjection !== undefined) {
      const roomPoint = {
        x: ((clientX - rect.left) / rect.width) * roomProjection.viewport.width,
        y: ((clientY - rect.top) / rect.height) * roomProjection.viewport.height,
      };
      return unprojectBasketballCourtPoint(roomProjection, config, roomPoint);
    }

    return Object.freeze({
      x: playBounds.x + ((clientX - rect.left) / rect.width) * playBounds.width,
      y: playBounds.y + ((clientY - rect.top) / rect.height) * playBounds.height,
    });
  };

  const releaseCapture = (pointerId: number): void => {
    const target = captureTargetRef.current;
    captureTargetRef.current = null;
    activePointerIdRef.current = null;
    if (target?.hasPointerCapture(pointerId) === true) {
      target.releasePointerCapture(pointerId);
    }
  };

  const handlePointerDown = (event: PointerEvent<SVGCircleElement>): void => {
    if (
      activePointerIdRef.current !== null ||
      snapshot.session.kind !== 'ready' ||
      !isPrimaryActivation(event) ||
      !onBeginPointerAim()
    ) {
      return;
    }

    event.preventDefault();
    activePointerIdRef.current = event.pointerId;
    captureTargetRef.current = event.currentTarget;
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const handlePointerMove = (event: PointerEvent<SVGSVGElement>): void => {
    if (event.pointerId !== activePointerIdRef.current) {
      return;
    }

    event.preventDefault();
    onUpdatePointerAim(toCourtPoint(event.clientX, event.clientY));
  };

  const handlePointerUp = (event: PointerEvent<SVGSVGElement>): void => {
    if (event.pointerId !== activePointerIdRef.current) {
      return;
    }

    event.preventDefault();
    onReleasePointerAim(toCourtPoint(event.clientX, event.clientY));
    releaseCapture(event.pointerId);
  };

  const handlePointerCancel = (event: PointerEvent<SVGSVGElement>): void => {
    if (event.pointerId !== activePointerIdRef.current) {
      return;
    }

    event.preventDefault();
    onCancelPointerAim();
    releaseCapture(event.pointerId);
  };

  const handleLostPointerCapture = (
    event: PointerEvent<SVGCircleElement>,
  ): void => {
    if (event.pointerId !== activePointerIdRef.current) {
      return;
    }

    onCancelPointerAim();
    captureTargetRef.current = null;
    activePointerIdRef.current = null;
  };

  const ballInteractionProps = {
    cx: ballCenter.x,
    cy: ballCenter.y,
    role: 'button',
    tabIndex: 0,
    'aria-label': 'Basketball: drag to aim and release to shoot',
    'aria-describedby': instructionsId,
    onPointerDown: handlePointerDown,
    onLostPointerCapture: handleLostPointerCapture,
    onKeyDown: onKeyboardControl,
  } as const;

  return (
    <svg
      ref={svgRef}
      className={`basketball-canvas${roomMode ? ' basketball-canvas--room' : ''}`}
      viewBox={viewBox}
      preserveAspectRatio="none"
      aria-label="Basketball court"
      data-basketball-session={snapshot.session.kind}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerCancel}
    >
      {roomMode ? (
        <rect
          className="basketball-canvas__scoring-zone"
          data-testid="basketball-scoring-zone"
          x={renderedScoringZone.x}
          y={renderedScoringZone.y}
          width={renderedScoringZone.width}
          height={renderedScoringZone.height}
        />
      ) : (
        <>
          <rect
            className="basketball-canvas__court"
            x={playBounds.x}
            y={playBounds.y}
            width={playBounds.width}
            height={playBounds.height}
          />
          <line
            className="basketball-canvas__backboard"
            x1={scoringZone.x + scoringZone.width + ballRadius}
            x2={scoringZone.x + scoringZone.width + ballRadius}
            y1={scoringZone.y - scoringZone.height * 2}
            y2={scoringZone.y + scoringZone.height}
          />
          <line
            className="basketball-canvas__rim"
            x1={scoringZone.x}
            x2={scoringZone.x + scoringZone.width}
            y1={scoringZone.y}
            y2={scoringZone.y}
          />
        </>
      )}
      {preview !== null ? (
        <g
          className="basketball-canvas__trajectory"
          data-testid="basketball-trajectory"
          aria-label="Trajectory preview"
        >
          {preview.points.map((point, index) => {
            const renderedPoint = roomMode
              ? projectBasketballCourtPoint(roomProjection, config, point)
              : point;
            return (
              <circle
                key={`${index}:${point.x}:${point.y}`}
                cx={renderedPoint.x}
                cy={renderedPoint.y}
                r={Math.max(2, renderedBallRadius * 0.12)}
              />
            );
          })}
        </g>
      ) : null}
      {roomMode ? (
        <>
          <circle
            {...ballInteractionProps}
            className="basketball-canvas__ball-hit-target"
            data-basketball-ball="true"
            r={Math.max(22, renderedBallRadius)}
          />
          <circle
            className="basketball-canvas__ball basketball-canvas__ball--room"
            cx={ballCenter.x}
            cy={ballCenter.y}
            r={renderedBallRadius}
            aria-hidden="true"
          />
        </>
      ) : (
        <circle
          {...ballInteractionProps}
          className="basketball-canvas__ball"
          data-basketball-ball="true"
          r={renderedBallRadius}
        />
      )}
    </svg>
  );
}
