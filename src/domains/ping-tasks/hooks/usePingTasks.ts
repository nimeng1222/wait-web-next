import { useCallback, useEffect, useState } from "react";
import { addPingTask, deletePingTask, fetchPingTasks, updatePingTask } from "../api";
import type { PingTask, PingTaskForm } from "../types";

export function usePingTasks() {
  const [tasks, setTasks] = useState<PingTask[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const nextTasks = await fetchPingTasks();
      setTasks(Array.isArray(nextTasks) ? nextTasks : []);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "加载 Ping 任务失败");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  const create = useCallback(async (input: PingTaskForm) => {
    setBusy(true);
    setError(null);
    try {
      await addPingTask(input);
      await reload();
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "创建 Ping 任务失败";
      setError(message);
      throw cause;
    } finally {
      setBusy(false);
    }
  }, [reload]);

  const update = useCallback(async (input: PingTask) => {
    setBusy(true);
    setError(null);
    try {
      await updatePingTask(input);
      await reload();
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "更新 Ping 任务失败";
      setError(message);
      throw cause;
    } finally {
      setBusy(false);
    }
  }, [reload]);

  const remove = useCallback(async (id: number) => {
    setBusy(true);
    setError(null);
    try {
      await deletePingTask(id);
      await reload();
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "删除 Ping 任务失败";
      setError(message);
      throw cause;
    } finally {
      setBusy(false);
    }
  }, [reload]);

  return {
    tasks,
    loading,
    error,
    busy,
    reload,
    create,
    update,
    remove,
  };
}
