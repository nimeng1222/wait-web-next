// review-2026-11-30 P3: use active locale and i18n translator instead of hardcoded Chinese / zh-CN.
export type TranslateFn = (key: string) => string;

export function formatBillingCycle(days: number, t?: TranslateFn): string {
  if (days === -1) return t ? t("nodeDetail.billing.onetime") : "One-time";
  if (days >= 27 && days <= 32) return t ? t("nodeDetail.billing.monthly") : "Monthly";
  if (days >= 87 && days <= 95) return t ? t("nodeDetail.billing.quarterly") : "Quarterly";
  if (days >= 175 && days <= 185) return t ? t("nodeDetail.billing.semiannual") : "Semiannual";
  if (days >= 360 && days <= 370) return t ? t("nodeDetail.billing.yearly") : "Yearly";
  if (days >= 720 && days <= 750) return t ? t("nodeDetail.billing.twoYear") : "2-year";
  if (days >= 1080 && days <= 1150) return t ? t("nodeDetail.billing.threeYear") : "3-year";
  if (days >= 1800 && days <= 1850) return t ? t("nodeDetail.billing.fiveYear") : "5-year";
  if (days > 0) return t ? `${days} ${t("nodeDetail.days")}` : `${days} days`;
  return t ? t("nodeDetail.unknown") : "Unknown";
}

export function formatDate(dateStr: string, t?: TranslateFn): string {
  if (!dateStr) return t ? t("nodeDetail.notSet") : "Not set";
  const date = new Date(dateStr);
  if (Number.isNaN(date.getTime())) return t ? t("subscriptions.invalidDate") : "Invalid date";
  const locale = t && t("common.locale") === "zh" ? "zh-CN" : "en-US";
  return date.toLocaleDateString(locale, {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
}

export function getRenewalStatus(nextRenewalAt: string): "normal" | "expiring" | "expired" {
  if (!nextRenewalAt) return "normal";
  const renewal = new Date(nextRenewalAt);
  if (Number.isNaN(renewal.getTime())) return "normal";
  const diffDays = (renewal.getTime() - Date.now()) / (1000 * 60 * 60 * 24);
  if (diffDays < 0) return "expired";
  if (diffDays <= 7) return "expiring";
  return "normal";
}
