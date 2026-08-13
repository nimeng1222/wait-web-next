import { useCallback, useEffect, useState } from "react";
import {
  LatestRequestCoordinator,
  type LatestRequestCancelReason,
  type LatestRequestOptions,
} from "@/shared/utils/latestRequest";

export function useLatestRequest(defaultTimeoutMs = 15_000) {
  const [coordinator] = useState(() => new LatestRequestCoordinator(defaultTimeoutMs));

  useEffect(() => {
    coordinator.activate();
    return () => coordinator.dispose();
  }, [coordinator]);

  const run = useCallback(<T,>(
    request: (signal: AbortSignal) => Promise<T>,
    options?: LatestRequestOptions,
  ) => coordinator.run(request, options), [coordinator]);

  const cancel = useCallback((reason?: LatestRequestCancelReason) => {
    coordinator.cancel(reason);
  }, [coordinator]);

  return { run, cancel };
}
