import { useCallback, useEffect, useMemo, useState } from "react";

import { useLang } from "@/shared/i18n/LangProvider";
import { ApiError } from "@/shared/utils/http";
import { Badge } from "@/shared/ui/Badge";
import { Button } from "@/shared/ui/Button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/Card";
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

export function NotificationOfflinePage() {
  const { lang } = useLang();
  const copy = lang === "zh"
    ? {
        loadErrorFallback: "加载离线通知配置失败",
        loadingTitle: "正在加载离线通知",
        loadingDesc: "正在读取节点与离线通知配置。",
        subtitle: "Offline Notification",
        title: "离线通知",
        description: "管理节点级离线通知开关与宽限期，支持批量编辑。",
        searchLabel: "搜索节点",
        searchPlaceholder: "搜索节点名称或 UUID",
        batchEnable: "批量启用",
        batchDisable: "批量禁用",
        nodeListTitle: "节点列表",
        selectedCount: (count: number) => `已选中 ${count} 个节点。`,
        enabled: "启用",
        disabled: "禁用",
        statusLabel: "状态",
        gracePeriodLabel: "宽限期（秒）",
        lastNotifiedLabel: "上次通知",
        actionsLabel: "操作",
        nodeLabel: "节点",
        noMatch: "没有匹配的节点",
        batchUpdateError: "批量更新离线通知失败",
        singleUpdateError: "更新离线通知失败",
      }
    : {
        loadErrorFallback: "Failed to load offline notification configuration",
        loadingTitle: "Loading offline notifications",
        loadingDesc: "Reading node and offline notification configurations.",
        subtitle: "Offline Notification",
        title: "Offline Notification Settings",
        description: "Manage per-node offline notification toggles and grace periods, with batch editing support.",
        searchLabel: "Search nodes",
        searchPlaceholder: "Search by node name or UUID",
        batchEnable: "Batch Enable",
        batchDisable: "Batch Disable",
        nodeListTitle: "Node List",
        selectedCount: (count: number) => `${count} node(s) selected.`,
        enabled: "Enabled",
        disabled: "Disabled",
        statusLabel: "Status",
        gracePeriodLabel: "Grace Period (seconds)",
        lastNotifiedLabel: "Last Notified",
        actionsLabel: "Actions",
        nodeLabel: "Node",
        noMatch: "No matching nodes",
        batchUpdateError: "Failed to batch update offline notifications",
        singleUpdateError: "Failed to update offline notification",
      };
  const { nodes, loading: nodesLoading } = useNodeDirectory();
  const { records, loading, error, reload } = useOfflineNotifications(copy.loadErrorFallback);
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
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

  const selectedRecords = useMemo(() => selected.map((uuid) => normalizeRecord(uuid, records)), [selected, records]);

  async function applyBatch(input: { enable: boolean; grace_period: number }) {
    if (!selected.length) {
      return;
    }

    setBusy(true);
    setSubmitError(null);

    try {
      await editOfflineNotifications(
        selected.map((uuid) => ({
          client: uuid,
          enable: input.enable,
          grace_period: input.grace_period,
        })),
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
      await reload();
    } catch (cause) {
      setSubmitError(cause instanceof ApiError || cause instanceof Error ? cause.message : copy.singleUpdateError);
    } finally {
      setBusy(false);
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
          <Button variant="outline" type="button" className="w-full sm:w-auto lg:justify-self-end" disabled={busy || selected.length === 0} onClick={() => void applyBatch({ enable: true, grace_period: selectedRecords[0]?.grace_period ?? 180 })}>{copy.batchEnable}</Button>
          <Button variant="outline" type="button" className="w-full sm:w-auto lg:justify-self-start" disabled={busy || selected.length === 0} onClick={() => void applyBatch({ enable: false, grace_period: selectedRecords[0]?.grace_period ?? 180 })}>{copy.batchDisable}</Button>
        </CardContent>
      </Card>

      {error ? <div className="rounded-2xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">{error}</div> : null}
      {submitError ? <div className="rounded-2xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">{submitError}</div> : null}

      <Card className="border-border/60 bg-card/70 shadow-sm backdrop-blur">
        <CardHeader>
          <CardTitle className="text-xl">{copy.nodeListTitle}</CardTitle>
          <CardDescription>{copy.selectedCount(selected.length)}</CardDescription>
        </CardHeader>
        <CardContent>
          <ResponsiveDataView
            breakpoint="md"
            mobile={(
              <div className="grid gap-3">
                {filteredNodes.map((node) => {
                  const record = normalizeRecord(node.uuid, records);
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
                        <label className="grid gap-2 text-sm">
                          <span className="font-medium text-muted-foreground">{copy.gracePeriodLabel}</span>
                          <input
                            className="h-10 rounded-xl border border-input bg-background px-3 text-sm text-foreground outline-none ring-offset-background transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                            type="number"
                            min={1}
                            value={record.grace_period}
                            onChange={(event) => {
                              const next = Number.parseInt(event.target.value, 10);
                              if (Number.isNaN(next) || next <= 0) {
                                return;
                              }
                              void applySingle(node.uuid, { enable: record.enable, grace_period: next });
                            }}
                          />
                        </label>
                        <div className="text-xs text-muted-foreground">{copy.lastNotifiedLabel}: {record.last_notified ? new Date(record.last_notified).toLocaleString() : "-"}</div>
                        <Button variant="outline" size="sm" className="w-full" type="button" disabled={busy} onClick={() => void applySingle(node.uuid, { enable: !record.enable, grace_period: record.grace_period })}>
                          {record.enable ? copy.disabled : copy.enabled}
                        </Button>
                      </div>
                    </div>
                  );
                })}
                {filteredNodes.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-border/60 px-4 py-12 text-center text-sm text-muted-foreground">{copy.noMatch}</div>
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
                          checked={filteredNodes.length > 0 && selected.length === filteredNodes.length}
                          onChange={(event) => setSelected(event.target.checked ? filteredNodes.map((node) => node.uuid) : [])}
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
                            <input
                              className="h-10 w-28 rounded-xl border border-input bg-background px-3 text-sm text-foreground outline-none ring-offset-background transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                              type="number"
                              min={1}
                              value={record.grace_period}
                              onChange={(event) => {
                                const next = Number.parseInt(event.target.value, 10);
                                if (Number.isNaN(next) || next <= 0) {
                                  return;
                                }
                                void applySingle(node.uuid, { enable: record.enable, grace_period: next });
                              }}
                            />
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
