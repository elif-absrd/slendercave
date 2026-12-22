import type { RequiredResourceStatus } from '../model/sceneTypes';
import { getRequiredResourceProgress } from '../model/requiredResources';

export type LoadingInterfaceProps = Readonly<{
  status: Exclude<RequiredResourceStatus, { kind: 'ready' }>;
  onRetry: () => void;
}>;

export function LoadingInterface({ status, onRetry }: LoadingInterfaceProps) {
  if (status.kind === 'required-error') {
    return (
      <section
        className="loading-interface"
        role="alert"
        aria-labelledby="required-resource-error-heading"
      >
        <h1 id="required-resource-error-heading">Unable to load the portfolio</h1>
        <p>
          The {status.resource} could not be prepared. {status.reason}
        </p>
        <button type="button" onClick={onRetry}>
          Retry
        </button>
      </section>
    );
  }

  const progress = getRequiredResourceProgress(status);

  return (
    <section className="loading-interface" role="status" aria-live="polite">
      <h1>Loading portfolio</h1>
      {progress === undefined ? (
        <>
          <progress aria-label="Loading required resources" />
          <p>Loading required resources…</p>
        </>
      ) : (
        <>
          <progress
            aria-label="Loading required resources"
            max={100}
            value={progress}
          />
          <p>{progress}%</p>
        </>
      )}
    </section>
  );
}
