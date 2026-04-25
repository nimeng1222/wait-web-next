import { useCallback, useEffect, useState } from "react";
import { addAdminClient, editAdminClient, fetchAdminClients, fetchAdminClientToken, removeAdminClient, forceRemoveAdminClient } from "../api";
import type { AdminClient } from "../types";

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

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const list = await fetchAdminClients({ keyword, limit, page });
      setClients(Array.isArray(list.items) ? list.items : []);
      setFilteredTotal(list.filteredTotal);
      setTotal(list.total);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "加载节点列表失败");
    } finally {
      setLoading(false);
    }
  }, [keyword, limit, page]);

  useEffect(() => {
    void reload();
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

  const getToken = useCallback(async (uuid: string) => {
    const response = await fetchAdminClientToken(uuid);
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
    getToken,
  };
}
