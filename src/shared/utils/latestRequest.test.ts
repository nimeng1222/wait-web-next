import { describe, expect, it, vi } from "vitest";
import { LatestRequestCoordinator, RequestTimeoutError } from "./latestRequest";

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, resolve, reject };
}

describe("LatestRequestCoordinator", () => {
  it("only accepts the newest request", async () => {
    const coordinator = new LatestRequestCoordinator(0);
    const first = deferred<string>();
    const second = deferred<string>();

    const firstResult = coordinator.run(() => first.promise);
    const secondResult = coordinator.run(() => second.promise);
    first.resolve("old");
    second.resolve("new");

    await expect(firstResult).resolves.toEqual({ status: "cancelled", reason: "superseded" });
    await expect(secondResult).resolves.toEqual({ status: "success", data: "new" });
  });

  it("aborts and classifies timed out requests", async () => {
    vi.useFakeTimers();
    const coordinator = new LatestRequestCoordinator(100);
    const result = coordinator.run((signal) => new Promise<never>((_resolve, reject) => {
      signal.addEventListener("abort", () => reject(signal.reason), { once: true });
    }));

    await vi.advanceTimersByTimeAsync(100);
    const outcome = await result;
    expect(outcome.status).toBe("timeout");
    if (outcome.status === "timeout") {
      expect(outcome.error).toBeInstanceOf(RequestTimeoutError);
      expect(outcome.error.timeoutMs).toBe(100);
    }
    vi.useRealTimers();
  });

  it("keeps timeout classification when a request ignores abort", async () => {
    vi.useFakeTimers();
    const coordinator = new LatestRequestCoordinator(100);
    const request = deferred<string>();
    const result = coordinator.run(() => request.promise);

    await vi.advanceTimersByTimeAsync(100);
    await expect(result).resolves.toMatchObject({ status: "timeout" });
    request.resolve("late");
    vi.useRealTimers();
  });

  it("keeps request errors distinct from cancellation", async () => {
    const coordinator = new LatestRequestCoordinator(0);
    const failure = new Error("failed");
    await expect(coordinator.run(() => Promise.reject(failure))).resolves.toEqual({
      status: "error",
      error: failure,
    });
  });

  it("cancels active and future requests after disposal", async () => {
    const coordinator = new LatestRequestCoordinator(0);
    const active = deferred<void>();
    const activeResult = coordinator.run(() => active.promise);
    coordinator.dispose();
    active.resolve();

    await expect(activeResult).resolves.toEqual({ status: "cancelled", reason: "disposed" });
    await expect(coordinator.run(() => Promise.resolve("ignored"))).resolves.toEqual({
      status: "cancelled",
      reason: "disposed",
    });

    coordinator.activate();
    await expect(coordinator.run(() => Promise.resolve("strict-mode-remount"))).resolves.toEqual({
      status: "success",
      data: "strict-mode-remount",
    });
  });
});
