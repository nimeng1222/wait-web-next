import { useCallback, useEffect, useState } from "react";
import { fetchSensitiveAuditSummary } from "../api";
import type { SensitiveAuditSummary } from "../types";
import { deferEffectTask } from "@/shared/utils/deferredEffect";
import { useLatestRequest } from "@/shared/hooks/useLatestRequest";

const emptySummary: SensitiveAuditSummary = {
  highRiskTasks: [],
  recentTasks: [],
  terminalLogs: [],
};

export function useSensitiveAuditSummary() {
  const [summary, setSummary] = useState<SensitiveAuditSummary>(emptySummary);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const { run: runReload } = useLatestRequest();

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);

    const result = await runReload(fetchSensitiveAuditSummary);
    if (result.status === "cancelled") return;
    if (result.status === "success") {
      setSummary(result.data ?? emptySummary);
    } else {
      const cause = result.error;
      setError(cause instanceof Error ? cause.message : "加载敏感操作摘要失败");
    }
    setLoading(false);
  }, [runReload]);

  useEffect(() => {
    return deferEffectTask(() => void reload());
  }, [reload]);

  return {
    summary,
    loading,
    error,
    reload,
  };
}
