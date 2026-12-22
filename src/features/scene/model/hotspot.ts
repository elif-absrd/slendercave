import {
  createHotspotId,
  createNormalizedRect,
  err,
  isRecord,
  ok,
  validateNonEmptyString,
  validationIssue,
  type HotspotId,
  type NormalizedRect,
  type ValidationIssue,
  type ValidationResult,
} from '../../shared/model';

export type HotspotAvailability = 'available' | 'placeholder' | 'disabled';

export type HotspotTarget =
  | Readonly<{ kind: 'open-character' }>
  | Readonly<{ kind: 'focus-projects'; viewId: 'monitor' }>
  | Readonly<{ kind: 'focus-arcade'; viewId: 'arcade-screen' }>
  | Readonly<{ kind: 'open-basketball' }>
  | Readonly<{ kind: 'open-placeholder'; messageKey: string }>;

export type HotspotDefinition = Readonly<{
  id: HotspotId;
  label: string;
  bounds: NormalizedRect;
  target: HotspotTarget;
  availability: HotspotAvailability;
}>;

const validateTarget = (
  value: unknown,
  path: readonly (string | number)[],
): ValidationResult<HotspotTarget> => {
  if (!isRecord(value) || typeof value.kind !== 'string') {
    return err([
      validationIssue(
        'unsupported-hotspot-target',
        path,
        'Hotspot target must have a supported action kind.',
        value,
      ),
    ]);
  }

  switch (value.kind) {
    case 'open-character':
    case 'open-basketball':
      return ok(Object.freeze({ kind: value.kind }));
    case 'focus-projects':
      return value.viewId === 'monitor'
        ? ok(Object.freeze({ kind: value.kind, viewId: value.viewId }))
        : err([
            validationIssue(
              'unsupported-focused-view',
              [...path, 'viewId'],
              'Project hotspots must focus the monitor view.',
              value.viewId,
            ),
          ]);
    case 'focus-arcade':
      return value.viewId === 'arcade-screen'
        ? ok(Object.freeze({ kind: value.kind, viewId: value.viewId }))
        : err([
            validationIssue(
              'unsupported-focused-view',
              [...path, 'viewId'],
              'Arcade hotspots must focus the arcade-screen view.',
              value.viewId,
            ),
          ]);
    case 'open-placeholder': {
      const messageKey = validateNonEmptyString(value.messageKey, [...path, 'messageKey']);
      return messageKey.ok
        ? ok(Object.freeze({ kind: value.kind, messageKey: messageKey.value }))
        : messageKey;
    }
    default:
      return err([
        validationIssue(
          'unsupported-hotspot-target',
          [...path, 'kind'],
          'Hotspot target action is not supported.',
          value.kind,
        ),
      ]);
  }
};

const validateAvailability = (
  value: unknown,
  path: readonly (string | number)[],
): ValidationResult<HotspotAvailability> =>
  value === 'available' || value === 'placeholder' || value === 'disabled'
    ? ok(value)
    : err([
        validationIssue(
          'unsupported-availability',
          path,
          'Availability must be available, placeholder, or disabled.',
          value,
        ),
      ]);

export const validateHotspotDefinition = (
  value: unknown,
  path: readonly (string | number)[] = ['hotspot'],
): ValidationResult<HotspotDefinition> => {
  if (!isRecord(value)) {
    return err([
      validationIssue('expected-object', path, 'Hotspot must be an object.', value),
    ]);
  }

  const issues: ValidationIssue[] = [];
  const id =
    typeof value.id === 'string'
      ? createHotspotId(value.id, [...path, 'id'])
      : err([
          validationIssue(
            'empty-identifier',
            [...path, 'id'],
            'Hotspot identifier must be a nonempty string.',
            value.id,
          ),
        ]);
  const label = validateNonEmptyString(value.label, [...path, 'label']);
  const bounds = isRecord(value.bounds)
    ? createNormalizedRect(
        {
          x: value.bounds.x as number,
          y: value.bounds.y as number,
          width: value.bounds.width as number,
          height: value.bounds.height as number,
        },
        [...path, 'bounds'],
      )
    : err([
        validationIssue(
          'expected-object',
          [...path, 'bounds'],
          'Hotspot bounds must be an object.',
          value.bounds,
        ),
      ]);
  const target = validateTarget(value.target, [...path, 'target']);
  const availability = validateAvailability(value.availability, [...path, 'availability']);

  for (const result of [id, label, bounds, target, availability]) {
    if (!result.ok) {
      issues.push(...result.error);
    }
  }

  if (
    availability.ok &&
    availability.value === 'placeholder' &&
    target.ok &&
    target.value.kind !== 'open-placeholder'
  ) {
    issues.push(
      validationIssue(
        'placeholder-target-required',
        [...path, 'target'],
        'Placeholder hotspots must use an open-placeholder target.',
        value.target,
      ),
    );
  }

  if (issues.length > 0 || !id.ok || !label.ok || !bounds.ok || !target.ok || !availability.ok) {
    return err(issues);
  }

  return ok(
    Object.freeze({
      id: id.value,
      label: label.value,
      bounds: Object.freeze(bounds.value),
      target: target.value,
      availability: availability.value,
    }),
  );
};

export const validateHotspotRegistry = (
  value: unknown,
): ValidationResult<readonly HotspotDefinition[]> => {
  if (!Array.isArray(value)) {
    return err([
      validationIssue('expected-array', ['hotspots'], 'Hotspot registry must be an array.', value),
    ]);
  }

  const definitions: HotspotDefinition[] = [];
  const issues: ValidationIssue[] = [];
  const identifiers = new Set<string>();

  value.forEach((candidate, index) => {
    const result = validateHotspotDefinition(candidate, ['hotspots', index]);
    if (!result.ok) {
      issues.push(...result.error);
      return;
    }

    if (identifiers.has(result.value.id)) {
      issues.push(
        validationIssue(
          'duplicate-identifier',
          ['hotspots', index, 'id'],
          'Hotspot identifiers must be unique.',
          result.value.id,
        ),
      );
      return;
    }

    identifiers.add(result.value.id);
    definitions.push(result.value);
  });

  return issues.length > 0 ? err(issues) : ok(Object.freeze(definitions));
};
