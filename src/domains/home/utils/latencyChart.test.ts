import { describe, expect, it } from "vitest";
import {
  buildHeatBuckets,
  buildLatencySeries,
  buildLinePath,
  getCurrentLatency,
  getLatencyChartMax,
  getNetworkQuality,
  isLatencyChartMode,
  percentile,
  type PingRecord,
  type PingTaskSummary,
} from "./latencyChart";

const tasks: PingTaskSummary[] = [
  { id: 1, name: "Telecom", interval: 60, loss: 0, avg: 30 },
  { id: 2, name: "Unicom", interval: 60, loss: 0, avg: 40 },
  { id: 3, name: "Mobile", interval: 60, loss: 0, avg: 35 },
  { id: 4, name: "Extra", interval: 60, loss: 0, avg: 20 },
];

const records: PingRecord[] = [
  { task_id: 1, time: "2026-08-08T00:01:00Z", value: 28 },
  { task_id: 1, time: "2026-08-08T00:00:00Z", value: 32 },
  { task_id: 2, time: "2026-08-08T00:00:00Z", value: 41 },
  { task_id: 3, time: "2026-08-08T00:00:00Z", value: 36 },
  { task_id: 4, time: "2026-08-08T00:00:00Z", value: 20 },
  { task_id: 1, time: "invalid", value: 99 },
  { task_id: 2, time: "2026-08-08T00:01:00Z", value: -1 },
];

describe("latency chart data", () => {
  it("builds three ordered valid series", () => {
    const series = buildLatencySeries(tasks, records);

    expect(series.map((item) => item.name)).toEqual(["Telecom", "Unicom", "Mobile"]);
    expect(series[0].points.map((point) => point.value)).toEqual([32, 28]);
    expect(getCurrentLatency(series[0])).toBe(28);
  });

  it("validates persisted chart modes", () => {
    expect(isLatencyChartMode("tracks")).toBe(true);
    expect(isLatencyChartMode("heat")).toBe(true);
    expect(isLatencyChartMode("unknown")).toBe(false);
    expect(isLatencyChartMode(null)).toBe(false);
  });

  it("calculates percentile values with interpolation", () => {
    expect(percentile([10, 20, 30, 40], 0.5)).toBe(25);
    expect(percentile([10, 20, 30, 40], 0.95)).toBeCloseTo(38.5);
    expect(percentile([], 0.5)).toBeNull();
  });

  it("groups heat values without inventing missing buckets", () => {
    const points = [
      { time: 0, value: 20 },
      { time: 10, value: 40 },
      { time: 100, value: 80 },
    ];

    expect(buildHeatBuckets(points, 4)).toEqual([30, null, null, 80]);
  });

  it("builds bounded SVG paths and a rounded shared scale", () => {
    const series = buildLatencySeries(tasks, records);
    expect(getLatencyChartMax(series)).toBe(100);
    expect(buildLinePath(series[0].points, 100, 40, 100)).toBe("M 0.00 27.20 L 100.00 28.80");
    expect(buildLinePath([], 100, 40, 100)).toBe("");
  });

  it("prefers one task for each recognized carrier", () => {
    const shuffledTasks: PingTaskSummary[] = [
      { id: 9, name: "Other probe", interval: 60, loss: 0 },
      { id: 3, name: "中国移动", interval: 60, loss: 0 },
      { id: 1, name: "China Telecom", interval: 60, loss: 0 },
      { id: 2, name: "中国联通", interval: 60, loss: 0 },
    ];
    const carrierRecords = shuffledTasks.map((task) => ({
      task_id: task.id,
      time: "2026-08-08T00:00:00Z",
      value: 20 + task.id,
    }));

    expect(buildLatencySeries(shuffledTasks, carrierRecords).map((item) => item.id)).toEqual([1, 2, 3]);
  });

  it("keeps loss samples and breaks the line across loss and long gaps", () => {
    const lossRecords: PingRecord[] = [
      { task_id: 1, time: "2026-08-08T00:00:00Z", value: 20 },
      { task_id: 1, time: "2026-08-08T00:01:00Z", value: -1 },
      { task_id: 1, time: "2026-08-08T00:02:00Z", value: 30 },
      { task_id: 1, time: "2026-08-08T00:10:00Z", value: 40 },
    ];
    const series = buildLatencySeries(tasks.slice(0, 1), lossRecords)[0];

    expect(series.points.map((point) => point.value)).toEqual([20, null, 30, 40]);
    expect(getCurrentLatency(series)).toBe(40);
    expect(buildLinePath(series.points, 100, 40, 100, Date.parse("2026-08-08T00:00:00Z"), Date.parse("2026-08-08T00:10:00Z"), 120_000))
      .toBe("M 0.00 32.00 M 20.00 28.00 M 100.00 24.00");
    expect(buildHeatBuckets(series.points, 4)).toEqual([-1, null, null, 40]);
  });

  it("treats readings older than the sampling tolerance as stale", () => {
    const series = buildLatencySeries(tasks.slice(0, 1), records)[0];

    expect(getCurrentLatency(series, Date.parse("2026-08-08T00:03:29Z"))).toBe(28);
    expect(getCurrentLatency(series, Date.parse("2026-08-08T00:03:31Z"))).toBeNull();
    expect(getNetworkQuality([series], Date.parse("2026-08-08T00:03:31Z"))).toBe("outage");
  });

  it("rates network quality from current latency and loss", () => {
    const healthyRecords: PingRecord[] = tasks.slice(0, 3).map((task) => ({
      task_id: task.id,
      time: "2026-08-08T00:05:00Z",
      value: 20 + task.id,
    }));
    const excellent = buildLatencySeries(tasks.slice(0, 3), healthyRecords);
    expect(getNetworkQuality(excellent)).toBe("excellent");

    const degradedTasks = tasks.slice(0, 3).map((task) => ({ ...task, loss: task.id === 2 ? 8 : 0 }));
    expect(getNetworkQuality(buildLatencySeries(degradedTasks, records))).toBe("degraded");

    const outageRecords = tasks.slice(0, 3).map((task) => ({
      task_id: task.id,
      time: "2026-08-08T00:05:00Z",
      value: -1,
    }));
    expect(getNetworkQuality(buildLatencySeries(tasks.slice(0, 3), outageRecords))).toBe("outage");
  });
});
