import { memo, useCallback, useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, ChevronRight, Clock3, RefreshCw, ShieldAlert, X } from "lucide-react";
import { Link } from "react-router";
import { useAppState } from "@/app/providers/AppStateProvider";
import { fetchIncidents } from "@/domains/monitoring/api";
import { translateIncidentText } from "@/domains/monitoring/incidentText";
import type { Incident } from "@/domains/monitoring/types";
import { useLang } from "@/shared/i18n/LangProvider";
import { AlertBanner } from "@/shared/ui/AlertBanner";
import { Badge } from "@/shared/ui/Badge";
import { Button } from "@/shared/ui/Button";
import { ResponsiveDialog } from "@/shared/ui/ResponsiveDialog";
import { subscribeIncidentChanged } from "@/shared/utils/dashboardEvents";
import { deferEffectTask } from "@/shared/utils/deferredEffect";
import { useLatestRequest } from "@/shared/hooks/useLatestRequest";
import { fetchPublicIncidentSummary, type PublicIncidentSummary } from "../api";

const SUMMARY_POLL_INTERVAL_MS = 60_000;
const SUMMARY_STALE_AFTER_MS = SUMMARY_POLL_INTERVAL_MS * 3;
const REQUEST_TIMEOUT_MS = 10_000;
const INCIDENT_EVENT_DEBOUNCE_MS = 350;

