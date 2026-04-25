export function formatBillingCycle(days: number): string {
  if (days === -1) return "一次性";
  if (days >= 27 && days <= 32) return "月付";
  if (days >= 87 && days <= 95) return "季付";
  if (days >= 175 && days <= 185) return "半年付";
  if (days >= 360 && days <= 370) return "年付";
  if (days >= 720 && days <= 750) return "两年付";
  if (days >= 1080 && days <= 1150) return "三年付";
  if (days >= 1800 && days <= 1850) return "五年付";
  if (days > 0) return `${days} 天`;
  return "未知";
}

export function formatDate(dateStr: string): string {
  if (!dateStr) return "未设置";
  const date = new Date(dateStr);
  if (Number.isNaN(date.getTime())) return "无效日期";
  return date.toLocaleDateString("zh-CN", {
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
