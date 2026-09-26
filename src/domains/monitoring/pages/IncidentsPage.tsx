import { useCallback, useEffect, useMemo, useState } from "react";
import { BellOff, Check, CheckCircle2, CircleAlert, Clock3, Eye, RefreshCw, Volume2, X } from "lucide-react";
import { fetchAdminClients } from "@/domains/admin-clients/api";
import { fetchIncident, fetchIncidents, fetchIncidentSummary, updateIncidentStatus } from "../api";
import { translateIncidentText } from "../incidentText";
import type { Incident, IncidentDetail, IncidentStatus } from "../types";
import { useLang } from "@/shared/i18n/LangProvider";
import { AlertBanner } from "@/shared/ui/AlertBanner";
import { Badge } from "@/shared/ui/Badge";
import { Button } from "@/shared/ui/Button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/Card";
import { EmptyState } from "@/shared/ui/EmptyState";
import { LoadingView } from "@/shared/ui/LoadingView";
import { ResponsiveDialog } from "@/shared/ui/ResponsiveDialog";
import { subscribeIncidentChanged } from "@/shared/utils/dashboardEvents";
import { useLatestRequest } from "@/shared/hooks/useLatestRequest";

type Filter = IncidentStatus | "all";

function durationSince(start: string, end: string | null, now: number): string {
  const seconds = Math.max(0, Math.floor((new Date(end ?? now).getTime() - new Date(start).getTime()) / 1000));
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  return `${hours}h ${minutes % 60}m`;
}