export const HomeIncidentSummary = memo(function HomeIncidentSummary({ nodeNames }: { nodeNames?: Record<string, string> }) {
  const { t, lang } = useLang();
  const { session, sessionLoading } = useAppState();
  const [summary, setSummary] = useState<PublicIncidentSummary | null>(null);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [detailsError, setDetailsError] = useState<string | null>(null);
  const [lastUpdatedAt, setLastUpdatedAt] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const { run: runSummaryRequest, cancel: cancelSummaryRequest } = useLatestRequest(REQUEST_TIMEOUT_MS);
  const { run: runDetailsRequest, cancel: cancelDetailsRequest } = useLatestRequest(REQUEST_TIMEOUT_MS);

  const reload = useCallback(async () => {
    const result = await runSummaryRequest(fetchPublicIncidentSummary);
    if (result.status === "success") {
      const updatedAt = Date.now();
      setSummary(result.data);
      setLastUpdatedAt(updatedAt);
      setNow(updatedAt);
    }
    // The public health strip is supplementary; node monitoring remains usable
    // when an older backend has not deployed the aggregate endpoint yet.
  }, [runSummaryRequest]);

  const reloadDetails = useCallback(async () => {
    if (!session.logged_in) return;
    setDetailsLoading(true);
    setDetailsError(null);
    const result = await runDetailsRequest((signal) => fetchIncidents("open", signal));
    if (result.status === "cancelled") return;
    if (result.status === "success") {
      setIncidents(result.data);
    } else {
      const cause = result.error;
      setDetailsError(cause instanceof Error ? cause.message : t("home.incidents.detailsLoadError"));
    }
    setDetailsLoading(false);
  }, [runDetailsRequest, session.logged_in, t]);

  useEffect(() => {
    const cancelInitial = deferEffectTask(() => void reload());
    const pollTimer = window.setInterval(() => {
      if (typeof document !== "undefined" && document.hidden) {
        return;
      }
      setNow(Date.now());
      void reload();
    }, SUMMARY_POLL_INTERVAL_MS);
    let eventTimer: number | undefined;
    const unsubscribe = subscribeIncidentChanged(() => {
      window.clearTimeout(eventTimer);
      eventTimer = window.setTimeout(() => void reload(), INCIDENT_EVENT_DEBOUNCE_MS);
    });
    const handleResume = () => {
      if (typeof document !== "undefined" && document.hidden) {
        return;
      }
      setNow(Date.now());
      void reload();
    };
    document.addEventListener("visibilitychange", handleResume);
    window.addEventListener("online", handleResume);
    return () => {
      cancelInitial();
      window.clearInterval(pollTimer);
      window.clearTimeout(eventTimer);
      unsubscribe();
      document.removeEventListener("visibilitychange", handleResume);
      window.removeEventListener("online", handleResume);
      cancelSummaryRequest();
    };
  }, [cancelSummaryRequest, reload]);

  useEffect(() => {
    if (!detailsOpen || sessionLoading || !session.logged_in) return;
    const cancelInitial = deferEffectTask(() => void reloadDetails());
    let eventTimer: number | undefined;
    const unsubscribe = subscribeIncidentChanged(() => {
      window.clearTimeout(eventTimer);
      eventTimer = window.setTimeout(() => void reloadDetails(), INCIDENT_EVENT_DEBOUNCE_MS);
    });
    return () => {
      cancelInitial();
      window.clearTimeout(eventTimer);
      unsubscribe();
      cancelDetailsRequest();
    };
  }, [cancelDetailsRequest, detailsOpen, reloadDetails, session.logged_in, sessionLoading]);

  if (!summary) return null;

  const healthy = summary.open === 0;
  const stale = lastUpdatedAt !== null && now - lastUpdatedAt >= SUMMARY_STALE_AFTER_MS;
  const updatedLabel = lastUpdatedAt === null
    ? ""
    : t("home.incidents.updatedAt", { time: new Date(lastUpdatedAt).toLocaleTimeString(lang, { hour: "2-digit", minute: "2-digit" }) });
  const lastResolved = summary.last_resolved_at
    ? new Date(summary.last_resolved_at).toLocaleString(lang)
    : t("home.incidents.noRecentRecovery");

  return (
    <>
      <button
        type="button"
        className="wm-card group flex w-full flex-wrap items-center justify-between gap-2.5 rounded-xl border border-border/85 bg-card px-3.5 py-2.5 text-left transition-colors hover:border-primary/45 hover:bg-accent/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        onClick={() => setDetailsOpen(true)}
        aria-label={t("home.incidents.openDetails")}
      >
        <span className="flex min-w-0 items-center gap-2">
          {healthy ? (
            <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-emerald-500/12 text-emerald-500">
              <CheckCircle2 className="h-3.5 w-3.5" />
            </span>
          ) : (
            <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-destructive/12 text-destructive">
              <ShieldAlert className="h-3.5 w-3.5" />
            </span>
          )}
          <span className="truncate text-xs font-semibold tracking-tight sm:text-sm">{t("home.incidents.title")}</span>
          <span
            className={
              healthy
                ? "rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400"
                : "rounded-full border border-destructive/30 bg-destructive px-2 py-0.5 text-[11px] font-semibold text-destructive-foreground"
            }
          >
            {healthy ? t("home.incidents.healthy") : t("home.incidents.openCount", { count: String(summary.open) })}
          </span>
        </span>
        <span className="flex min-w-0 flex-1 items-center justify-end gap-3">
          <span className="hidden flex-wrap items-center justify-end gap-x-4 gap-y-1 font-mono text-[11px] tabular-nums text-muted-foreground sm:flex">
            <span className="inline-flex items-center gap-1">
              <AlertTriangle className="h-3 w-3 text-destructive" />
              {t("home.incidents.critical", { count: String(summary.critical) })}
            </span>
            <span>{t("home.incidents.warning", { count: String(summary.warning) })}</span>
            <span className="inline-flex items-center gap-1">
              <Clock3 className="h-3 w-3" />
              {t("home.incidents.lastRecovery", { time: lastResolved })}
            </span>
            {stale ? (
              <span className="font-semibold text-amber-600 dark:text-amber-400">{t("home.incidents.stale")}</span>
            ) : (
              <span>{updatedLabel}</span>
            )}
          </span>
          <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-foreground" />
        </span>
      </button>

      <ResponsiveDialog open={detailsOpen} onClose={() => setDetailsOpen(false)} aria-labelledby="home-health-dialog-title" className="sm:max-w-2xl">
        <div className="flex max-h-[96vh] flex-col sm:max-h-[88vh]">
          <div className="flex items-start justify-between gap-3 border-b border-border/60 px-4 py-4 sm:px-5">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                {healthy ? <CheckCircle2 className="h-5 w-5 text-emerald-500" /> : <ShieldAlert className="h-5 w-5 text-amber-500" />}
                <h2 id="home-health-dialog-title" className="text-lg font-semibold">{t("home.incidents.detailsTitle")}</h2>
                <Badge variant={healthy ? "outline" : "destructive"}>{healthy ? t("home.incidents.healthy") : t("home.incidents.openCount", { count: String(summary.open) })}</Badge>
              </div>
              <p className="mt-1 text-sm text-muted-foreground">{session.logged_in ? t("home.incidents.detailsDescription") : t("home.incidents.publicDescription")}</p>
            </div>
            <Button type="button" variant="ghost" size="icon" onClick={() => setDetailsOpen(false)} title={t("incidents.close")} aria-label={t("incidents.close")}>
              <X />
            </Button>
          </div>

          <div className="grid grid-cols-3 border-b border-border/60 bg-muted/30 text-center">
            <HealthMetric label={t("home.incidents.openLabel")} value={summary.open} tone={summary.open > 0 ? "text-destructive" : "text-emerald-600 dark:text-emerald-400"} />
            <HealthMetric label={t("home.incidents.criticalLabel")} value={summary.critical} tone={summary.critical > 0 ? "text-destructive" : "text-foreground"} />
            <HealthMetric label={t("home.incidents.warningLabel")} value={summary.warning} tone={summary.warning > 0 ? "text-amber-600 dark:text-amber-400" : "text-foreground"} />
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-5">
            {sessionLoading ? <div className="py-10 text-center text-sm text-muted-foreground">{t("home.incidents.checkingSession")}</div> : !session.logged_in ? (
              <div className="grid justify-items-center gap-3 py-8 text-center">
                <ShieldAlert className="h-8 w-8 text-muted-foreground" />
                <div>
                  <div className="font-medium">{t("home.incidents.loginRequired")}</div>
                  <p className="mt-1 max-w-md text-sm text-muted-foreground">{t("home.incidents.loginRequiredDescription")}</p>
                </div>
                <Button asChild><Link to="/admin">{t("home.incidents.loginAction")}</Link></Button>
              </div>
            ) : (
              <div className="grid gap-3">
                {detailsError ? <AlertBanner variant="error">{detailsError}</AlertBanner> : null}
                {detailsError ? <Button type="button" variant="outline" onClick={() => void reloadDetails()}><RefreshCw />{t("incidents.refresh")}</Button> : null}
                {detailsLoading && incidents.length === 0 ? (
                  <div className="flex items-center justify-center gap-2 py-10 text-sm text-muted-foreground"><RefreshCw className="h-4 w-4 animate-spin" />{t("home.incidents.loadingDetails")}</div>
                ) : incidents.length === 0 ? (
                  <div className="grid justify-items-center gap-2 py-10 text-center">
                    <CheckCircle2 className="h-8 w-8 text-emerald-500" />
                    <div className="font-medium">{t("home.incidents.noOpenIncidents")}</div>
                  </div>
                ) : (
                  <div className="divide-y divide-border/60 rounded-md border border-border/60">
                    {incidents.map((incident) => <HomeIncidentRow key={incident.id} incident={incident} lang={lang} t={t} nodeNames={nodeNames} />)}
                  </div>
                )}
              </div>
            )}
          </div>

          {session.logged_in ? (
            <div className="flex justify-end border-t border-border/60 px-4 py-3 sm:px-5">
              <Button asChild variant="outline"><Link to="/admin/incidents">{t("home.incidents.viewAll")}<ChevronRight /></Link></Button>
            </div>
          ) : null}
        </div>
      </ResponsiveDialog>
    </>
  );
});

