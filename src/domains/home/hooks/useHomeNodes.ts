import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRpc } from "@/app/providers/RpcProvider";
import { RPC2ConnectionState } from "@/shared/utils/rpc2";
import { subscribeDashboardUpdate, subscribeRpcAlive, type DashboardSnapshot } from "@/shared/utils/dashboardEvents";
import type { LiveData, NodeBasicInfo } from "../types";
import { mergeLiveData } from "../utils/liveData";
import { mergeNodeList } from "../utils/nodeList";
import { deferEffectTask } from "@/shared/utils/deferredEffect";

const emptyLiveData: LiveData = { online: [], data: {} };

/**
 * 实时数据主路径为服务端推送（dashboard:update notification，payload 即全量
 * 状态快照，后端已做 250ms 合并节流）。下面两个常量仅用于“降级轮询”：
 * 当 RPC2 连接断开超过 FALLBACK_AFTER_MS 时，临时按 FALLBACK_POLL_INTERVAL_MS
 * 轮询，避免仪表盘在 WS 抖动时冻结。
 */
const FALLBACK_AFTER_MS = 5000;
const FALLBACK_POLL_INTERVAL_MS = 5000;
const LIVE_FRESHNESS_CHECK_INTERVAL_MS = 5000;

// Three fallback-poll periods tolerate one transient failed poll without
// presenting an indefinitely stale online/offline state.
export const LIVE_SNAPSHOT_STALE_AFTER_MS = 15_000;

export function isLiveSnapshotFresh(receivedAt: number | null, now = Date.now()): boolean {
  return receivedAt !== null && now >= receivedAt && now - receivedAt <= LIVE_SNAPSHOT_STALE_AFTER_MS;
}

/** home 节点列表（静态元数据）的刷新间隔。节点元数据慢变化，放宽到 15s。 */
const NODE_LIST_REFRESH_INTERVAL_MS = 15000;

type UseHomeNodesOptions = {
  includeLiveData?: boolean;
  pollNodes?: boolean;
  pollLiveData?: boolean;
  /**
   * 只关心单个节点的实时数据（如节点详情页）。设置后：
   * - 初始/兜底 RPC（common:getNodesLatestStatus）带 uuid 参数，只取该节点；
   * - 推送路径直接过滤全量快照，只保留该 uuid（不产生额外请求）。
   */
  liveDataUuid?: string;
};

/** 从全量快照中挑出单个 uuid 的记录（节点详情页用）。 */
function pickSnapshotUuid(
  result: Record<string, Record<string, unknown>>,
  uuid: string,
): Record<string, Record<string, unknown>> {
  const entry = result[uuid];
  return entry ? { [uuid]: entry } : {};
}

