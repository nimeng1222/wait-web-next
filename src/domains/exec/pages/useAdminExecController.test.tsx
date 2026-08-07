import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { TaskResult } from "./adminExecShared";
import { useAdminExecController } from "./useAdminExecController";

const mocks = vi.hoisted(() => ({
  fetchExecHistory: vi.fn(),
  requestEnvelope: vi.fn(),
}));

vi.mock("@/shared/utils/http", () => ({
  asJsonRequest: (body: unknown, init: RequestInit) => ({ ...init, body: JSON.stringify(body) }),
  requestEnvelope: mocks.requestEnvelope,
}));

vi.mock("./adminExecShared", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./adminExecShared")>();
  return { ...actual, fetchExecHistory: mocks.fetchExecHistory };
});

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((nextResolve) => {
    resolve = nextResolve;
  });
  return { promise, resolve };
}

function taskResult(taskId: string): TaskResult {
  return {
    task_id: taskId,
    client: "node-1",
    result: taskId,
    exit_code: 0,
    finished_at: "2026-08-07T00:00:00Z",
    created_at: "2026-08-07T00:00:00Z",
  };
}

const copy = {
  historyFailed: "history failed",
  errTimeout: "timeout",
  errExecFailed: "exec failed",
  errTaskFailed: "task failed",
  execDisabled: "disabled",
  errNoCommand: "no command",
  errNoNodes: "no nodes",
};

describe("useAdminExecController polling", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    mocks.fetchExecHistory.mockReset().mockResolvedValue([]);
    mocks.requestEnvelope.mockReset();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("ignores a task A response that arrives after task B has started", async () => {
    const taskA = deferred<{ data: TaskResult[] }>();
    const taskB = deferred<{ data: TaskResult[] }>();
    let submitCount = 0;
    mocks.requestEnvelope.mockImplementation((url: string) => {
      if (url === "/api/admin/task/exec") {
        submitCount += 1;
        return Promise.resolve({ data: { task_id: submitCount === 1 ? "task-a" : "task-b" } });
      }
      if (url.includes("task-a/result")) return taskA.promise;
      if (url.includes("task-b/result")) return taskB.promise;
      throw new Error(`Unexpected URL: ${url}`);
    });

    const { result, unmount } = renderHook(() => useAdminExecController({ allowRemoteExec: true, copy }));

    await act(async () => {
      await result.current.executeCommand({ action: "echo a", selectedNodes: ["node-1"], reason: "A" });
    });
    await act(async () => {
      await result.current.executeCommand({ action: "echo b", selectedNodes: ["node-1"], reason: "B" });
    });

    await act(async () => {
      taskB.resolve({ data: [taskResult("task-b")] });
      await taskB.promise;
    });
    expect(result.current.taskId).toBe("task-b");
    expect(result.current.results).toEqual([taskResult("task-b")]);
    expect(result.current.polling).toBe(false);

    await act(async () => {
      taskA.resolve({ data: [taskResult("task-a")] });
      await taskA.promise;
    });
    expect(result.current.results).toEqual([taskResult("task-b")]);
    expect(result.current.polling).toBe(false);

    unmount();
  });
});
