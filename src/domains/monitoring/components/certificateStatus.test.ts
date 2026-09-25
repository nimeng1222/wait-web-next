import { describe, expect, it } from "vitest";

import messagesEn from "@/shared/i18n/messages.en";
import messagesZh from "@/shared/i18n/messages.zh";
import {
  certificateBadgeClass, certificateState, checkMayExposeCertificate, checkStatusBadgeClass,
  checkStatusBadgeVariant, checkStatusLabelKey, checkStatusTone, type CheckStatusTone,
} from "./certificateStatus";

const NOW = Date.parse("2026-09-21T12:00:00Z");

describe("certificateState", () => {
  it("treats a missing or unparseable expiry as unknown", () => {
    for (const value of [null, "", "not-a-date"]) {
      expect(certificateState(value, 14, NOW)).toEqual({ endsAt: null, daysRemaining: null, expired: false, tier: "unknown" });
    }
  });

  it("reports an already expired certificate as expired with no day count", () => {
    expect(certificateState("2026-09-21T11:59:59Z", 14, NOW)).toEqual({
      endsAt: "2026-09-21T11:59:59Z", daysRemaining: null, expired: true, tier: "expired",
    });
  });

  it("rounds a partial day up so any remaining time still reads as a day", () => {
    expect(certificateState("2026-09-22T00:00:00Z", 14, NOW).daysRemaining).toBe(1);
    expect(certificateState("2026-09-23T13:00:00Z", 14, NOW).daysRemaining).toBe(3);
  });

  it("switches to the warning tier exactly at the warn window boundary", () => {
    expect(certificateState("2026-10-05T12:00:00Z", 14, NOW).tier).toBe("expiring");
    expect(certificateState("2026-10-05T12:00:01Z", 14, NOW).tier).toBe("valid");
  });

  it("keeps a healthy certificate valid when the warn window is disabled", () => {
    expect(certificateState("2026-09-22T12:00:00Z", 0, NOW).tier).toBe("valid");
    expect(certificateState("2026-09-21T11:00:00Z", 0, NOW).tier).toBe("expired");
  });

  it("uses a distinct colour per tier", () => {
    expect(certificateBadgeClass("expired")).toContain("rose");
    expect(certificateBadgeClass("expiring")).toContain("amber");
    expect(certificateBadgeClass("valid")).toContain("emerald");
    expect(certificateBadgeClass("unknown")).toBe("");
  });
});

describe("checkMayExposeCertificate", () => {
  it("queries tls checks and https http checks only", () => {
    expect(checkMayExposeCertificate({ type: "tls", target: "example.com:443" })).toBe(true);
    expect(checkMayExposeCertificate({ type: "http", target: "https://example.com/health" })).toBe(true);
    expect(checkMayExposeCertificate({ type: "http", target: "  HTTPS://Example.com" })).toBe(true);
    expect(checkMayExposeCertificate({ type: "http", target: "http://example.com" })).toBe(false);
    expect(checkMayExposeCertificate({ type: "tcp", target: "example.com:443" })).toBe(false);
    expect(checkMayExposeCertificate({ type: "dns", target: "example.com" })).toBe(false);
  });
});

describe("checkStatusTone", () => {
  const failing = { enabled: true, last_checked_at: "2026-09-21T00:00:00Z", last_success: false, last_status: "service_error" } as const;

  it("prefers the disabled and pending states over a stored status", () => {
    expect(checkStatusTone({ ...failing, enabled: false })).toBe("disabled");
    expect(checkStatusTone({ ...failing, last_checked_at: null })).toBe("pending");
    expect(checkStatusTone({ ...failing, enabled: false, last_status: "cert_expiring" })).toBe("disabled");
  });

  it("shows an expiring certificate as its own state instead of a service outage", () => {
    expect(checkStatusTone({ ...failing, last_status: "cert_expiring" })).toBe("certExpiring");
    expect(checkStatusLabelKey("certExpiring")).toBe("monitoring.certExpiring");
    expect(checkStatusBadgeVariant("certExpiring")).toBe("default");
    expect(checkStatusBadgeClass("certExpiring")).toContain("amber");
    expect(checkStatusBadgeClass("failing")).toBe("");
  });

  it("falls back to last_success for legacy and unknown statuses", () => {
    // parseCheckStatus already normalizes an unrecognized backend status to "", so
    // that is the only "unknown" value this function can receive.
    expect(checkStatusTone({ ...failing, last_status: "" })).toBe("failing");
    expect(checkStatusTone({ ...failing, last_success: true, last_status: "" })).toBe("healthy");
    expect(checkStatusTone({ ...failing, last_success: true, last_status: "healthy" })).toBe("healthy");
    expect(checkStatusBadgeVariant("failing")).toBe("destructive");
  });
});

describe("monitoring status i18n", () => {
  const tones: CheckStatusTone[] = ["disabled", "pending", "healthy", "certExpiring", "failing"];

  it("defines every status and certificate label in both languages", () => {
    const keys = [
      ...tones.map(checkStatusLabelKey),
      "monitoring.certExpired",
      "monitoring.certDaysRemaining",
      "monitoring.certExpiresAt",
    ];
    for (const key of keys) {
      expect(messagesEn[key], `en: ${key}`).toBeTruthy();
      expect(messagesZh[key], `zh: ${key}`).toBeTruthy();
    }
  });

  it("keeps the English day-count label free of plural ambiguity", () => {
    const label = (days: number) => messagesEn["monitoring.certDaysRemaining"].replace("{days}", String(days));
    expect(label(0)).toBe("0 day(s) left");
    expect(label(1)).toBe("1 day(s) left");
    expect(label(1)).not.toContain("1 days");
    expect(label(2)).toBe("2 day(s) left");
  });
});
