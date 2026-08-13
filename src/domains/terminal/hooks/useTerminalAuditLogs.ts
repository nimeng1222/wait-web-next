import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { fetchLogs } from "@/domains/logs/api";
import type { AuditLog } from "@/domains/logs/types";
import { resolveSelectedAuditLog } from "../pages/terminalPageShared";
import { deferEffectTask } from "@/shared/utils/deferredEffect";

type UseTerminalAuditLogsOptions = {
  enabled: boolean;
  keyword: string;
  loadFailedMessage: string;
  selectedUuid: string;
};

export function useTerminalAuditLogs({
  enabled,
  keyword,
  loadFailedMessage,
  selectedUuid,
}: UseTerminalAuditLogsOptions) {
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [auditLoading, setAuditLoading] = useState(false);
  const [auditError, setAuditError] = useState<string | null>(null);
  const [selectedAuditId, setSelectedAuditId] = useState<number | null>(null);
  const requestSeqRef = useRef(0);
  const auditQueryKeyword = useMemo(
    () => [selectedUuid, keyword.trim()].filter(Boolean).join(" "),
    [keyword, selectedUuid],
  );

  const loadAuditLogs = useCallback(async (preferredAuditId?: number) => {
    const seq = ++requestSeqRef.current;
    if (!selectedUuid) {
      setAuditLogs([]);
      setSelectedAuditId(null);
      setAuditError(null);
      setAuditLoading(false);
      return;
    }

    setAuditLoading(true);
    setAuditError(null);

    try {
      const payload = await fetchLogs(1, 12, {
        msg_type: "terminal",
        uuid: "",
        keyword: auditQueryKeyword,
      });
      if (seq !== requestSeqRef.current) {
        return;
      }

      const nextLogs = Array.isArray(payload.logs) ? payload.logs : [];
      setAuditLogs(nextLogs);
      setSelectedAuditId((current) => {
        if (preferredAuditId && nextLogs.some((item) => item.id === preferredAuditId)) {
          return preferredAuditId;
        }
        if (current !== null && nextLogs.some((item) => item.id === current)) {
          return current;
        }
        return nextLogs[0]?.id ?? null;
      });
    } catch (cause) {
      if (seq === requestSeqRef.current) {
        setAuditError(cause instanceof Error ? cause.message : loadFailedMessage);
      }
    } finally {
      if (seq === requestSeqRef.current) {
        setAuditLoading(false);
      }
    }
  }, [auditQueryKeyword, loadFailedMessage, selectedUuid]);

  useEffect(() => {
    if (!enabled) {
      requestSeqRef.current += 1;
      return undefined;
    }
    return deferEffectTask(() => {
      void loadAuditLogs();
      return () => { requestSeqRef.current += 1; };
    });
  }, [enabled, loadAuditLogs]);

  const selectedAuditLog = useMemo(
    () => resolveSelectedAuditLog(auditLogs, selectedAuditId),
    [auditLogs, selectedAuditId],
  );

  return {
    auditError,
    auditLoading,
    auditLogs,
    loadAuditLogs,
    selectedAuditId,
    selectedAuditLog,
    setSelectedAuditId,
  };
}
