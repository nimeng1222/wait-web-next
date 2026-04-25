import { useCallback, useEffect, useState } from "react";
import { addSubscription, editSubscription, fetchSubscriptions, fetchSubscriptionStats, removeSubscription } from "../api";
import type { Subscription, SubscriptionStats } from "../types";

export function useSubscriptions() {
  const [subscriptions, setSubscriptions] = useState<Subscription[]>([]);
  const [stats, setStats] = useState<SubscriptionStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const [list, nextStats] = await Promise.all([
        fetchSubscriptions(),
        fetchSubscriptionStats(),
      ]);
      setSubscriptions(list);
      setStats(nextStats);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "加载订阅数据失败");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  const create = useCallback(async (payload: Record<string, unknown>) => {
    await addSubscription(payload);
    await reload();
  }, [reload]);

  const update = useCallback(async (id: number, payload: Record<string, unknown>) => {
    await editSubscription(id, payload);
    await reload();
  }, [reload]);

  const remove = useCallback(async (id: number) => {
    await removeSubscription(id);
    await reload();
  }, [reload]);

  return {
    subscriptions,
    stats,
    loading,
    error,
    reload,
    create,
    update,
    remove,
  };
}
