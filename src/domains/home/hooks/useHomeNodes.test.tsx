import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { RPC2ConnectionState } from "@/shared/utils/rpc2";
import { useHomeNodes } from "./useHomeNodes";

const mocks = vi.hoisted(() => ({
  call: vi.fn(),
}));

vi.mock("@/app/providers/RpcProvider", () => ({
  useRpc: () => ({
    call: mocks.call,
    connectionState: RPC2ConnectionState.CONNECTED,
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
      expect(mocks.call).toHaveBeenCalledWith("common:getNodesLatestStatus", { uuid: "node-a" });
    });
    rerender({ uuid: "node-b" });
    await waitFor(() => {
      expect(mocks.call).toHaveBeenCalledWith("common:getNodesLatestStatus", { uuid: "node-b" });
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
});
