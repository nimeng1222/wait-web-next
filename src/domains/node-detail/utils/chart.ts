import type { LiveData } from "@/domains/home/types";
import type { ChartPoint } from "./chartTypes";

export type { ChartPoint, ChartSeries } from "./chartTypes";

export type NodeStatus = "online" | "offline" | "unknown";

export function getNodeStatus(uuid: string, liveReady: boolean, liveData: LiveData): NodeStatus {
  if (!liveReady || !liveData.data[uuid]) return "unknown";
  return liveData.online.includes(uuid) ? "online" : "offline";
}

export function pointTolerance(points: ChartPoint[]) {
  const valued = points.filter((point) => typeof point.value === "number");
  if (valued.length < 2) return Number.POSITIVE_INFINITY;
  const times = [...new Set(valued.map((point) => point.time))].sort((a, b) => a - b);
  const gaps = times.slice(1).map((time, index) => time - times[index]).filter((gap) => gap > 0);
  if (gaps.length === 0) return Number.POSITIVE_INFINITY;
  gaps.sort((a, b) => a - b);
  return Math.max(30_000, gaps[Math.floor(gaps.length / 2)] * 1.5);
}

export function nearestPoint(points: ChartPoint[], time: number, maxDistance = pointTolerance(points)): ChartPoint | undefined {
  // Points are sorted once when the dataset changes. Binary search keeps hover O(log n).
  const valued = points.filter((point) => typeof point.value === "number");
  let low = 0;
  let high = valued.length;
  while (low < high) {
    const mid = (low + high) >>> 1;
    if (valued[mid].time < time) low = mid + 1;
    else high = mid;
  }
  const before = valued[low - 1];
  const after = valued[low];
  const nearest = !before ? after : !after ? before : time - before.time <= after.time - time ? before : after;
  return nearest && Math.abs(nearest.time - time) <= maxDistance ? nearest : undefined;
}

export function nearestSeriesTime(series: Array<{ points: ChartPoint[] }>, time: number): number | null {
  const allPoints = series.flatMap((item) => item.points).sort((a, b) => a.time - b.time);
  const nearest = nearestPoint(allPoints, time);
  return nearest?.time ?? null;
}

/**
 * Build an SVG path that breaks at null values so missing samples form gaps
 * instead of a continuous line across the hole.
 */
export function buildLinePathWithGaps(
  points: ChartPoint[],
  xForTime: (time: number) => number,
  yForValue: (value: number) => number,
): string {
  const parts: string[] = [];
  let penDown = false;
  for (const point of points) {
    if (point.value === null || !Number.isFinite(point.value)) {
      penDown = false;
      continue;
    }
    const cmd = penDown ? "L" : "M";
    parts.push(`${cmd} ${xForTime(point.time).toFixed(2)} ${yForValue(point.value).toFixed(2)}`);
    penDown = true;
  }
  return parts.join(" ");
}

/** Map a value into the plot box using an explicit [min,max] domain (may include negatives). */
export function makeYScaler(yMin: number, yMax: number, top: number, plotHeight: number) {
  const span = yMax - yMin || 1;
  return (value: number) => {
    const clamped = Math.max(yMin, Math.min(value, yMax));
    return top + plotHeight - ((clamped - yMin) / span) * plotHeight;
  };
}

/** Host-temperature chart domain: full legal sensor range in °C. */
export const HOST_TEMP_Y_MIN = -50;
export const HOST_TEMP_Y_MAX = 150;
export const HOST_TEMP_UNIT = "°C";
