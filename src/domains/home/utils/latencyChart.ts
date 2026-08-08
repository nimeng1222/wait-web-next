export const LATENCY_CHART_MODES = ["tracks", "shared", "heat", "range"] as const;

export type LatencyChartMode = (typeof LATENCY_CHART_MODES)[number];

export type PingRecord = {
  task_id: number;
  time: string;
  value: number;
};

export type PingTaskSummary = {
  id: number;
  name: string;
  interval: number;
  loss: number;
  avg?: number;
  min?: number;
  max?: number;
};

export type PingResponse = {
  records?: PingRecord[];
  tasks?: PingTaskSummary[];
};

export type LatencyPoint = {
  time: number;
  value: number | null;
};

export type LatencySeries = {
  id: number;
  name: string;
  points: LatencyPoint[];
  summary: PingTaskSummary;
};

export type NetworkQuality = "excellent" | "stable" | "degraded" | "outage" | "unknown";

const CARRIER_PATTERNS = [
  /(?:中国)?电信|telecom|\bct\b/i,
  /(?:中国)?联通|unicom|\bcu\b/i,
  /(?:中国)?移动|mobile|\bcm\b/i,
] as const;

export function isLatencyChartMode(value: unknown): value is LatencyChartMode {
  return typeof value === "string" && LATENCY_CHART_MODES.some((mode) => mode === value);
}

export function buildLatencySeries(tasks: PingTaskSummary[], records: PingRecord[], limit = 3): LatencySeries[] {
  const recordMap = new Map<number, LatencyPoint[]>();

  for (const record of records) {
    if (!Number.isFinite(record.value)) continue;
    const time = new Date(record.time).getTime();
    if (!Number.isFinite(time)) continue;

    const points = recordMap.get(record.task_id) ?? [];
    points.push({ time, value: record.value < 0 ? null : record.value });
    recordMap.set(record.task_id, points);
  }

  const available = tasks
    .map((task) => ({
      id: task.id,
      name: task.name,
      summary: task,
      points: (recordMap.get(task.id) ?? []).sort((a, b) => a.time - b.time),
    }))
    .filter((series) => series.points.length > 0);
  const selected: LatencySeries[] = [];
  const selectedIDs = new Set<number>();

  // review-2026-08-08: Prefer one task for each carrier instead of blindly
  // taking the first three configured probes. Unmatched tasks remain fallback.
  for (const pattern of CARRIER_PATTERNS) {
    const match = available.find((series) => pattern.test(series.name) && !selectedIDs.has(series.id));
    if (match) {
      selected.push(match);
      selectedIDs.add(match.id);
    }
  }
  for (const series of available) {
    if (selected.length >= Math.max(0, limit)) break;
    if (!selectedIDs.has(series.id)) selected.push(series);
  }
  return selected.slice(0, Math.max(0, limit));
}

export function getCurrentLatency(series: LatencySeries, referenceTime?: number): number | null {
  const latest = series.points.at(-1);
  if (latest) {
    const maxAgeMs = Math.max(1, series.summary.interval) * 2_500;
    if (referenceTime !== undefined && referenceTime - latest.time > maxAgeMs) return null;
    return latest.value;
  }
  const current = series.summary.avg;
  return typeof current === "number" && Number.isFinite(current) && current >= 0 ? current : null;
}

export function getLatencyChartMax(series: LatencySeries[], floor = 100): number {
  const values = series.flatMap((item) => item.points.flatMap((point) => point.value === null ? [] : [point.value]));
  const maximum = Math.max(floor, ...values);
  if (maximum <= 100) return 100;
  if (maximum <= 200) return Math.ceil(maximum / 20) * 20;
  return Math.ceil(maximum / 50) * 50;
}

export function percentile(values: number[], quantile: number): number | null {
  const sorted = values.filter((value) => Number.isFinite(value)).sort((a, b) => a - b);
  if (sorted.length === 0) return null;
  const clamped = Math.max(0, Math.min(1, quantile));
  const index = (sorted.length - 1) * clamped;
  const lower = Math.floor(index);
  const upper = Math.ceil(index);
  const fraction = index - lower;
  return sorted[lower] + (sorted[upper] - sorted[lower]) * fraction;
}

export function buildHeatBuckets(
  points: LatencyPoint[],
  bucketCount = 14,
  startTime?: number,
  endTime?: number,
): Array<number | null> {
  const count = Math.max(1, Math.floor(bucketCount));
  const buckets = Array.from({ length: count }, () => ({ sum: 0, count: 0, loss: false }));
  if (points.length === 0) return buckets.map(() => null);

  const minTime = startTime ?? points[0].time;
  const maxTime = endTime ?? points.at(-1)?.time ?? minTime;

  for (const point of points) {
    if (point.time < minTime || point.time > maxTime) continue;
    const ratio = maxTime === minTime ? 1 : (point.time - minTime) / (maxTime - minTime);
    const index = Math.max(0, Math.min(count - 1, Math.floor(ratio * count)));
    if (point.value === null) {
      buckets[index].loss = true;
    } else {
      buckets[index].sum += point.value;
      buckets[index].count += 1;
    }
  }

  return buckets.map((bucket) => {
    if (bucket.loss) return -1;
    return bucket.count > 0 ? bucket.sum / bucket.count : null;
  });
}

export function buildLinePath(
  points: LatencyPoint[],
  width: number,
  height: number,
  maxValue: number,
  startTime?: number,
  endTime?: number,
  gapThresholdMs = Number.POSITIVE_INFINITY,
): string {
  if (points.length === 0 || width <= 0 || height <= 0 || maxValue <= 0) return "";
  const minTime = startTime ?? points[0].time;
  const maxTime = endTime ?? points.at(-1)?.time ?? minTime;
  let previousTime: number | null = null;
  let penDown = false;
  const commands: string[] = [];

  for (const point of points) {
    if (point.time < minTime || point.time > maxTime || point.value === null) {
      penDown = false;
      previousTime = point.time;
      continue;
    }
    const x = maxTime === minTime ? width : ((point.time - minTime) / (maxTime - minTime)) * width;
    const y = height - (Math.max(0, Math.min(point.value, maxValue)) / maxValue) * height;
    const hasGap = previousTime !== null && point.time - previousTime > gapThresholdMs;
    commands.push(`${penDown && !hasGap ? "L" : "M"} ${x.toFixed(2)} ${y.toFixed(2)}`);
    penDown = true;
    previousTime = point.time;
  }
  return commands.join(" ");
}

export function getNetworkQuality(series: LatencySeries[], referenceTime?: number): NetworkQuality {
  if (series.length === 0) return "unknown";
  const current = series.map((item) => getCurrentLatency(item, referenceTime));
  if (current.every((value) => value === null)) return "outage";

  const validCurrent = current.flatMap((value) => value === null ? [] : [value]);
  const maxCurrent = Math.max(0, ...validCurrent);
  const maxLoss = Math.max(0, ...series.map((item) => item.summary.loss));
  if (current.some((value) => value === null) || maxLoss >= 5 || maxCurrent >= 150) return "degraded";
  if (maxLoss >= 1 || maxCurrent >= 80) return "stable";
  return "excellent";
}
