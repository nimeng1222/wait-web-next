import { describe, it, expect, beforeEach } from "vitest";
import {
  subscribeDashboardUpdate,
  emitDashboardUpdate,
  isDashboardUpdateNotification,
  __clearDashboardSubscribersForTest,
} from "./dashboardEvents";

describe("dashboardEvents", () => {
  beforeEach(() => {
    __clearDashboardSubscribersForTest();
  });

  it("emitDashboardUpdate calls all subscribers", () => {
    let a = 0;
    let b = 0;
    subscribeDashboardUpdate(() => {
      a++;
    });
    subscribeDashboardUpdate(() => {
      b++;
    });

    emitDashboardUpdate();

    expect(a).toBe(1);
    expect(b).toBe(1);
  });

  it("emitDashboardUpdate passes the snapshot payload through to subscribers", () => {
    const payload = {
      "uuid-1": { client: "uuid-1", online: true, cpu: 12.5 },
    };
    let received: unknown;
    subscribeDashboardUpdate((snapshot) => {
      received = snapshot;
    });

    emitDashboardUpdate(payload);

    expect(received).toBe(payload); // 同一引用透传，不拷贝
  });

  it("emitDashboardUpdate without payload notifies subscribers with undefined", () => {
    let received: unknown = "sentinel";
    subscribeDashboardUpdate((snapshot) => {
      received = snapshot;
    });

    emitDashboardUpdate();

    expect(received).toBeUndefined();
  });

  it("subscribe returns an unsubscribe function", () => {
    let count = 0;
    const unsub = subscribeDashboardUpdate(() => {
      count++;
    });

    emitDashboardUpdate();
    expect(count).toBe(1);

    unsub();
    emitDashboardUpdate();
    expect(count).toBe(1); // 取消后不再被调用
  });

  it("a subscriber that throws does not block others", () => {
    let called = false;
    subscribeDashboardUpdate(() => {
      throw new Error("boom");
    });
    subscribeDashboardUpdate(() => {
      called = true;
    });

    // 不应抛出
    expect(() => emitDashboardUpdate()).not.toThrow();
    expect(called).toBe(true);
  });

  it("a subscriber unsubscribing during emit does not corrupt iteration", () => {
    let secondCalled = false;
    let firstUnsub: () => void = () => {};
    firstUnsub = subscribeDashboardUpdate(() => {
      firstUnsub();
    });
    subscribeDashboardUpdate(() => {
      secondCalled = true;
    });

    expect(() => emitDashboardUpdate()).not.toThrow();
    expect(secondCalled).toBe(true);
  });

  describe("isDashboardUpdateNotification", () => {
    it("matches a dashboard:update notification frame", () => {
      expect(
        isDashboardUpdateNotification({ jsonrpc: "2.0", method: "dashboard:update", params: {} }),
      ).toBe(true);
    });

    it("rejects a regular response frame (has id, no method)", () => {
      expect(isDashboardUpdateNotification({ jsonrpc: "2.0", id: 1, result: {} })).toBe(false);
    });

    it("rejects a notification with a different method", () => {
      expect(isDashboardUpdateNotification({ jsonrpc: "2.0", method: "other:event" })).toBe(false);
    });

    it("rejects non-objects", () => {
      expect(isDashboardUpdateNotification(null)).toBe(false);
      expect(isDashboardUpdateNotification("hello")).toBe(false);
      expect(isDashboardUpdateNotification(42)).toBe(false);
    });
  });
});
