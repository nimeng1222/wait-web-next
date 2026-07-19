import { useCallback, useEffect, useRef, useState } from "react";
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
  // 竞态保护（review-P1 #32）：快速翻页/改 filter 时，旧请求可能后发先至覆盖新数据。
  // 用序列号标记请求，只接受最新一次的结果。
  const requestIdRef = useRef(0);

  const reload = useCallback(async () => {
    const requestId = ++requestIdRef.current;
    setLoading(true);
    setError(null);

    try {
      const nextPayload = await fetchLogs(page, limit, filters);
      if (requestId !== requestIdRef.current) {
        return; // 不是最新请求，丢弃结果避免覆盖新数据
      }
      setPayload(nextPayload ?? emptyPayload);
    } catch (cause) {
      if (requestId !== requestIdRef.current) {
        return;
      }
      setError(cause instanceof Error ? cause.message : "加载日志失败");
    } finally {
      if (requestId === requestIdRef.current) {
        setLoading(false);
      }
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
