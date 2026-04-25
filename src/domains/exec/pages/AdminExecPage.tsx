import { useEffect, useState } from "react";
import { Play, TerminalSquare } from "lucide-react";
import { useNavigate } from "react-router-dom";

import { useLang } from "@/shared/i18n/LangProvider";
import { Button } from "@/shared/ui/Button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/Card";
import { LoadingView } from "@/shared/ui/LoadingView";
import { useNodeDirectory } from "@/domains/home/hooks/useHomeNodes";
import { buildLogsPath } from "@/domains/logs/query";
import { useSiteSettings } from "@/domains/settings/hooks/useSiteSettings";
import { AdminExecHistorySection } from "./AdminExecHistorySection";
import { AdminExecResultsSection } from "./AdminExecResultsSection";
import { useAdminExecController } from "./useAdminExecController";

const execActionOptions = [
  { value: "system_info", labelZh: "系统信息", labelEn: "System Information" },
  { value: "process_list", labelZh: "进程列表", labelEn: "Process List" },
  { value: "network_status", labelZh: "网络状态", labelEn: "Network Status" },
] as const;

export function AdminExecPage() {
  const navigate = useNavigate();
  const { lang } = useLang();
  const copy = lang === "zh"
    ? {
        loadingTitle: "正在加载批量执行",
        loadingDesc: "正在读取节点列表。",
        sectionLabel: "Exec",
        pageTitle: "批量执行",
        pageDesc: "对多个节点下发命令，并轮询查看执行结果。",
        taskStatus: "任务状态",
        polling: "轮询中",
        created: "已创建",
        pending: "待执行",
        targetNodes: "目标节点",
        resultsReturned: "已返回结果",
        cmdLabel: "命令",
        reasonLabel: "执行原因",
        reasonPlaceholder: "说明本次执行的维护背景、变更单或排障目的。高风险命令至少填写 8 个字符。",
        reasonHint: "普通命令可选填；高风险命令会强制要求原因和显式确认。",
        targetNodesTitle: "目标节点",
        targetNodesDesc: "勾选需要执行该命令的节点。",
        pollingText: "任务轮询中...",
        executing: "下发中...",
        executeBtn: "执行命令",
        resultTitle: "结果统计",
        resultDesc: "按任务完成状态聚合本次批量执行结果。",
        success: "成功",
        failed: "失败",
        inProgress: "进行中",
        execResultsTitle: "执行结果",
        execResultsDesc: "展示每个节点的返回输出、退出码和完成状态。",
        executingStatus: "执行中",
        successStatus: "成功",
        failedStatus: "失败",
        noOutput: "(无输出)",
        emptyResults: "暂无执行结果",
        errTimeout: "任务轮询超时，请稍后手动刷新页面查看结果",
        errNoCommand: "请输入命令",
        errNoNodes: "至少选择一个节点",
        errTaskFailed: "任务创建失败，未返回 task_id",
        errExecFailed: "执行命令失败",
        execDisabled: "远程执行已在通用设置中关闭，当前页面不再允许下发新命令。",
        historyTitle: "最近执行历史",
        historyDesc: "查看最近的远程执行任务、风险等级和完成情况，便于复核已下发操作。",
        historyKeywordLabel: "历史检索",
        historyKeywordPlaceholder: "按命令、原因、Task ID 或 IP 搜索",
        historyRiskLabel: "风险级别",
        historyRiskAll: "全部",
        historyRiskHigh: "仅高风险",
        historyRefresh: "刷新历史",
        historyAuditLink: "查看对应日志",
        historyLoading: "正在加载执行历史...",
        historyEmpty: "暂无执行历史",
        historyFailed: "加载执行历史失败",
        historyTaskDetailTitle: "历史任务详情",
        historyTaskDetailDesc: "查看任务原因、来源和节点返回结果。",
        historyTaskIdLabel: "任务 ID",
        historyCreatedLabel: "创建时间",
        historyRequestedByLabel: "发起人",
        historyRequestIpLabel: "来源 IP",
        historyRiskTextLabel: "风险",
        historyReasonDetailLabel: "执行原因",
        historyCommandDetailLabel: "执行命令",
        historyResultsTitle: "历史结果",
        historyNoReason: "未填写原因",
        historyNoTaskSelected: "请选择一条历史任务查看详情",
        historyNoHistoryResults: "该任务当前还没有结果详情",
        historyRequestedCountLabel: "请求节点",
        historyFinishedCountLabel: "已完成",
        historyPendingCountLabel: "待完成",
        normalRisk: "普通",
        highRisk: "高风险",
        historyStatusPending: "待执行",
        historyStatusRunning: "执行中",
        historyStatusSuccess: "成功",
        historyStatusFailed: "失败",
        historyStatusPartial: "部分失败",
      }
    : {
        loadingTitle: "Loading Batch Execution",
        loadingDesc: "Reading node list.",
        sectionLabel: "Exec",
        pageTitle: "Batch Execution",
        pageDesc: "Dispatch commands to multiple nodes and poll for results.",
        taskStatus: "Task Status",
        polling: "Polling",
        created: "Created",
        pending: "Pending",
        targetNodes: "Target Nodes",
        resultsReturned: "Results Returned",
        cmdLabel: "Command",
        reasonLabel: "Execution Reason",
        reasonPlaceholder: "Describe the maintenance context, change ticket, or troubleshooting goal. High-risk commands require at least 8 characters.",
        reasonHint: "Optional for normal commands. High-risk commands require both a reason and explicit confirmation.",
        targetNodesTitle: "Target Nodes",
        targetNodesDesc: "Select nodes to execute the command on.",
        pollingText: "Polling...",
        executing: "Dispatching...",
        executeBtn: "Execute",
        resultTitle: "Results",
        resultDesc: "Aggregated execution results by completion status.",
        success: "Success",
        failed: "Failed",
        inProgress: "In Progress",
        execResultsTitle: "Execution Results",
        execResultsDesc: "Output, exit code, and status for each node.",
        executingStatus: "Executing",
        successStatus: "Success",
        failedStatus: "Failed",
        noOutput: "(no output)",
        emptyResults: "No results yet",
        errTimeout: "Task polling timed out. Please refresh the page later.",
        errNoCommand: "Please enter a command",
        errNoNodes: "Select at least one node",
        errTaskFailed: "Task creation failed, no task_id returned",
        errExecFailed: "Execution failed",
        execDisabled: "Remote execution is disabled in general settings, so new commands cannot be dispatched from this page.",
        historyTitle: "Recent Execution History",
        historyDesc: "Review recent remote execution tasks, risk levels, and completion summaries.",
        historyKeywordLabel: "History Search",
        historyKeywordPlaceholder: "Search by command, reason, task ID, or IP",
        historyRiskLabel: "Risk Level",
        historyRiskAll: "All",
        historyRiskHigh: "High Risk",
        historyRefresh: "Refresh History",
        historyAuditLink: "Open Audit Logs",
        historyLoading: "Loading execution history...",
        historyEmpty: "No execution history yet",
        historyFailed: "Failed to load execution history",
        historyTaskDetailTitle: "History Task Detail",
        historyTaskDetailDesc: "Inspect task reason, origin, and per-node results.",
        historyTaskIdLabel: "Task ID",
        historyCreatedLabel: "Created At",
        historyRequestedByLabel: "Requested By",
        historyRequestIpLabel: "Request IP",
        historyRiskTextLabel: "Risk",
        historyReasonDetailLabel: "Reason",
        historyCommandDetailLabel: "Command",
        historyResultsTitle: "History Results",
        historyNoReason: "No reason provided",
        historyNoTaskSelected: "Select a history item to view details",
        historyNoHistoryResults: "No detailed results available for this task yet",
        historyRequestedCountLabel: "Requested Nodes",
        historyFinishedCountLabel: "Finished",
        historyPendingCountLabel: "Pending",
        normalRisk: "Normal",
        highRisk: "High Risk",
        historyStatusPending: "Pending",
        historyStatusRunning: "Running",
        historyStatusSuccess: "Success",
        historyStatusFailed: "Failed",
        historyStatusPartial: "Partial Failure",
      };
  const { nodes, loading } = useNodeDirectory();
  const { settings, loading: settingsLoading } = useSiteSettings();
  const [selectedAction, setSelectedAction] = useState<string>(execActionOptions[0].value);
  const [reason, setReason] = useState("");
  const [selectedNodes, setSelectedNodes] = useState<string[]>([]);

  const {
    taskId,
    results,
    running,
    polling,
    submitError,
    historyKeyword,
    historyRisk,
    historyTasks,
    historyLoading,
    historyError,
    selectedHistoryTask,
    selectedHistoryTaskId,
    selectedHistoryResults,
    resultStats,
    setHistoryKeyword,
    setHistoryRisk,
    setSelectedHistoryTaskId,
    loadHistory,
    executeCommand,
  } = useAdminExecController({
    allowRemoteExec: settings.allow_remote_exec,
    copy,
  });

  useEffect(() => {
    if (loading || settingsLoading) {
      return;
    }
    void loadHistory();
  }, [loadHistory, loading, settingsLoading]);

  function openExecAuditLogs(nextTaskId: string, requester = "") {
    navigate(buildLogsPath({
      msg_type: "warn",
      uuid: requester,
      keyword: nextTaskId || "exec task created",
    }));
  }

  function formatRiskLevel(level: string) {
    return level.toLowerCase() === "high" ? copy.highRisk : copy.normalRisk;
  }

  function formatTaskStatus(status: string) {
    switch (status.toLowerCase()) {
      case "success":
        return copy.historyStatusSuccess;
      case "failed":
        return copy.historyStatusFailed;
      case "partial":
        return copy.historyStatusPartial;
      case "running":
        return copy.historyStatusRunning;
      default:
        return copy.historyStatusPending;
    }
  }

  if (loading || settingsLoading) {
    return <LoadingView title={copy.loadingTitle} description={copy.loadingDesc} />;
  }

  return (
    <div className="grid gap-6">
      <Card className="border-border/60 bg-card/70 shadow-sm backdrop-blur">
        <CardHeader>
          <div className="text-sm font-medium text-primary">{copy.sectionLabel}</div>
          <CardTitle className="mt-2 text-3xl">{copy.pageTitle}</CardTitle>
          <CardDescription className="mt-2">{copy.pageDesc}</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-2xl border border-border/60 bg-background/70 p-4 md:col-span-2 xl:col-span-2">
            <div className="text-xs uppercase tracking-wide text-muted-foreground">{copy.taskStatus}</div>
            <div className="mt-2 flex flex-wrap items-center gap-2 text-sm font-semibold text-foreground">
              <span>{polling ? copy.polling : taskId ? copy.created : copy.pending}</span>
              {taskId ? <span className="font-mono text-xs text-muted-foreground">Task ID: {taskId}</span> : null}
            </div>
          </div>
          <div className="rounded-2xl border border-border/60 bg-background/70 p-4">
            <div className="text-xs uppercase tracking-wide text-muted-foreground">{copy.targetNodes}</div>
            <div className="mt-2 text-2xl font-semibold text-foreground">{selectedNodes.length}</div>
          </div>
          <div className="rounded-2xl border border-border/60 bg-background/70 p-4">
            <div className="text-xs uppercase tracking-wide text-muted-foreground">{copy.resultsReturned}</div>
            <div className="mt-2 text-2xl font-semibold text-foreground">{resultStats.total}</div>
          </div>
        </CardContent>
      </Card>

      {!settings.allow_remote_exec ? <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-700 dark:text-amber-300">{copy.execDisabled}</div> : null}
      {submitError ? <div className="rounded-2xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">{submitError}</div> : null}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <Card className="border-border/60 bg-card/70 shadow-sm backdrop-blur">
          <CardHeader>
            <div className="flex items-center gap-2 text-sm font-medium text-primary">
              <TerminalSquare className="h-4 w-4" />
              Command Dispatcher
            </div>
            <CardTitle className="text-xl">{copy.cmdLabel}</CardTitle>
            <CardDescription>{copy.pageDesc}</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4">
            <label className="grid gap-2 text-sm">
              <span className="font-medium text-muted-foreground">{copy.cmdLabel}</span>
              <select className="h-11 rounded-xl border border-input bg-background px-3 text-sm text-foreground outline-none ring-offset-background transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2" value={selectedAction} onChange={(event) => setSelectedAction(event.target.value)}>
                {execActionOptions.map((option) => (
                  <option key={option.value} value={option.value}>{lang === "zh" ? option.labelZh : option.labelEn}</option>
                ))}
              </select>
            </label>

            <label className="grid gap-2 text-sm">
              <span className="font-medium text-muted-foreground">{copy.reasonLabel}</span>
              <textarea
                className="min-h-[96px] rounded-xl border border-input bg-background px-3 py-3 text-sm text-foreground outline-none ring-offset-background transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                placeholder={copy.reasonPlaceholder}
              />
              <span className="text-xs text-muted-foreground">{copy.reasonHint}</span>
            </label>

            <div className="grid gap-3">
              <div>
                <div className="text-sm font-medium text-foreground">{copy.targetNodesTitle}</div>
                <div className="mt-1 text-sm text-muted-foreground">{copy.targetNodesDesc}</div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                {nodes.map((node) => {
                  const checked = selectedNodes.includes(node.uuid);
                  return (
                    <label key={node.uuid} className="flex items-center gap-3 rounded-2xl border border-border/60 bg-background/70 px-4 py-3 text-sm">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(event) => {
                          if (event.target.checked) {
                            setSelectedNodes((current) => [...current, node.uuid]);
                          } else {
                            setSelectedNodes((current) => current.filter((uuid) => uuid !== node.uuid));
                          }
                        }}
                      />
                      <span className="truncate">{node.name}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="grid gap-2 sm:flex sm:flex-wrap sm:justify-end">
              {polling ? <span className="self-center text-sm text-muted-foreground sm:mr-auto">{copy.pollingText}</span> : null}
              <Button
                type="button"
                className="w-full sm:w-auto"
                disabled={running || !settings.allow_remote_exec || !selectedNodes.length || !selectedAction}
                onClick={() => void executeCommand({ action: selectedAction, selectedNodes, reason })}
              >
                <Play className="h-4 w-4" />
                {running ? copy.executing : copy.executeBtn}
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card className="border-border/60 bg-card/70 shadow-sm backdrop-blur">
          <CardHeader>
            <CardTitle className="text-xl">{copy.resultTitle}</CardTitle>
            <CardDescription>{copy.resultDesc}</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3">
            <div className="rounded-2xl border border-border/60 bg-background/70 p-4">
              <div className="text-xs uppercase tracking-wide text-muted-foreground">{copy.success}</div>
              <div className="mt-2 text-2xl font-semibold text-emerald-500">{resultStats.success}</div>
            </div>
            <div className="rounded-2xl border border-border/60 bg-background/70 p-4">
              <div className="text-xs uppercase tracking-wide text-muted-foreground">{copy.failed}</div>
              <div className="mt-2 text-2xl font-semibold text-red-500">{resultStats.failed}</div>
            </div>
            <div className="rounded-2xl border border-border/60 bg-background/70 p-4">
              <div className="text-xs uppercase tracking-wide text-muted-foreground">{copy.inProgress}</div>
              <div className="mt-2 text-2xl font-semibold text-amber-500">{resultStats.pending}</div>
            </div>
          </CardContent>
        </Card>
      </div>

      <AdminExecResultsSection
        title={copy.execResultsTitle}
        description={copy.execResultsDesc}
        emptyText={copy.emptyResults}
        noOutputText={copy.noOutput}
        executingStatusText={copy.executingStatus}
        successStatusText={copy.successStatus}
        failedStatusText={copy.failedStatus}
        auditLinkText={copy.historyAuditLink}
        nodes={nodes}
        results={results}
        openExecAuditLogs={openExecAuditLogs}
      />

      <AdminExecHistorySection
        historyTitle={copy.historyTitle}
        historyDescription={copy.historyDesc}
        historyKeywordLabel={copy.historyKeywordLabel}
        historyKeywordPlaceholder={copy.historyKeywordPlaceholder}
        historyRiskLabel={copy.historyRiskLabel}
        historyRiskAll={copy.historyRiskAll}
        historyRiskHigh={copy.historyRiskHigh}
        historyRefresh={copy.historyRefresh}
        historyLoadingText={copy.historyLoading}
        historyEmptyText={copy.historyEmpty}
        historyError={historyError}
        historyNoReasonText={copy.historyNoReason}
        historyTaskDetailTitle={copy.historyTaskDetailTitle}
        historyTaskDetailDescription={copy.historyTaskDetailDesc}
        historyNoTaskSelected={copy.historyNoTaskSelected}
        historyTaskIdLabel={copy.historyTaskIdLabel}
        historyCreatedLabel={copy.historyCreatedLabel}
        historyRequestedByLabel={copy.historyRequestedByLabel}
        historyRequestIpLabel={copy.historyRequestIpLabel}
        historyRiskTextLabel={copy.historyRiskTextLabel}
        historyFinishedCountLabel={copy.historyFinishedCountLabel}
        historyPendingCountLabel={copy.historyPendingCountLabel}
        historyCommandDetailLabel={copy.historyCommandDetailLabel}
        historyReasonDetailLabel={copy.historyReasonDetailLabel}
        historyResultsTitle={copy.historyResultsTitle}
        historyNoHistoryResults={copy.historyNoHistoryResults}
        historyRequestedCountLabel={copy.historyRequestedCountLabel}
        successText={copy.success}
        failedText={copy.failed}
        executingStatusText={copy.executingStatus}
        successStatusText={copy.successStatus}
        failedStatusText={copy.failedStatus}
        auditLinkText={copy.historyAuditLink}
        noOutputText={copy.noOutput}
        historyKeyword={historyKeyword}
        historyRisk={historyRisk}
        historyTasks={historyTasks}
        historyLoading={historyLoading}
        taskId={taskId}
        selectedHistoryTaskId={selectedHistoryTaskId}
        selectedHistoryTask={selectedHistoryTask}
        selectedHistoryResults={selectedHistoryResults}
        nodes={nodes}
        setHistoryKeyword={setHistoryKeyword}
        setHistoryRisk={setHistoryRisk}
        setSelectedHistoryTaskId={setSelectedHistoryTaskId}
        loadHistory={loadHistory}
        openExecAuditLogs={openExecAuditLogs}
        formatRiskLevel={formatRiskLevel}
        formatTaskStatus={formatTaskStatus}
      />
    </div>
  );
}