function HealthMetric({ label, value, tone }: { label: string; value: number; tone: string }) {
  return <div className="border-r border-border/60 px-2 py-3 last:border-r-0"><div className={`text-xl font-semibold ${tone}`}>{value}</div><div className="text-xs text-muted-foreground">{label}</div></div>;
}

function HomeIncidentRow({ incident, lang, t, nodeNames }: { incident: Incident; lang: string; t: (key: string, params?: Record<string, string>) => string; nodeNames?: Record<string, string> }) {
  const severityVariant = incident.severity === "critical" ? "destructive" : incident.severity === "warning" ? "secondary" : "outline";
  const nodeLabel = incident.node_uuid ? (nodeNames?.[incident.node_uuid] ?? incident.node_uuid) : "";
  return (
    <div className="grid gap-2 px-3 py-3 sm:px-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="min-w-0 flex-1 break-words font-medium">{translateIncidentText(t, incident.title)}</span>
        <Badge variant={severityVariant}>{t(`home.incidents.severity.${incident.severity}`)}</Badge>
        <Badge variant="outline">{incident.source_type}</Badge>
      </div>
      <p className="break-words text-sm text-muted-foreground">{translateIncidentText(t, incident.message)}</p>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
        {incident.node_uuid ? (
          <span>
            {t("incidents.node")}:{" "}
            <Link className="font-medium text-foreground hover:text-primary" to={`/instance/${incident.node_uuid}`}>
              {nodeLabel}
            </Link>
          </span>
        ) : null}
        <span>{t("incidents.firstSeen")}: {new Date(incident.first_seen_at).toLocaleString(lang)}</span>
        <span>{t("incidents.occurrences")}: {incident.occurrence_count}</span>
      </div>
    </div>
  );
}
