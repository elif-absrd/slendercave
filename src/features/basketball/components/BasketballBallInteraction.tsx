import { useState, type KeyboardEvent } from 'react';

import type { Vector2 } from '../../shared/model';
import type { BasketballConfig } from '../data/basketballConfig';
import {
  adjustKeyboardAimAngle,
  adjustKeyboardLaunchForce,
  createInitialKeyboardAim,
  getKeyboardForcePercent,
  keyboardAimToDragEndpoint,
  type KeyboardAim,
} from '../model/keyboardAim';
import type {
  BasketballPhysicsAdapter,
  BasketballPhysicsSnapshot,
} from '../model/physicsAdapter';
import type { BasketballRoomProjection } from '../model/basketballRoomProjection';
import { BasketballCanvas } from './BasketballCanvas';

type InputMode = 'none' | 'pointer' | 'keyboard';

type BasketballBallInteractionProps = Readonly<{
  adapter: BasketballPhysicsAdapter;
  config: BasketballConfig;
  snapshot: BasketballPhysicsSnapshot;
  roomProjection: BasketballRoomProjection;
  onSnapshotChange: (snapshot: BasketballPhysicsSnapshot) => void;
}>;

const INSTRUCTIONS_ID = 'basketball-ball-instructions';

const sessionScore = (snapshot: BasketballPhysicsSnapshot): number =>
  snapshot.session.kind === 'idle' ? 0 : snapshot.session.score;

export function BasketballBallInteraction({
  adapter,
  config,
  snapshot,
  roomProjection,
  onSnapshotChange,
}: BasketballBallInteractionProps) {
  const [keyboardAim, setKeyboardAim] = useState<KeyboardAim>(() =>
    createInitialKeyboardAim(config),
  );
  const [inputMode, setInputMode] = useState<InputMode>('none');
  const forcePercent = getKeyboardForcePercent(keyboardAim, config);
  const canUseKeyboardAim =
    snapshot.session.kind === 'ready' ||
    (snapshot.session.kind === 'aiming' && inputMode === 'keyboard');

  const publishSnapshot = (): void => {
    onSnapshotChange(adapter.getSnapshot());
  };

  const beginPointerAim = (): boolean => {
    if (adapter.getSnapshot().session.kind !== 'ready') {
      return false;
    }

    const nextSession = adapter.beginAim();
    if (nextSession.kind !== 'aiming') {
      return false;
    }

    setInputMode('pointer');
    publishSnapshot();
    return true;
  };

  const updatePointerAim = (pointer: Vector2): void => {
    if (inputMode !== 'pointer') {
      return;
    }
    adapter.updateAim(pointer);
    publishSnapshot();
  };

  const releasePointerAim = (pointer: Vector2): void => {
    if (inputMode !== 'pointer') {
      return;
    }
    adapter.releaseAim(pointer);
    setInputMode('none');
    publishSnapshot();
  };

  const cancelPointerAim = (): void => {
    if (inputMode !== 'pointer') {
      return;
    }
    adapter.cancelAim();
    setInputMode('none');
    publishSnapshot();
  };

  const applyKeyboardAim = (nextAim: KeyboardAim): boolean => {
    let session = adapter.getSnapshot().session;
    if (session.kind === 'ready') {
      session = adapter.beginAim();
      setInputMode('keyboard');
    } else if (session.kind !== 'aiming' || inputMode !== 'keyboard') {
      return false;
    }

    if (session.kind !== 'aiming') {
      return false;
    }

    adapter.updateAim(
      keyboardAimToDragEndpoint(session.origin, nextAim, config),
    );
    setKeyboardAim(nextAim);
    publishSnapshot();
    return true;
  };

  const adjustAim = (direction: 'left' | 'right'): void => {
    if (canUseKeyboardAim) {
      applyKeyboardAim(adjustKeyboardAimAngle(keyboardAim, direction));
    }
  };

  const adjustForce = (direction: 'increase' | 'decrease'): void => {
    if (canUseKeyboardAim) {
      applyKeyboardAim(
        adjustKeyboardLaunchForce(keyboardAim, direction, config),
      );
    }
  };

  const launchKeyboardShot = (): void => {
    const currentSession = adapter.getSnapshot().session;
    if (
      currentSession.kind !== 'ready' &&
      !(currentSession.kind === 'aiming' && inputMode === 'keyboard')
    ) {
      return;
    }

    if (!applyKeyboardAim(keyboardAim)) {
      return;
    }

    const aimingSession = adapter.getSnapshot().session;
    if (aimingSession.kind !== 'aiming') {
      return;
    }

    adapter.releaseAim(
      keyboardAimToDragEndpoint(aimingSession.origin, keyboardAim, config),
    );
    setInputMode('none');
    publishSnapshot();
  };

  const handleKeyboardControl = (
    event: KeyboardEvent<SVGCircleElement>,
  ): void => {
    switch (event.key) {
      case 'ArrowLeft':
        event.preventDefault();
        adjustAim('left');
        break;
      case 'ArrowRight':
        event.preventDefault();
        adjustAim('right');
        break;
      case 'ArrowUp':
        event.preventDefault();
        adjustForce('increase');
        break;
      case 'ArrowDown':
        event.preventDefault();
        adjustForce('decrease');
        break;
      case ' ':
      case 'Enter':
        event.preventDefault();
        if (!event.repeat) {
          launchKeyboardShot();
        }
        break;
      default:
        break;
    }
  };

  return (
    <div className="basketball-ball-interaction">
      <p id={INSTRUCTIONS_ID} className="visually-hidden">
        Drag the ball and release to shoot. With the ball focused, use Left and
        Right Arrow to adjust aim, Up and Down Arrow to adjust force, then press
        Space or Enter to shoot.
      </p>
      <p
        className="basketball-ball-interaction__score"
        style={{
          left: `${roomProjection.scoreAnchor.x}px`,
          top: `${roomProjection.scoreAnchor.y}px`,
        }}
        role="status"
        aria-live="polite"
        aria-atomic="true"
      >
        Score: {sessionScore(snapshot)}
      </p>
      <p
        className="visually-hidden"
        aria-live="polite"
        aria-atomic="true"
      >
        Aim {Math.abs(keyboardAim.angleDegrees)} degrees upward. Force{' '}
        {forcePercent} percent.
      </p>
      <BasketballCanvas
        config={config}
        snapshot={snapshot}
        instructionsId={INSTRUCTIONS_ID}
        roomProjection={roomProjection}
        onBeginPointerAim={beginPointerAim}
        onUpdatePointerAim={updatePointerAim}
        onReleasePointerAim={releasePointerAim}
        onCancelPointerAim={cancelPointerAim}
        onKeyboardControl={handleKeyboardControl}
      />
    </div>
  );
}
