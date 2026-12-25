import {
  createHttpsUrl,
  createIdentifier,
  err,
  isRecord,
  ok,
  validateContentStatus,
  validateNonEmptyString,
  validationIssue,
  type ContentStatus,
  type HttpsUrl,
  type Identifier,
  type ValidationIssue,
  type ValidationResult,
} from '../../shared/model';
import type { ArcadeGameId } from '../../scene/model/sceneTypes';

export type GameId = Identifier<'Game'>;
export type GameAuthorship = 'user-created' | 'external';

export type GameDestination = Readonly<{ label: string; href: HttpsUrl }>;

export type GameEntry = Readonly<{
  id: GameId;
  status: ContentStatus;
  authorship: GameAuthorship;
  title: string;
  summary: string;
  /** Plays inside the cabinet screen. Entries without it are listed only. */
  play?: ArcadeGameId;
  destination?: GameDestination;
}>;

const ARCADE_GAME_IDS: readonly ArcadeGameId[] = ['snake', 'breakout', 'bat'];

const validatePlay = (
  value: unknown,
  path: readonly (string | number)[],
): ValidationResult<ArcadeGameId | undefined> =>
  value === undefined
    ? ok(undefined)
    : ARCADE_GAME_IDS.includes(value as ArcadeGameId)
      ? ok(value as ArcadeGameId)
      : err([validationIssue('unsupported-game', path, 'Game must be one of the built-in arcade games.', value)]);

const validateAuthorship = (
  value: unknown,
  path: readonly (string | number)[],
): ValidationResult<GameAuthorship> =>
  value === 'user-created' || value === 'external'
    ? ok(value)
    : err([validationIssue('unsupported-authorship', path, 'Game authorship must be user-created or external.', value)]);

const validateDestination = (
  value: unknown,
  path: readonly (string | number)[],
): ValidationResult<GameDestination | undefined> => {
  if (value === undefined) return ok(undefined);
  if (!isRecord(value)) {
    return err([validationIssue('expected-object', path, 'Game destination must be an object.', value)]);
  }

  const label = validateNonEmptyString(value.label, [...path, 'label']);
  const href = createHttpsUrl(value.href, [...path, 'href']);
  if (!label.ok || !href.ok) {
    return err([
      ...(!label.ok ? label.error : []),
      ...(!href.ok ? href.error : []),
    ]);
  }

  return ok(Object.freeze({ label: label.value, href: href.value }));
};

const validateGameEntry = (
  value: unknown,
  path: readonly (string | number)[],
): ValidationResult<GameEntry> => {
  if (!isRecord(value)) {
    return err([validationIssue('expected-object', path, 'Game entry must be an object.', value)]);
  }

  const id = typeof value.id === 'string'
    ? createIdentifier(value.id, 'Game', [...path, 'id'])
    : err([validationIssue('empty-identifier', [...path, 'id'], 'Game identifier must be a nonempty string.', value.id)]);
  const status = validateContentStatus(value.status, [...path, 'status']);
  const authorship = validateAuthorship(value.authorship, [...path, 'authorship']);
  const title = validateNonEmptyString(value.title, [...path, 'title']);
  const summary = validateNonEmptyString(value.summary, [...path, 'summary']);
  const destination = validateDestination(value.destination, [...path, 'destination']);
  const play = validatePlay(value.play, [...path, 'play']);
  const issues: ValidationIssue[] = [];

  for (const result of [id, status, authorship, title, summary, destination, play]) {
    if (!result.ok) issues.push(...result.error);
  }

  if (issues.length > 0 || !id.ok || !status.ok || !authorship.ok || !title.ok || !summary.ok || !destination.ok || !play.ok) return err(issues);

  const base = {
    id: id.value,
    status: status.value,
    authorship: authorship.value,
    title: title.value,
    summary: summary.value,
    ...(play.value === undefined ? {} : { play: play.value }),
  };

  return ok(destination.value === undefined
    ? Object.freeze(base)
    : Object.freeze({ ...base, destination: destination.value }));
};

export const validateGameRegistry = (value: unknown): ValidationResult<readonly GameEntry[]> => {
  if (!Array.isArray(value)) {
    return err([validationIssue('expected-array', ['games'], 'Game registry must be an array.', value)]);
  }

  const entries: GameEntry[] = [];
  const issues: ValidationIssue[] = [];
  const identifiers = new Set<string>();

  value.forEach((candidate, index) => {
    const result = validateGameEntry(candidate, ['games', index]);
    if (!result.ok) {
      issues.push(...result.error);
      return;
    }
    if (identifiers.has(result.value.id)) {
      issues.push(validationIssue('duplicate-identifier', ['games', index, 'id'], 'Game identifiers must be unique.', result.value.id));
      return;
    }
    identifiers.add(result.value.id);
    entries.push(result.value);
  });

  return issues.length > 0 ? err(issues) : ok(Object.freeze(entries));
};

const validation = validateGameRegistry([
  {
    id: 'snake',
    status: 'final',
    authorship: 'user-created',
    title: 'Snake',
    summary: 'Eat the food to grow longer. Avoid the walls and your own tail. The snake speeds up as it grows.',
    play: 'snake',
  },
  {
    id: 'breakout',
    status: 'final',
    authorship: 'user-created',
    title: 'Breakout',
    summary: 'Bounce the ball off your paddle to break every brick. You have three lives, and each new wall is faster.',
    play: 'breakout',
  },
  {
    id: 'basement-bat',
    status: 'final',
    authorship: 'user-created',
    title: 'Basement Bat',
    summary: 'Flap to keep the bat in the air and fly it through the gaps between the pipes.',
    play: 'bat',
  },
]);

if (!validation.ok) throw new Error(`Invalid game registry: ${JSON.stringify(validation.error)}`);

export const gameRegistry: readonly GameEntry[] = validation.value;
