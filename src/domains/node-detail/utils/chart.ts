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
  let nearest: ChartPoint | undefined;
  let distance = Number.POSITIVE_INFINITY;
  for (const point of points) {
    const nextDistance = Math.abs(point.time - time);
    if (nextDistance < distance) {
      nearest = point;
      distance = nextDistance;
    }
  }
  return nearest && distance <= maxDistance ? nearest : undefined;
}

export function nearestSeriesTime(series: Array<{ points: ChartPoint[] }>, time: number): number | null {
  const allPoints = series.flatMap((item) => item.points);
  const nearest = nearestPoint(allPoints, time);
  return nearest?.time ?? null;
}
