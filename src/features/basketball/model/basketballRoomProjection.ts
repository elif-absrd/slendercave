import type { BasketballConfig } from '../data/basketballConfig';
import {
  createNormalizedRect,
  type NormalizedRect,
  type Rect,
  type Vector2,
} from '../../shared/model';
import {
  projectScenePoint,
  projectSceneRect,
  type SceneViewportTransform,
} from '../../scene/model/viewportTransform';

export type BasketballRoomProjection = Readonly<{
  viewport: Readonly<{ width: number; height: number }>;
  playBounds: Rect;
  launchPosition: Vector2;
  scoringZone: Rect;
  ballRadius: number;
  scale: Vector2;
  backAnchor: Vector2;
  scoreAnchor: Vector2;
}>;

const validatedRoomPlayArea = createNormalizedRect(
  { x: 0, y: 0.07, width: 0.62, height: 0.69 },
  ['basketballRoomPlayArea'],
);

if (!validatedRoomPlayArea.ok) {
  throw new Error('Invalid basketball room play area.');
}

/**
 * The virtual court is aligned with the floor and the hoop already painted into
 * the storeroom artwork. All rendered basketball geometry derives from this
 * normalized room rectangle through the shared scene transform.
 */
export const BASKETBALL_ROOM_PLAY_AREA: NormalizedRect =
  validatedRoomPlayArea.value;

const ROOM_ANCHORS = Object.freeze({
  back: Object.freeze({ x: 0.025, y: 0.045 }),
  score: Object.freeze({ x: 0.7, y: 0.08 }),
});

const freezeVector = (value: Vector2): Vector2 =>
  Object.freeze({ x: value.x, y: value.y });

const freezeRect = (value: Rect): Rect =>
  Object.freeze({
    x: value.x,
    y: value.y,
    width: value.width,
    height: value.height,
  });

export const projectBasketballCourtPoint = (
  projection: Pick<BasketballRoomProjection, 'playBounds' | 'scale'>,
  config: BasketballConfig,
  point: Vector2,
): Vector2 =>
  freezeVector({
    x:
      projection.playBounds.x +
      (point.x - config.playBounds.x) * projection.scale.x,
    y:
      projection.playBounds.y +
      (point.y - config.playBounds.y) * projection.scale.y,
  });

export const unprojectBasketballCourtPoint = (
  projection: Pick<BasketballRoomProjection, 'playBounds' | 'scale'>,
  config: BasketballConfig,
  point: Vector2,
): Vector2 =>
  freezeVector({
    x:
      config.playBounds.x +
      (point.x - projection.playBounds.x) / projection.scale.x,
    y:
      config.playBounds.y +
      (point.y - projection.playBounds.y) / projection.scale.y,
  });

const projectCourtRect = (
  projection: Pick<BasketballRoomProjection, 'playBounds' | 'scale'>,
  config: BasketballConfig,
  rect: Rect,
): Rect => {
  const topLeft = projectBasketballCourtPoint(projection, config, rect);
  const bottomRight = projectBasketballCourtPoint(projection, config, {
    x: rect.x + rect.width,
    y: rect.y + rect.height,
  });

  return freezeRect({
    x: topLeft.x,
    y: topLeft.y,
    width: bottomRight.x - topLeft.x,
    height: bottomRight.y - topLeft.y,
  });
};

export const projectBasketballRoom = (
  transform: SceneViewportTransform,
  config: BasketballConfig,
): BasketballRoomProjection => {
  const playBounds = projectSceneRect(transform, BASKETBALL_ROOM_PLAY_AREA);
  const scale = freezeVector({
    x: playBounds.width / config.playBounds.width,
    y: playBounds.height / config.playBounds.height,
  });
  const baseProjection = { playBounds, scale };

  return Object.freeze({
    viewport: Object.freeze({ ...transform.viewport }),
    playBounds: freezeRect(playBounds),
    launchPosition: projectBasketballCourtPoint(
      baseProjection,
      config,
      config.launchPosition,
    ),
    scoringZone: projectCourtRect(baseProjection, config, config.scoringZone),
    ballRadius: config.ballRadius * Math.min(scale.x, scale.y),
    scale,
    backAnchor: projectScenePoint(transform, ROOM_ANCHORS.back),
    scoreAnchor: projectScenePoint(transform, ROOM_ANCHORS.score),
  });
};
