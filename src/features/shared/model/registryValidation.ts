import { err, ok } from './result';
import type { ValidationIssue, ValidationResult } from './primitives';

export type ContentStatus = 'final' | 'placeholder';

export type UnknownRecord = Readonly<{
  [key: string]: unknown;
  about?: unknown;
  authorship?: unknown;
  availability?: unknown;
  body?: unknown;
  bounds?: unknown;
  destination?: unknown;
  groups?: unknown;
  heading?: unknown;
  height?: unknown;
  href?: unknown;
  id?: unknown;
  kind?: unknown;
  label?: unknown;
  links?: unknown;
  messageKey?: unknown;
  play?: unknown;
  skills?: unknown;
  status?: unknown;
  summary?: unknown;
  target?: unknown;
  technologies?: unknown;
  title?: unknown;
  viewId?: unknown;
  width?: unknown;
  x?: unknown;
  y?: unknown;
}>;

export const isRecord = (value: unknown): value is UnknownRecord =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

export const validationIssue = (
  code: string,
  path: readonly (string | number)[],
  message: string,
  received: unknown,
): ValidationIssue => ({ code, path, message, received });

export const validateNonEmptyString = (
  value: unknown,
  path: readonly (string | number)[],
): ValidationResult<string> => {
  if (typeof value !== 'string' || value.trim().length === 0) {
    return err([
      validationIssue('empty-string', path, 'Value must be a nonempty string.', value),
    ]);
  }

  return ok(value.trim());
};

export const validateContentStatus = (
  value: unknown,
  path: readonly (string | number)[],
): ValidationResult<ContentStatus> =>
  value === 'final' || value === 'placeholder'
    ? ok(value)
    : err([
        validationIssue(
          'unsupported-content-status',
          path,
          'Content status must be final or placeholder.',
          value,
        ),
      ]);

export const validateNonEmptyStringArray = (
  value: unknown,
  path: readonly (string | number)[],
): ValidationResult<readonly string[]> => {
  if (!Array.isArray(value)) {
    return err([
      validationIssue('expected-array', path, 'Value must be an array.', value),
    ]);
  }

  const values: string[] = [];
  const issues: ValidationIssue[] = [];

  value.forEach((item, index) => {
    const result = validateNonEmptyString(item, [...path, index]);
    if (result.ok) {
      values.push(result.value);
    } else {
      issues.push(...result.error);
    }
  });

  return issues.length > 0 ? err(issues) : ok(Object.freeze(values));
};
