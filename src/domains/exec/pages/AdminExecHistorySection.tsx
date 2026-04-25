import { FileText, RefreshCcw, Search } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/shared/ui/Button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/Card";
import { buildLogsPath } from "@/domains/logs/query";
import { resolveNodeName, riskLevelClass, taskStatusClass, type ExecHistoryTask, type ExecNode, type TaskResult } from "./adminExecShared";

type AdminExecHistorySectionProps = {
  historyTitle: string;
  historyDescription: string;
  historyKeywordLabel: string;
  historyKeywordPlaceholder: string;
  historyRiskLabel: string;
  historyRiskAll: string;
  historyRiskHigh: string;
  historyRefresh: string;
  historyLoadingText: string;
  historyEmptyText: string;
  historyError: string | null;
  historyNoReasonText: string;
  historyTaskDetailTitle: string;
  historyTaskDetailDescription: string;
  historyNoTaskSelected: string;
  historyTaskIdLabel: string;
  historyCreatedLabel: string;
  historyRequestedByLabel: string;
  historyRequestIpLabel: string;
  historyRiskTextLabel: string;
  historyFinishedCountLabel: string;
  historyPendingCountLabel: string;
  historyCommandDetailLabel: string;
  historyReasonDetailLabel: string;
  historyResultsTitle: string;
  historyNoHistoryResults: string;
  historyRequestedCountLabel: string;
  successText: string;
  failedText: string;
  executingStatusText: string;
  successStatusText: string;
  failedStatusText: string;
  auditLinkText: string;
  noOutputText: string;
  historyKeyword: string;
  historyRisk: string;
  historyTasks: ExecHistoryTask[];
  historyLoading: boolean;
  taskId: string | null;
  selectedHistoryTaskId: string | null;
  selectedHistoryTask: ExecHistoryTask | null;
  selectedHistoryResults: TaskResult[];
  nodes: ExecNode[];
  setHistoryKeyword: (value: string) => void;
  setHistoryRisk: (value: string) => void;
  setSelectedHistoryTaskId: (taskId: string) => void;
  loadHistory: (preferredTaskId?: string) => Promise<void>;
  openExecAuditLogs: (taskId: string, requester?: string) => void;
  formatRiskLevel: (level: string) => string;
  formatTaskStatus: (status: string) => string;
};

