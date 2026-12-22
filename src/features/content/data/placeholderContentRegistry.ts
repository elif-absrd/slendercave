export type PlaceholderContent = Readonly<{
  title: string;
  message: string;
}>;

export const PLACEHOLDER_MESSAGE_KEYS = Object.freeze({
  chessPlanned: 'chess-planned',
} as const);

const placeholderContentRegistry: Readonly<Record<string, PlaceholderContent>> =
  Object.freeze({
    [PLACEHOLDER_MESSAGE_KEYS.chessPlanned]: Object.freeze({
      title: 'Chess interaction planned',
      message: 'Placeholder: the chess interaction is planned for a future update.',
    }),
  });

const UNKNOWN_PLACEHOLDER_CONTENT = Object.freeze({
  title: 'Interaction planned',
  message: 'Placeholder: this interaction is planned for a future update.',
});

export const getPlaceholderContent = (messageKey: string): PlaceholderContent =>
  placeholderContentRegistry[messageKey] ?? UNKNOWN_PLACEHOLDER_CONTENT;
