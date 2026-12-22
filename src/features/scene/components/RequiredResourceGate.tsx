import { useCallback, useEffect, type ReactNode } from 'react';

import {
  loadRequiredImage,
  loadRequiredResourceSet,
  requiredResourceDefinitions,
  type RequiredResourceDefinition,
  type RequiredResourceLoader,
} from '../model/requiredResources';
import {
  selectBeginRequiredResourceLoad,
  selectMarkRequiredResourceError,
  selectMarkRequiredResourcesReady,
  selectReportRequiredResourceProgress,
  selectRequiredResourceStatus,
  selectRetryRequiredResources,
} from '../model/sceneSelectors';
import { useSceneStore } from '../model/sceneStore';
import { LoadingInterface } from './LoadingInterface';

export type RequiredResourceGateProps = Readonly<{
  children: ReactNode;
  resources?: readonly RequiredResourceDefinition[];
  loader?: RequiredResourceLoader;
}>;

export function RequiredResourceGate({
  children,
  resources = requiredResourceDefinitions,
  loader = loadRequiredImage,
}: RequiredResourceGateProps) {
  const status = useSceneStore(selectRequiredResourceStatus);
  const beginLoad = useSceneStore(selectBeginRequiredResourceLoad);
  const reportProgress = useSceneStore(selectReportRequiredResourceProgress);
  const markReady = useSceneStore(selectMarkRequiredResourcesReady);
  const markError = useSceneStore(selectMarkRequiredResourceError);
  const retryLoad = useSceneStore(selectRetryRequiredResources);

  const runAttempt = useCallback(
    (attempt: number) => {
      void loadRequiredResourceSet(resources, loader, (completed, total) => {
        reportProgress(attempt, completed, total);
      }).then((failure) => {
        if (failure === undefined) {
          markReady(attempt);
          return;
        }

        markError(attempt, failure.resource, failure.reason);
      });
    }, [loader, markError, markReady, reportProgress, resources],
  );

  useEffect(() => {
    if (status.kind !== 'idle') {
      return;
    }

    const attempt = beginLoad(resources.length);
    runAttempt(attempt);
  }, [beginLoad, resources.length, runAttempt, status.kind]);

  const handleRetry = useCallback(() => {
    const attempt = retryLoad(resources.length);
    runAttempt(attempt);
  }, [resources.length, retryLoad, runAttempt]);

  if (status.kind === 'ready') {
    return children;
  }

  return <LoadingInterface status={status} onRetry={handleRetry} />;
}
