import type { ChartPoint, ChartSeries } from "./chartTypes";

export type { ChartPoint, ChartSeries };

export const HOST_TEMP_MIN = -50;
export const HOST_TEMP_MAX = 150;
export const HOST_TEMP_UNIT = "°C";

export type TempHistoryRecord = {
  time: string;
  temp?: number;
  temp_status?: string;
};

/**
 * Build the host-temperature series with explicit gaps for missing samples.
 * A valid 0°C is kept; missing/unsupported/error rows become null breaks so
 * the line is never drawn across the hole or down to 0°C.
 */
export function buildTemperatureSeries(
  records: TempHistoryRecord[],
  name: string,
  color = "#f43f5e",
): ChartSeries {
  const points: ChartPoint[] = [];
  for (const record of records) {
    const time = new Date(record.time).getTime();
    if (!Number.isFinite(time)) continue;
    const ok = record.temp_status === "ok" && typeof record.temp === "number" && Number.isFinite(record.temp);
    points.push({
      time,
      label: record.time,
      value: ok ? (record.temp as number) : null,
    });
  }
  points.sort((a, b) => a.time - b.time);
  return { name, color, points };
}

/** Y-axis ticks spanning the Celsius domain. */
export function temperatureYTicks(yMin = HOST_TEMP_MIN, yMax = HOST_TEMP_MAX, count = 5): number[] {
  const ticks: number[] = [];
  for (let i = 0; i < count; i++) {
    ticks.push(yMax - ((yMax - yMin) * i) / (count - 1));
  }
  return ticks;
}

/** Tooltip label for a temperature point: °C when present, dash when missing. */
export function formatTempPointValue(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—";
  return `${value.toFixed(1)}${HOST_TEMP_UNIT}`;
}
