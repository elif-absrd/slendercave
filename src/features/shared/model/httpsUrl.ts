import { err, ok } from './result';
import type { Brand, ValidationResult } from './primitives';

export type HttpsUrl = Brand<string, 'HttpsUrl'>;

export const createHttpsUrl = (
  value: unknown,
  path: readonly (string | number)[] = ['url'],
): ValidationResult<HttpsUrl> => {
  if (typeof value !== 'string' || value.trim().length === 0) {
    return err([
      {
        code: 'invalid-url',
        path,
        message: 'External destination must be a nonempty absolute URL.',
        received: value,
      },
    ]);
  }

  const trimmedValue = value.trim();
  let parsed: URL;

  try {
    parsed = new URL(trimmedValue);
  } catch {
    return err([
      {
        code: 'invalid-url',
        path,
        message: 'External destination must be a valid absolute URL.',
        received: value,
      },
    ]);
  }

  if (parsed.protocol !== 'https:') {
    return err([
      {
        code: 'unsupported-url-scheme',
        path,
        message: 'External destination must use the HTTPS scheme.',
        received: value,
      },
    ]);
  }

  return ok(trimmedValue as HttpsUrl);
};
