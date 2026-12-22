import { err, ok, type Result } from './result';

declare const brand: unique symbol;

export type Brand<Value, Name extends string> = Value & {
  readonly [brand]: Name;
};

export type ValidationPathSegment = string | number;

export type ValidationIssue<Code extends string = string> = Readonly<{
  code: Code;
  path: readonly ValidationPathSegment[];
  message: string;
  received?: unknown;
}>;

export type ValidationResult<T> = Result<T, readonly ValidationIssue[]>;

export type Normalized = Brand<number, 'Normalized0To1'>;

export type Vector2 = Readonly<{
  x: number;
  y: number;
}>;

export type Rect = Readonly<{
  x: number;
  y: number;
  width: number;
  height: number;
}>;

export type NormalizedRect = Readonly<{
  x: Normalized;
  y: Normalized;
  width: Normalized;
  height: Normalized;
}>;

export type Identifier<Kind extends string> = Brand<string, `${Kind}Id`>;
export type HotspotId = Identifier<'Hotspot'>;
export type ManualLayerId = Identifier<'ManualLayer'>;
export type SessionId = Identifier<'Session'>;
export type ShotId = Identifier<'Shot'>;

export type RectInput = Readonly<{
  x: number;
  y: number;
  width: number;
  height: number;
}>;

const issue = (
  code: string,
  path: readonly ValidationPathSegment[],
  message: string,
  received: unknown,
): ValidationIssue => ({ code, path, message, received });

const finiteIssue = (
  path: readonly ValidationPathSegment[],
  received: unknown,
): ValidationIssue => issue('not-finite', path, 'Value must be a finite number.', received);

export const createNormalized = (
  value: number,
  path: readonly ValidationPathSegment[] = ['value'],
): ValidationResult<Normalized> => {
  if (!Number.isFinite(value)) {
    return err([finiteIssue(path, value)]);
  }

  if (value < 0 || value > 1) {
    return err([
      issue('out-of-range', path, 'Value must be between 0 and 1 inclusive.', value),
    ]);
  }

  return ok(value as Normalized);
};

export const createVector2 = (
  value: Vector2,
  path: readonly ValidationPathSegment[] = ['vector'],
): ValidationResult<Vector2> => {
  const issues: ValidationIssue[] = [];

  if (!Number.isFinite(value.x)) {
    issues.push(finiteIssue([...path, 'x'], value.x));
  }

  if (!Number.isFinite(value.y)) {
    issues.push(finiteIssue([...path, 'y'], value.y));
  }

  return issues.length > 0 ? err(issues) : ok({ x: value.x, y: value.y });
};

export const createRect = (
  value: RectInput,
  path: readonly ValidationPathSegment[] = ['rect'],
): ValidationResult<Rect> => {
  const issues: ValidationIssue[] = [];
  const fields = ['x', 'y', 'width', 'height'] as const;

  for (const field of fields) {
    if (!Number.isFinite(value[field])) {
      issues.push(finiteIssue([...path, field], value[field]));
    }
  }

  if (Number.isFinite(value.width) && value.width <= 0) {
    issues.push(
      issue('must-be-positive', [...path, 'width'], 'Width must be greater than zero.', value.width),
    );
  }

  if (Number.isFinite(value.height) && value.height <= 0) {
    issues.push(
      issue(
        'must-be-positive',
        [...path, 'height'],
        'Height must be greater than zero.',
        value.height,
      ),
    );
  }

  return issues.length > 0
    ? err(issues)
    : ok({ x: value.x, y: value.y, width: value.width, height: value.height });
};

export const createNormalizedRect = (
  value: RectInput,
  path: readonly ValidationPathSegment[] = ['rect'],
): ValidationResult<NormalizedRect> => {
  const issues: ValidationIssue[] = [];
  const fields = ['x', 'y', 'width', 'height'] as const;

  for (const field of fields) {
    const fieldResult = createNormalized(value[field], [...path, field]);
    if (!fieldResult.ok) {
      issues.push(...fieldResult.error);
    }
  }

  if (Number.isFinite(value.width) && value.width <= 0) {
    issues.push(
      issue('must-be-positive', [...path, 'width'], 'Width must be greater than zero.', value.width),
    );
  }

  if (Number.isFinite(value.height) && value.height <= 0) {
    issues.push(
      issue(
        'must-be-positive',
        [...path, 'height'],
        'Height must be greater than zero.',
        value.height,
      ),
    );
  }

  if (
    Number.isFinite(value.x) &&
    Number.isFinite(value.width) &&
    value.x >= 0 &&
    value.width > 0 &&
    value.x + value.width > 1
  ) {
    issues.push(
      issue(
        'outside-normalized-space',
        path,
        'Rectangle must not extend beyond the normalized horizontal boundary.',
        value,
      ),
    );
  }

  if (
    Number.isFinite(value.y) &&
    Number.isFinite(value.height) &&
    value.y >= 0 &&
    value.height > 0 &&
    value.y + value.height > 1
  ) {
    issues.push(
      issue(
        'outside-normalized-space',
        path,
        'Rectangle must not extend beyond the normalized vertical boundary.',
        value,
      ),
    );
  }

  return issues.length > 0
    ? err(issues)
    : ok({
        x: value.x as Normalized,
        y: value.y as Normalized,
        width: value.width as Normalized,
        height: value.height as Normalized,
      });
};

export const createIdentifier = <Kind extends string>(
  value: string,
  kind: Kind,
  path: readonly ValidationPathSegment[] = ['id'],
): ValidationResult<Identifier<Kind>> => {
  const normalizedValue = value.trim();

  if (normalizedValue.length === 0) {
    return err([
      issue('empty-identifier', path, `${kind} identifier must not be empty.`, value),
    ]);
  }

  return ok(normalizedValue as Identifier<Kind>);
};

export const createHotspotId = (
  value: string,
  path: readonly ValidationPathSegment[] = ['id'],
): ValidationResult<HotspotId> => createIdentifier(value, 'Hotspot', path);
