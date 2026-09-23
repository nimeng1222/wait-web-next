import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchCheckResults, fetchChecks, fetchMaintenanceWindows, fetchOpenAIRelays, updateIncidentStatus } from "./api";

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
      cooldown_seconds: 1800, notification_enabled: false, recovery_notification_enabled: true, enabled: true, consecutive_failures: 0, consecutive_successes: 1,
      last_success: true, last_status: "healthy", last_latency_ms: 20, last_message: "ok", last_checked_at: null, last_notified_at: null,
    };
    const fetchMock = vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(response([check]))
      .mockResolvedValueOnce(response([{ id: 2, name: "deploy", starts_at: "2026-08-08T00:00:00Z", ends_at: "2026-08-08T01:00:00Z", check_ids: null, node_uuids: null, enabled: true }]));

    await expect(fetchChecks()).resolves.toEqual([check]);
    await expect(fetchMaintenanceWindows()).resolves.toEqual([expect.objectContaining({ check_ids: [], node_uuids: [] })]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("parses the per-relay notification switch", async () => {
    const relay = {
      id: 3, name: "relay", base_url: "https://relay.example/v1", api_key_configured: true,
      interval_seconds: 300, timeout_seconds: 30, latency_threshold_ms: 2000,
      failure_threshold: 3, recovery_threshold: 2, cooldown_seconds: 1800,
      notification_enabled: false, recovery_notification_enabled: true, enabled: true, checks: [],
    };
    vi.spyOn(globalThis, "fetch").mockResolvedValue(response([relay]));
    await expect(fetchOpenAIRelays()).resolves.toEqual([relay]);
  });

  it("defaults notifications on while an older backend is still serving the relay shape", async () => {
    const relay = {
      id: 4, name: "legacy relay", base_url: "https://relay.example/v1", api_key_configured: true,
      interval_seconds: 300, timeout_seconds: 30, latency_threshold_ms: 2000,
      failure_threshold: 3, recovery_threshold: 2, cooldown_seconds: 1800, enabled: true, checks: [],
    };
    vi.spyOn(globalThis, "fetch").mockResolvedValue(response([relay]));
    await expect(fetchOpenAIRelays()).resolves.toEqual([{ ...relay, notification_enabled: true, recovery_notification_enabled: true }]);
  });

  it("uses a protected POST action to acknowledge incidents", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(response(null));
    await updateIncidentStatus(7, "acknowledge");
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/admin/monitoring/incidents/7/acknowledge",
      expect.objectContaining({ method: "POST" }),
    );
  });

  it("tolerates a check payload from a backend that predates the status field", async () => {
    const legacy = {
      id: 9, name: "legacy", type: "tls", target: "example.com:443", method: "GET",
      expected_status: 200, expected_value: "", dns_record_type: "A", tls_warn_days: 14,
      interval_seconds: 60, timeout_seconds: 10, failure_threshold: 3, recovery_threshold: 2,
      cooldown_seconds: 1800, notification_enabled: true, recovery_notification_enabled: true, enabled: true,
      consecutive_failures: 0, consecutive_successes: 0, last_success: false,
      last_latency_ms: 0, last_message: "", last_checked_at: null, last_notified_at: null,
    };
    vi.spyOn(globalThis, "fetch").mockResolvedValue(response([legacy]));
    await expect(fetchChecks()).resolves.toEqual([{ ...legacy, last_status: "" }]);
  });

  it("maps an unrecognized status to empty instead of failing the whole list", async () => {
    const future = {
      id: 10, name: "future", type: "http", target: "https://example.com", method: "GET",
      expected_status: 200, expected_value: "", dns_record_type: "A", tls_warn_days: 14,
      interval_seconds: 60, timeout_seconds: 10, failure_threshold: 3, recovery_threshold: 2,
      cooldown_seconds: 1800, notification_enabled: true, recovery_notification_enabled: true, enabled: true,
      consecutive_failures: 0, consecutive_successes: 1, last_success: true, last_status: "degraded",
      last_latency_ms: 20, last_message: "ok", last_checked_at: "2026-09-21T00:00:00Z", last_notified_at: null,
    };
    vi.spyOn(globalThis, "fetch").mockResolvedValue(response([future]));
    await expect(fetchChecks()).resolves.toEqual([{ ...future, last_status: "" }]);
  });

  it("reads the certificate expiry from a check's latest result", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(response([{
      id: 5, check_id: 2, checked_at: "2026-09-21T00:00:00Z", success: true, status: "healthy",
      latency_ms: 41, http_status: 200, message: "Probe succeeded", certificate_ends: "2026-10-03T12:00:00Z",
    }]));
    await expect(fetchCheckResults(2, 1)).resolves.toEqual([expect.objectContaining({ certificate_ends: "2026-10-03T12:00:00Z" })]);
    expect(fetchMock).toHaveBeenCalledWith("/api/admin/monitoring/checks/2/results?limit=1", expect.anything());
  });

  it("keeps a result without a certificate explicitly null", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(response([{
      id: 6, check_id: 3, checked_at: "2026-09-21T00:00:00Z", success: false, status: "service_error",
      latency_ms: 10, http_status: 0, message: "timeout", certificate_ends: null,
    }]));
    await expect(fetchCheckResults(3, 1)).resolves.toEqual([expect.objectContaining({ certificate_ends: null, status: "service_error" })]);
  });
});
