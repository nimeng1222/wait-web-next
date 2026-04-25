import { useEffect, useMemo, useState } from "react";
import { ListChecks, Plus, Settings2, Trash2 } from "lucide-react";

import { ApiError } from "@/shared/utils/http";
import { useLang } from "@/shared/i18n/LangProvider";
import { Button } from "@/shared/ui/Button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/Card";
import { LoadingView } from "@/shared/ui/LoadingView";
import { ResponsiveDataView } from "@/shared/ui/ResponsiveDataView";
import { ResponsiveDialog } from "@/shared/ui/ResponsiveDialog";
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

function DetailTile({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-border/60 bg-background/70 p-4">
      <div className="text-[11px] uppercase tracking-[0.2em] text-muted-foreground">{label}</div>
      <div className="mt-2 break-words text-sm font-semibold text-foreground">{value}</div>
    </div>
  );
}

export function PingTasksPage() {
  const { lang } = useLang();
  const copy = lang === "zh"
    ? {
        loadingTitle: "正在加载 Ping 任务",
        loadingDesc: "正在读取 Ping 任务和节点列表。",
        sectionLabel: "Ping Tasks",
        pageTitle: "Ping 任务",
        pageDesc: "管理任务列表、新增、编辑、删除与节点绑定。",
        addBtn: "新增任务",
        totalTasks: "任务总数",
        totalNodes: "节点总数",
        detailPanel: "当前详情面板",
        noTask: "暂无任务",
        taskListTitle: "任务列表",
        taskListDesc: "点击行查看详情，保留原有真实 CRUD 行为。",
        thName: "名称",
        thType: "类型",
        thTarget: "目标",
        thNodes: "节点数",
        thInterval: "间隔",
        thActions: "操作",
        edit: "编辑",
        delete: "删除",
        emptyTable: "暂无 Ping 任务",
        taskDetailSectionLabel: "Task Detail",
        taskDetailTitle: "任务详情",
        taskDetailDesc: "查看目标、间隔和绑定节点。",
        detailName: "名称",
        detailType: "类型",
        detailTarget: "目标",
        detailInterval: "间隔",
        detailNodes: "绑定节点",
        emptyDetail: "暂无详情",
        dialogEditTitle: "编辑任务",
        dialogCreateTitle: "新增任务",
        dialogDesc: "支持 ICMP / TCP / HTTP 任务的基础字段和节点绑定。",
        dialogClose: "关闭",
        fieldName: "任务名称",
        fieldType: "类型",
        fieldTarget: "目标",
        fieldInterval: "间隔（秒）",
        bindNodesTitle: "绑定节点",
        bindNodesDesc: "勾选需要执行该 Ping 任务的节点。",
        btnCancel: "取消",
        btnSave: "保存任务",
        btnCreate: "创建任务",
        saving: "保存中...",
        errSaveFailed: "保存 Ping 任务失败",
        errDeleteFailed: "删除 Ping 任务失败",
        confirmDelete: (name: string) => `确定删除 Ping 任务 "${name}" 吗？`,
      }
    : {
        loadingTitle: "Loading Ping Tasks",
        loadingDesc: "Reading ping tasks and node list.",
        sectionLabel: "Ping Tasks",
        pageTitle: "Ping Tasks",
        pageDesc: "Manage tasks, create, edit, delete, and node binding.",
        addBtn: "Add Task",
        totalTasks: "Total Tasks",
        totalNodes: "Total Nodes",
        detailPanel: "Detail Panel",
        noTask: "No tasks",
        taskListTitle: "Task List",
        taskListDesc: "Click a row to view details.",
        thName: "Name",
        thType: "Type",
        thTarget: "Target",
        thNodes: "Nodes",
        thInterval: "Interval",
        thActions: "Actions",
        edit: "Edit",
        delete: "Delete",
        emptyTable: "No ping tasks yet",
        taskDetailSectionLabel: "Task Detail",
        taskDetailTitle: "Task Detail",
        taskDetailDesc: "View target, interval, and bound nodes.",
        detailName: "Name",
        detailType: "Type",
        detailTarget: "Target",
        detailInterval: "Interval",
        detailNodes: "Bound Nodes",
        emptyDetail: "No detail available",
        dialogEditTitle: "Edit Task",
        dialogCreateTitle: "Add Task",
        dialogDesc: "Basic fields and node binding for ICMP / TCP / HTTP tasks.",
        dialogClose: "Close",
        fieldName: "Task Name",
        fieldType: "Type",
        fieldTarget: "Target",
        fieldInterval: "Interval (seconds)",
        bindNodesTitle: "Bound Nodes",
        bindNodesDesc: "Select nodes to run this ping task on.",
        btnCancel: "Cancel",
        btnSave: "Save Task",
        btnCreate: "Create Task",
        saving: "Saving...",
        errSaveFailed: "Failed to save ping task",
        errDeleteFailed: "Failed to delete ping task",
        confirmDelete: (name: string) => `Delete ping task "${name}"?`,
      };
  const { nodes, loading: nodesLoading } = useNodeDirectory();
  const { tasks, loading, error, busy, create, update, remove } = usePingTasks();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<PingTask | null>(null);
  const [form, setForm] = useState<PingTaskForm>(emptyForm);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [selected, setSelected] = useState<PingTask | null>(null);

  useEffect(() => {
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
  }, [editing]);

  const selectedTask = useMemo(() => selected ?? tasks[0] ?? null, [selected, tasks]);

  async function handleSubmit() {
    setSubmitError(null);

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
      setSubmitError(cause instanceof ApiError || cause instanceof Error ? cause.message : copy.errSaveFailed);
    }
  }

  async function handleDelete(task: PingTask) {
    if (!window.confirm(copy.confirmDelete(task.name))) {
      return;
    }

    setSubmitError(null);

    try {
      await remove(task.id);
      if (selected?.id === task.id) {
        setSelected(null);
      }
    } catch (cause) {
      setSubmitError(cause instanceof ApiError || cause instanceof Error ? cause.message : copy.errDeleteFailed);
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
              setDialogOpen(true);
            }}
          >
            <Plus className="h-4 w-4" />
            {copy.addBtn}
          </Button>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div className="rounded-2xl border border-border/60 bg-background/70 p-4">
            <div className="text-xs uppercase tracking-wide text-muted-foreground">{copy.totalTasks}</div>
            <div className="mt-2 text-2xl font-semibold text-foreground">{tasks.length}</div>
          </div>
          <div className="rounded-2xl border border-border/60 bg-background/70 p-4">
            <div className="text-xs uppercase tracking-wide text-muted-foreground">{copy.totalNodes}</div>
            <div className="mt-2 text-2xl font-semibold text-foreground">{nodes.length}</div>
          </div>
          <div className="rounded-2xl border border-border/60 bg-background/70 p-4 sm:col-span-2 lg:col-span-1">
            <div className="text-xs uppercase tracking-wide text-muted-foreground">{copy.detailPanel}</div>
            <div className="mt-2 text-sm font-semibold text-foreground">{selectedTask?.name || copy.noTask}</div>
          </div>
        </CardContent>
      </Card>

      {error ? <div className="rounded-2xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">{error}</div> : null}
      {submitError ? <div className="rounded-2xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">{submitError}</div> : null}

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
                      onClick={() => setSelected(task)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter" || event.key === " ") {
                          event.preventDefault();
                          setSelected(task);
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
                    <div className="rounded-2xl border border-dashed border-border/60 px-4 py-12 text-center text-sm text-muted-foreground">{copy.emptyTable}</div>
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
                          onClick={() => setSelected(task)}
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
                <DetailTile label={copy.detailName} value={selectedTask.name} />
                <DetailTile label={copy.detailType} value={selectedTask.type} />
                <DetailTile label={copy.detailTarget} value={selectedTask.target} />
                <DetailTile label={copy.detailInterval} value={`${selectedTask.interval}s`} />
                <DetailTile label={copy.detailNodes} value={selectedTask.clients?.length ? selectedTask.clients.map((uuid) => buildClientLabel(uuid, nodes)).join(", ") : "—"} />
              </div>
            ) : (
              <div className="rounded-2xl border border-dashed border-border/60 px-4 py-12 text-center text-sm text-muted-foreground">{copy.emptyDetail}</div>
            )}
          </CardContent>
        </Card>
      </div>

      <ResponsiveDialog open={dialogOpen} onClose={() => setDialogOpen(false)} className="sm:max-w-3xl">
            <CardHeader className="flex flex-col gap-3 space-y-0 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <CardTitle className="text-xl">{editing ? copy.dialogEditTitle : copy.dialogCreateTitle}</CardTitle>
                <CardDescription className="mt-2">{copy.dialogDesc}</CardDescription>
              </div>
              <Button variant="ghost" size="sm" type="button" className="w-full sm:w-auto" onClick={() => setDialogOpen(false)}>{copy.dialogClose}</Button>
            </CardHeader>
            <CardContent className="grid max-h-[calc(92vh-7rem)] gap-6 overflow-y-auto">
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
                <Button variant="outline" type="button" onClick={() => setDialogOpen(false)} disabled={busy}>{copy.btnCancel}</Button>
                <Button type="button" onClick={() => void handleSubmit()} disabled={busy || !form.name.trim() || !form.target.trim() || form.clients.length === 0}>
                  {busy ? copy.saving : editing ? copy.btnSave : copy.btnCreate}
                </Button>
              </div>
            </CardContent>
      </ResponsiveDialog>
    </div>
  );
}
