import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchChecks, fetchMaintenanceWindows, updateIncidentStatus } from "./api";

function response(data: unknown) {
  return new Response(JSON.stringify({ status: "success", data }), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("monitoring API", () => {
  it("validates check payloads and nullable maintenance scopes", async () => {
    const check = {
      id: 1, name: "web", type: "http", target: "https://example.com", method: "GET",
      expected_status: 200, expected_value: "", dns_record_type: "A", tls_warn_days: 14,
      interval_seconds: 60, timeout_seconds: 10, failure_threshold: 3, recovery_threshold: 2,
      cooldown_seconds: 1800, enabled: true, consecutive_failures: 0, consecutive_successes: 1,
      last_success: true, last_latency_ms: 20, last_message: "ok", last_checked_at: null, last_notified_at: null,
    };
    const fetchMock = vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(response([check]))
      .mockResolvedValueOnce(response([{ id: 2, name: "deploy", starts_at: "2026-08-08T00:00:00Z", ends_at: "2026-08-08T01:00:00Z", check_ids: null, node_uuids: null, enabled: true }]));

    await expect(fetchChecks()).resolves.toEqual([check]);
    await expect(fetchMaintenanceWindows()).resolves.toEqual([expect.objectContaining({ check_ids: [], node_uuids: [] })]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("uses a protected POST action to acknowledge incidents", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(response(null));
    await updateIncidentStatus(7, "acknowledge");
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/admin/monitoring/incidents/7/acknowledge",
      expect.objectContaining({ method: "POST" }),
    );
  });
});
