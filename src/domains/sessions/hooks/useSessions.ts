import { useCallback, useEffect, useState } from "react";
import { fetchSessions, removeAllSessions, removeSession } from "../api";
import type { SessionsPayload } from "../types";
import { deferEffectTask } from "@/shared/utils/deferredEffect";
import { useLatestRequest } from "@/shared/hooks/useLatestRequest";

const emptyPayload: SessionsPayload = {
  status: "success",
  current: "",
  data: [],
};

export function useSessions() {
  const [sessions, setSessions] = useState<SessionsPayload>(emptyPayload);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const { run: runReload } = useLatestRequest();

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);

    const result = await runReload(fetchSessions);
    if (result.status === "cancelled") return;
    if (result.status === "success") {
      setSessions(result.data ?? emptyPayload);
    } else {
      const cause = result.error;
      setError(cause instanceof Error ? cause.message : "加载会话列表失败");
    }
    setLoading(false);
  }, [runReload]);

  useEffect(() => {
    return deferEffectTask(() => void reload());
  }, [reload]);

  const dropSession = useCallback(async (sessionId: string) => {
    setBusy(true);
    setError(null);

    try {
      await removeSession(sessionId);
      setSessions((previous) => ({
        ...previous,
        data: previous.data.filter((item) => item.session !== sessionId),
      }));
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "删除会话失败";
      setError(message);
      throw cause;
    } finally {
      setBusy(false);
    }
  }, []);

  const dropAllSessions = useCallback(async () => {
    setBusy(true);
    setError(null);

    try {
      await removeAllSessions();
      setSessions((previous) => ({
        ...previous,
        data: [],
      }));
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "删除全部会话失败";
      setError(message);
      throw cause;
    } finally {
      setBusy(false);
    }
  }, []);

  return {
    sessions,
    loading,
    error,
    busy,
    reload,
    dropSession,
    dropAllSessions,
  };
}