export function IncidentsPage() {
  const { t, lang } = useLang();
  const [filter, setFilter] = useState<Filter>("open");
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [summaryOpen, setSummaryOpen] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busyID, setBusyID] = useState<number | null>(null);
  const [selected, setSelected] = useState<IncidentDetail | null>(null);
  const [muteTarget, setMuteTarget] = useState<Incident | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [nodeNames, setNodeNames] = useState<Record<string, string>>({});
  const { run: runListRequest, cancel: cancelListRequest } = useLatestRequest();
  const { run: runDetailRequest, cancel: cancelDetailRequest } = useLatestRequest();
  const { run: runNodesRequest, cancel: cancelNodesRequest } = useLatestRequest();

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  // 节点名映射只拉一次；失败静默保留空映射（回退显示 uuid），不影响事件列表。
  useEffect(() => {
    void runNodesRequest((signal) => fetchAdminClients({ limit: 500 }, signal)).then((outcome) => {
      if (outcome.status !== "success") return;
      const mapping: Record<string, string> = {};
      for (const client of outcome.data.items) {
        mapping[client.uuid] = client.name;
      }
      setNodeNames(mapping);
    });
    return () => cancelNodesRequest();
  }, [cancelNodesRequest, runNodesRequest]);

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);
    const outcome = await runListRequest((signal) => Promise.all([
      fetchIncidents(filter, signal),
      fetchIncidentSummary(signal),
    ]));
    if (outcome.status === "success") {
      const [nextIncidents, summary] = outcome.data;
      setIncidents(nextIncidents);
      setSummaryOpen(summary.open);
    } else if (outcome.status === "error" || outcome.status === "timeout") {
      setError(outcome.error instanceof Error ? outcome.error.message : t("incidents.loadError"));
    }
    if (outcome.status !== "cancelled") {
      setLoading(false);
    }
  }, [filter, runListRequest, t]);

  const openIncident = useCallback(async (id: number) => {
    setError(null);
    const outcome = await runDetailRequest((signal) => fetchIncident(id, signal));
    if (outcome.status === "success") {
      setSelected(outcome.data);
    } else if (outcome.status === "error" || outcome.status === "timeout") {
      setError(outcome.error instanceof Error ? outcome.error.message : t("incidents.loadError"));
    }
  }, [runDetailRequest, t]);

  const closeIncident = useCallback(() => {
    cancelDetailRequest();
    setSelected(null);
  }, [cancelDetailRequest]);

  useEffect(() => {
    const timer = window.setTimeout(() => void reload(), 0);
    const unsubscribe = subscribeIncidentChanged(() => void reload());
    return () => {
      window.clearTimeout(timer);
      unsubscribe();
      cancelListRequest();
    };
  }, [cancelListRequest, reload]);

  async function changeStatus(id: number, action: "acknowledge" | "mute" | "unmute", until?: string) {
    setBusyID(id);
    setError(null);
    try {
      await updateIncidentStatus(id, action, until);
      setMuteTarget(null);
      await reload();
      if (selected?.incident.id === id) await openIncident(id);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t("incidents.updateError"));
    } finally {
      setBusyID(null);
    }
  }

  const filterOptions = useMemo(() => (["open", "resolved", "all"] as Filter[]), []);

  if (loading && incidents.length === 0) {
    return <LoadingView title={t("incidents.loadingTitle")} description={t("incidents.loadingDesc")} />;
  }

  return (
    <div className="grid gap-4">
      <Card className="border-border/60 bg-card/70 shadow-sm backdrop-blur">
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <div className="text-sm font-medium text-primary">{t("incidents.section")}</div>
            <CardTitle className="mt-2 text-3xl">{t("incidents.title")}</CardTitle>
            <CardDescription className="mt-2">{t("incidents.description")}</CardDescription>
          </div>
          <div className="flex items-center gap-2">
            <Badge variant={summaryOpen > 0 ? "destructive" : "outline"}>{t("incidents.activeCount", { count: String(summaryOpen) })}</Badge>
            <Button type="button" variant="outline" size="icon" onClick={() => void reload()} disabled={loading} title={t("incidents.refresh")} aria-label={t("incidents.refresh")}>
              <RefreshCw className={loading ? "animate-spin" : ""} />
            </Button>
          </div>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          {filterOptions.map((value) => <Button key={value} type="button" size="sm" variant={filter === value ? "default" : "outline"} onClick={() => setFilter(value)}>{t(`incidents.filter.${value}`)}</Button>)}
        </CardContent>
      </Card>

      {error ? <AlertBanner variant="error">{error}</AlertBanner> : null}

      <div className="grid gap-3">
        {incidents.map((incident) => {
          const active = incident.status === "open";
          const muted = incident.mute_mode !== "" && (incident.mute_mode === "until_recovery" || (incident.muted_until ? new Date(incident.muted_until).getTime() > now : false));
          return (
            <Card key={incident.id} className="border-border/60 bg-card/70 shadow-sm">
              <CardContent className="grid gap-4 p-4 sm:p-5 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center">
                <button type="button" className="min-w-0 text-left" onClick={() => void openIncident(incident.id)}>
                  <div className="flex flex-wrap items-center gap-2">
                    {active ? <CircleAlert className="h-5 w-5 text-destructive" /> : <CheckCircle2 className="h-5 w-5 text-emerald-500" />}
                    <h2 className="break-words text-base font-semibold text-foreground">{translateIncidentText(t, incident.title)}</h2>
                    <Badge variant={active ? "destructive" : "outline"}>{t(`incidents.status.${incident.status}`)}</Badge>
                    <Badge variant="outline">{incident.source_type}</Badge>
                    {muted ? <Badge variant="secondary"><BellOff className="mr-1 h-3 w-3" />{t("incidents.muted")}</Badge> : null}
                  </div>
                  <p className="mt-2 break-words text-sm text-muted-foreground">{translateIncidentText(t, incident.message)}</p>
                  <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                    <span><Clock3 className="mr-1 inline h-3 w-3" />{durationSince(incident.first_seen_at, incident.resolved_at, now)}</span>
                    <span>{t("incidents.occurrences")}: {incident.occurrence_count}</span>
                    <span>{t("incidents.notifications")}: {incident.notification_count}</span>
                    <span>{t("incidents.firstSeen")}: {new Date(incident.first_seen_at).toLocaleString(lang)}</span>
                    {incident.node_uuid ? <span>{t("incidents.node")}: {nodeNames[incident.node_uuid] ?? incident.node_uuid}</span> : null}
                  </div>
                </button>
                {active ? (
                  <div className="flex flex-wrap gap-2 lg:justify-end">
                    {!incident.acknowledged_at ? <Button type="button" variant="outline" size="sm" disabled={busyID === incident.id} onClick={() => void changeStatus(incident.id, "acknowledge")}><Check />{t("incidents.acknowledge")}</Button> : null}
                    {muted ? <Button type="button" variant="outline" size="sm" disabled={busyID === incident.id} onClick={() => void changeStatus(incident.id, "unmute")}><Volume2 />{t("incidents.unmute")}</Button> : <Button type="button" variant="outline" size="sm" disabled={busyID === incident.id} onClick={() => setMuteTarget(incident)}><BellOff />{t("incidents.mute")}</Button>}
                    <Button type="button" variant="ghost" size="icon" title={t("incidents.details")} aria-label={t("incidents.details")} onClick={() => void openIncident(incident.id)}><Eye /></Button>
                  </div>
                ) : null}
              </CardContent>
            </Card>
          );
        })}
        {incidents.length === 0 ? <EmptyState>{t("incidents.empty")}</EmptyState> : null}
      </div>

      <ResponsiveDialog open={!!selected} onClose={closeIncident} aria-label={t("incidents.details")} className="sm:max-w-2xl">
        {selected ? <IncidentDetailPanel detail={selected} lang={lang} t={t} nodeNames={nodeNames} onClose={closeIncident} /> : null}
      </ResponsiveDialog>

      <ResponsiveDialog open={!!muteTarget} onClose={() => setMuteTarget(null)} aria-label={t("incidents.mute")} className="sm:max-w-md">
        {muteTarget ? <div className="grid gap-4 p-5"><div><h2 className="text-lg font-semibold">{t("incidents.mute")}</h2><p className="mt-1 text-sm text-muted-foreground">{translateIncidentText(t, muteTarget.title)}</p></div><div className="flex flex-wrap gap-2"><Button type="button" onClick={() => void changeStatus(muteTarget.id, "mute")}><BellOff />{t("incidents.muteUntilRecovery")}</Button><Button type="button" variant="outline" onClick={() => void changeStatus(muteTarget.id, "mute", new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString())}><Clock3 />{t("incidents.muteTwoHours")}</Button><Button type="button" variant="ghost" onClick={() => setMuteTarget(null)}><X />{t("incidents.cancel")}</Button></div></div> : null}
      </ResponsiveDialog>
    </div>
  );
}