export function AdminExecHistorySection({
  historyTitle,
  historyDescription,
  historyKeywordLabel,
  historyKeywordPlaceholder,
  historyRiskLabel,
  historyRiskAll,
  historyRiskHigh,
  historyRefresh,
  historyLoadingText,
  historyEmptyText,
  historyError,
  historyNoReasonText,
  historyTaskDetailTitle,
  historyTaskDetailDescription,
  historyNoTaskSelected,
  historyTaskIdLabel,
  historyCreatedLabel,
  historyRequestedByLabel,
  historyRequestIpLabel,
  historyRiskTextLabel,
  historyFinishedCountLabel,
  historyPendingCountLabel,
  historyCommandDetailLabel,
  historyReasonDetailLabel,
  historyResultsTitle,
  historyNoHistoryResults,
  historyRequestedCountLabel,
  successText,
  failedText,
  executingStatusText,
  successStatusText,
  failedStatusText,
  auditLinkText,
  noOutputText,
  historyKeyword,
  historyRisk,
  historyTasks,
  historyLoading,
  taskId,
  selectedHistoryTaskId,
  selectedHistoryTask,
  selectedHistoryResults,
  nodes,
  setHistoryKeyword,
  setHistoryRisk,
  setSelectedHistoryTaskId,
  loadHistory,
  openExecAuditLogs,
  formatRiskLevel,
  formatTaskStatus,
}: AdminExecHistorySectionProps) {
  const navigate = useNavigate();

  const execAuditPath = buildLogsPath({
    msg_type: "warn",
    uuid: selectedHistoryTask?.requested_by ?? "",
    keyword: selectedHistoryTask?.task_id || taskId || "exec task created",
  });

  return (
    <div className="grid gap-6 lg:grid-cols-[380px_minmax(0,1fr)]">
      <Card className="border-border/60 bg-card/70 shadow-sm backdrop-blur">
        <CardHeader>
          <CardTitle className="text-xl">{historyTitle}</CardTitle>
          <CardDescription>{historyDescription}</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4">
          <div className="grid gap-3">
            <label className="grid gap-2 text-sm">
              <span className="font-medium text-muted-foreground">{historyKeywordLabel}</span>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <input
                  className="h-11 w-full rounded-xl border border-input bg-background pl-10 pr-3 text-sm text-foreground outline-none ring-offset-background transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                  value={historyKeyword}
                  onChange={(event) => setHistoryKeyword(event.target.value)}
                  placeholder={historyKeywordPlaceholder}
                />
              </div>
            </label>

            <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto]">
              <label className="grid flex-1 gap-2 text-sm">
                <span className="font-medium text-muted-foreground">{historyRiskLabel}</span>
                <select
                  className="h-11 rounded-xl border border-input bg-background px-3 text-sm text-foreground outline-none ring-offset-background transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                  value={historyRisk}
                  onChange={(event) => setHistoryRisk(event.target.value)}
                >
                  <option value="all">{historyRiskAll}</option>
                  <option value="high">{historyRiskHigh}</option>
                </select>
              </label>
              <Button type="button" variant="outline" className="self-end" onClick={() => void loadHistory(selectedHistoryTaskId ?? taskId ?? undefined)}>
                <RefreshCcw className="h-4 w-4" />
                {historyRefresh}
              </Button>
            </div>
          </div>

          {historyError ? <div className="rounded-2xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">{historyError}</div> : null}

          <div className="grid gap-3">
            {historyLoading ? <div className="rounded-2xl border border-border/60 bg-background/70 px-4 py-6 text-sm text-muted-foreground">{historyLoadingText}</div> : null}
            {!historyLoading && historyTasks.map((task) => (
              <button
                key={task.task_id}
                type="button"
                onClick={() => setSelectedHistoryTaskId(task.task_id)}
                className={`rounded-2xl border px-4 py-4 text-left transition-colors ${selectedHistoryTask?.task_id === task.task_id ? "border-primary/40 bg-primary/5" : "border-border/60 bg-background/70 hover:bg-secondary/20"}`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-semibold text-foreground">{task.command}</div>
                    <div className="mt-1 text-xs text-muted-foreground">{new Date(task.created_at).toLocaleString()}</div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${riskLevelClass(task.risk_level)}`}>{formatRiskLevel(task.risk_level)}</span>
                    <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${taskStatusClass(task.status)}`}>{formatTaskStatus(task.status)}</span>
                  </div>
                </div>
                <div className="mt-3 text-xs text-muted-foreground">{task.reason.trim() || historyNoReasonText}</div>
                <div className="mt-3 flex flex-wrap gap-3 text-xs text-muted-foreground">
                  <span>{historyRequestedCountLabel}: {task.requested_count}</span>
                  <span>{successText}: {task.success_count}</span>
                  <span>{failedText}: {task.failed_count}</span>
                  <span>{historyPendingCountLabel}: {task.pending_count}</span>
                </div>
              </button>
            ))}
            {!historyLoading && historyTasks.length === 0 ? <div className="rounded-2xl border border-dashed border-border/60 px-4 py-12 text-center text-sm text-muted-foreground">{historyEmptyText}</div> : null}
          </div>
        </CardContent>
      </Card>

      <Card className="border-border/60 bg-card/70 shadow-sm backdrop-blur">
        <CardHeader className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <CardTitle className="text-xl">{historyTaskDetailTitle}</CardTitle>
            <CardDescription>{historyTaskDetailDescription}</CardDescription>
          </div>
          <Button type="button" variant="outline" className="w-full sm:w-auto" onClick={() => navigate(execAuditPath)}>
            <FileText className="h-4 w-4" />
            {auditLinkText}
          </Button>
        </CardHeader>
        <CardContent className="grid gap-4">
          {!selectedHistoryTask ? (
            <div className="rounded-2xl border border-dashed border-border/60 px-4 py-12 text-center text-sm text-muted-foreground">{historyNoTaskSelected}</div>
          ) : (
            <>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-2xl border border-border/60 bg-background/70 p-4">
                  <div className="text-xs uppercase tracking-wide text-muted-foreground">{historyTaskIdLabel}</div>
                  <div className="mt-2 break-all text-sm font-semibold text-foreground">{selectedHistoryTask.task_id}</div>
                </div>
                <div className="rounded-2xl border border-border/60 bg-background/70 p-4">
                  <div className="text-xs uppercase tracking-wide text-muted-foreground">{historyCreatedLabel}</div>
                  <div className="mt-2 text-sm font-semibold text-foreground">{new Date(selectedHistoryTask.created_at).toLocaleString()}</div>
                </div>
                <div className="rounded-2xl border border-border/60 bg-background/70 p-4">
                  <div className="text-xs uppercase tracking-wide text-muted-foreground">{historyRequestedByLabel}</div>
                  <div className="mt-2 break-all text-sm font-semibold text-foreground">{selectedHistoryTask.requested_by || "-"}</div>
                </div>
                <div className="rounded-2xl border border-border/60 bg-background/70 p-4">
                  <div className="text-xs uppercase tracking-wide text-muted-foreground">{historyRequestIpLabel}</div>
                  <div className="mt-2 break-all text-sm font-semibold text-foreground">{selectedHistoryTask.request_ip || "-"}</div>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div className="rounded-2xl border border-border/60 bg-background/70 p-4">
                  <div className="text-xs uppercase tracking-wide text-muted-foreground">{historyRiskTextLabel}</div>
                  <div className="mt-2">
                    <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${riskLevelClass(selectedHistoryTask.risk_level)}`}>{formatRiskLevel(selectedHistoryTask.risk_level)}</span>
                  </div>
                </div>
                <div className="rounded-2xl border border-border/60 bg-background/70 p-4">
                  <div className="text-xs uppercase tracking-wide text-muted-foreground">{historyFinishedCountLabel}</div>
                  <div className="mt-2 text-2xl font-semibold text-foreground">{selectedHistoryTask.finished_count}</div>
                </div>
                <div className="rounded-2xl border border-border/60 bg-background/70 p-4">
                  <div className="text-xs uppercase tracking-wide text-muted-foreground">{historyPendingCountLabel}</div>
                  <div className="mt-2 text-2xl font-semibold text-foreground">{selectedHistoryTask.pending_count}</div>
                </div>
              </div>

              <div className="grid gap-4 lg:grid-cols-2">
                <div className="rounded-2xl border border-border/60 bg-background/70 p-4">
                  <div className="text-xs uppercase tracking-wide text-muted-foreground">{historyCommandDetailLabel}</div>
                  <pre className="mt-3 overflow-x-auto rounded-2xl border border-border/60 bg-card p-4 text-xs text-foreground">{selectedHistoryTask.command}</pre>
                </div>
                <div className="rounded-2xl border border-border/60 bg-background/70 p-4">
                  <div className="text-xs uppercase tracking-wide text-muted-foreground">{historyReasonDetailLabel}</div>
                  <div className="mt-3 whitespace-pre-wrap rounded-2xl border border-border/60 bg-card p-4 text-sm text-foreground">{selectedHistoryTask.reason.trim() || historyNoReasonText}</div>
                </div>
              </div>

              <div>
                <div className="text-sm font-medium text-foreground">{historyResultsTitle}</div>
                <div className="mt-3 grid gap-4">
                  {selectedHistoryResults.map((result) => {
                    const nodeName = resolveNodeName(result.client, nodes);
                    const statusText = result.finished_at === null ? executingStatusText : result.exit_code === 0 ? successStatusText : failedStatusText;
                    const statusClass = result.finished_at === null ? "text-amber-500" : result.exit_code === 0 ? "text-emerald-500" : "text-red-500";

                    return (
                      <div key={`${result.task_id}-${result.client}`} className="rounded-2xl border border-border/60 bg-background/70 p-4">
                        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                          <div>
                            <div className="text-sm font-semibold text-foreground">{nodeName}</div>
                            <div className="mt-1 text-xs text-muted-foreground">Client: {result.client}</div>
                          </div>
                          <div className="text-right">
                            <div className={`text-sm font-semibold ${statusClass}`}>{statusText}</div>
                            <div className="mt-1 text-xs text-muted-foreground">Exit code: {result.exit_code ?? "-"}</div>
                            {result.task_id ? (
                              <Button className="mt-3" variant="outline" size="sm" type="button" onClick={() => openExecAuditLogs(result.task_id, selectedHistoryTask.requested_by || "")}>
                                <FileText className="h-4 w-4" />
                                {auditLinkText}
                              </Button>
                            ) : null}
                          </div>
                        </div>
                        <pre className="mt-4 overflow-x-auto rounded-2xl border border-border/60 bg-card p-4 text-xs text-foreground">{result.result || noOutputText}</pre>
                      </div>
                    );
                  })}
                  {selectedHistoryResults.length === 0 ? <div className="rounded-2xl border border-dashed border-border/60 px-4 py-12 text-center text-sm text-muted-foreground">{historyNoHistoryResults}</div> : null}
                </div>
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
