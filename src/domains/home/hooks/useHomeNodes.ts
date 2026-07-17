import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRpc } from "@/app/providers/RpcProvider";
import type { LiveData, LiveDataRecord, NodeBasicInfo } from "../types";

const emptyLiveData: LiveData = { online: [], data: {} };

/** home 实时数据的轮询间隔（毫秒）（audit-L5）。 */
const REALTIME_POLL_INTERVAL_MS = 2000;

/** home 节点列表的刷新间隔（毫秒）（audit-L5）。 */
const NODE_LIST_REFRESH_INTERVAL_MS = 5000;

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
  const { call } = useRpc();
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

  useEffect(() => {
    if (!includeLiveData || !pollLiveData) {
      return;
    }

    let timer: number | undefined;
    let running = false;
    let cancelled = false;

    const tick = async () => {
      if (running || cancelled) {
        return;
      }

      running = true;
      try {
        await refreshLiveData();
      } catch (cause) {
        if (!cancelled) {
          setError(cause instanceof Error ? cause.message : "Failed to refresh live data");
        }
      } finally {
        running = false;
        if (!cancelled) {
          timer = window.setTimeout(tick, REALTIME_POLL_INTERVAL_MS);
        }
      }
    };

    timer = window.setTimeout(tick, REALTIME_POLL_INTERVAL_MS);

    return () => {
      cancelled = true;
      if (timer) {
        window.clearTimeout(timer);
      }
    };
  }, [includeLiveData, pollLiveData, refreshLiveData]);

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
