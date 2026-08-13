import { useCallback, useEffect, useState } from "react";
import { addSubscription, editSubscription, fetchSubscriptions, fetchSubscriptionStats, removeSubscription } from "../api";
import type { Subscription, SubscriptionStats } from "../types";
import { deferEffectTask } from "@/shared/utils/deferredEffect";
import { useLatestRequest } from "@/shared/hooks/useLatestRequest";

export function useSubscriptions() {
  const [subscriptions, setSubscriptions] = useState<Subscription[]>([]);
  const [stats, setStats] = useState<SubscriptionStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const { run: runReload } = useLatestRequest();

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);

    const result = await runReload((signal) => Promise.all([
      fetchSubscriptions(signal),
      fetchSubscriptionStats(signal),
    ]));
    if (result.status === "cancelled") return;
    if (result.status === "success") {
      const [list, nextStats] = result.data;
      setSubscriptions(list);
      setStats(nextStats);
    } else {
      const cause = result.error;
      setError(cause instanceof Error ? cause.message : "加载订阅数据失败");
    }
    setLoading(false);
  }, [runReload]);

  useEffect(() => {
    return deferEffectTask(() => void reload());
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
