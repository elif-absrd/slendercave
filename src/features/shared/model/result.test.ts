import { describe, expect, it, vi } from 'vitest';

import { andThen, err, isErr, isOk, mapError, mapResult, matchResult, ok } from './result';

describe('Result helpers', () => {
  it('narrows successful and failed results by their discriminator', () => {
    const success = ok(42);
    const failure = err('invalid');

    expect(isOk(success)).toBe(true);
    expect(isErr(success)).toBe(false);
    expect(isOk(failure)).toBe(false);
    expect(isErr(failure)).toBe(true);
  });

  it('maps only the active branch', () => {
    const valueTransform = vi.fn((value: number) => value * 2);
    const errorTransform = vi.fn((error: string) => error.toUpperCase());

    expect(mapResult(ok(3), valueTransform)).toEqual(ok(6));
    expect(mapResult(err('invalid'), valueTransform)).toEqual(err('invalid'));
    expect(mapError(err('invalid'), errorTransform)).toEqual(err('INVALID'));
    expect(mapError(ok(3), errorTransform)).toEqual(ok(3));
    expect(valueTransform).toHaveBeenCalledOnce();
    expect(errorTransform).toHaveBeenCalledOnce();
  });

  it('chains successful results without invoking a transform for failures', () => {
    const transform = vi.fn((value: number) =>
      value > 0 ? ok(value.toString()) : err('not-positive'),
    );

    expect(andThen(ok(2), transform)).toEqual(ok('2'));
    expect(andThen(err('initial-error'), transform)).toEqual(err('initial-error'));
    expect(transform).toHaveBeenCalledOnce();
  });

  it('matches exactly one result branch', () => {
    const handlers = {
      ok: (value: number) => `value:${value}`,
      err: (error: string) => `error:${error}`,
    };

    expect(matchResult(ok(7), handlers)).toBe('value:7');
    expect(matchResult(err('invalid'), handlers)).toBe('error:invalid');
  });
});
