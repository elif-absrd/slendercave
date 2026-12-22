import { useState, type ImgHTMLAttributes } from 'react';

export type OptionalImageKind = 'content-image' | 'game-thumbnail';

const FAILURE_MESSAGES: Readonly<Record<OptionalImageKind, string>> = {
  'content-image': 'This optional content image is unavailable.',
  'game-thumbnail': 'This optional game thumbnail is unavailable.',
};

export type OptionalImageProps = Readonly<{
  src: string;
  alt: string;
  kind: OptionalImageKind;
  className?: string;
  loading?: ImgHTMLAttributes<HTMLImageElement>['loading'];
}>;

/** Keeps an optional image load error inside its card or content section. */
export function OptionalImage({
  src,
  alt,
  kind,
  className,
  loading = 'lazy',
}: OptionalImageProps) {
  const [failedSource, setFailedSource] = useState<string | null>(null);

  if (failedSource === src) {
    const message = FAILURE_MESSAGES[kind];

    return (
      <div
        className={className === undefined ? 'optional-image-fallback' : `${className} optional-image-fallback`}
        role="status"
        aria-label={alt || message}
      >
        <span>{message}</span>
      </div>
    );
  }

  return (
    <img
      className={className}
      src={src}
      alt={alt}
      loading={loading}
      onError={() => setFailedSource(src)}
    />
  );
}
