import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRpc } from "@/app/providers/RpcProvider";
import { RPC2ConnectionState } from "@/shared/utils/rpc2";
import { subscribeDashboardUpdate } from "@/shared/utils/dashboardEvents";
import type { LiveData, LiveDataRecord, NodeBasicInfo } from "../types";

const emptyLiveData: LiveData = { online: [], data: {} };

/**
 * 实时数据主路径现已改为服务端推送（dashboard:update notification）。
 * 下面两个常量仅用于“降级轮询”：当 RPC2 连接断开超过 FALLBACK_AFTER_MS 时，
 * 临时按 FALLBACK_POLL_INTERVAL_MS 轮询，避免仪表盘在 WS 抖动时冻结。
 */
const FALLBACK_AFTER_MS = 5000;
const FALLBACK_POLL_INTERVAL_MS = 5000;

/** 前端防抖：连续多次推送事件合并成一次刷新，避免极端突发下频繁 setState。 */
const PUSH_DEBOUNCE_MS = 100;

/** home 节点列表（静态元数据）的刷新间隔。节点元数据慢变化，放宽到 15s。 */
const NODE_LIST_REFRESH_INTERVAL_MS = 15000;

type UseHomeNodesOptions = {
  includeLiveData?: boolean;
  pollNodes?: boolean;
  pollLiveData?: boolean;
};

function mapNodeBasicInfo(node: Record<string, unknown>): NodeBasicInfo {
  return {
    uuid: String(node.uuid ?? ""),
    name: String(node.name ?? ""),
    cpu_name: String(node.cpu_name ?? ""),
    virtualization: String(node.virtualization ?? ""),
    arch: String(node.arch ?? ""),
    cpu_cores: Number(node.cpu_cores ?? 0),
    os: String(node.os ?? ""),
    kernel_version: String(node.kernel_version ?? ""),
    gpu_name: String(node.gpu_name ?? ""),
    region: String(node.region ?? ""),
    mem_total: Number(node.mem_total ?? 0),
    swap_total: Number(node.swap_total ?? 0),
    disk_total: Number(node.disk_total ?? 0),
    version: String(node.version ?? ""),
    weight: Number(node.weight ?? 0),
    price: Number(node.price ?? 0),
    tags: String(node.tags ?? ""),
    billing_cycle: Number(node.billing_cycle ?? 0),
    currency: String(node.currency ?? ""),
    group: String(node.group ?? ""),
    public_remark: String(node.public_remark ?? ""),
    traffic_limit: Number(node.traffic_limit ?? 0),
    traffic_limit_type: node.traffic_limit_type as NodeBasicInfo["traffic_limit_type"],
    traffic_reset_type: (typeof node.traffic_reset_type === "string" ? node.traffic_reset_type : "none") as NodeBasicInfo["traffic_reset_type"],
    purchase_date: typeof node.purchase_date === "string" ? node.purchase_date : null,
    expired_at: String(node.expired_at ?? ""),
    created_at: String(node.created_at ?? ""),
    updated_at: String(node.updated_at ?? ""),
    ipv4: typeof node.ipv4 === "string" ? node.ipv4 : undefined,
    ipv6: typeof node.ipv6 === "string" ? node.ipv6 : undefined,
  };
}

function mapLiveRecord(record: Record<string, unknown>): LiveDataRecord {
  return {
    cpu: { usage: Number(record.cpu ?? 0) },
    ram: { used: Number(record.ram ?? 0) },
    swap: { used: Number(record.swap ?? 0) },
    load: {
      load1: Number(record.load ?? 0),
      load5: Number(record.load5 ?? 0),
      load15: Number(record.load15 ?? 0),
    },
    disk: { used: Number(record.disk ?? 0) },
    network: {
      up: Number(record.net_out ?? 0),
      down: Number(record.net_in ?? 0),
      totalUp: Number(record.net_total_out ?? record.net_total_up ?? 0),
      totalDown: Number(record.net_total_in ?? record.net_total_down ?? 0),
      cycleUp: Number(record.net_cycle_up ?? record.net_total_out ?? record.net_total_up ?? 0),
      cycleDown: Number(record.net_cycle_down ?? record.net_total_in ?? record.net_total_down ?? 0),
    },
    connections: {
      tcp: Number(record.connections ?? 0),
      udp: Number(record.connections_udp ?? 0),
    },
    gpu:
      record.gpu !== undefined
        ? {
            count: 0,
            average_usage: Number(record.gpu ?? 0),
            detailed_info: [],
          }
        : undefined,
    uptime: Number(record.uptime ?? 0),
    process: Number(record.process ?? 0),
    message: String(record.message ?? ""),
    updated_at: String(record.time ?? ""),
  };
}

