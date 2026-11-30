import { useCallback, useEffect, useMemo, useState } from "react";

import { useLang } from "@/shared/i18n/LangProvider";
import { ApiError } from "@/shared/utils/http";
import { AlertBanner } from "@/shared/ui/AlertBanner";
import { Button } from "@/shared/ui/Button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/Card";
import { EmptyState } from "@/shared/ui/EmptyState";
import { LoadingView } from "@/shared/ui/LoadingView";
import { ResponsiveDataView } from "@/shared/ui/ResponsiveDataView";
import { ResponsiveDialog } from "@/shared/ui/ResponsiveDialog";
import { useNodeDirectory } from "@/domains/home/hooks/useHomeNodes";
import {
  addLoadNotification,
  deleteLoadNotifications,
  editLoadNotifications,
  fetchLoadNotifications,
  type LoadNotificationMetric,
  type LoadNotificationRecord,
} from "@/domains/settings/api";

type LoadForm = {
  name: string;
  metric: LoadNotificationMetric;
  threshold: string;
  ratio: string;
  interval: string;
  clients: string[];
};

const emptyForm: LoadForm = {
  name: "",
  metric: "cpu",
  threshold: "80",
  ratio: "0.8",
  interval: "15",
  clients: [],
};

function useLoadNotifications(errorFallback: string) {
  const [records, setRecords] = useState<LoadNotificationRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const list = await fetchLoadNotifications();
      setRecords(Array.isArray(list) ? list : []);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : errorFallback);
    } finally {
      setLoading(false);
    }
  }, [errorFallback]);

  return { records, loading, error, reload };
}

function mapRecordToForm(record: LoadNotificationRecord): LoadForm {
  return {
    name: record.name || "",
    metric: (record.metric as LoadNotificationMetric) || "cpu",
    threshold: String(record.threshold ?? 80),
    ratio: String(record.ratio ?? 0.8),
    interval: String(record.interval ?? 15),
    clients: Array.isArray(record.clients) ? record.clients : [],
  };
}

function resolveNodeName(uuid: string, nodes: Array<{ uuid: string; name: string }>) {
  return nodes.find((node) => node.uuid === uuid)?.name || uuid;
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="grid gap-2 text-sm">
      <span className="font-medium text-muted-foreground">{label}</span>
      {children}
    </label>
  );
}

