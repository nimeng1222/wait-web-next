import { afterEach, describe, expect, it, vi } from "vitest";

import { fetchExecHistory, parseExecTaskResponse, parseTaskResults } from "@/domains/exec/pages/adminExecShared";
import { fetchPingTasks } from "@/domains/ping-tasks/api";
import { fetchSessions } from "@/domains/sessions/api";
import { fetchSubscriptionStats, fetchSubscriptions } from "@/domains/subscriptions/api";

function jsonResponse(body: unknown) {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
}

function envelope(data: unknown) {
  return jsonResponse({ status: "success", data });
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("critical API response schemas", () => {
  it("validates the direct sessions payload and normalizes a null list", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(jsonResponse({ status: "success", current: "session-a", data: null }))
      .mockResolvedValueOnce(jsonResponse({
        status: "success",
        current: "session-a",
        data: [{ uuid: "user-a", session: 7 }],
      }));

    await expect(fetchSessions()).resolves.toEqual({ status: "success", current: "session-a", data: [] });
    await expect(fetchSessions()).rejects.toThrow("Expected session management id");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("rejects non-numeric subscription prices before rendering and normalizes empty stats", async () => {
    vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(envelope([{
        id: 1,
        subscription_name: "Service",
        plan_name: "Pro",
        price: "9.99",
        billing_cycle: 30,
        currency: "$",
        auto_renewal: false,
        next_renewal_at: null,
        created_at: null,
        updated_at: null,
      }]))
      .mockResolvedValueOnce(envelope({
        total_count: 0,
        expiring_soon: null,
        expired: null,
        expiring_count: 0,
        expired_count: 0,
        currency_stats: null,
      }));

    await expect(fetchSubscriptions()).rejects.toThrow("Expected subscription price");
    await expect(fetchSubscriptionStats()).resolves.toEqual({
      total_count: 0,
      expiring_soon: [],
      expired: [],
      expiring_count: 0,
      expired_count: 0,
      currency_stats: [],
    });
  });

  it("rejects malformed ping task client lists", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(envelope([{
      id: 1,
      name: "edge",
      type: "icmp",
      target: "example.com",
      clients: "node-a",
      interval: 60,
      weight: 0,
    }]));

    await expect(fetchPingTasks()).rejects.toThrow("Expected ping task clients");
  });

  it("rejects malformed exec history counters and task results", async () => {
    const task = {
      task_id: "task-a",
      clients: ["node-a"],
      command: "system_info",
      reason: "",
      risk_level: "normal",
      requested_by: "admin-a",
      request_ip: "127.0.0.1",
      created_at: "2026-08-17T00:00:00Z",
      status: "running",
      requested_count: 1,
      finished_count: 0,
      success_count: 0,
      failed_count: 0,
      pending_count: 1,
      results: [{
        client: "node-a",
        result: "pending",
        exit_code: null,
        finished_at: null,
        created_at: "2026-08-17T00:00:00Z",
      }],
    };
    vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(envelope([{ ...task, pending_count: "1" }]))
      .mockResolvedValueOnce(envelope([task]));

    await expect(fetchExecHistory("", "all")).rejects.toThrow("Expected history pending_count");
    await expect(fetchExecHistory("", "all")).resolves.toEqual([{
      ...task,
      results: [{ ...task.results[0], task_id: "task-a" }],
    }]);
    expect(() => parseExecTaskResponse({ task_id: 7, clients: [] })).toThrow("Expected exec task_id");
    expect(() => parseTaskResults([{
      task_id: "task-a",
      client: "node-a",
      result: "ok",
      exit_code: "0",
      finished_at: null,
      created_at: "2026-08-17T00:00:00Z",
    }])).toThrow("Expected task result exit_code");
  });
});
