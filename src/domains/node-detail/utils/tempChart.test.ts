import { describe, expect, it } from "vitest";

import {
  buildLinePathWithGaps,
  makeYScaler,
  HOST_TEMP_Y_MAX,
  HOST_TEMP_Y_MIN,
  HOST_TEMP_UNIT,
} from "../utils/chart";
import {
  buildTemperatureSeries,
  formatTempPointValue,
  temperatureYTicks,
} from "../utils/tempChart";

const x = (time: number) => time;
const y = (value: number) => value;

describe("temperature series (R4)", () => {
  it("maps -10/0/45/120°C including valid 0°C", () => {
    const series = buildTemperatureSeries(
      [
        { time: "2026-01-01T00:00:00Z", temp: -10, temp_status: "ok" },
        { time: "2026-01-01T00:01:00Z", temp: 0, temp_status: "ok" },
        { time: "2026-01-01T00:02:00Z", temp: 45, temp_status: "ok" },
        { time: "2026-01-01T00:03:00Z", temp: 120, temp_status: "ok" },
      ],
      "Temperature",
    );
    expect(series.points.map((p) => p.value)).toEqual([-10, 0, 45, 120]);
    expect(series.name).toBe("Temperature");
  });

  it("turns valid→missing→valid into a gap, not a continuous line", () => {
    const built = buildTemperatureSeries(
      [
        { time: "2026-01-01T00:00:00Z", temp: 45, temp_status: "ok" },
        { time: "2026-01-01T00:01:00Z", temp: 0, temp_status: "missing" },
        { time: "2026-01-01T00:02:00Z", temp: 50, temp_status: "ok" },
      ],
      "Temperature",
    );
    expect(built.points.map((p) => p.value)).toEqual([45, null, 50]);
    const path = buildLinePathWithGaps(built.points, x, y);
    // Two separate subpaths (two M commands) and no L across the hole.
    expect(path.match(/M /g)?.length).toBe(2);
    expect(path.includes("L")).toBe(false);
    // The missing sample must not be drawn as 0°C.
    expect(path).not.toMatch(/L 1 0/);
    expect(path).not.toContain("0.00)");
  });

  it("does not clamp negative or >100 values onto a percent scale", () => {
    const scale = makeYScaler(HOST_TEMP_Y_MIN, HOST_TEMP_Y_MAX, 0, 200);
    const yNeg = scale(-10);
    const yHot = scale(120);
    const yZero = scale(0);
    // Lower temperature plots higher on the SVG y axis... actually y grows down.
    // -10°C must sit below 0°C on the plot (larger y than 0°C).
    expect(yNeg).toBeGreaterThan(yZero);
    // 120°C must sit above 0°C (smaller y) and inside the box.
    expect(yHot).toBeLessThan(yZero);
    expect(yHot).toBeGreaterThanOrEqual(0);
    expect(yNeg).toBeLessThanOrEqual(200);
  });

  it("uses a Celsius unit and domain", () => {
    expect(HOST_TEMP_UNIT).toBe("°C");
    expect(HOST_TEMP_Y_MIN).toBe(-50);
    expect(HOST_TEMP_Y_MAX).toBe(150);
    const ticks = temperatureYTicks();
    expect(ticks[0]).toBe(150);
    expect(ticks[ticks.length - 1]).toBe(-50);
  });

  it("formats tooltip values in °C and dashes for missing", () => {
    expect(formatTempPointValue(45)).toBe(`45.0${HOST_TEMP_UNIT}`);
    expect(formatTempPointValue(0)).toBe(`0.0${HOST_TEMP_UNIT}`);
    expect(formatTempPointValue(-10)).toBe(`-10.0${HOST_TEMP_UNIT}`);
    expect(formatTempPointValue(null)).toBe("—");
    expect(formatTempPointValue(undefined)).toBe("—");
  });
});

describe("line path gaps", () => {
  it("starts a new subpath after each null", () => {
    const path = buildLinePathWithGaps(
      [
        { time: 0, label: "0", value: 45 },
        { time: 1, label: "1", value: null },
        { time: 2, label: "2", value: 50 },
        { time: 3, label: "3", value: 55 },
      ],
      x,
      y,
    );
    // M 0.00 45.00 M 2.00 50.00 L 3.00 55.00
    expect(path.startsWith("M ")).toBe(true);
    expect(path.split(" M ").length).toBe(2);
    expect(path.endsWith("L 3.00 55.00")).toBe(true);
  });

  it("keeps percent charts unchanged when values stay in 0–100", () => {
    const scale = makeYScaler(0, 100, 0, 100);
    expect(scale(0)).toBeCloseTo(100);
    expect(scale(100)).toBeCloseTo(0);
    expect(scale(50)).toBeCloseTo(50);
  });
});