export function NotificationLoadPage() {
  const { t } = useLang();
  const copy = {
    loadErrorFallback: t("notificationLoad.loadErrorFallback"),
    loadingTitle: t("notificationLoad.loading.title"),
    loadingDesc: t("notificationLoad.loading.desc"),
    subtitle: t("notificationLoad.subtitle"),
    title: t("notificationLoad.title"),
    description: t("notificationLoad.description"),
    addRule: t("notificationLoad.addRule"),
    searchLabel: t("notificationLoad.searchLabel"),
    searchPlaceholder: t("notificationLoad.searchPlaceholder"),
    ruleListTitle: t("notificationLoad.ruleListTitle"),
    ruleListDesc: t("notificationLoad.ruleListDesc"),
    colName: t("notificationLoad.colName"),
    colNodes: t("notificationLoad.colNodes"),
    colMetric: t("notificationLoad.colMetric"),
    colThreshold: t("notificationLoad.colThreshold"),
    colRatio: t("notificationLoad.colRatio"),
    colInterval: t("notificationLoad.colInterval"),
    colActions: t("notificationLoad.colActions"),
    edit: t("notificationLoad.edit"),
    delete: t("notificationLoad.delete"),
    noRules: t("notificationLoad.noRules"),
    ruleDefaultName: (id: number) => t("notificationLoad.ruleDefaultName").replace("{id}", String(id)),
    confirmDelete: (name: string) => t("notificationLoad.confirmDelete").replace("{name}", name),
    deleteError: t("notificationLoad.deleteError"),
    selectNodesError: t("notificationLoad.selectNodesError"),
    thresholdNumberError: t("notificationLoad.thresholdNumberError"),
    ratioRangeError: t("notificationLoad.ratioRangeError"),
    intervalRangeError: t("notificationLoad.intervalRangeError"),
    saveError: t("notificationLoad.saveError"),
    editDialogTitle: t("notificationLoad.editDialogTitle"),
    createDialogTitle: t("notificationLoad.createDialogTitle"),
    dialogDesc: t("notificationLoad.dialogDesc"),
    close: t("notificationLoad.close"),
    fieldName: t("notificationLoad.fieldName"),
    fieldMetric: t("notificationLoad.fieldMetric"),
    fieldThreshold: t("notificationLoad.fieldThreshold"),
    fieldRatio: t("notificationLoad.fieldRatio"),
    fieldInterval: t("notificationLoad.fieldInterval"),
    selectNodes: t("notificationLoad.selectNodes"),
    selectNodesDesc: t("notificationLoad.selectNodesDesc"),
    cancel: t("notificationLoad.cancel"),
    saving: t("notificationLoad.saving"),
    save: t("notificationLoad.save"),
    metricCPU: t("notificationLoad.metricCPU"),
    metricRAM: t("notificationLoad.metricRAM"),
    metricDisk: t("notificationLoad.metricDisk"),
    metricNetIn: t("notificationLoad.metricNetIn"),
    metricNetOut: t("notificationLoad.metricNetOut"),
  };
  const { nodes, loading: nodesLoading } = useNodeDirectory();
  const { records, loading, error, reload } = useLoadNotifications(copy.loadErrorFallback);
  const [search, setSearch] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<LoadNotificationRecord | null>(null);
  const [form, setForm] = useState<LoadForm>(emptyForm);
  const [busy, setBusy] = useState(false);
  const [pageError, setPageError] = useState<string | null>(null);
  // review-2026-11-30 P2-22: render dialog-scoped validation/save errors inside ResponsiveDialog.
  const [dialogError, setDialogError] = useState<string | null>(null);

  useEffect(() => {
    void reload();
  }, [reload]);

  const filteredRecords = useMemo(() => {
    const keyword = search.trim().toLowerCase();
    return records
      .slice()
      .sort((a, b) => (b.id ?? 0) - (a.id ?? 0))
      .filter((record) => {
        if (!keyword) {
          return true;
        }

        const clientText = (record.clients || []).join(" ").toLowerCase();
        return (record.name || "").toLowerCase().includes(keyword) || clientText.includes(keyword);
      });
  }, [records, search]);

  function openCreateDialog() {
    setEditing(null);
    setForm(emptyForm);
    setDialogOpen(true);
    setDialogError(null);
  }

  function openEditDialog(record: LoadNotificationRecord) {
    setEditing(record);
    setForm(mapRecordToForm(record));
    setDialogOpen(true);
    setDialogError(null);
  }

  function closeDialog() {
    setDialogOpen(false);
    setDialogError(null);
  }

  async function handleDelete(record: LoadNotificationRecord) {
    const ruleName = record.name || copy.ruleDefaultName(record.id ?? 0);
    if (!window.confirm(copy.confirmDelete(ruleName))) {
      return;
    }

    setBusy(true);
    setPageError(null);

    try {
      await deleteLoadNotifications([record.id]);
      await reload();
    } catch (cause) {
      setPageError(cause instanceof ApiError || cause instanceof Error ? cause.message : copy.deleteError);
    } finally {
      setBusy(false);
    }
  }

  async function handleSubmit() {
    const threshold = Number.parseFloat(form.threshold);
    const ratio = Number.parseFloat(form.ratio);
    const interval = Number.parseInt(form.interval, 10);

    if (!form.clients.length) {
      setDialogError(copy.selectNodesError);
      return;
    }

    if (Number.isNaN(threshold)) {
      setDialogError(copy.thresholdNumberError);
      return;
    }

    if (Number.isNaN(ratio) || ratio <= 0 || ratio > 1) {
      setDialogError(copy.ratioRangeError);
      return;
    }

    if (Number.isNaN(interval) || interval < 1 || interval > 240) {
      setDialogError(copy.intervalRangeError);
      return;
    }

    setBusy(true);
    setDialogError(null);

    try {
      if (editing) {
        await editLoadNotifications([
          {
            id: editing.id,
            name: form.name,
            metric: form.metric,
            threshold,
            ratio,
            clients: form.clients,
            interval,
            last_notified: editing.last_notified,
          },
        ]);
      } else {
        await addLoadNotification({
          name: form.name,
          metric: form.metric,
          threshold,
          ratio,
          clients: form.clients,
          interval,
        });
      }

      setDialogOpen(false);
      setEditing(null);
      setForm(emptyForm);
      await reload();
    } catch (cause) {
      setDialogError(cause instanceof ApiError || cause instanceof Error ? cause.message : copy.saveError);
    } finally {
      setBusy(false);
    }
  }

  if ((loading || nodesLoading) && records.length === 0) {
    return <LoadingView title={copy.loadingTitle} description={copy.loadingDesc} />;
  }

  return (
    <div className="grid gap-6">
      <Card className="border-border/60 bg-card/70 shadow-sm backdrop-blur">
        <CardHeader className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <div className="text-sm font-medium text-primary">{copy.subtitle}</div>
            <CardTitle className="mt-2 text-3xl">{copy.title}</CardTitle>
            <CardDescription className="mt-2">{copy.description}</CardDescription>
          </div>
          <Button type="button" className="w-full sm:w-auto" onClick={openCreateDialog}>{copy.addRule}</Button>
        </CardHeader>
        <CardContent>
          <label className="grid max-w-sm gap-2 text-sm">
            <span className="font-medium text-muted-foreground">{copy.searchLabel}</span>
            <input
              className="h-11 rounded-xl border border-input bg-background px-3 text-sm text-foreground outline-none ring-offset-background transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={copy.searchPlaceholder}
            />
          </label>
        </CardContent>
      </Card>

      {error ? <AlertBanner variant="error">{error}</AlertBanner> : null}
      {pageError ? <AlertBanner variant="error">{pageError}</AlertBanner> : null}

      <Card className="border-border/60 bg-card/70 shadow-sm backdrop-blur">
        <CardHeader>
          <CardTitle className="text-xl">{copy.ruleListTitle}</CardTitle>
          <CardDescription>{copy.ruleListDesc}</CardDescription>
        </CardHeader>
        <CardContent>
          <ResponsiveDataView
            breakpoint="md"
            mobile={(
              <div className="grid gap-3">
                {filteredRecords.map((record) => (
                  <div key={record.id} className="rounded-2xl border border-border/60 bg-background/70 px-4 py-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-semibold text-foreground">{record.name || copy.ruleDefaultName(record.id ?? 0)}</div>
                        <div className="mt-1 text-xs text-muted-foreground">{(record.clients || []).map((uuid) => resolveNodeName(uuid, nodes)).join(", ") || "—"}</div>
                      </div>
                      <div className="text-xs font-medium text-muted-foreground">{String(record.metric || "cpu").toUpperCase()}</div>
                    </div>
                    <div className="mt-3 grid gap-2 text-xs text-muted-foreground">
                      <span>{copy.colThreshold}: {record.threshold}</span>
                      <span>{copy.colRatio}: {record.ratio}</span>
                      <span>{copy.colInterval}: {record.interval}</span>
                    </div>
                    <div className="mt-4 grid gap-2">
                      <Button variant="outline" size="sm" className="w-full" type="button" onClick={() => openEditDialog(record)}>{copy.edit}</Button>
                      <Button variant="outline" size="sm" className="w-full" type="button" disabled={busy} onClick={() => void handleDelete(record)}>{copy.delete}</Button>
                    </div>
                  </div>
                ))}
                {filteredRecords.length === 0 ? (
                  <EmptyState>{copy.noRules}</EmptyState>
                ) : null}
              </div>
            )}
            desktop={(
              <div className="overflow-x-auto rounded-2xl border border-border/60">
                <table className="min-w-[980px] w-full border-collapse text-sm">
                  <thead className="bg-secondary/40 text-left text-xs uppercase tracking-wide text-muted-foreground">
                    <tr>
                      <th className="px-4 py-3">{copy.colName}</th>
                      <th className="px-4 py-3">{copy.colNodes}</th>
                      <th className="px-4 py-3">{copy.colMetric}</th>
                      <th className="px-4 py-3">{copy.colThreshold}</th>
                      <th className="px-4 py-3">{copy.colRatio}</th>
                      <th className="px-4 py-3">{copy.colInterval}</th>
                      <th className="px-4 py-3">{copy.colActions}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredRecords.map((record) => (
                      <tr key={record.id} className="border-t border-border/40">
                        <td className="px-4 py-3 font-medium text-foreground">{record.name || copy.ruleDefaultName(record.id ?? 0)}</td>
                        <td className="px-4 py-3">{(record.clients || []).map((uuid) => resolveNodeName(uuid, nodes)).join(", ") || "—"}</td>
                        <td className="px-4 py-3">{String(record.metric || "cpu").toUpperCase()}</td>
                        <td className="px-4 py-3">{record.threshold}</td>
                        <td className="px-4 py-3">{record.ratio}</td>
                        <td className="px-4 py-3">{record.interval}</td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap gap-2">
                            <Button variant="outline" size="sm" type="button" onClick={() => openEditDialog(record)}>{copy.edit}</Button>
                            <Button variant="outline" size="sm" type="button" disabled={busy} onClick={() => void handleDelete(record)}>{copy.delete}</Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                    {filteredRecords.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="px-4 py-12 text-center text-sm text-muted-foreground">{copy.noRules}</td>
                      </tr>
                    ) : null}
                  </tbody>
                </table>
              </div>
            )}
          />
        </CardContent>
      </Card>

      <ResponsiveDialog open={dialogOpen} onClose={closeDialog} className="sm:max-w-3xl">
            <CardHeader className="flex flex-col gap-3 space-y-0 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <CardTitle className="text-xl">{editing ? copy.editDialogTitle : copy.createDialogTitle}</CardTitle>
                <CardDescription className="mt-2">{copy.dialogDesc}</CardDescription>
              </div>
              <Button variant="ghost" size="sm" type="button" className="w-full sm:w-auto" onClick={closeDialog}>{copy.close}</Button>
            </CardHeader>
            <CardContent className="grid max-h-[calc(92vh-7rem)] gap-6 overflow-y-auto">
              {dialogError ? <AlertBanner variant="error">{dialogError}</AlertBanner> : null}
              <div className="grid gap-4 md:grid-cols-2">
                <Field label={copy.fieldName}>
                  <input className="h-11 rounded-xl border border-input bg-background px-3 text-sm text-foreground outline-none ring-offset-background transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2" value={form.name} onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))} />
                </Field>
                <Field label={copy.fieldMetric}>
                  <select className="h-11 rounded-xl border border-input bg-background px-3 text-sm text-foreground outline-none ring-offset-background transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2" value={form.metric} onChange={(event) => setForm((current) => ({ ...current, metric: event.target.value as LoadNotificationMetric }))}>
                    <option value="cpu">{copy.metricCPU}</option>
                    <option value="ram">{copy.metricRAM}</option>
                    <option value="disk">{copy.metricDisk}</option>
                    <option value="net_in">{copy.metricNetIn}</option>
                    <option value="net_out">{copy.metricNetOut}</option>
                  </select>
                </Field>
                <Field label={copy.fieldThreshold}>
                  <input className="h-11 rounded-xl border border-input bg-background px-3 text-sm text-foreground outline-none ring-offset-background transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2" type="number" step="0.1" value={form.threshold} onChange={(event) => setForm((current) => ({ ...current, threshold: event.target.value }))} />
                </Field>
                <Field label={copy.fieldRatio}>
                  <input className="h-11 rounded-xl border border-input bg-background px-3 text-sm text-foreground outline-none ring-offset-background transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2" type="number" min="0" max="1" step="0.1" value={form.ratio} onChange={(event) => setForm((current) => ({ ...current, ratio: event.target.value }))} />
                </Field>
                <Field label={copy.fieldInterval}>
                  <input className="h-11 rounded-xl border border-input bg-background px-3 text-sm text-foreground outline-none ring-offset-background transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2" type="number" min="1" max="240" value={form.interval} onChange={(event) => setForm((current) => ({ ...current, interval: event.target.value }))} />
                </Field>
              </div>

              <div className="grid gap-3">
                <div>
                  <div className="text-sm font-medium text-foreground">{copy.selectNodes}</div>
                  <div className="mt-1 text-sm text-muted-foreground">{copy.selectNodesDesc}</div>
                </div>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {nodes.map((node) => {
                    const checked = form.clients.includes(node.uuid);
                    return (
                      <label key={node.uuid} className="flex items-center gap-3 rounded-2xl border border-border/60 bg-background/70 px-4 py-3 text-sm">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(event) => {
                            if (event.target.checked) {
                              setForm((current) => ({ ...current, clients: [...current.clients, node.uuid] }));
                            } else {
                              setForm((current) => ({ ...current, clients: current.clients.filter((uuid) => uuid !== node.uuid) }));
                            }
                          }}
                        />
                        <span className="truncate">{node.name}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="grid gap-2 sm:flex sm:justify-end">
                <Button variant="outline" type="button" onClick={closeDialog}>{copy.cancel}</Button>
                <Button type="button" disabled={busy} onClick={() => void handleSubmit()}>{busy ? copy.saving : copy.save}</Button>
              </div>
            </CardContent>
      </ResponsiveDialog>
    </div>
  );
}
