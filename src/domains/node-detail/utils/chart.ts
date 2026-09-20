import type { LiveData } from "@/domains/home/types";

export type ChartPoint = {
  time: number;
  label: string;
  value: number;
};

export type NodeStatus = "online" | "offline" | "unknown";

export function getNodeStatus(uuid: string, liveReady: boolean, liveData: LiveData): NodeStatus {
  if (!liveReady || !liveData.data[uuid]) return "unknown";
  return liveData.online.includes(uuid) ? "online" : "offline";
}

export function pointTolerance(points: ChartPoint[]) {
  if (points.length < 2) return Number.POSITIVE_INFINITY;
  const times = [...new Set(points.map((point) => point.time))].sort((a, b) => a - b);
  const gaps = times.slice(1).map((time, index) => time - times[index]).filter((gap) => gap > 0);
  if (gaps.length === 0) return Number.POSITIVE_INFINITY;
  gaps.sort((a, b) => a - b);
  return Math.max(30_000, gaps[Math.floor(gaps.length / 2)] * 1.5);
}

export function nearestPoint(points: ChartPoint[], time: number, maxDistance = pointTolerance(points)): ChartPoint | undefined {
  // Points are sorted once when the dataset changes. Binary search keeps hover O(log n).
  let low = 0;
  let high = points.length;
  while (low < high) {
    const mid = (low + high) >>> 1;
    if (points[mid].time < time) low = mid + 1;
    else high = mid;
  }
  const before = points[low - 1];
  const after = points[low];
  const nearest = !before ? after : !after ? before : time - before.time <= after.time - time ? before : after;
  return nearest && Math.abs(nearest.time - time) <= maxDistance ? nearest : undefined;
}

export function nearestSeriesTime(series: Array<{ points: ChartPoint[] }>, time: number): number | null {
  const allPoints = series.flatMap((item) => item.points).sort((a, b) => a.time - b.time);
  const nearest = nearestPoint(allPoints, time);
  return nearest?.time ?? null;
}
