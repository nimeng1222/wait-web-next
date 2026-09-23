import type { SyntheticCheck } from "../types";

const DAY_MS = 86_400_000;

export type CertificateTier = "unknown" | "valid" | "expiring" | "expired";

export interface CertificateState {
  /** Absolute expiry reported by the probe, or null when no certificate is known. */
  endsAt: string | null;
  /** Whole days left, always 1 or more. null when unknown or already expired. */
  daysRemaining: number | null;
  expired: boolean;
  tier: CertificateTier;
}

const UNKNOWN_CERTIFICATE: CertificateState = { endsAt: null, daysRemaining: null, expired: false, tier: "unknown" };

/**
 * Resolves a probe's certificate_ends into a display state. `now` is injected so the
 * day count is deterministic under test and stays fresh while the page is open.
 * A certificate is "expiring" while its whole-day count is within warnDays, so the
 * backend status and this colouring agree on the same window.
 */
export function certificateState(endsAt: string | null, warnDays: number, now: number): CertificateState {
  if (!endsAt) return UNKNOWN_CERTIFICATE;
  const ends = Date.parse(endsAt);
  if (!Number.isFinite(ends)) return UNKNOWN_CERTIFICATE;
  const remaining = ends - now;
  if (remaining <= 0) return { endsAt, daysRemaining: null, expired: true, tier: "expired" };
  const daysRemaining = Math.ceil(remaining / DAY_MS);
  return {
    endsAt,
    daysRemaining,
    expired: false,
    tier: daysRemaining <= warnDays ? "expiring" : "valid",
  };
}

export function certificateBadgeClass(tier: CertificateTier): string {
  if (tier === "expired") return "border-transparent bg-rose-500 text-white";
  if (tier === "expiring") return "bg-amber-500/10 text-amber-600 dark:text-amber-400";
  if (tier === "valid") return "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400";
  return "";
}

/**
 * Only checks whose probe can observe a certificate need a results lookup: tls
 * checks, plus http checks that target https. Plain HTTP, TCP, and DNS never
 * produce certificate_ends, so fetching for them would be wasted requests.
 */
export function checkMayExposeCertificate(check: Pick<SyntheticCheck, "type" | "target">): boolean {
  if (check.type === "tls") return true;
  return check.type === "http" && check.target.trim().toLowerCase().startsWith("https://");
}

export type CheckStatusTone = "disabled" | "pending" | "healthy" | "certExpiring" | "failing";

/**
 * "cert_expiring" is checked before last_success: an expiring certificate is still
 * a failed probe (so alerting is unchanged) but must not read as a service outage.
 */
export function checkStatusTone(
  check: Pick<SyntheticCheck, "enabled" | "last_checked_at" | "last_success" | "last_status">,
): CheckStatusTone {
  if (!check.enabled) return "disabled";
  if (!check.last_checked_at) return "pending";
  if (check.last_status === "cert_expiring") return "certExpiring";
  return check.last_success ? "healthy" : "failing";
}

const toneLabelKeys: Record<CheckStatusTone, string> = {
  disabled: "monitoring.disabled",
  pending: "monitoring.pending",
  healthy: "monitoring.healthy",
  certExpiring: "monitoring.certExpiring",
  failing: "monitoring.failing",
};

export function checkStatusLabelKey(tone: CheckStatusTone): string {
  return toneLabelKeys[tone];
}

export function checkStatusBadgeVariant(tone: CheckStatusTone): "default" | "outline" | "destructive" {
  if (tone === "disabled") return "outline";
  return tone === "failing" ? "destructive" : "default";
}

export function checkStatusBadgeClass(tone: CheckStatusTone): string {
  return tone === "certExpiring" ? "bg-amber-500/10 text-amber-600 dark:text-amber-400" : "";
}
