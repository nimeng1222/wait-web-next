import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { asJsonRequest, requestEnvelope } from "@/shared/utils/http";
import type { ExecHistoryTask, ExecTaskCopy, TaskResult } from "./adminExecShared";
import { fetchExecHistory, parseExecTaskResponse, parseTaskResults } from "./adminExecShared";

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

  const pollTimerRef = useRef<number | null>(null);
  const timeoutRef = useRef<number | null>(null);
  const pollAbortRef = useRef<AbortController | null>(null);
  // 每次停止/替换轮询都会推进 generation。已经发出的旧请求即使晚到，
  // 也不能再覆盖当前任务结果或清掉当前任务的计时器。review-2026-08-07 P2
  const pollGenerationRef = useRef(0);
  // 历史查询的请求序号：只有最新一次请求的响应可以写 state。
  // 没有它的话，一次慢的旧请求可以在新请求之后返回，把列表覆盖成过期结果。
  // review-2026-07-26 P2
  const historyRequestSeqRef = useRef(0);

  // 关键字防抖：loadHistory 依赖 historyKeyword，而 AdminExecPage 有一个
  // useEffect 依赖 loadHistory —— 于是每敲一个字符就发一次请求。
  // 这里只对关键字防抖，风险等级筛选是离散选择，立即生效更符合预期。
  const [debouncedKeyword, setDebouncedKeyword] = useState("");
  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedKeyword(historyKeyword), 300);
    return () => window.clearTimeout(timer);
  }, [historyKeyword]);

  const clearPolling = useCallback(() => {
    pollGenerationRef.current += 1;

    if (pollTimerRef.current !== null) {
      window.clearTimeout(pollTimerRef.current);
      pollTimerRef.current = null;
    }

    if (timeoutRef.current !== null) {
      window.clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }

    pollAbortRef.current?.abort();
    pollAbortRef.current = null;

    setPolling(false);
  }, []);

  useEffect(() => clearPolling, [clearPolling]);

  const loadHistory = useCallback(async (preferredTaskId?: string) => {
    const seq = ++historyRequestSeqRef.current;
    setHistoryLoading(true);
    setHistoryError(null);

    try {
      const nextTasks = await fetchExecHistory(debouncedKeyword, historyRisk);
      // 期间又发起了更新的请求 —— 丢弃这次的结果。
      if (seq !== historyRequestSeqRef.current) {
        return;
      }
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
      if (seq !== historyRequestSeqRef.current) {
        return;
      }
      setHistoryError(cause instanceof Error ? cause.message : copy.historyFailed);
    } finally {
      // 只有最新一次请求负责关掉 loading，否则旧请求返回会提前熄灯。
      if (seq === historyRequestSeqRef.current) {
        setHistoryLoading(false);
      }
    }
  }, [copy.historyFailed, debouncedKeyword, historyRisk, taskId]);

  const pollTaskResult = useCallback(async function pollTaskResult(currentTaskId: string, generation: number) {
    if (generation !== pollGenerationRef.current) {
      return;
    }

    const controller = new AbortController();
    pollAbortRef.current?.abort();
    pollAbortRef.current = controller;

    try {
      const response = await requestEnvelope<TaskResult[]>(
        `/api/admin/task/${encodeURIComponent(currentTaskId)}/result`,
        { signal: controller.signal },
        parseTaskResults,
      );
      if (generation !== pollGenerationRef.current) {
        return;
      }
      const list = response.data;
      setResults(list);

      if (list.length > 0 && list.every((item) => item.finished_at !== null)) {
        clearPolling();
        void loadHistory(currentTaskId);
      }
    } catch {
      // keep polling until timeout
    } finally {
      if (pollAbortRef.current === controller) {
        pollAbortRef.current = null;
      }
    }

    // review-2026-08-16 P2-20: schedule only after the previous request has
    // settled, so a slow endpoint can never accumulate overlapping polls.
    if (generation === pollGenerationRef.current) {
      pollTimerRef.current = window.setTimeout(() => {
        pollTimerRef.current = null;
        void pollTaskResult(currentTaskId, generation);
      }, 2000);
    }
  }, [clearPolling, loadHistory]);

  const startPolling = useCallback((currentTaskId: string) => {
    clearPolling();
    const generation = pollGenerationRef.current;
    setPolling(true);

    timeoutRef.current = window.setTimeout(() => {
      if (generation !== pollGenerationRef.current) {
        return;
      }
      clearPolling();
      setSubmitError(copy.errTimeout);
    }, 60_000);

    void pollTaskResult(currentTaskId, generation);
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
      const response = await requestEnvelope(
        "/api/admin/task/exec",
        asJsonRequest(
          {
            action,
            clients: selectedNodes,
            reason: normalizedReason,
          },
          { method: "POST" },
        ),
        parseExecTaskResponse,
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
