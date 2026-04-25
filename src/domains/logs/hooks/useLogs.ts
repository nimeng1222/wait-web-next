import { useCallback, useEffect, useState } from "react";
import { fetchLogs } from "../api";
import type { LogFilters, LogsPayload } from "../types";

const emptyPayload: LogsPayload = {
  logs: [],
  total: 0,
};

export function useLogs(page: number, limit: number, filters: LogFilters) {
  const [payload, setPayload] = useState<LogsPayload>(emptyPayload);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const nextPayload = await fetchLogs(page, limit, filters);
      setPayload(nextPayload ?? emptyPayload);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "加载日志失败");
    } finally {
      setLoading(false);
    }
  }, [filters, limit, page]);

  useEffect(() => {
    void reload();
  }, [reload]);

  return {
    payload,
    loading,
    error,
    reload,
  };
}
