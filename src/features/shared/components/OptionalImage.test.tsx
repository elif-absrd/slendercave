import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { OptionalImage } from './OptionalImage';

describe('OptionalImage', () => {
  it.each([
    ['content-image' as const, 'This optional content image is unavailable.'],
    ['game-thumbnail' as const, 'This optional game thumbnail is unavailable.'],
  ])('keeps a failed %s local and preserves sibling content', (kind, message) => {
    render(
      <article>
        <h2>Unaffected entry</h2>
        <OptionalImage src="/missing.png" alt="Optional preview" kind={kind} />
        <a href="https://example.com">Open entry</a>
      </article>,
    );

    fireEvent.error(screen.getByRole('img', { name: 'Optional preview' }));

    expect(screen.queryByRole('img')).not.toBeInTheDocument();
    expect(screen.getByRole('status', { name: 'Optional preview' })).toHaveTextContent(message);
    expect(screen.getByRole('heading', { name: 'Unaffected entry' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open entry' })).toBeInTheDocument();
  });

  it('tries a replacement source after the failed source changes', () => {
    const { rerender } = render(
      <OptionalImage src="/missing.png" alt="Project preview" kind="content-image" />,
    );
    fireEvent.error(screen.getByRole('img'));

    rerender(
      <OptionalImage src="/replacement.png" alt="Project preview" kind="content-image" />,
    );

    expect(screen.getByRole('img', { name: 'Project preview' })).toHaveAttribute(
      'src',
      '/replacement.png',
    );
  });
});
