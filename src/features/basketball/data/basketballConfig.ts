import {
  createRect,
  createVector2,
  err,
  ok,
  type Rect,
  type ValidationIssue,
  type ValidationPathSegment,
  type ValidationResult,
  type Vector2,
} from '../../shared/model';

export type BasketballConfig = Readonly<{
  launchPosition: Vector2;
  playBounds: Rect;
  launchArea: Rect;
  scoringZone: Rect;
  ballRadius: number;
  maximumLaunchForce: number;
  maximumDragDistance: number;
  minimumDragDistance: number;
  gravity: Vector2;
  trajectoryStepSeconds: number;
  trajectorySampleCount: number;
  restSpeedThreshold: number;
  restDwellMs: number;
}>;

export type BasketballConfigInput = BasketballConfig;

const issue = (
  code: string,
  path: readonly ValidationPathSegment[],
  message: string,
  received: unknown,
): ValidationIssue => ({ code, path, message, received });

const containsPoint = (rect: Rect, point: Vector2): boolean =>
  point.x >= rect.x &&
  point.x <= rect.x + rect.width &&
  point.y >= rect.y &&
  point.y <= rect.y + rect.height;

const containsRect = (outer: Rect, inner: Rect): boolean =>
  inner.x >= outer.x &&
  inner.y >= outer.y &&
  inner.x + inner.width <= outer.x + outer.width &&
  inner.y + inner.height <= outer.y + outer.height;

const containsCircle = (rect: Rect, center: Vector2, radius: number): boolean =>
  center.x - radius >= rect.x &&
  center.x + radius <= rect.x + rect.width &&
  center.y - radius >= rect.y &&
  center.y + radius <= rect.y + rect.height;

const validateNonNegative = (
  value: number,
  path: readonly ValidationPathSegment[],
  label: string,
  issues: ValidationIssue[],
): void => {
  if (!Number.isFinite(value)) {
    issues.push(issue('not-finite', path, `${label} must be finite.`, value));
  } else if (value < 0) {
    issues.push(issue('must-be-nonnegative', path, `${label} must not be negative.`, value));
  }
};

const validatePositive = (
  value: number,
  path: readonly ValidationPathSegment[],
  label: string,
  issues: ValidationIssue[],
): void => {
  if (!Number.isFinite(value)) {
    issues.push(issue('not-finite', path, `${label} must be finite.`, value));
  } else if (value <= 0) {
    issues.push(issue('must-be-positive', path, `${label} must be greater than zero.`, value));
  }
};