function IncidentDetailPanel({ detail, lang, t, nodeNames, onClose }: { detail: IncidentDetail; lang: string; t: (key: string, params?: Record<string, string>) => string; nodeNames: Record<string, string>; onClose: () => void }) {
  const { incident, events } = detail;
  return <div className="grid max-h-[90vh] gap-4 overflow-y-auto p-5"><div className="flex items-start justify-between gap-3"><div><h2 className="text-xl font-semibold">{translateIncidentText(t, incident.title)}</h2><p className="mt-1 text-sm text-muted-foreground">{translateIncidentText(t, incident.message)}</p></div><Button type="button" variant="ghost" size="icon" onClick={onClose} title={t("incidents.close")} aria-label={t("incidents.close")}><X /></Button></div><div className="grid gap-2 text-sm"><div>{t("incidents.firstSeen")}: {new Date(incident.first_seen_at).toLocaleString(lang)}</div><div>{t("incidents.lastSeen")}: {new Date(incident.last_seen_at).toLocaleString(lang)}</div><div>{t("incidents.notifications")}: {incident.notification_count}</div>{incident.node_uuid ? <div>{t("incidents.node")}: {nodeNames[incident.node_uuid] ?? incident.node_uuid}</div> : null}</div><div className="grid gap-3 border-l-2 border-border pl-4">{events.map((event) => <div key={event.id} className="relative"><div className="text-xs text-muted-foreground">{new Date(event.created_at).toLocaleString(lang)}</div><div className="font-medium">{t(`incidents.event.${event.type}`)}</div><div className="text-sm text-muted-foreground">{translateIncidentText(t, event.message)}</div></div>)}</div></div>;
}
