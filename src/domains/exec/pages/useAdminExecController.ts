import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { asJsonRequest, requestEnvelope } from "@/shared/utils/http";
import type { ExecHistoryTask, ExecTaskCopy, ExecTaskResponse, TaskResult } from "./adminExecShared";
import { fetchExecHistory } from "./adminExecShared";

type UseAdminExecControllerOptions = {
  allowRemoteExec: boolean;
  copy: ExecTaskCopy;
};

export function useAdminExecController({ allowRemoteExec, copy }: UseAdminExecControllerOptions) {
  const [taskId, setTaskId] = useState<string | null>(null);
  const [results, setResults] = useState<TaskResult[]>([]);
  const [running, setRunning] = useState(false);
  const [polling, setPolling] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [historyKeyword, setHistoryKeyword] = useState("");
  const [historyRisk, setHistoryRisk] = useState("all");
  const [historyTasks, setHistoryTasks] = useState<ExecHistoryTask[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [selectedHistoryTaskId, setSelectedHistoryTaskId] = useState<string | null>(null);

  const intervalRef = useRef<number | null>(null);
  const timeoutRef = useRef<number | null>(null);

  const clearPolling = useCallback(() => {
    if (intervalRef.current !== null) {
      window.clearInterval(intervalRef.current);
      intervalRef.current = null;
    }

    if (timeoutRef.current !== null) {
      window.clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }

    setPolling(false);
  }, []);

  useEffect(() => clearPolling, [clearPolling]);

  const loadHistory = useCallback(async (preferredTaskId?: string) => {
    setHistoryLoading(true);
    setHistoryError(null);

    try {
      const nextTasks = await fetchExecHistory(historyKeyword, historyRisk);
      setHistoryTasks(nextTasks);
      setSelectedHistoryTaskId((current) => {
        if (preferredTaskId && nextTasks.some((task) => task.task_id === preferredTaskId)) {
          return preferredTaskId;
        }
        if (current && nextTasks.some((task) => task.task_id === current)) {
          return current;
        }
        if (taskId && nextTasks.some((task) => task.task_id === taskId)) {
          return taskId;
        }
        return nextTasks[0]?.task_id ?? null;
      });
    } catch (cause) {
      setHistoryError(cause instanceof Error ? cause.message : copy.historyFailed);
    } finally {
      setHistoryLoading(false);
    }
  }, [copy.historyFailed, historyKeyword, historyRisk, taskId]);

  const pollTaskResult = useCallback(async (currentTaskId: string) => {
    try {
      const response = await requestEnvelope<TaskResult[]>(`/api/admin/task/${encodeURIComponent(currentTaskId)}/result`);
      const list = Array.isArray(response.data) ? response.data : [];
      setResults(list);

      if (list.length > 0 && list.every((item) => item.finished_at !== null)) {
        clearPolling();
        void loadHistory(currentTaskId);
      }
    } catch {
      // keep polling until timeout
    }
  }, [clearPolling, loadHistory]);

  const startPolling = useCallback((currentTaskId: string) => {
    clearPolling();
    setPolling(true);

    void pollTaskResult(currentTaskId);

    intervalRef.current = window.setInterval(() => {
      void pollTaskResult(currentTaskId);
    }, 2000);

    timeoutRef.current = window.setTimeout(() => {
      clearPolling();
      setSubmitError(copy.errTimeout);
    }, 60_000);
  }, [clearPolling, copy.errTimeout, pollTaskResult]);

  const executeCommand = useCallback(async ({
    action,
    selectedNodes,
    reason,
  }: {
    action: string;
    selectedNodes: string[];
    reason: string;
  }) => {
    const normalizedReason = reason.trim();

    if (!allowRemoteExec) {
      setSubmitError(copy.execDisabled);
      return;
    }

    if (!action) {
      setSubmitError(copy.errNoCommand);
      return;
    }

    if (!selectedNodes.length) {
      setSubmitError(copy.errNoNodes);
      return;
    }

    setRunning(true);
    setSubmitError(null);
    setResults([]);
    setTaskId(null);
    clearPolling();

    try {
      const response = await requestEnvelope<ExecTaskResponse>(
        "/api/admin/task/exec",
        asJsonRequest(
          {
            action,
            clients: selectedNodes,
            reason: normalizedReason,
          },
          { method: "POST" },
        ),
      );

      const nextTaskId = response.data?.task_id;
      if (!nextTaskId) {
        throw new Error(copy.errTaskFailed);
      }

      setTaskId(nextTaskId);
      setSelectedHistoryTaskId(nextTaskId);
      void loadHistory(nextTaskId);
      startPolling(nextTaskId);
    } catch (cause) {
      setSubmitError(cause instanceof Error ? cause.message : copy.errExecFailed);
    } finally {
      setRunning(false);
    }
  }, [allowRemoteExec, clearPolling, copy, loadHistory, startPolling]);

  const resultStats = useMemo(() => {
    const finished = results.filter((item) => item.finished_at !== null);
    const success = finished.filter((item) => item.exit_code === 0).length;
    const failed = finished.filter((item) => item.exit_code !== null && item.exit_code !== 0).length;
    const pending = results.length - finished.length;
    return { success, failed, pending, total: results.length };
  }, [results]);

  const selectedHistoryTask = useMemo(
    () => historyTasks.find((task) => task.task_id === selectedHistoryTaskId) ?? historyTasks[0] ?? null,
    [historyTasks, selectedHistoryTaskId],
  );

  const selectedHistoryResults = useMemo(() => {
    if (!selectedHistoryTask) {
      return [];
    }
    if (selectedHistoryTask.task_id === taskId && results.length > 0) {
      return results;
    }
    return Array.isArray(selectedHistoryTask.results) ? selectedHistoryTask.results : [];
  }, [results, selectedHistoryTask, taskId]);

  return {
    taskId,
    results,
    running,
    polling,
    submitError,
    historyKeyword,
    historyRisk,
    historyTasks,
    historyLoading,
    historyError,
    selectedHistoryTaskId,
    resultStats,
    selectedHistoryTask,
    selectedHistoryResults,
    setHistoryKeyword,
    setHistoryRisk,
    setSelectedHistoryTaskId,
    setSubmitError,
    loadHistory,
    executeCommand,
  };
}
