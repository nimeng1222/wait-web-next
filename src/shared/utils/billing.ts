// formatBillingCycle 公用实现（review-P3 #51）。
// 原本在 HomeNodeCard / AdminClientsPage / NodeDetailPage 三处重复实现，
// 阈值改一处忘改另外两处。统一抽到这里。
//
// 注意：阈值窗口沿用原实现的「容差范围」设计（如 27-32 天算月付），
// 因为 agent 上报的 billing_cycle 是天数的近似值，需要容差匹配。

import type { Lang } from "@/shared/i18n/LangProvider";

type TFunc = (key: string) => string;

export function formatBillingCycle(days: number, t: TFunc, lang: Lang): string {
  if (days === -1) return t("home.card.billingCycle.onetime");
  if (days >= 27 && days <= 32) return t("home.card.billingCycle.month");
  if (days >= 87 && days <= 95) return t("home.card.billingCycle.quarter");
  if (days >= 175 && days <= 185) return t("home.card.billingCycle.halfyear");
  if (days >= 360 && days <= 370) return t("home.card.billingCycle.year");
  if (days >= 720 && days <= 750) return t("home.card.billingCycle.years2");
  if (days >= 1080 && days <= 1150) return t("home.card.billingCycle.years3");
  if (days >= 1800 && days <= 1850) return t("home.card.billingCycle.years5");
  if (days > 0) return `${days} ${t("home.table.day")}`;
  return lang === "zh" ? "未知" : "Unknown";
}
