import { describe, it, expect } from "vitest";
import { formatHostTemp, hasHostTempReading, liveRecordsEqual, mapLiveRecord, mergeLiveData } from "./liveData";
import type { LiveData } from "../types";

function makeRawRecord(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    client: "uuid-1",
    time: "2026-07-19T00:00:00Z",
    cpu: 10,
    ram: 1024,
    swap: 0,
    load: 0.5,
    load5: 0.6,
    load15: 0.7,
    disk: 2048,
    net_in: 100,
    net_out: 200,
    net_total_up: 1000,
    net_total_down: 2000,
    net_cycle_up: 500,
    net_cycle_down: 800,
    process: 120,
    connections: 30,
    connections_udp: 5,
    online: true,
    uptime: 3600,
    ...overrides,
  };
}

describe("realtime connection mapping (review-2026-10-23 R10)", () => {
  it("keeps TCP and UDP separate when the RPC field is a total", () => {
    const live = mapLiveRecord(makeRawRecord({ connections: 13, connections_udp: 3 }));
    expect(live.connections).toEqual({ tcp: 10, udp: 3 });
    expect(live.connections.tcp + live.connections.udp).toBe(13);
  });

  it("supports TCP-only responses without a UDP field", () => {
    const live = mapLiveRecord(makeRawRecord({ connections: 10, connections_udp: undefined }));
    expect(live.connections).toEqual({ tcp: 10, udp: 0 });
  });
});

describe("liveRecordsEqual", () => {
  const base = mapLiveRecord(makeRawRecord());

  it("treats records mapped from identical raw data as equal", () => {
    expect(liveRecordsEqual(base, mapLiveRecord(makeRawRecord()))).toBe(true);
  });

  it("detects changes in every previously-missed field", () => {
    const cases: Array<[string, Record<string, unknown>]> = [
      ["swap", { swap: 1 }],
      ["load1", { load: 0.9 }],
      ["load5", { load5: 0.9 }],
      ["load15", { load15: 0.9 }],
      ["connections.tcp", { connections: 31 }],
      ["connections.udp", { connections_udp: 6 }],
      ["uptime", { uptime: 3601 }],
      ["gpu", { gpu: 42 }],
      ["network.cycleUp", { net_cycle_up: 501 }],
      ["network.cycleDown", { net_cycle_down: 801 }],
      ["process", { process: 121 }],
      ["updated_at", { time: "2026-07-19T00:00:01Z" }],
    ];
    for (const [field, overrides] of cases) {
      expect(liveRecordsEqual(base, mapLiveRecord(makeRawRecord(overrides))), field).toBe(false);
    }
  });

  it("handles undefined on either side", () => {
    expect(liveRecordsEqual(undefined, undefined)).toBe(true);
    expect(liveRecordsEqual(base, undefined)).toBe(false);
    expect(liveRecordsEqual(undefined, base)).toBe(false);
  });
});

describe("mergeLiveData (structural sharing)", () => {
  it("returns the previous LiveData reference when nothing changed", () => {
    const prev: LiveData = mergeLiveData({ online: [], data: {} }, { "uuid-1": makeRawRecord() });
    const next = mergeLiveData(prev, { "uuid-1": makeRawRecord() });

    expect(next).toBe(prev); // 全部相同 → 复用整个对象，调用方可跳过 setState
  });

  it("reuses unchanged records and the online array when only one node changes", () => {
    const first = mergeLiveData({ online: [], data: {} }, {
      "uuid-1": makeRawRecord(),
      "uuid-2": makeRawRecord({ client: "uuid-2" }),
    });

    const second = mergeLiveData(first, {
      "uuid-1": makeRawRecord({ cpu: 55 }), // 只有 uuid-1 的 cpu 变了
      "uuid-2": makeRawRecord({ client: "uuid-2" }),
    });

    expect(second).not.toBe(first);
    expect(second.data["uuid-1"]).not.toBe(first.data["uuid-1"]);
    expect(second.data["uuid-2"]).toBe(first.data["uuid-2"]); // 未变节点复用旧引用
    expect(second.online).toBe(first.online); // online 内容相同 → 复用旧数组
  });

  it("creates a new online array only when its content changes", () => {
    const first = mergeLiveData({ online: [], data: {} }, { "uuid-1": makeRawRecord() });
    const second = mergeLiveData(first, { "uuid-1": makeRawRecord({ online: false }) });

    expect(second).not.toBe(first);
    expect(second.online).not.toBe(first.online);
    expect(second.online).toEqual([]);
  });

  it("treats a removed node as a change", () => {
    const first = mergeLiveData({ online: [], data: {} }, {
      "uuid-1": makeRawRecord(),
      "uuid-2": makeRawRecord({ client: "uuid-2" }),
    });
    const second = mergeLiveData(first, { "uuid-1": makeRawRecord() });

    expect(second).not.toBe(first);
    expect(second.data["uuid-2"]).toBeUndefined();
    expect(second.data["uuid-1"]).toBe(first.data["uuid-1"]);
  });
});

