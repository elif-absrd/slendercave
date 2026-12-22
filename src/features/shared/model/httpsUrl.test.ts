import { describe, expect, it } from 'vitest';

import { createHttpsUrl } from './httpsUrl';

describe('createHttpsUrl', () => {
  it('accepts absolute HTTPS destinations and trims surrounding whitespace', () => {
    expect(createHttpsUrl('  https://example.com/work  ')).toEqual({
      ok: true,
      value: 'https://example.com/work',
    });
  });

  it.each(['javascript:alert(1)', 'data:text/html,unsafe', 'http://example.com']) (
    'rejects the unsupported external destination %s',
    (href) => {
      const result = createHttpsUrl(href);

      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.error[0]?.code).toBe('unsupported-url-scheme');
    },
  );

  it('rejects relative and malformed destinations', () => {
    expect(createHttpsUrl('/projects').ok).toBe(false);
    expect(createHttpsUrl('not a URL').ok).toBe(false);
  });
});
