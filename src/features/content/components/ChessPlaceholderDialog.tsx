import { getPlaceholderContent } from '../data/placeholderContentRegistry';
import { InSceneContentSurface } from './InSceneContentSurface';

export type ChessPlaceholderDialogProps = Readonly<{
  messageKey: string;
}>;

export function ChessPlaceholderDialog({
  messageKey,
}: ChessPlaceholderDialogProps) {
  const content = getPlaceholderContent(messageKey);

  return (
    <InSceneContentSurface
      title={content.title}
      titleId="chess-placeholder-title"
    >
      <p>{content.message}</p>
    </InSceneContentSurface>
  );
}
