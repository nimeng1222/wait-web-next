import { afterEach, describe, expect, it, vi } from "vitest";

import { deleteNotificationChannel, fetchSiteSettings, generateTemporaryShareToken, revokeTemporaryShareToken } from "./api";

function envelope(data: unknown) {
  return new Response(JSON.stringify({ status: "success", data }), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("temporary share token API", () => {
  it("asks the server to generate the credential", async () => {
    const token = "A".repeat(43);
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(envelope({
      tempory_share_token: token,
      tempory_share_token_expire_at: 1_800_000_000,
    }));

    await expect(generateTemporaryShareToken(3600)).resolves.toEqual({
      tempory_share_token: token,
      tempory_share_token_expire_at: 1_800_000_000,
    });
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/admin/settings/share-token",
      expect.objectContaining({ method: "POST", body: JSON.stringify({ expires_in_seconds: 3600 }) }),
    );
  });

  it("rejects malformed generation responses and uses DELETE for revocation", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(envelope({
        tempory_share_token: 123,
        tempory_share_token_expire_at: 1_800_000_000,
      }))
      .mockResolvedValueOnce(envelope(null));

    await expect(generateTemporaryShareToken(3600)).rejects.toThrow("Expected temporary share token");
    await expect(revokeTemporaryShareToken()).resolves.toBeUndefined();
    expect(fetchMock).toHaveBeenLastCalledWith(
      "/api/admin/settings/share-token",
      expect.objectContaining({ method: "DELETE" }),
    );
  });
});

describe("notification channel API", () => {
  it("appends rule_id when deleting a rule-override route", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(envelope(null));

    await expect(deleteNotificationChannel("load", 7)).resolves.toBeUndefined();
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/admin/notification/channels/load?rule_id=7",
      expect.objectContaining({ method: "DELETE" }),
    );
  });

  it("omits rule_id when deleting the source default chain", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(async () => envelope(null));

    await expect(deleteNotificationChannel("offline", "")).resolves.toBeUndefined();
    await expect(deleteNotificationChannel("offline")).resolves.toBeUndefined();
    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      "/api/admin/notification/channels/offline",
      expect.objectContaining({ method: "DELETE" }),
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      "/api/admin/notification/channels/offline",
      expect.objectContaining({ method: "DELETE" }),
    );
  });
});

describe("site settings API secret configuration flags", () => {
  it("parses api_key_configured and auto_discovery_key_configured with empty string fallback", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(envelope({
      theme: "default",
      sitename: "wait",
      description: "",
      allow_cors: false,
      private_site: false,
      script_domain: "",
      base_scripts_url: "",
      custom_head: "",
      custom_body: "",
      auto_discovery_key_configured: true,
      geo_ip_enabled: false,
      geo_ip_provider: "empty",
      record_enabled: true,
      record_preserve_time: 720,
      ping_record_preserve_time: 24,
      api_key_configured: true,
      o_auth_enabled: false,
      o_auth_provider: "github",
      disable_password_login: false,
      notification_enabled: false,
      notification_method: "none",
      notification_template: "",
      expire_notification_enabled: false,
      expire_notification_lead_days: 7,
      login_notification: false,
      traffic_limit_percentage: 80,
    }));

    const settings = await fetchSiteSettings();
    expect(settings.api_key).toBe("");
    expect(settings.api_key_configured).toBe(true);
    expect(settings.auto_discovery_key).toBe("");
    expect(settings.auto_discovery_key_configured).toBe(true);
  });
});
