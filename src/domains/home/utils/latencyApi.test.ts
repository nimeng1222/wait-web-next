import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requestEnvelope: vi.fn(),
}));

vi.mock("@/shared/utils/http", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/shared/utils/http")>();
  return { ...actual, requestEnvelope: mocks.requestEnvelope };
});

import { clearLatencyRequestCache, loadNodeLatency, validatePingBatchResponse } from "./latencyApi";

const nodeResponse = {
  records: [{ task_id: 1, time: "2026-08-08T00:00:00Z", value: 42 }],
  tasks: [{ id: 1, name: "Telecom", interval: 60, loss: 0, avg: 42, min: 42, max: 42 }],
};

describe("latency request batching", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    clearLatencyRequestCache();
    mocks.requestEnvelope.mockReset();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("validates and batches multiple node requests", async () => {
    mocks.requestEnvelope.mockResolvedValue({
      status: "success",
      data: { "node-a": nodeResponse, "node-b": nodeResponse },
    });

    const first = loadNodeLatency("node-a");
    const second = loadNodeLatency("node-b");
    await vi.runAllTimersAsync();

    await expect(first).resolves.toEqual(nodeResponse);
    await expect(second).resolves.toEqual(nodeResponse);
    expect(mocks.requestEnvelope).toHaveBeenCalledTimes(1);
    expect(mocks.requestEnvelope.mock.calls[0][0]).toContain("node-a%2Cnode-b");

    await expect(loadNodeLatency("node-a")).resolves.toEqual(nodeResponse);
    expect(mocks.requestEnvelope).toHaveBeenCalledTimes(1);
  });

  it("rejects malformed batch payloads", () => {
    expect(() => validatePingBatchResponse({ nodes: { "node-a": { records: "bad", tasks: [] } } })).toThrow();
    expect(validatePingBatchResponse({ nodes: { "node-a": nodeResponse } })).toEqual({ "node-a": nodeResponse });
  });
});
