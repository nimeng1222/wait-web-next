import type { LiveDataRecord, NodeBasicInfo } from "../types";

// review-2026-10-23 R08/R09: quota progress uses the billing cycle and the
// configured charging direction, matching the backend traffic notifier.
export function trafficQuotaUsage(
  network: Pick<LiveDataRecord["network"], "totalUp" | "totalDown" | "cycleUp" | "cycleDown">,
  type?: NodeBasicInfo["traffic_limit_type"],
): number {
  const up = network.cycleUp ?? network.totalUp;
  const down = network.cycleDown ?? network.totalDown;
  switch (type?.toLowerCase()) {
    case "up": return up;
    case "down": return down;
    case "min": return Math.min(up, down);
    case "sum": return up + down;
    default: return Math.max(up, down);
  }
}
