import { useEffect, useMemo, useState } from "react";
import { ListChecks, Plus, Settings2, Trash2 } from "lucide-react";

import { ApiError } from "@/shared/utils/http";
import { useLang } from "@/shared/i18n/LangProvider";
import { deferEffectTask } from "@/shared/utils/deferredEffect";
import { AlertBanner } from "@/shared/ui/AlertBanner";
import { Button } from "@/shared/ui/Button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/Card";
import { EmptyState } from "@/shared/ui/EmptyState";
import { LoadingView } from "@/shared/ui/LoadingView";
import { ResponsiveDataView } from "@/shared/ui/ResponsiveDataView";
import { ResponsiveDialog } from "@/shared/ui/ResponsiveDialog";
import { StatCardSmall } from "@/shared/ui/StatCard";
import { useNodeDirectory } from "@/domains/home/hooks/useHomeNodes";
import { usePingTasks } from "../hooks/usePingTasks";
import type { PingTask, PingTaskForm } from "../types";

const emptyForm: PingTaskForm = {
  name: "",
  type: "icmp",
  target: "",
  clients: [],
  interval: 60,
};

function buildClientLabel(uuid: string, nodes: Array<{ uuid: string; name: string }>) {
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

export function PingTasksPage() {
  const { t } = useLang();
    const copy = {
    loadingTitle: t("pingTasks.loadingTitle"),
    loadingDesc: t("pingTasks.loadingDesc"),
    sectionLabel: t("pingTasks.sectionLabel"),
    pageTitle: t("pingTasks.pageTitle"),
    pageDesc: t("pingTasks.pageDesc"),
    addBtn: t("pingTasks.addBtn"),
    totalTasks: t("pingTasks.totalTasks"),
    totalNodes: t("pingTasks.totalNodes"),
    detailPanel: t("pingTasks.detailPanel"),
    noTask: t("pingTasks.noTask"),
    taskListTitle: t("pingTasks.taskListTitle"),
    taskListDesc: t("pingTasks.taskListDesc"),
    thName: t("pingTasks.thName"),
    thType: t("pingTasks.thType"),
    thTarget: t("pingTasks.thTarget"),
    thNodes: t("pingTasks.thNodes"),
    thInterval: t("pingTasks.thInterval"),
    thActions: t("pingTasks.thActions"),
    edit: t("pingTasks.edit"),
    delete: t("pingTasks.delete"),
    emptyTable: t("pingTasks.emptyTable"),
    taskDetailSectionLabel: t("pingTasks.taskDetailSectionLabel"),
    taskDetailTitle: t("pingTasks.taskDetailTitle"),
    taskDetailDesc: t("pingTasks.taskDetailDesc"),
    detailName: t("pingTasks.detailName"),
    detailType: t("pingTasks.detailType"),
    detailTarget: t("pingTasks.detailTarget"),
    detailInterval: t("pingTasks.detailInterval"),
    detailNodes: t("pingTasks.detailNodes"),
    emptyDetail: t("pingTasks.emptyDetail"),
    dialogEditTitle: t("pingTasks.dialogEditTitle"),
    dialogCreateTitle: t("pingTasks.dialogCreateTitle"),
    dialogDesc: t("pingTasks.dialogDesc"),
    dialogClose: t("pingTasks.dialogClose"),
    fieldName: t("pingTasks.fieldName"),
    fieldType: t("pingTasks.fieldType"),
    fieldTarget: t("pingTasks.fieldTarget"),
    fieldInterval: t("pingTasks.fieldInterval"),
    bindNodesTitle: t("pingTasks.bindNodesTitle"),
    bindNodesDesc: t("pingTasks.bindNodesDesc"),
    btnCancel: t("pingTasks.btnCancel"),
    btnSave: t("pingTasks.btnSave"),
    btnCreate: t("pingTasks.btnCreate"),
    saving: t("pingTasks.saving"),
    errSaveFailed: t("pingTasks.errSaveFailed"),
    errDeleteFailed: t("pingTasks.errDeleteFailed"),
    confirmDelete: (name: string) => t("pingTasks.confirmDelete").replace("{name}", name),
  };
  const { nodes, loading: nodesLoading } = useNodeDirectory();
  const { tasks, loading, error, busy, create, update, remove } = usePingTasks();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<PingTask | null>(null);
  const [form, setForm] = useState<PingTaskForm>(emptyForm);
  const [pageError, setPageError] = useState<string | null>(null);
  // review-2026-11-30 P2-22: render dialog errors inside ResponsiveDialog instead of behind the backdrop.
  const [dialogError, setDialogError] = useState<string | null>(null);
  // review-2026-11-30 P2-22: store selectedId instead of a stale PingTask object snapshot.
  const [selectedId, setSelectedId] = useState<number | null>(null);

  useEffect(() => {
    return deferEffectTask(() => {
      if (!editing) {
        setForm(emptyForm);
        return;
      }

      setForm({
        name: editing.name || "",
        type: editing.type === "tcp" || editing.type === "http" ? editing.type : "icmp",
        target: editing.target || "",
        clients: Array.isArray(editing.clients) ? editing.clients : [],
        interval: Number(editing.interval || 60),
      });
    });
  }, [editing]);

  const selectedTask = useMemo(
    () => (selectedId !== null ? tasks.find((task) => task.id === selectedId) : undefined) ?? tasks[0] ?? null,
    [selectedId, tasks],
  );

  function closeDialog() {
    setDialogOpen(false);
    setDialogError(null);
  }

  async function handleSubmit() {
    setDialogError(null);

    try {
      if (editing) {
        await update({
          ...editing,
          ...form,
        });
      } else {
        await create(form);
      }
      setDialogOpen(false);
      setEditing(null);
      setForm(emptyForm);
    } catch (cause) {
      setDialogError(cause instanceof ApiError || cause instanceof Error ? cause.message : copy.errSaveFailed);
    }
  }

  async function handleDelete(task: PingTask) {
    if (!window.confirm(copy.confirmDelete(task.name))) {
      return;
    }

    setPageError(null);

    try {
      await remove(task.id);
      if (selectedId === task.id) {
        setSelectedId(null);
      }
    } catch (cause) {
      setPageError(cause instanceof ApiError || cause instanceof Error ? cause.message : copy.errDeleteFailed);
    }
  }

  if ((loading || nodesLoading) && tasks.length === 0) {
    return <LoadingView title={copy.loadingTitle} description={copy.loadingDesc} />;
  }

  return (
    <div className="grid gap-6">
      <Card className="border-border/60 bg-card/70 shadow-sm backdrop-blur">
        <CardHeader className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <div className="text-sm font-medium text-primary">{copy.sectionLabel}</div>
            <CardTitle className="mt-2 text-3xl">{copy.pageTitle}</CardTitle>
            <CardDescription className="mt-2">{copy.pageDesc}</CardDescription>
          </div>
          <Button
            type="button"
            className="w-full sm:w-auto"
            onClick={() => {
              setEditing(null);
              setForm(emptyForm);
              setDialogError(null);
              setDialogOpen(true);
            }}
          >
            <Plus className="h-4 w-4" />
            {copy.addBtn}
          </Button>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <StatCardSmall label={copy.totalTasks} value={String(tasks.length)} />
          <StatCardSmall label={copy.totalNodes} value={String(nodes.length)} />
          <StatCardSmall label={copy.detailPanel} value={selectedTask?.name || copy.noTask} className="sm:col-span-2 lg:col-span-1" />
        </CardContent>
      </Card>

      {error ? <AlertBanner variant="error">{error}</AlertBanner> : null}
      {pageError ? <AlertBanner variant="error">{pageError}</AlertBanner> : null}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <Card className="border-border/60 bg-card/70 shadow-sm backdrop-blur">
          <CardHeader>
            <CardTitle className="text-xl">{copy.taskListTitle}</CardTitle>
            <CardDescription>{copy.taskListDesc}</CardDescription>
          </CardHeader>
          <CardContent>
            <ResponsiveDataView
              breakpoint="md"
              mobile={(
                <div className="grid gap-3">
                  {tasks.map((task) => (
                    <div
                      key={task.id}
                      role="button"
                      tabIndex={0}
                      className={selectedTask?.id === task.id ? "rounded-2xl border border-primary/40 bg-primary/5 px-4 py-4 text-left" : "rounded-2xl border border-border/60 bg-background/70 px-4 py-4 text-left transition-colors hover:bg-secondary/20"}
                      onClick={() => setSelectedId(task.id)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter" || event.key === " ") {
                          event.preventDefault();
                          setSelectedId(task.id);
                        }
                      }}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-semibold text-foreground">{task.name}</div>
                          <div className="mt-1 text-xs uppercase text-muted-foreground">{task.type}</div>
                        </div>
                        <div className="text-right text-xs text-muted-foreground">{task.interval}s</div>
                      </div>
                      <div className="mt-3 grid gap-2 text-xs text-muted-foreground">
                        <span>{copy.detailTarget}: {task.target}</span>
                        <span>{copy.detailNodes}: {task.clients?.length ?? 0}</span>
                      </div>
                      <div className="mt-4 grid gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          className="w-full"
                          type="button"
                          onClick={(event) => {
                            event.stopPropagation();
                            setEditing(task);
                            setDialogError(null);
                            setDialogOpen(true);
                          }}
                        >
                          <Settings2 className="h-4 w-4" />
                          {copy.edit}
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          className="w-full"
                          type="button"
                          onClick={(event) => {
                            event.stopPropagation();
                            void handleDelete(task);
                          }}
                        >
                          <Trash2 className="h-4 w-4" />
                          {copy.delete}
                        </Button>
                      </div>
                    </div>
                  ))}
                  {tasks.length === 0 ? (
                    <EmptyState>{copy.emptyTable}</EmptyState>
                  ) : null}
                </div>
              )}
              desktop={(
                <div className="overflow-x-auto rounded-2xl border border-border/60">
                  <table className="min-w-[760px] w-full border-collapse text-sm">
                    <thead className="bg-secondary/40 text-left text-xs uppercase tracking-wide text-muted-foreground">
                      <tr>
                        <th className="px-4 py-3">{copy.thName}</th>
                        <th className="px-4 py-3">{copy.thType}</th>
                        <th className="px-4 py-3">{copy.thTarget}</th>
                        <th className="px-4 py-3">{copy.thNodes}</th>
                        <th className="px-4 py-3">{copy.thInterval}</th>
                        <th className="px-4 py-3">{copy.thActions}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {tasks.map((task) => (
                        <tr
                          key={task.id}
                          className={selectedTask?.id === task.id ? "cursor-pointer border-t border-border/40 bg-primary/5" : "cursor-pointer border-t border-border/40 transition-colors hover:bg-secondary/20"}
                          onClick={() => setSelectedId(task.id)}
                        >
                          <td className="px-4 py-3 font-medium text-foreground">{task.name}</td>
                          <td className="px-4 py-3 uppercase">{task.type}</td>
                          <td className="max-w-[240px] px-4 py-3">{task.target}</td>
                          <td className="px-4 py-3">{task.clients?.length ?? 0}</td>
                          <td className="px-4 py-3">{task.interval}s</td>
                          <td className="px-4 py-3">
                            <div className="flex flex-wrap gap-2">
                              <Button
                                variant="outline"
                                size="sm"
                                type="button"
                                onClick={(event) => {
                                  event.stopPropagation();
                                  setEditing(task);
                                  setDialogError(null);
                                  setDialogOpen(true);
                                }}
                              >
                                <Settings2 className="h-4 w-4" />
                                {copy.edit}
                              </Button>
                              <Button
                                variant="outline"
                                size="sm"
                                type="button"
                                onClick={(event) => {
                                  event.stopPropagation();
                                  void handleDelete(task);
                                }}
                              >
                                <Trash2 className="h-4 w-4" />
                                {copy.delete}
                              </Button>
                            </div>
                          </td>
                        </tr>
                      ))}
                      {tasks.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="px-4 py-12 text-center text-sm text-muted-foreground">{copy.emptyTable}</td>
                        </tr>
                      ) : null}
                    </tbody>
                  </table>
                </div>
              )}
            />
          </CardContent>
        </Card>

        <Card className="border-border/60 bg-card/70 shadow-sm backdrop-blur">
          <CardHeader>
            <div className="flex items-center gap-2 text-sm font-medium text-primary">
              <ListChecks className="h-4 w-4" />
              Task Detail
            </div>
            <CardTitle className="text-xl">{copy.taskDetailTitle}</CardTitle>
            <CardDescription>{copy.taskDetailDesc}</CardDescription>
          </CardHeader>
          <CardContent>
            {selectedTask ? (
              <div className="grid gap-3">
                <StatCardSmall label={copy.detailName} value={selectedTask.name} />
                <StatCardSmall label={copy.detailType} value={selectedTask.type} />
                <StatCardSmall label={copy.detailTarget} value={selectedTask.target} />
                <StatCardSmall label={copy.detailInterval} value={`${selectedTask.interval}s`} />
                <StatCardSmall label={copy.detailNodes} value={selectedTask.clients?.length ? selectedTask.clients.map((uuid) => buildClientLabel(uuid, nodes)).join(", ") : "—"} />
              </div>
            ) : (
              <EmptyState>{copy.emptyDetail}</EmptyState>
            )}
          </CardContent>
        </Card>
      </div>

      <ResponsiveDialog open={dialogOpen} onClose={closeDialog} className="sm:max-w-3xl">
            <CardHeader className="flex flex-col gap-3 space-y-0 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <CardTitle className="text-xl">{editing ? copy.dialogEditTitle : copy.dialogCreateTitle}</CardTitle>
                <CardDescription className="mt-2">{copy.dialogDesc}</CardDescription>
              </div>
              <Button variant="ghost" size="sm" type="button" className="w-full sm:w-auto" onClick={closeDialog}>{copy.dialogClose}</Button>
            </CardHeader>
            <CardContent className="grid max-h-[calc(92vh-7rem)] gap-6 overflow-y-auto">
              {dialogError ? <AlertBanner variant="error">{dialogError}</AlertBanner> : null}
              <div className="grid gap-4 md:grid-cols-2">
                <Field label={copy.fieldName}>
                  <input className="h-11 rounded-xl border border-input bg-background px-3 text-sm text-foreground outline-none ring-offset-background transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2" value={form.name} onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))} />
                </Field>
                <Field label={copy.fieldType}>
                  <select className="h-11 rounded-xl border border-input bg-background px-3 text-sm text-foreground outline-none ring-offset-background transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2" value={form.type} onChange={(event) => setForm((current) => ({ ...current, type: event.target.value as PingTaskForm["type"] }))}>
                    <option value="icmp">ICMP</option>
                    <option value="tcp">TCP</option>
                    <option value="http">HTTP</option>
                  </select>
                </Field>
                <Field label={copy.fieldTarget}>
                  <input className="h-11 rounded-xl border border-input bg-background px-3 text-sm text-foreground outline-none ring-offset-background transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2" value={form.target} onChange={(event) => setForm((current) => ({ ...current, target: event.target.value }))} placeholder="1.1.1.1 | 1.1.1.1:80 | https://example.com" />
                </Field>
                <Field label={copy.fieldInterval}>
                  <input className="h-11 rounded-xl border border-input bg-background px-3 text-sm text-foreground outline-none ring-offset-background transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2" type="number" min={1} value={String(form.interval)} onChange={(event) => setForm((current) => ({ ...current, interval: Number.parseInt(event.target.value, 10) || 60 }))} />
                </Field>
              </div>

              <div className="grid gap-3">
                <div>
                  <div className="text-sm font-medium text-foreground">{copy.bindNodesTitle}</div>
                  <div className="mt-1 text-sm text-muted-foreground">{copy.bindNodesDesc}</div>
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
                            setForm((current) => ({
                              ...current,
                              clients: event.target.checked ? [...current.clients, node.uuid] : current.clients.filter((item) => item !== node.uuid),
                            }));
                          }}
                        />
                        <span className="truncate">{node.name || node.uuid}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="grid gap-2 sm:flex sm:justify-end">
                <Button variant="outline" type="button" onClick={closeDialog} disabled={busy}>{copy.btnCancel}</Button>
                <Button type="button" onClick={() => void handleSubmit()} disabled={busy || !form.name.trim() || !form.target.trim() || form.clients.length === 0}>
                  {busy ? copy.saving : editing ? copy.btnSave : copy.btnCreate}
                </Button>
              </div>
            </CardContent>
      </ResponsiveDialog>
    </div>
  );
}
