import { useCallback, useEffect, useState } from "react";
import { addAdminClient, editAdminClient, fetchAdminClients, resetAdminClientToken, removeAdminClient, forceRemoveAdminClient } from "../api";
import type { AdminClient } from "../types";
import { deferEffectTask } from "@/shared/utils/deferredEffect";
import { useLatestRequest } from "@/shared/hooks/useLatestRequest";

type UseAdminClientsQuery = {
  page: number;
  limit: number;
  keyword: string;
};

export function useAdminClients(query: UseAdminClientsQuery) {
  const { keyword, limit, page } = query;
  const [clients, setClients] = useState<AdminClient[]>([]);
  const [filteredTotal, setFilteredTotal] = useState(0);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const { run: runReload } = useLatestRequest();

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);

    const result = await runReload((signal) => fetchAdminClients({ keyword, limit, page }, signal));
    if (result.status === "cancelled") return;

    if (result.status === "success") {
      const list = result.data;
      setClients(Array.isArray(list.items) ? list.items : []);
      setFilteredTotal(list.filteredTotal);
      setTotal(list.total);
    } else {
      const cause = result.error;
      setError(cause instanceof Error ? cause.message : "加载节点列表失败");
    }
    setLoading(false);
  }, [keyword, limit, page, runReload]);

  useEffect(() => {
    return deferEffectTask(() => void reload());
  }, [reload]);

  const create = useCallback(async (name?: string) => {
    const response = await addAdminClient(name);
    await reload();
    return response;
  }, [reload]);

  const remove = useCallback(async (uuid: string) => {
    await removeAdminClient(uuid);
    await reload();
  }, [reload]);

  const forceRemove = useCallback(async (uuid: string, reason: string, confirmPhrase: string) => {
    await forceRemoveAdminClient(uuid, reason, confirmPhrase);
    await reload();
  }, [reload]);

  const edit = useCallback(async (uuid: string, updates: Record<string, unknown>) => {
    await editAdminClient(uuid, updates);
    await reload();
  }, [reload]);

  // 注意：这会**重置** token（后端只存哈希，取不回原值），并让当前在线的 agent
  // 立刻失效，直到用新 token 重新安装。仅在用户主动要求生成安装脚本时调用。
  // review-2026-07-26 P1-1
  const resetToken = useCallback(async (uuid: string) => {
    const response = await resetAdminClientToken(uuid);
    return response.token ?? "";
  }, []);

  return {
    clients,
    filteredTotal,
    total,
    loading,
    error,
    reload,
    create,
    remove,
    forceRemove,
    edit,
    resetToken,
  };
}
