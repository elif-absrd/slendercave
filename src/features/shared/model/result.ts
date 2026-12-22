export type Ok<T> = Readonly<{
  ok: true;
  value: T;
}>;

export type Err<E> = Readonly<{
  ok: false;
  error: E;
}>;

export type Result<T, E> = Ok<T> | Err<E>;

export const ok = <T>(value: T): Ok<T> => ({ ok: true, value });

export const err = <E>(error: E): Err<E> => ({ ok: false, error });

export const isOk = <T, E>(result: Result<T, E>): result is Ok<T> => result.ok;

export const isErr = <T, E>(result: Result<T, E>): result is Err<E> => !result.ok;

export const mapResult = <T, E, U>(
  result: Result<T, E>,
  transform: (value: T) => U,
): Result<U, E> => (isOk(result) ? ok(transform(result.value)) : result);

export const mapError = <T, E, F>(
  result: Result<T, E>,
  transform: (error: E) => F,
): Result<T, F> => (isErr(result) ? err(transform(result.error)) : result);

export const andThen = <T, E, U>(
  result: Result<T, E>,
  transform: (value: T) => Result<U, E>,
): Result<U, E> => (isOk(result) ? transform(result.value) : result);

export const matchResult = <T, E, U>(
  result: Result<T, E>,
  handlers: Readonly<{
    ok: (value: T) => U;
    err: (error: E) => U;
  }>,
): U => (isOk(result) ? handlers.ok(result.value) : handlers.err(result.error));