describe("host temperature mapping and formatting", () => {
  it("keeps valid 0°C distinct from missing", () => {
    const zero = mapLiveRecord(makeRawRecord({ temp: 0, temp_status: "ok" }));
    expect(zero.temp).toBe(0);
    expect(zero.temp_status).toBe("ok");
    const missing = mapLiveRecord(makeRawRecord({}));
    expect(missing.temp).toBeUndefined();
  });

  it("detects temperature changes in equality checks", () => {
    const a = mapLiveRecord(makeRawRecord({ temp: 40, temp_status: "ok" }));
    const b = mapLiveRecord(makeRawRecord({ temp: 41, temp_status: "ok" }));
    const c = mapLiveRecord(makeRawRecord({ temp: 40, temp_status: "ok" }));
    const statusChanged = mapLiveRecord(makeRawRecord({ temp: 40, temp_status: "error" }));
    expect(liveRecordsEqual(a, c)).toBe(true);
    expect(liveRecordsEqual(a, b)).toBe(false);
    expect(liveRecordsEqual(a, statusChanged)).toBe(false);
  });

  it("formats status labels and celsius values", () => {
    const labels = {
      missing: "—",
      unsupported: "不支持",
      unavailable: "不可用",
      error: "读取失败",
    };
    expect(formatHostTemp(42.5, "ok", labels)).toBe("42.5°C");
    expect(formatHostTemp(0, "ok", labels)).toBe("0.0°C");
    expect(formatHostTemp(undefined, "missing", labels)).toBe("—");
    expect(formatHostTemp(undefined, "unsupported", labels)).toBe("不支持");
    expect(formatHostTemp(undefined, "unavailable", labels)).toBe("不可用");
    expect(formatHostTemp(undefined, "error", labels)).toBe("读取失败");
    // status=ok but no value must not invent 0°C
    expect(formatHostTemp(undefined, "ok", labels)).toBe("—");
  });
});

describe("hasHostTempReading", () => {
  it("accepts only ok status with a finite reading", () => {
    expect(hasHostTempReading(45, "ok")).toBe(true);
    expect(hasHostTempReading(0, "ok")).toBe(true);
    expect(hasHostTempReading(-10, "ok")).toBe(true);
    expect(hasHostTempReading(120, "ok")).toBe(true);
  });

  it("rejects non-ok statuses and missing fields", () => {
    expect(hasHostTempReading(undefined, "missing")).toBe(false);
    expect(hasHostTempReading(undefined, "unsupported")).toBe(false);
    expect(hasHostTempReading(undefined, "unavailable")).toBe(false);
    expect(hasHostTempReading(undefined, "error")).toBe(false);
    expect(hasHostTempReading(45, "unavailable")).toBe(false);
    expect(hasHostTempReading(45, undefined)).toBe(false);
    expect(hasHostTempReading(undefined, "ok")).toBe(false);
    expect(hasHostTempReading(Number.NaN, "ok")).toBe(false);
  });
});
