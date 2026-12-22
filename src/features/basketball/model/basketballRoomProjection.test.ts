import { describe, expect, it } from 'vitest';

import { basketballConfig } from '../data/basketballConfig';
import { createSceneViewportTransform } from '../../scene/model/viewportTransform';
import {
  projectBasketballCourtPoint,
  projectBasketballRoom,
  unprojectBasketballCourtPoint,
} from './basketballRoomProjection';

describe('basketball room projection', () => {
  it('projects the court, launch point, scoring zone, and score through the scene transform', () => {
    const transform = createSceneViewportTransform({
      viewport: { width: 1000, height: 500 },
      sourceSize: { width: 1000, height: 500 },
    });

    const projection = projectBasketballRoom(transform, basketballConfig);

    expect(projection.viewport).toEqual({ width: 1000, height: 500 });
    expect(projection.playBounds).toEqual({
      x: 0,
      y: 35,
      width: 620,
      height: 345,
    });
    expect(projection.launchPosition.x).toBeCloseTo(93);
    expect(projection.launchPosition.y).toBeCloseTo(331.7);
    expect(projection.scoringZone.x).toBeCloseTo(476.625);
    expect(projection.scoringZone.y).toBeCloseTo(145.4);
    expect(projection.scoreAnchor).toEqual({ x: 700, y: 40 });
  });

  it('round-trips finite court points through the projected room geometry', () => {
    const transform = createSceneViewportTransform({
      viewport: { width: 835, height: 470 },
      sourceSize: { width: 1672, height: 941 },
    });
    const projection = projectBasketballRoom(transform, basketballConfig);
    const courtPoint = { x: 347.25, y: 219.75 };

    const projected = projectBasketballCourtPoint(
      projection,
      basketballConfig,
      courtPoint,
    );

    expect(
      unprojectBasketballCourtPoint(projection, basketballConfig, projected),
    ).toEqual(expect.objectContaining({
      x: expect.closeTo(courtPoint.x, 10),
      y: expect.closeTo(courtPoint.y, 10),
    }));
  });
});
