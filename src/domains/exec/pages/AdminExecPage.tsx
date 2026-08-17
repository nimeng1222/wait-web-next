import { useEffect, useMemo, useState } from "react";
import { Play, TerminalSquare } from "lucide-react";
import { useNavigate } from "react-router";

import { useLang } from "@/shared/i18n/LangProvider";
import { AlertBanner } from "@/shared/ui/AlertBanner";
import { Button } from "@/shared/ui/Button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/Card";
import { LoadingView } from "@/shared/ui/LoadingView";
import { StatCard } from "@/shared/ui/StatCard";
import { useNodeDirectory } from "@/domains/home/hooks/useHomeNodes";
import { buildLogsPath } from "@/domains/logs/query";
import { useSiteSettings } from "@/domains/settings/hooks/useSiteSettings";
import { AdminExecHistorySection } from "./AdminExecHistorySection";
import { AdminExecResultsSection } from "./AdminExecResultsSection";
import { useAdminExecController } from "./useAdminExecController";

const execActionKeys = ["system_info", "process_list", "network_status"] as const;

export function AdminExecPage() {
  const navigate = useNavigate();
  const { t } = useLang();
    // copy 用 useMemo（review-P2 #47）：原实现每次 render 都新建对象，破坏下游
    // useAdminExecController 的 useCallback memo（依赖 copy 的函数全部重建）。
    const copy = useMemo(() => ({
    loadingTitle: t("exec.loadingTitle"),
    loadingDesc: t("exec.loadingDesc"),
    sectionLabel: t("exec.sectionLabel"),
    pageTitle: t("exec.pageTitle"),
    pageDesc: t("exec.pageDesc"),
    taskStatus: t("exec.taskStatus"),
    polling: t("exec.polling"),
    created: t("exec.created"),
    pending: t("exec.pending"),
    targetNodes: t("exec.targetNodes"),
    resultsReturned: t("exec.resultsReturned"),
    cmdLabel: t("exec.cmdLabel"),
    reasonLabel: t("exec.reasonLabel"),
    reasonPlaceholder: t("exec.reasonPlaceholder"),
    reasonHint: t("exec.reasonHint"),
    targetNodesTitle: t("exec.targetNodesTitle"),
    targetNodesDesc: t("exec.targetNodesDesc"),
    pollingText: t("exec.pollingText"),
    executing: t("exec.executing"),
    executeBtn: t("exec.executeBtn"),
    resultTitle: t("exec.resultTitle"),
    resultDesc: t("exec.resultDesc"),
    success: t("exec.success"),
    failed: t("exec.failed"),
    inProgress: t("exec.inProgress"),
    execResultsTitle: t("exec.execResultsTitle"),
    execResultsDesc: t("exec.execResultsDesc"),
    executingStatus: t("exec.executingStatus"),
    successStatus: t("exec.successStatus"),
    failedStatus: t("exec.failedStatus"),
    noOutput: t("exec.noOutput"),
    emptyResults: t("exec.emptyResults"),
    errTimeout: t("exec.errTimeout"),
    errNoCommand: t("exec.errNoCommand"),
    errNoNodes: t("exec.errNoNodes"),
    errTaskFailed: t("exec.errTaskFailed"),
    errExecFailed: t("exec.errExecFailed"),
    execDisabled: t("exec.execDisabled"),
    historyTitle: t("exec.historyTitle"),
    historyDesc: t("exec.historyDesc"),
    historyKeywordLabel: t("exec.historyKeywordLabel"),
    historyKeywordPlaceholder: t("exec.historyKeywordPlaceholder"),
    historyRiskLabel: t("exec.historyRiskLabel"),
    historyRiskAll: t("exec.historyRiskAll"),
    historyRiskHigh: t("exec.historyRiskHigh"),
    historyRefresh: t("exec.historyRefresh"),
    historyAuditLink: t("exec.historyAuditLink"),
    historyLoading: t("exec.historyLoading"),
    historyEmpty: t("exec.historyEmpty"),
    historyFailed: t("exec.historyFailed"),
    historyTaskDetailTitle: t("exec.historyTaskDetailTitle"),
    historyTaskDetailDesc: t("exec.historyTaskDetailDesc"),
    historyTaskIdLabel: t("exec.historyTaskIdLabel"),
    historyCreatedLabel: t("exec.historyCreatedLabel"),
    historyRequestedByLabel: t("exec.historyRequestedByLabel"),
    historyRequestIpLabel: t("exec.historyRequestIpLabel"),
    historyRiskTextLabel: t("exec.historyRiskTextLabel"),
    historyReasonDetailLabel: t("exec.historyReasonDetailLabel"),
    historyCommandDetailLabel: t("exec.historyCommandDetailLabel"),
    historyResultsTitle: t("exec.historyResultsTitle"),
    historyNoReason: t("exec.historyNoReason"),
    historyNoTaskSelected: t("exec.historyNoTaskSelected"),
    historyNoHistoryResults: t("exec.historyNoHistoryResults"),
    historyRequestedCountLabel: t("exec.historyRequestedCountLabel"),
    historyFinishedCountLabel: t("exec.historyFinishedCountLabel"),
    historyPendingCountLabel: t("exec.historyPendingCountLabel"),
    normalRisk: t("exec.normalRisk"),
    highRisk: t("exec.highRisk"),
    historyStatusPending: t("exec.historyStatusPending"),
    historyStatusRunning: t("exec.historyStatusRunning"),
    historyStatusSuccess: t("exec.historyStatusSuccess"),
    historyStatusFailed: t("exec.historyStatusFailed"),
    historyStatusPartial: t("exec.historyStatusPartial"),
  }), [t]);
  const { nodes, loading } = useNodeDirectory();
  const { settings, loading: settingsLoading } = useSiteSettings();
  const [selectedAction, setSelectedAction] = useState<string>(execActionKeys[0]);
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
          <StatCard label={copy.targetNodes}>{selectedNodes.length}</StatCard>
          <StatCard label={copy.resultsReturned}>{resultStats.total}</StatCard>
        </CardContent>
      </Card>

      {!settings.allow_remote_exec ? <AlertBanner variant="warning">{copy.execDisabled}</AlertBanner> : null}
      {submitError ? <AlertBanner variant="error">{submitError}</AlertBanner> : null}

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
                {execActionKeys.map((key) => (
                  <option key={key} value={key}>{t(`exec.action.${key}`)}</option>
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
                disabled={running || polling || !settings.allow_remote_exec || !selectedNodes.length || !selectedAction}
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
            <StatCard label={copy.success} valueClassName="text-emerald-500">{resultStats.success}</StatCard>
            <StatCard label={copy.failed} valueClassName="text-red-500">{resultStats.failed}</StatCard>
            <StatCard label={copy.inProgress} valueClassName="text-amber-500">{resultStats.pending}</StatCard>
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
