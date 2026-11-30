import { useCallback, useEffect, useMemo, useState } from "react";
import { Save } from "lucide-react";

import { useLang } from "@/shared/i18n/LangProvider";
import { ApiError } from "@/shared/utils/http";
import { Badge } from "@/shared/ui/Badge";
import { Button } from "@/shared/ui/Button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/Card";
import { AlertBanner } from "@/shared/ui/AlertBanner";
import { EmptyState } from "@/shared/ui/EmptyState";
import { LoadingView } from "@/shared/ui/LoadingView";
import { ResponsiveDataView } from "@/shared/ui/ResponsiveDataView";
import { useNodeDirectory } from "@/domains/home/hooks/useHomeNodes";
import {
  editOfflineNotifications,
  fetchOfflineNotifications,
  type OfflineNotificationRecord,
} from "@/domains/settings/api";

function useOfflineNotifications(errorFallback: string) {
  const [records, setRecords] = useState<OfflineNotificationRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const list = await fetchOfflineNotifications();
      setRecords(Array.isArray(list) ? list : []);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : errorFallback);
    } finally {
      setLoading(false);
    }
  }, [errorFallback]);

  return {
    records,
    loading,
    error,
    reload,
    setRecords,
  };
}

function normalizeRecord(uuid: string, records: OfflineNotificationRecord[]) {
  const found = records.find((item) => item.client === uuid);

  return {
    client: uuid,
    enable: found?.enable ?? false,
    grace_period: found?.grace_period ?? 180,
    last_notified: found?.last_notified ?? "",
  };
}

