import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { RPC2ConnectionState } from "@/shared/utils/rpc2";
import { emitRpcAlive } from "@/shared/utils/dashboardEvents";
import { isLiveSnapshotFresh, LIVE_SNAPSHOT_STALE_AFTER_MS, useHomeNodes } from "./useHomeNodes";

const mocks = vi.hoisted(() => ({
  call: vi.fn(),
  connectionState: "connected" as string,
}));

vi.mock("@/app/providers/RpcProvider", () => ({
  useRpc: () => ({
    call: mocks.call,
    connectionState: mocks.connectionState,
  }),
}));

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((nextResolve) => {
    resolve = nextResolve;
  });
  return { promise, resolve };
}

function snapshot(uuid: string, cpu: number) {
  return {
    [uuid]: {
      client: uuid,
      online: true,
      cpu,
      time: "2026-08-07T00:00:00Z",
    },
  };
}

describe("useHomeNodes live snapshots", () => {
  beforeEach(() => {
    mocks.call.mockReset();
    mocks.connectionState = RPC2ConnectionState.CONNECTED;
  });

  it("does not let a delayed node A response replace node B data", async () => {
    const nodeA = deferred<Record<string, Record<string, unknown>>>();
    const nodeB = deferred<Record<string, Record<string, unknown>>>();
    mocks.call.mockImplementation((method: string, params?: { uuid?: string }) => {
      if (method === "common:getNodes") return Promise.resolve({});
      if (method === "common:getNodesLatestStatus") {
        return params?.uuid === "node-a" ? nodeA.promise : nodeB.promise;
      }
      throw new Error(`Unexpected method: ${method}`);
    });

    const { result, rerender } = renderHook(
      ({ uuid }) => useHomeNodes({ liveDataUuid: uuid, pollLiveData: false, pollNodes: false }),
      { initialProps: { uuid: "node-a" } },
    );

    await waitFor(() => {
      expect(mocks.call).toHaveBeenCalledWith("common:getNodesLatestStatus", { uuid: "node-a" }, { idempotent: true });
    });
    rerender({ uuid: "node-b" });
    await waitFor(() => {
      expect(mocks.call).toHaveBeenCalledWith("common:getNodesLatestStatus", { uuid: "node-b" }, { idempotent: true });
    });

    await act(async () => {
      nodeB.resolve(snapshot("node-b", 22));
      await nodeB.promise;
    });
    expect(result.current.liveData.data["node-b"]?.cpu.usage).toBe(22);

    await act(async () => {
      nodeA.resolve(snapshot("node-a", 99));
      await nodeA.promise;
    });
    expect(result.current.liveData.data["node-b"]?.cpu.usage).toBe(22);
    expect(result.current.liveData.data["node-a"]).toBeUndefined();
  });

  it("keeps a successful HTTP snapshot usable while WebSocket is disconnected", async () => {
    mocks.connectionState = RPC2ConnectionState.DISCONNECTED;
    mocks.call.mockImplementation((method: string) => {
      if (method === "common:getNodes") return Promise.resolve({});
      if (method === "common:getNodesLatestStatus") return Promise.resolve(snapshot("node-a", 42));
      throw new Error(`Unexpected method: ${method}`);
    });

    const { result } = renderHook(() => useHomeNodes({ pollLiveData: false, pollNodes: false }));
    await waitFor(() => expect(result.current.liveReady).toBe(true));
    expect(result.current.liveFresh).toBe(true);
    expect(result.current.liveData.online).toContain("node-a");
  });

  // review-2026-11-30 P2-22: WS heartbeat / inbound frames refresh liveFresh.
  it("refreshes liveFresh when emitRpcAlive signals link health", async () => {
    vi.useFakeTimers();
    try {
      mocks.call.mockImplementation((method: string) => {
        if (method === "common:getNodes") return Promise.resolve({});
        if (method === "common:getNodesLatestStatus") return Promise.resolve({});
        throw new Error(`Unexpected method: ${method}`);
      });

      const { result } = renderHook(() => useHomeNodes({ pollLiveData: true, pollNodes: false }));
      await act(async () => {
        await vi.advanceTimersByTimeAsync(10);
      });
      expect(result.current.liveReady).toBe(true);
      expect(result.current.liveFresh).toBe(true);

      await act(async () => {
        await vi.advanceTimersByTimeAsync(LIVE_SNAPSHOT_STALE_AFTER_MS + 100);
      });
      expect(result.current.liveFresh).toBe(false);

      act(() => {
        emitRpcAlive();
      });
      expect(result.current.liveFresh).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("live snapshot freshness", () => {
  it("expires snapshots after the fallback tolerance", () => {
    const receivedAt = 1_000;
    expect(isLiveSnapshotFresh(receivedAt, receivedAt + LIVE_SNAPSHOT_STALE_AFTER_MS)).toBe(true);
    expect(isLiveSnapshotFresh(receivedAt, receivedAt + LIVE_SNAPSHOT_STALE_AFTER_MS + 1)).toBe(false);
    expect(isLiveSnapshotFresh(null, receivedAt)).toBe(false);
  });
});