export function useHomeNodes(options: UseHomeNodesOptions = {}) {
  const { call, connectionState } = useRpc();
  const includeLiveData = options.includeLiveData ?? true;
  const pollNodes = options.pollNodes ?? true;
  const pollLiveData = options.pollLiveData ?? includeLiveData;
  const [nodes, setNodes] = useState<NodeBasicInfo[]>([]);
  const [liveData, setLiveData] = useState<LiveData>(emptyLiveData);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [liveReady, setLiveReady] = useState(false);
  const stoppedRef = useRef(false);

  const refreshNodes = useCallback(async () => {
    const result = await call<Record<string, never>, Record<string, Record<string, unknown>>>("common:getNodes");
    const list = Object.values(result ?? {}).map(mapNodeBasicInfo);
    setNodes(list);
  }, [call]);

  const refreshLiveData = useCallback(async () => {
    const result = await call<Record<string, never>, Record<string, Record<string, unknown>>>("common:getNodesLatestStatus");
    const online = Object.values(result ?? {})
      .filter((entry) => Boolean(entry?.online))
      .map((entry) => String(entry.client ?? ""))
      .filter(Boolean);

    const data = Object.entries(result ?? {}).reduce<Record<string, LiveDataRecord>>((acc, [uuid, entry]) => {
      acc[uuid] = mapLiveRecord(entry);
      return acc;
    }, {});

    setLiveData({ online, data });
    setLiveReady(true);
  }, [call]);

  useEffect(() => {
    stoppedRef.current = false;
    setLoading(true);
    setError(null);
    if (!includeLiveData) {
      setLiveData(emptyLiveData);
      setLiveReady(false);
    }

    const initialRequests = includeLiveData
      ? [refreshNodes(), refreshLiveData()]
      : [refreshNodes()];

    void Promise.allSettled(initialRequests)
      .then((results) => {
        const failure = results.find((result) => result.status === "rejected");
        if (failure?.status === "rejected") {
          setError(failure.reason instanceof Error ? failure.reason.message : "Failed to load homepage nodes");
        }
      })
      .finally(() => {
        if (!stoppedRef.current) {
          setLoading(false);
        }
      });

    return () => {
      stoppedRef.current = true;
    };
  }, [includeLiveData, refreshLiveData, refreshNodes]);

  // 实时数据：服务端推送为主路径，降级轮询为兜底。
  //
  // - 推送路径：订阅 dashboard:update（RpcProvider 在收到后端 notification 时 emit），
  //   加 PUSH_DEBOUNCE_MS 防抖合并突发，然后调 refreshLiveData()。
  // - 降级路径：当 RPC2 连接非 CONNECTED 超过 FALLBACK_AFTER_MS（例如 WS 抖动/重连中），
  //   启动 FALLBACK_POLL_INTERVAL_MS 的轮询兜底，避免仪表盘冻结；连接恢复后停掉兜底。
  //   （connectionState 在依赖数组里，状态变化时整个 effect cleanup 重跑，自动启停降级。）
  useEffect(() => {
    if (!includeLiveData || !pollLiveData) {
      return undefined;
    }

    let cancelled = false;
    let debounceTimer: number | undefined;

    // 推送触发：防抖后刷新。refreshLiveData 内部已有 setLiveData，多次调用幂等。
    const triggerRefresh = () => {
      if (cancelled) {
        return;
      }
      if (debounceTimer) {
        window.clearTimeout(debounceTimer);
      }
      debounceTimer = window.setTimeout(() => {
        void refreshLiveData().catch((cause) => {
          if (!cancelled) {
            setError(cause instanceof Error ? cause.message : "Failed to refresh live data");
          }
        });
      }, PUSH_DEBOUNCE_MS);
    };

    const unsubscribe = subscribeDashboardUpdate(triggerRefresh);

    // 降级轮询：仅在断开时启动一个延后的定时器；effect 重跑（含连接恢复）时自动清理。
    let fallbackTimer: number | undefined;
    if (connectionState !== RPC2ConnectionState.CONNECTED) {
      const tick = () => {
        if (cancelled) {
          return;
        }
        void refreshLiveData().catch(() => {
          // 降级路径出错不打扰用户（推送路径仍会重试）。
        });
        fallbackTimer = window.setTimeout(tick, FALLBACK_POLL_INTERVAL_MS);
      };
      // 首次延迟 FALLBACK_AFTER_MS 启动，避免短暂重连也触发兜底。
      fallbackTimer = window.setTimeout(tick, FALLBACK_AFTER_MS);
    }

    return () => {
      cancelled = true;
      unsubscribe();
      if (debounceTimer) {
        window.clearTimeout(debounceTimer);
      }
      if (fallbackTimer) {
        window.clearTimeout(fallbackTimer);
      }
    };
  }, [includeLiveData, pollLiveData, refreshLiveData, connectionState]);

  useEffect(() => {
    if (!pollNodes) {
      return;
    }

    const timer = window.setInterval(() => {
      void refreshNodes().catch((cause) => {
        setError(cause instanceof Error ? cause.message : "Failed to refresh nodes");
      });
    }, NODE_LIST_REFRESH_INTERVAL_MS);

    return () => {
      window.clearInterval(timer);
    };
  }, [pollNodes, refreshNodes]);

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