function parseGracePeriod(value: string) {
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

export function NotificationOfflinePage() {
  const { t } = useLang();
  const copy = {
    loadErrorFallback: t("notificationOffline.loadErrorFallback"),
    loadingTitle: t("notificationOffline.loading.title"),
    loadingDesc: t("notificationOffline.loading.desc"),
    subtitle: t("notificationOffline.subtitle"),
    title: t("notificationOffline.title"),
    description: t("notificationOffline.description"),
    searchLabel: t("notificationOffline.searchLabel"),
    searchPlaceholder: t("notificationOffline.searchPlaceholder"),
    batchEnable: t("notificationOffline.batchEnable"),
    batchDisable: t("notificationOffline.batchDisable"),
    nodeListTitle: t("notificationOffline.nodeListTitle"),
    selectedCount: (count: number) => t("notificationOffline.selectedCount").replace("{count}", String(count)),
    enabled: t("notificationOffline.enabled"),
    disabled: t("notificationOffline.disabled"),
    statusLabel: t("notificationOffline.statusLabel"),
    gracePeriodLabel: t("notificationOffline.gracePeriodLabel"),
    lastNotifiedLabel: t("notificationOffline.lastNotifiedLabel"),
    actionsLabel: t("notificationOffline.actionsLabel"),
    nodeLabel: t("notificationOffline.nodeLabel"),
    noMatch: t("notificationOffline.noMatch"),
    batchUpdateError: t("notificationOffline.batchUpdateError"),
    singleUpdateError: t("notificationOffline.singleUpdateError"),
    saveGracePeriod: t("notificationOffline.saveGracePeriod"),
  };
  const { nodes, loading: nodesLoading } = useNodeDirectory();
  const { records, loading, error, reload, setRecords } = useOfflineNotifications(copy.loadErrorFallback);
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [graceDrafts, setGraceDrafts] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    void reload();
  }, [reload]);

  const filteredNodes = useMemo(() => {
    const keyword = search.trim().toLowerCase();
    return [...nodes]
      .sort((a, b) => a.weight - b.weight)
      .filter((node) => !keyword || node.name.toLowerCase().includes(keyword) || node.uuid.toLowerCase().includes(keyword));
  }, [nodes, search]);

  // review-2026-11-30 P2-22: scope select-all and batch actions to currently filteredNodes.
  const filteredIds = useMemo(() => new Set(filteredNodes.map((node) => node.uuid)), [filteredNodes]);
  const visibleSelected = useMemo(() => selected.filter((uuid) => filteredIds.has(uuid)), [filteredIds, selected]);

  async function applyBatch(enable: boolean) {
    if (!visibleSelected.length) {
      return;
    }

    setBusy(true);
    setSubmitError(null);

    try {
      // review-2026-11-30 P2-22: preserve each node's own record.grace_period during batch enable/disable.
      await editOfflineNotifications(
        visibleSelected.map((uuid) => {
          const record = normalizeRecord(uuid, records);
          return {
            client: uuid,
            enable,
            grace_period: record.grace_period,
          };
        }),
      );
      await reload();
    } catch (cause) {
      setSubmitError(cause instanceof ApiError || cause instanceof Error ? cause.message : copy.batchUpdateError);
    } finally {
      setBusy(false);
    }
  }

  async function applySingle(uuid: string, input: { enable: boolean; grace_period: number }) {
    setBusy(true);
    setSubmitError(null);

    try {
      await editOfflineNotifications([
        {
          client: uuid,
          enable: input.enable,
          grace_period: input.grace_period,
        },
      ]);
      setRecords((current) => {
        const nextRecord: OfflineNotificationRecord = {
          client: uuid,
          enable: input.enable,
          grace_period: input.grace_period,
          last_notified: current.find((item) => item.client === uuid)?.last_notified ?? "",
        };
        return current.some((item) => item.client === uuid)
          ? current.map((item) => (item.client === uuid ? nextRecord : item))
          : [...current, nextRecord];
      });
      await reload();
      return true;
    } catch (cause) {
      setSubmitError(cause instanceof ApiError || cause instanceof Error ? cause.message : copy.singleUpdateError);
      return false;
    } finally {
      setBusy(false);
    }
  }

  function updateGraceDraft(uuid: string, value: string, savedValue: number) {
    setGraceDrafts((current) => {
      const next = { ...current };
      if (value === String(savedValue)) {
        delete next[uuid];
      } else {
        next[uuid] = value;
      }
      return next;
    });
  }

  async function saveGracePeriod(uuid: string, record: OfflineNotificationRecord) {
    const value = graceDrafts[uuid] ?? String(record.grace_period);
    const gracePeriod = parseGracePeriod(value);
    if (gracePeriod === null || gracePeriod === record.grace_period) {
      return;
    }

    if (await applySingle(uuid, { enable: record.enable, grace_period: gracePeriod })) {
      setGraceDrafts((current) => {
        const next = { ...current };
        delete next[uuid];
        return next;
      });
    }
  }

  if ((loading || nodesLoading) && nodes.length === 0) {
    return <LoadingView title={copy.loadingTitle} description={copy.loadingDesc} />;
  }

  return (
    <div className="grid gap-6">
      <Card className="border-border/60 bg-card/70 shadow-sm backdrop-blur">
        <CardHeader>
          <div className="text-sm font-medium text-primary">{copy.subtitle}</div>
          <CardTitle className="mt-2 text-3xl">{copy.title}</CardTitle>
          <CardDescription className="mt-2">{copy.description}</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_auto_auto] lg:items-end">
          <label className="grid gap-2 text-sm">
            <span className="font-medium text-muted-foreground">{copy.searchLabel}</span>
            <input
              className="h-11 rounded-xl border border-input bg-background px-3 text-sm text-foreground outline-none ring-offset-background transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={copy.searchPlaceholder}
            />
          </label>
          <Button variant="outline" type="button" className="w-full sm:w-auto lg:justify-self-end" disabled={busy || visibleSelected.length === 0} onClick={() => void applyBatch(true)}>{copy.batchEnable}</Button>
          <Button variant="outline" type="button" className="w-full sm:w-auto lg:justify-self-start" disabled={busy || visibleSelected.length === 0} onClick={() => void applyBatch(false)}>{copy.batchDisable}</Button>
        </CardContent>
      </Card>

      {error ? <AlertBanner variant="error">{error}</AlertBanner> : null}
      {submitError ? <AlertBanner variant="error">{submitError}</AlertBanner> : null}

      <Card className="border-border/60 bg-card/70 shadow-sm backdrop-blur">
        <CardHeader>
          <CardTitle className="text-xl">{copy.nodeListTitle}</CardTitle>
          <CardDescription>{copy.selectedCount(visibleSelected.length)}</CardDescription>
        </CardHeader>
        <CardContent>
          <ResponsiveDataView
            breakpoint="md"
            mobile={(
              <div className="grid gap-3">
                {filteredNodes.map((node) => {
                  const record = normalizeRecord(node.uuid, records);
                  const graceDraft = graceDrafts[node.uuid] ?? String(record.grace_period);
                  const parsedGracePeriod = parseGracePeriod(graceDraft);
                  return (
                    <div key={node.uuid} className="rounded-2xl border border-border/60 bg-background/70 px-4 py-4">
                      <div className="flex items-start justify-between gap-3">
                        <label className="flex min-w-0 flex-1 items-start gap-3">
                          <input
                            type="checkbox"
                            checked={selected.includes(node.uuid)}
                            onChange={(event) => {
                              if (event.target.checked) {
                                setSelected((current) => [...current, node.uuid]);
                              } else {
                                setSelected((current) => current.filter((id) => id !== node.uuid));
                              }
                            }}
                          />
                          <div className="min-w-0">
                            <div className="font-semibold text-foreground">{node.name}</div>
                            <div className="text-xs text-muted-foreground">{node.uuid}</div>
                          </div>
                        </label>
                        <Badge variant={record.enable ? "default" : "outline"}>{record.enable ? copy.enabled : copy.disabled}</Badge>
                      </div>
                      <div className="mt-4 grid gap-3">
                        <div className="grid gap-2 text-sm">
                          <span className="font-medium text-muted-foreground">{copy.gracePeriodLabel}</span>
                          <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
                            <input
                              className="h-10 min-w-0 rounded-xl border border-input bg-background px-3 text-sm text-foreground outline-none ring-offset-background transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                              type="number"
                              min={1}
                              step={1}
                              disabled={busy}
                              aria-label={`${copy.gracePeriodLabel}: ${node.name}`}
                              aria-invalid={parsedGracePeriod === null}
                              value={graceDraft}
                              onChange={(event) => updateGraceDraft(node.uuid, event.target.value, record.grace_period)}
                            />
                            <Button
                              variant="outline"
                              size="sm"
                              type="button"
                              disabled={busy || parsedGracePeriod === null || parsedGracePeriod === record.grace_period}
                              onClick={() => void saveGracePeriod(node.uuid, record)}
                            >
                              <Save className="h-4 w-4" />
                              {copy.saveGracePeriod}
                            </Button>
                          </div>
                        </div>
                        <div className="text-xs text-muted-foreground">{copy.lastNotifiedLabel}: {record.last_notified ? new Date(record.last_notified).toLocaleString() : "-"}</div>
                        <Button variant="outline" size="sm" className="w-full" type="button" disabled={busy} onClick={() => void applySingle(node.uuid, { enable: !record.enable, grace_period: record.grace_period })}>
                          {record.enable ? copy.disabled : copy.enabled}
                        </Button>
                      </div>
                    </div>
                  );
                })}
                {filteredNodes.length === 0 ? (
                  <EmptyState>{copy.noMatch}</EmptyState>
                ) : null}
              </div>
            )}
            desktop={(
              <div className="overflow-x-auto rounded-2xl border border-border/60">
                <table className="min-w-[860px] w-full border-collapse text-sm">
                  <thead className="bg-secondary/40 text-left text-xs uppercase tracking-wide text-muted-foreground">
                    <tr>
                      <th className="px-4 py-3">
                        <input
                          type="checkbox"
                          checked={filteredNodes.length > 0 && visibleSelected.length === filteredNodes.length}
                          onChange={(event) => {
                            setSelected((current) => {
                              if (event.target.checked) {
                                return Array.from(new Set([...current, ...filteredNodes.map((node) => node.uuid)]));
                              }
                              return current.filter((uuid) => !filteredIds.has(uuid));
                            });
                          }}
                        />
                      </th>
                      <th className="px-4 py-3">{copy.nodeLabel}</th>
                      <th className="px-4 py-3">{copy.statusLabel}</th>
                      <th className="px-4 py-3">{copy.gracePeriodLabel}</th>
                      <th className="px-4 py-3">{copy.lastNotifiedLabel}</th>
                      <th className="px-4 py-3">{copy.actionsLabel}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredNodes.map((node) => {
                      const record = normalizeRecord(node.uuid, records);
                      const graceDraft = graceDrafts[node.uuid] ?? String(record.grace_period);
                      const parsedGracePeriod = parseGracePeriod(graceDraft);
                      return (
                        <tr key={node.uuid} className="border-t border-border/40">
                          <td className="px-4 py-3">
                            <input
                              type="checkbox"
                              checked={selected.includes(node.uuid)}
                              onChange={(event) => {
                                if (event.target.checked) {
                                  setSelected((current) => [...current, node.uuid]);
                                } else {
                                  setSelected((current) => current.filter((id) => id !== node.uuid));
                                }
                              }}
                            />
                          </td>
                          <td className="px-4 py-3 font-medium text-foreground">{node.name}</td>
                          <td className="px-4 py-3">
                            <Badge variant={record.enable ? "default" : "outline"}>{record.enable ? copy.enabled : copy.disabled}</Badge>
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-2">
                              <input
                                className="h-10 w-24 rounded-xl border border-input bg-background px-3 text-sm text-foreground outline-none ring-offset-background transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                                type="number"
                                min={1}
                                step={1}
                                disabled={busy}
                                aria-label={`${copy.gracePeriodLabel}: ${node.name}`}
                                aria-invalid={parsedGracePeriod === null}
                                value={graceDraft}
                                onChange={(event) => updateGraceDraft(node.uuid, event.target.value, record.grace_period)}
                              />
                              <Button
                                variant="outline"
                                size="sm"
                                type="button"
                                disabled={busy || parsedGracePeriod === null || parsedGracePeriod === record.grace_period}
                                onClick={() => void saveGracePeriod(node.uuid, record)}
                              >
                                <Save className="h-4 w-4" />
                                {copy.saveGracePeriod}
                              </Button>
                            </div>
                          </td>
                          <td className="px-4 py-3">{record.last_notified ? new Date(record.last_notified).toLocaleString() : "-"}</td>
                          <td className="px-4 py-3">
                            <Button variant="outline" size="sm" type="button" disabled={busy} onClick={() => void applySingle(node.uuid, { enable: !record.enable, grace_period: record.grace_period })}>
                              {record.enable ? copy.disabled : copy.enabled}
                            </Button>
                          </td>
                        </tr>
                      );
                    })}
                    {filteredNodes.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-4 py-12 text-center text-sm text-muted-foreground">{copy.noMatch}</td>
                      </tr>
                    ) : null}
                  </tbody>
                </table>
              </div>
            )}
          />
        </CardContent>
      </Card>
    </div>
  );
}
