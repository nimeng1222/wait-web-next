import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, Clock3, ShieldAlert } from "lucide-react";
import { useLang } from "@/shared/i18n/LangProvider";
import { Badge } from "@/shared/ui/Badge";
import { subscribeIncidentChanged } from "@/shared/utils/dashboardEvents";
import { fetchPublicIncidentSummary, type PublicIncidentSummary } from "../api";

export function HomeIncidentSummary() {
  const { t, lang } = useLang();
  const [summary, setSummary] = useState<PublicIncidentSummary | null>(null);

  const reload = useCallback(async () => {
    try {
      setSummary(await fetchPublicIncidentSummary());
    } catch {
      // The public health strip is supplementary; node monitoring remains usable
      // when an older backend has not deployed the aggregate endpoint yet.
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => void reload(), 0);
    const unsubscribe = subscribeIncidentChanged(() => void reload());
    return () => {
      window.clearTimeout(timer);
      unsubscribe();
    };
  }, [reload]);

  if (!summary) return null;

  const healthy = summary.open === 0;
  const lastResolved = summary.last_resolved_at
    ? new Date(summary.last_resolved_at).toLocaleString(lang)
    : t("home.incidents.noRecentRecovery");

  return (
    <section className="flex flex-col gap-3 rounded-xl border border-border/60 bg-card/70 px-4 py-3 shadow-sm backdrop-blur" aria-label={t("home.incidents.title")}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
          {healthy ? <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" /> : <ShieldAlert className="h-4 w-4 shrink-0 text-amber-500" />}
          <span className="truncate text-sm font-semibold">{t("home.incidents.title")}</span>
          <Badge variant={healthy ? "outline" : "destructive"}>{healthy ? t("home.incidents.healthy") : t("home.incidents.openCount", { count: String(summary.open) })}</Badge>
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1"><AlertTriangle className="h-3.5 w-3.5 text-destructive" />{t("home.incidents.critical", { count: String(summary.critical) })}</span>
          <span>{t("home.incidents.warning", { count: String(summary.warning) })}</span>
          <span className="inline-flex items-center gap-1"><Clock3 className="h-3.5 w-3.5" />{t("home.incidents.lastRecovery", { time: lastResolved })}</span>
        </div>
      </div>
    </section>
  );
}
