import { useCallback, useEffect, useState } from "react";
import { fetchLogs } from "../api";
import type { LogFilters, LogsPayload } from "../types";
import { deferEffectTask } from "@/shared/utils/deferredEffect";
import { useLatestRequest } from "@/shared/hooks/useLatestRequest";

const emptyPayload: LogsPayload = {
  logs: [],
  total: 0,
};

export function useLogs(page: number, limit: number, filters: LogFilters) {
  const [payload, setPayload] = useState<LogsPayload>(emptyPayload);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const { run: runReload } = useLatestRequest();

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);

    const result = await runReload((signal) => fetchLogs(page, limit, filters, signal));
    if (result.status === "cancelled") return;
    if (result.status === "success") {
      setPayload(result.data ?? emptyPayload);
    } else {
      const cause = result.error;
      setError(cause instanceof Error ? cause.message : "加载日志失败");
    }
    setLoading(false);
  }, [filters, limit, page, runReload]);

  useEffect(() => {
    return deferEffectTask(() => void reload());
  }, [reload]);

  return {
    payload,
    loading,
    error,
    reload,
  };
}
