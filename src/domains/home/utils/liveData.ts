// 实时数据（LiveDataRecord）的映射、字段级相等判断与 structural sharing 合并。
//
// 后端推送（dashboard:update）与 RPC（common:getNodesLatestStatus）共用同一套
// 记录形状，这里把映射和合并逻辑收敛到一处，保证两条路径产出的 LiveData 一致，
// 且引用稳定（未变化的节点复用旧对象），让下游 memo 组件（HomeNodeCard 等）
// 能跳过重渲染。

import type { LiveData, LiveDataRecord } from "../types";

/** 把后端单节点状态记录映射成前端 LiveDataRecord。 */
export function mapLiveRecord(record: Record<string, unknown>): LiveDataRecord {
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
      // review-2026-10-23 R10: realtime RPC connections already includes UDP;
      // the frontend model keeps TCP and UDP separate (history stores TCP).
      tcp: Math.max(0, Number(record.connections ?? 0) - Number(record.connections_udp ?? 0)),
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
    // Host temperature: value is optional and must stay distinguishable from 0°C.
    temp: typeof record.temp === "number" ? record.temp : undefined,
    temp_status: typeof record.temp_status === "string" ? record.temp_status : undefined,
  };
}

type GpuInfo = NonNullable<LiveDataRecord["gpu"]>;

function gpuEqual(prevGpu: GpuInfo | undefined, nextGpu: GpuInfo | undefined): boolean {
  if (prevGpu === nextGpu) {
    return true;
  }
  if (!prevGpu || !nextGpu) {
    return !prevGpu && !nextGpu;
  }
  if (prevGpu.count !== nextGpu.count || prevGpu.average_usage !== nextGpu.average_usage) {
    return false;
  }
  if (prevGpu.detailed_info.length !== nextGpu.detailed_info.length) {
    return false;
  }
  return prevGpu.detailed_info.every((info, index) => {
    const other = nextGpu.detailed_info[index];
    return (
      info.name === other.name &&
      info.memory_total === other.memory_total &&
      info.memory_used === other.memory_used &&
      info.utilization === other.utilization &&
      info.temperature === other.temperature
    );
  });
}

/**
 * Format a host-temperature sample for display. Missing/unsupported/unavailable
 * and read errors are distinguishable from a valid 0°C reading.
 */
export function formatHostTemp(
  temp: number | undefined,
  status: string | undefined,
  labels: { missing: string; unsupported: string; unavailable: string; error: string },
): string {
  const s = (status || "missing").toLowerCase();
  if (s !== "ok" || typeof temp !== "number" || !Number.isFinite(temp)) {
    switch (s) {
      case "unsupported":
        return labels.unsupported;
      case "unavailable":
        return labels.unavailable;
      case "error":
        return labels.error;
      default:
        return labels.missing;
    }
  }
  return `${temp.toFixed(1)}°C`;
}

/**
 * Whether a host-temperature sample carries a displayable reading. Overview
 * rows/cards render only on this path; other statuses hide the metric entirely.
 */
export function hasHostTempReading(temp: number | undefined, status: string | undefined): boolean {
  return status === "ok" && typeof temp === "number" && Number.isFinite(temp);
}

/**
 * LiveDataRecord 全字段相等判断（structural sharing 与 HomeNodeCard memo 共用）。
 * 字段必须覆盖完整：cpu.usage、ram.used、swap.used、load1/5/15、disk.used、
 * network.up/down/totalUp/totalDown/cycleUp/cycleDown、connections.tcp/udp、
 * gpu、temp、temp_status、uptime、process、message、updated_at。
 */
export function liveRecordsEqual(
  prevLive: LiveDataRecord | undefined,
  nextLive: LiveDataRecord | undefined,
): boolean {
  if (prevLive === nextLive) {
    return true;
  }
  if (!prevLive || !nextLive) {
    return !prevLive && !nextLive;
  }

  return (
    prevLive.cpu.usage === nextLive.cpu.usage &&
    prevLive.ram.used === nextLive.ram.used &&
    prevLive.swap.used === nextLive.swap.used &&
    prevLive.load.load1 === nextLive.load.load1 &&
    prevLive.load.load5 === nextLive.load.load5 &&
    prevLive.load.load15 === nextLive.load.load15 &&
    prevLive.disk.used === nextLive.disk.used &&
    prevLive.network.up === nextLive.network.up &&
    prevLive.network.down === nextLive.network.down &&
    prevLive.network.totalUp === nextLive.network.totalUp &&
    prevLive.network.totalDown === nextLive.network.totalDown &&
    (prevLive.network.cycleUp ?? 0) === (nextLive.network.cycleUp ?? 0) &&
    (prevLive.network.cycleDown ?? 0) === (nextLive.network.cycleDown ?? 0) &&
    prevLive.connections.tcp === nextLive.connections.tcp &&
    prevLive.connections.udp === nextLive.connections.udp &&
    gpuEqual(prevLive.gpu, nextLive.gpu) &&
    (prevLive.temp ?? null) === (nextLive.temp ?? null) &&
    (prevLive.temp_status ?? "") === (nextLive.temp_status ?? "") &&
    prevLive.uptime === nextLive.uptime &&
    prevLive.process === nextLive.process &&
    prevLive.message === nextLive.message &&
    prevLive.updated_at === nextLive.updated_at
  );
}

/**
 * 用一份全量状态快照（推送 payload 或 RPC 响应）合并出新的 LiveData，
 * 做 structural sharing：
 * - 字段级相等的节点复用旧的 LiveDataRecord 引用；
 * - online 数组内容相同则复用旧数组引用；
 * - 全部相同（含节点集合）则直接返回 prev，调用方据此跳过 setState。
 */
export function mergeLiveData(
  prev: LiveData,
  result: Record<string, Record<string, unknown>>,
): LiveData {
  let dataChanged = false;
  const data: Record<string, LiveDataRecord> = {};
  for (const [uuid, entry] of Object.entries(result)) {
    const mapped = mapLiveRecord(entry);
    const prevRecord = prev.data[uuid];
    if (prevRecord && liveRecordsEqual(prevRecord, mapped)) {
      data[uuid] = prevRecord;
    } else {
      data[uuid] = mapped;
      dataChanged = true;
    }
  }
  // 节点被移除（key 集合缩小）也算变化。
  if (Object.keys(prev.data).length !== Object.keys(data).length) {
    dataChanged = true;
  }

  const online = Object.values(result)
    .filter((entry) => Boolean(entry?.online))
    .map((entry) => String(entry.client ?? ""))
    .filter(Boolean);
  const onlineChanged =
    online.length !== prev.online.length ||
    online.some((uuid, index) => uuid !== prev.online[index]);

  if (!dataChanged && !onlineChanged) {
    return prev;
  }
  return {
    online: onlineChanged ? online : prev.online,
    data: dataChanged ? data : prev.data,
  };
}
