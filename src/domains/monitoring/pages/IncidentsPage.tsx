import { useCallback, useEffect, useState } from "react";
import { Check, CheckCircle2, CircleAlert, RefreshCw } from "lucide-react";
import { fetchIncidents, updateIncidentStatus } from "../api";
import type { Incident, IncidentStatus } from "../types";
import { useLang } from "@/shared/i18n/LangProvider";
import { AlertBanner } from "@/shared/ui/AlertBanner";
import { Badge } from "@/shared/ui/Badge";
import { Button } from "@/shared/ui/Button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/Card";
import { EmptyState } from "@/shared/ui/EmptyState";
import { LoadingView } from "@/shared/ui/LoadingView";

type Filter = IncidentStatus | "all";

export function IncidentsPage() {
  const { t, lang } = useLang();
  const [filter, setFilter] = useState<Filter>("open");
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyID, setBusyID] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setIncidents(await fetchIncidents(filter));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t("incidents.loadError"));
    } finally {
      setLoading(false);
    }
  }, [filter, t]);

  useEffect(() => {
    const timer = window.setTimeout(() => void reload(), 0);
    return () => window.clearTimeout(timer);
  }, [reload]);

  async function changeStatus(id: number, action: "acknowledge" | "resolve") {
    setBusyID(id);
    setError(null);
    try {
      await updateIncidentStatus(id, action);
      await reload();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t("incidents.updateError"));
    } finally {
      setBusyID(null);
    }
  }

  if (loading && incidents.length === 0) {
    return <LoadingView title={t("incidents.loadingTitle")} description={t("incidents.loadingDesc")} />;
  }

  return (
    <div className="grid gap-6">
      <Card className="border-border/60 bg-card/70 shadow-sm backdrop-blur">
        <CardHeader className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <div className="text-sm font-medium text-primary">{t("incidents.section")}</div>
            <CardTitle className="mt-2 text-3xl">{t("incidents.title")}</CardTitle>
            <CardDescription className="mt-2">{t("incidents.description")}</CardDescription>
          </div>
          <Button type="button" variant="outline" onClick={() => void reload()} disabled={loading} title={t("incidents.refresh")}>
            <RefreshCw className={loading ? "animate-spin" : ""} />
            {t("incidents.refresh")}
          </Button>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          {(["open", "acknowledged", "resolved", "all"] as Filter[]).map((value) => (
            <Button key={value} type="button" size="sm" variant={filter === value ? "default" : "outline"} onClick={() => setFilter(value)}>
              {t(`incidents.filter.${value}`)}
            </Button>
          ))}
        </CardContent>
      </Card>

      {error ? <AlertBanner variant="error">{error}</AlertBanner> : null}

      <div className="grid gap-3">
        {incidents.map((incident) => (
          <Card key={incident.id} className="border-border/60 bg-card/70 shadow-sm">
            <CardContent className="grid gap-4 p-5 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  {incident.status === "resolved" ? <CheckCircle2 className="h-5 w-5 text-emerald-500" /> : <CircleAlert className="h-5 w-5 text-destructive" />}
                  <h2 className="break-words text-base font-semibold text-foreground">{incident.title}</h2>
                  <Badge variant={incident.status === "open" ? "destructive" : incident.status === "acknowledged" ? "secondary" : "outline"}>
                    {t(`incidents.status.${incident.status}`)}
                  </Badge>
                  <Badge variant="outline">{incident.source_type}</Badge>
                </div>
                <p className="mt-2 break-words text-sm text-muted-foreground">{incident.message}</p>
                <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted-foreground">
                  <span>{t("incidents.firstSeen")}: {new Date(incident.first_seen_at).toLocaleString(lang)}</span>
                  <span>{t("incidents.lastSeen")}: {new Date(incident.last_seen_at).toLocaleString(lang)}</span>
                  <span>{t("incidents.occurrences")}: {incident.occurrence_count}</span>
                </div>
              </div>
              {incident.status !== "resolved" ? (
                <div className="flex flex-wrap gap-2 lg:justify-end">
                  {incident.status === "open" ? (
                    <Button type="button" variant="outline" size="sm" disabled={busyID === incident.id} onClick={() => void changeStatus(incident.id, "acknowledge")}>
                      <Check />{t("incidents.acknowledge")}
                    </Button>
                  ) : null}
                  <Button type="button" size="sm" disabled={busyID === incident.id} onClick={() => void changeStatus(incident.id, "resolve")}>
                    <CheckCircle2 />{t("incidents.resolve")}
                  </Button>
                </div>
              ) : null}
            </CardContent>
          </Card>
        ))}
        {incidents.length === 0 ? <EmptyState>{t("incidents.empty")}</EmptyState> : null}
      </div>
    </div>
  );
}
