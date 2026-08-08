import { Badge } from "@/shared/ui/Badge";
import { cn } from "@/shared/utils/cn";
import { useLang } from "@/shared/i18n/LangProvider";
import type { OpenAIModelStatus } from "../types";

const statusClass: Record<OpenAIModelStatus, string> = {
  healthy: "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  slow: "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300",
  rate_limited: "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300",
  auth_error: "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300",
  model_unavailable: "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300",
  service_error: "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300",
  timeout: "border-orange-500/30 bg-orange-500/10 text-orange-700 dark:text-orange-300",
  invalid_response: "border-orange-500/30 bg-orange-500/10 text-orange-700 dark:text-orange-300",
  network_error: "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300",
  disabled: "border-border bg-muted text-muted-foreground",
  pending: "border-border bg-muted text-muted-foreground",
};

export function OpenAIStatusBadge({ status, className }: { status: OpenAIModelStatus; className?: string }) {
  const { t } = useLang();
  return (
    <Badge variant="outline" className={cn("whitespace-nowrap", statusClass[status], className)}>
      {t(`monitoring.openai.status.${status}`)}
    </Badge>
  );
}
