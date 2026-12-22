import { getPlaceholderContent } from '../data/placeholderContentRegistry';
import { InSceneContentSurface } from './InSceneContentSurface';

export type ChessPlaceholderDialogProps = Readonly<{
  messageKey: string;
  onRequestClose: () => void;
}>;

export function ChessPlaceholderDialog({
  messageKey,
  onRequestClose,
}: ChessPlaceholderDialogProps) {
  const content = getPlaceholderContent(messageKey);

  return (
    <InSceneContentSurface
      title={content.title}
      titleId="chess-placeholder-title"
      onRequestClose={onRequestClose}
    >
      <p>{content.message}</p>
    </InSceneContentSurface>
  );
}
