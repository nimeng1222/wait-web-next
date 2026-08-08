import type { OpenAIModelStatus } from "../types";

export function openAIStatusDotClass(status: OpenAIModelStatus) {
  if (status === "healthy") return "bg-emerald-500";
  if (status === "slow" || status === "rate_limited") return "bg-amber-500";
  if (status === "disabled" || status === "pending") return "bg-muted-foreground/50";
  return "bg-rose-500";
}
