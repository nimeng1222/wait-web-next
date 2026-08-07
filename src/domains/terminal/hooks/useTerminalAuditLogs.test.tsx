import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { AuditLog } from "@/domains/logs/types";
import { useTerminalAuditLogs } from "./useTerminalAuditLogs";

const mocks = vi.hoisted(() => ({
  fetchLogs: vi.fn(),
}));

vi.mock("@/domains/logs/api", () => ({
  fetchLogs: mocks.fetchLogs,
}));

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((nextResolve) => {
    resolve = nextResolve;
  });
  return { promise, resolve };
}

function auditLog(id: number, uuid: string): AuditLog {
  return {
    id,
    ip: "127.0.0.1",
    uuid,
    message: `terminal client=${uuid}`,
    msg_type: "terminal",
    time: "2026-08-07T00:00:00Z",
  };
}

describe("useTerminalAuditLogs", () => {
  beforeEach(() => {
    mocks.fetchLogs.mockReset();
  });

  it("keeps the newest query when an older request finishes last", async () => {
    const nodeA = deferred<{ logs: AuditLog[]; total: number }>();
    const nodeB = deferred<{ logs: AuditLog[]; total: number }>();
    mocks.fetchLogs.mockImplementation((_page: number, _limit: number, filters: { keyword: string }) => (
      filters.keyword.includes("node-a") ? nodeA.promise : nodeB.promise
    ));

    const { result, rerender } = renderHook(
      ({ selectedUuid }) => useTerminalAuditLogs({
        enabled: true,
        keyword: "",
        loadFailedMessage: "failed",
        selectedUuid,
      }),
      { initialProps: { selectedUuid: "node-a" } },
    );

    await waitFor(() => expect(mocks.fetchLogs).toHaveBeenCalledTimes(1));
    rerender({ selectedUuid: "node-b" });
    await waitFor(() => expect(mocks.fetchLogs).toHaveBeenCalledTimes(2));

    await act(async () => {
      nodeB.resolve({ logs: [auditLog(2, "node-b")], total: 1 });
      await nodeB.promise;
    });
    expect(result.current.auditLogs).toEqual([auditLog(2, "node-b")]);
    expect(result.current.selectedAuditId).toBe(2);

    await act(async () => {
      nodeA.resolve({ logs: [auditLog(1, "node-a")], total: 1 });
      await nodeA.promise;
    });
    expect(result.current.auditLogs).toEqual([auditLog(2, "node-b")]);
    expect(result.current.selectedAuditId).toBe(2);
    expect(result.current.auditLoading).toBe(false);
  });
});