export const createBasketballConfig = (
  input: BasketballConfigInput,
): ValidationResult<BasketballConfig> => {
  const issues: ValidationIssue[] = [];
  const launchPosition = createVector2(input.launchPosition, ['launchPosition']);
  const gravity = createVector2(input.gravity, ['gravity']);
  const playBounds = createRect(input.playBounds, ['playBounds']);
  const launchArea = createRect(input.launchArea, ['launchArea']);
  const scoringZone = createRect(input.scoringZone, ['scoringZone']);

  for (const result of [launchPosition, gravity, playBounds, launchArea, scoringZone]) {
    if (!result.ok) {
      issues.push(...result.error);
    }
  }

  validatePositive(input.ballRadius, ['ballRadius'], 'Ball radius', issues);
  validatePositive(
    input.maximumLaunchForce,
    ['maximumLaunchForce'],
    'Maximum launch force',
    issues,
  );
  validatePositive(
    input.maximumDragDistance,
    ['maximumDragDistance'],
    'Maximum drag distance',
    issues,
  );
  validateNonNegative(
    input.minimumDragDistance,
    ['minimumDragDistance'],
    'Minimum drag distance',
    issues,
  );
  validatePositive(
    input.trajectoryStepSeconds,
    ['trajectoryStepSeconds'],
    'Trajectory step duration',
    issues,
  );
  validateNonNegative(
    input.restSpeedThreshold,
    ['restSpeedThreshold'],
    'Rest speed threshold',
    issues,
  );
  validateNonNegative(input.restDwellMs, ['restDwellMs'], 'Rest dwell duration', issues);

  if (
    !Number.isFinite(input.trajectorySampleCount) ||
    !Number.isInteger(input.trajectorySampleCount) ||
    input.trajectorySampleCount <= 0
  ) {
    issues.push(
      issue(
        'invalid-sample-count',
        ['trajectorySampleCount'],
        'Trajectory sample count must be a positive integer.',
        input.trajectorySampleCount,
      ),
    );
  }

  if (
    Number.isFinite(input.minimumDragDistance) &&
    Number.isFinite(input.maximumDragDistance) &&
    input.minimumDragDistance > input.maximumDragDistance
  ) {
    issues.push(
      issue(
        'invalid-drag-range',
        ['minimumDragDistance'],
        'Minimum drag distance must not exceed maximum drag distance.',
        input.minimumDragDistance,
      ),
    );
  }

  if (playBounds.ok && launchArea.ok && !containsRect(playBounds.value, launchArea.value)) {
    issues.push(
      issue(
        'launch-area-outside-play-bounds',
        ['launchArea'],
        'Launch area must be contained by the play bounds.',
        input.launchArea,
      ),
    );
  }

  if (playBounds.ok && scoringZone.ok && !containsRect(playBounds.value, scoringZone.value)) {
    issues.push(
      issue(
        'scoring-zone-outside-play-bounds',
        ['scoringZone'],
        'Scoring zone must be contained by the play bounds.',
        input.scoringZone,
      ),
    );
  }

  if (
    launchPosition.ok &&
    playBounds.ok &&
    !containsPoint(playBounds.value, launchPosition.value)
  ) {
    issues.push(
      issue(
        'launch-position-outside-play-bounds',
        ['launchPosition'],
        'Launch position must be inside the play bounds.',
        input.launchPosition,
      ),
    );
  }

  if (
    launchPosition.ok &&
    playBounds.ok &&
    Number.isFinite(input.ballRadius) &&
    input.ballRadius > 0 &&
    !containsCircle(playBounds.value, launchPosition.value, input.ballRadius)
  ) {
    issues.push(
      issue(
        'launch-ball-outside-play-bounds',
        ['launchPosition'],
        'The ball at the launch position must be contained by the play bounds.',
        input.launchPosition,
      ),
    );
  }

  if (
    launchPosition.ok &&
    launchArea.ok &&
    !containsPoint(launchArea.value, launchPosition.value)
  ) {
    issues.push(
      issue(
        'launch-position-outside-launch-area',
        ['launchPosition'],
        'Launch position must be inside the launch area.',
        input.launchPosition,
      ),
    );
  }

  if (
    issues.length > 0 ||
    !launchPosition.ok ||
    !gravity.ok ||
    !playBounds.ok ||
    !launchArea.ok ||
    !scoringZone.ok
  ) {
    return err(issues);
  }

  return ok(
    Object.freeze({
      launchPosition: Object.freeze(launchPosition.value),
      playBounds: Object.freeze(playBounds.value),
      launchArea: Object.freeze(launchArea.value),
      scoringZone: Object.freeze(scoringZone.value),
      ballRadius: input.ballRadius,
      maximumLaunchForce: input.maximumLaunchForce,
      maximumDragDistance: input.maximumDragDistance,
      minimumDragDistance: input.minimumDragDistance,
      gravity: Object.freeze(gravity.value),
      trajectoryStepSeconds: input.trajectoryStepSeconds,
      trajectorySampleCount: input.trajectorySampleCount,
      restSpeedThreshold: input.restSpeedThreshold,
      restDwellMs: input.restDwellMs,
    }),
  );
};

const initialConfig = createBasketballConfig({
  launchPosition: { x: 120, y: 430 },
  playBounds: { x: 0, y: 0, width: 800, height: 500 },
  launchArea: { x: 70, y: 360, width: 130, height: 120 },
  scoringZone: { x: 615, y: 160, width: 70, height: 35 },
  ballRadius: 18,
  maximumLaunchForce: 0.04,
  maximumDragDistance: 180,
  minimumDragDistance: 10,
  gravity: { x: 0, y: 0.98 },
  trajectoryStepSeconds: 0.12,
  trajectorySampleCount: 12,
  restSpeedThreshold: 0.15,
  restDwellMs: 800,
});

if (!initialConfig.ok) {
  throw new Error(
    `Invalid initial basketball configuration: ${initialConfig.error
      .map(({ path, message }) => `${path.join('.')}: ${message}`)
      .join('; ')}`,
  );
}

export const basketballConfig = initialConfig.value;
