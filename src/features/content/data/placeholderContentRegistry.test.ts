import { describe, expect, it } from 'vitest';

import {
  getPlaceholderContent,
  PLACEHOLDER_MESSAGE_KEYS,
} from './placeholderContentRegistry';

describe('placeholder content registry', () => {
  it('resolves the configured chess planned-interaction message', () => {
    expect(getPlaceholderContent(PLACEHOLDER_MESSAGE_KEYS.chessPlanned)).toEqual({
      title: 'Chess interaction planned',
      message: 'Placeholder: the chess interaction is planned for a future update.',
    });
  });

  it('provides a labelled fallback for an unknown configured key', () => {
    expect(getPlaceholderContent('future-interaction')).toEqual({
      title: 'Interaction planned',
      message: 'Placeholder: this interaction is planned for a future update.',
    });
  });
});