export function useHomeNodes(options: UseHomeNodesOptions = {}) {
  const { call, connectionState } = useRpc();
  const includeLiveData = options.includeLiveData ?? true;
  const pollNodes = options.pollNodes ?? true;
  const pollLiveData = options.pollLiveData ?? includeLiveData;
  const liveDataUuid = options.liveDataUuid;
  const [nodes, setNodes] = useState<NodeBasicInfo[]>([]);
  const [liveData, setLiveData] = useState<LiveData>(emptyLiveData);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [liveReady, setLiveReady] = useState(false);
  const [liveFresh, setLiveFresh] = useState(false);
  // review-2026-12-10: store last received timestamp in a ref instead of React state so
  // 4-8x/sec no-op WS frames never trigger full-page re-renders or recreate timers.
  const liveSnapshotReceivedAtRef = useRef<number | null>(null);
  // 新请求、节点切换或推送快照都会推进序号；旧 RPC 响应不得覆盖更新的数据。
  // review-2026-08-07 P2
  const liveSnapshotSeqRef = useRef(0);
  const nodeListSeqRef = useRef(0);
  // 上一份 liveData，用于 structural sharing 比较（mergeLiveData 返回同一引用则跳过 setState）。
  const liveDataRef = useRef<LiveData>(emptyLiveData);
  const liveReadyRef = useRef(false);
  const liveFreshRef = useRef(false);
  const hasErrorRef = useRef(false);

  const updateError = useCallback((nextError: string | null) => {
    hasErrorRef.current = nextError !== null;
    setError(nextError);
  }, []);

  const refreshNodes = useCallback(async () => {
    const seq = ++nodeListSeqRef.current;
    // 只读方法显式声明幂等，保留 WS 超时/抖动时的 HTTP 回退能力。
    const result = await call<Record<string, never>, Record<string, Record<string, unknown>>>(
      "common:getNodes",
      undefined,
      { idempotent: true },
    );
    if (seq !== nodeListSeqRef.current) return;
    // 引用复用：字段未变的节点复用旧对象，列表完全不变则跳过 setState。
    setNodes((prev) => mergeNodeList(prev, result ?? {}));
    // 成功后清除错误横幅：瞬时失败（如链路代理 503、服务端重启窗口）不应永久残留。
    if (hasErrorRef.current) {
      updateError(null);
    }
  }, [call, updateError]);

  /**
   * 应用一份全量状态快照（推送 payload 或 RPC 响应，形状一致）。
   * 字段级相等/online 相同的节点复用旧引用；全部相同则不 setState。
   */
  const applyLiveSnapshot = useCallback(
    (result: Record<string, Record<string, unknown>>) => {
      const source = liveDataUuid ? pickSnapshotUuid(result, liveDataUuid) : result;
      const next = mergeLiveData(liveDataRef.current, source);
      if (next !== liveDataRef.current) {
        liveDataRef.current = next;
        setLiveData(next);
      }
      liveSnapshotReceivedAtRef.current = Date.now();
      if (!liveReadyRef.current) {
        liveReadyRef.current = true;
        setLiveReady(true);
      }
      if (!liveFreshRef.current) {
        liveFreshRef.current = true;
        setLiveFresh(true);
      }
      // 实时数据成功到达（推送或 RPC）即清除错误横幅，避免瞬时故障的报错永久挂屏。
      if (hasErrorRef.current) {
        updateError(null);
      }
    },
    [liveDataUuid, updateError],
  );

  const refreshLiveData = useCallback(async () => {
    const seq = ++liveSnapshotSeqRef.current;
    const params = liveDataUuid ? { uuid: liveDataUuid } : undefined;
    const result = await call<{ uuid: string } | undefined, Record<string, Record<string, unknown>>>(
      "common:getNodesLatestStatus",
      params,
      { idempotent: true },
    );
    if (seq !== liveSnapshotSeqRef.current) {
      return;
    }
    applyLiveSnapshot(result ?? {});
  }, [call, liveDataUuid, applyLiveSnapshot]);

  useEffect(() => {
    if (!liveReady) {
      return undefined;
    }
    const checkFreshness = () => {
      if (typeof document !== "undefined" && document.hidden) {
        return;
      }
      const receivedAt = liveSnapshotReceivedAtRef.current;
      const fresh = receivedAt !== null && Date.now() - receivedAt < LIVE_SNAPSHOT_STALE_AFTER_MS;
      if (fresh !== liveFreshRef.current) {
        liveFreshRef.current = fresh;
        setLiveFresh(fresh);
      }
    };
    const timer = window.setInterval(checkFreshness, LIVE_FRESHNESS_CHECK_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [liveReady]);

  useEffect(() => {
    return deferEffectTask(() => {
      let cancelled = false;
      setLoading(true);
      updateError(null);
      if (!includeLiveData) {
        liveDataRef.current = emptyLiveData;
        liveReadyRef.current = false;
        liveFreshRef.current = false;
        liveSnapshotReceivedAtRef.current = null;
        setLiveData(emptyLiveData);
        setLiveReady(false);
        setLiveFresh(false);
      }

      const initialRequests = includeLiveData
        ? [refreshNodes(), refreshLiveData()]
        : [refreshNodes()];

      void Promise.allSettled(initialRequests)
        .then((results) => {
          const failure = results.find((result) => result.status === "rejected");
          if (!cancelled && failure?.status === "rejected") {
            updateError(failure.reason instanceof Error ? failure.reason.message : "Failed to load homepage nodes");
          }
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });

      return () => {
        cancelled = true;
        nodeListSeqRef.current += 1;
        liveSnapshotSeqRef.current += 1;
      };
    });
  }, [includeLiveData, refreshLiveData, refreshNodes, updateError]);

  // 实时数据：服务端推送为主路径，降级轮询为兜底。
  //
  // - 推送路径：订阅 dashboard:update（RpcProvider 在收到后端 notification 时 emit，
  //   并透传 params 全量快照）。后端已做 250ms 合并节流，收到快照后直接同步应用
  //   （structural sharing），不再发起全量 refetch，也不需要前端防抖；仅在 payload
  //   缺失（异常帧）时走原 refetch 路径兜底。
  // - 降级路径：当 RPC2 连接非 CONNECTED 超过 FALLBACK_AFTER_MS（例如 WS 抖动/重连中），
  //   启动 FALLBACK_POLL_INTERVAL_MS 的轮询兜底，避免仪表盘冻结；连接恢复后停掉兜底。
  //   （connectionState 在依赖数组里，状态变化时整个 effect cleanup 重跑，自动启停降级。）
  useEffect(() => {
    if (!includeLiveData || !pollLiveData) {
      return undefined;
    }

    let cancelled = false;

    const handleDashboardUpdate = (snapshot?: DashboardSnapshot) => {
      if (cancelled) {
        return;
      }
      if (snapshot) {
        // 服务端推送比任何在途轮询都新；使这些轮询结果失效。
        liveSnapshotSeqRef.current += 1;
        applyLiveSnapshot(snapshot);
        return;
      }
      // payload 缺失兜底：全量 refetch。refreshLiveData 内部幂等。
      void refreshLiveData().catch((cause) => {
        if (!cancelled) {
          updateError(cause instanceof Error ? cause.message : "Failed to refresh live data");
        }
      });
    };

    const unsubscribe = subscribeDashboardUpdate(handleDashboardUpdate);
    // review-2026-11-30 P2-22 / review-2026-12-10: refresh live freshness via ref without re-rendering when already fresh.
    const unsubscribeAlive = subscribeRpcAlive(() => {
      if (cancelled || !liveReadyRef.current) {
        return;
      }
      liveSnapshotReceivedAtRef.current = Date.now();
      if (!liveFreshRef.current) {
        liveFreshRef.current = true;
        setLiveFresh(true);
      }
    });

    // 降级轮询：仅在断开时启动一个延后的定时器；effect 重跑（含连接恢复）时自动清理。
    let fallbackTimer: number | undefined;
    if (connectionState !== RPC2ConnectionState.CONNECTED) {
      const tick = () => {
        if (cancelled) {
          return;
        }
        if (typeof document === "undefined" || !document.hidden) {
          void refreshLiveData().catch(() => {
            // 降级路径出错不打扰用户（推送路径仍会重试）。
          });
        }
        fallbackTimer = window.setTimeout(tick, FALLBACK_POLL_INTERVAL_MS);
      };
      // 首次延迟 FALLBACK_AFTER_MS 启动，避免短暂重连也触发兜底。
      fallbackTimer = window.setTimeout(tick, FALLBACK_AFTER_MS);
    }

    const handleResume = () => {
      if (cancelled || (typeof document !== "undefined" && document.hidden)) {
        return;
      }
      const receivedAt = liveSnapshotReceivedAtRef.current;
      if (liveReadyRef.current) {
        const fresh = receivedAt !== null && Date.now() - receivedAt < LIVE_SNAPSHOT_STALE_AFTER_MS;
        if (fresh !== liveFreshRef.current) {
          liveFreshRef.current = fresh;
          setLiveFresh(fresh);
        }
      }
      void refreshLiveData().catch(() => {
        // 恢复刷新失败不打扰用户，后续推送/兜底会继续重试。
      });
    };
    const handleVisibilityChange = () => {
      if (!document.hidden) {
        handleResume();
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("online", handleResume);

    return () => {
      cancelled = true;
      unsubscribe();
      unsubscribeAlive();
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("online", handleResume);
      if (fallbackTimer) {
        window.clearTimeout(fallbackTimer);
      }
    };
  }, [includeLiveData, pollLiveData, refreshLiveData, applyLiveSnapshot, connectionState, updateError]);

  useEffect(() => {
    if (!pollNodes) {
      return;
    }

    let cancelled = false;
    const pollOnce = () => {
      if (typeof document !== "undefined" && document.hidden) {
        return;
      }
      // review-2026-11-30 N17: guard polling catch with request sequence so a slow stale failure
      // cannot overwrite a newer successful refresh.
      const request = refreshNodes();
      const seq = nodeListSeqRef.current;
      void request.catch((cause) => {
        if (!cancelled && seq === nodeListSeqRef.current) {
          updateError(cause instanceof Error ? cause.message : "Failed to refresh nodes");
        }
      });
    };

    const timer = window.setInterval(pollOnce, NODE_LIST_REFRESH_INTERVAL_MS);
    const handleVisibilityChange = () => {
      if (!document.hidden) {
        pollOnce();
      }
    };
    const handleOnline = () => {
      pollOnce();
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("online", handleOnline);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("online", handleOnline);
    };
  }, [pollNodes, refreshNodes, updateError]);

  const stats = useMemo(() => {
    const onlineSet = new Set(liveData.online);
    const totalUp = liveData.online.reduce((sum, uuid) => sum + (liveData.data[uuid]?.network.totalUp ?? 0), 0);
    const totalDown = liveData.online.reduce((sum, uuid) => sum + (liveData.data[uuid]?.network.totalDown ?? 0), 0);
    const speedUp = liveData.online.reduce((sum, uuid) => sum + (liveData.data[uuid]?.network.up ?? 0), 0);
    const speedDown = liveData.online.reduce((sum, uuid) => sum + (liveData.data[uuid]?.network.down ?? 0), 0);
    const regions = new Set(nodes.filter((node) => onlineSet.has(node.uuid)).map((node) => node.region).filter(Boolean));

    return {
      online: liveData.online.length,
      total: nodes.length,
      totalUp,
      totalDown,
      speedUp,
      speedDown,
      onlineRegions: regions.size,
    };
  }, [liveData, nodes]);

  return {
    nodes,
    liveData,
    loading,
    error,
    liveReady,
    liveFresh,
    stats,
    refreshNodes,
    refreshLiveData,
  };
}

export function useNodeDirectory(options: Pick<UseHomeNodesOptions, "pollNodes"> = {}) {
  return useHomeNodes({
    includeLiveData: false,
    pollNodes: options.pollNodes ?? false,
    pollLiveData: false,
  });
}
