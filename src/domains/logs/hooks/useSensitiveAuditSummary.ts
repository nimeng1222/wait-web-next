import { useCallback, useEffect, useState } from "react";
import { fetchSensitiveAuditSummary } from "../api";
import type { SensitiveAuditSummary } from "../types";

const emptySummary: SensitiveAuditSummary = {
  highRiskTasks: [],
  recentTasks: [],
  terminalLogs: [],
};

export function useSensitiveAuditSummary() {
  const [summary, setSummary] = useState<SensitiveAuditSummary>(emptySummary);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const nextSummary = await fetchSensitiveAuditSummary();
      setSummary(nextSummary ?? emptySummary);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "加载敏感操作摘要失败");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  return {
    summary,
    loading,
    error,
    reload,
  };
}
