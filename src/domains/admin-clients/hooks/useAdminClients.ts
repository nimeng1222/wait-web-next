import { useCallback, useEffect, useRef, useState } from "react";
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
  // 请求序列号，用于丢弃过期的响应（review-P1 #29）。
  const reloadRequestId = useRef(0);

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);

    // 竞态保护（review-P1 #29）：用户快速翻页/搜索时，旧请求可能后发先至，
    // 用序列号标记请求，只接受最新一次的结果。
    const requestId = ++reloadRequestId.current;

    try {
      const list = await fetchAdminClients({ keyword, limit, page });
      if (requestId !== reloadRequestId.current) {
        return; // 不是最新请求，丢弃结果
      }
      setClients(Array.isArray(list.items) ? list.items : []);
      setFilteredTotal(list.filteredTotal);
      setTotal(list.total);
    } catch (cause) {
      if (requestId !== reloadRequestId.current) {
        return;
      }
      setError(cause instanceof Error ? cause.message : "加载节点列表失败");
    } finally {
      if (requestId === reloadRequestId.current) {
        setLoading(false);
      }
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
