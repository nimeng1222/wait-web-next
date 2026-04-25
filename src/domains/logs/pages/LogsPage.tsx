import { useCallback, useEffect, useMemo, useState } from "react";
import { FileText, ListFilter, RotateCcw, Search } from "lucide-react";
import { useSearchParams } from "react-router-dom";

import { Badge } from "@/shared/ui/Badge";
import { Button } from "@/shared/ui/Button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/Card";
import { LoadingView } from "@/shared/ui/LoadingView";
import { ResponsiveDataView } from "@/shared/ui/ResponsiveDataView";
import { cn } from "@/shared/utils/cn";
import { useLang } from "@/shared/i18n/LangProvider";
import { buildLogSearchParams, emptyLogFilters, normalizeLogFilters, parseLogFiltersFromSearchParams, sameLogFilters } from "../query";
import { useLogs } from "../hooks/useLogs";
import { useSensitiveAuditSummary } from "../hooks/useSensitiveAuditSummary";
import type { AuditLog, LogFilters } from "../types";

function clampPage(value: number, totalPages: number) {
  return Math.min(Math.max(value, 1), Math.max(totalPages, 1));
}

function logTypeLabel(type: string) {
  const normalized = type.toLowerCase();
  if (normalized.includes("error")) return "error";
  if (normalized.includes("warn")) return "warn";
  return "info";
}

function logTypeClass(type: string) {
  const tone = logTypeLabel(type);
  if (tone === "error") return "bg-red-500/10 text-red-600 dark:text-red-400";
  if (tone === "warn") return "bg-amber-500/10 text-amber-600 dark:text-amber-400";
  return "bg-blue-500/10 text-blue-600 dark:text-blue-400";
}

function sensitiveKindClass(kind: "exec" | "high-risk-exec" | "terminal") {
  if (kind === "high-risk-exec") return "bg-amber-500/10 text-amber-700 dark:text-amber-300";
  if (kind === "terminal") return "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300";
  return "bg-blue-500/10 text-blue-600 dark:text-blue-400";
}

function taskStatusClass(status: string) {
  switch (status.toLowerCase()) {
    case "success":
      return "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400";
    case "failed":
      return "bg-red-500/10 text-red-600 dark:text-red-400";
    case "partial":
      return "bg-orange-500/10 text-orange-600 dark:text-orange-400";
    case "running":
      return "bg-amber-500/10 text-amber-600 dark:text-amber-400";
    default:
      return "bg-blue-500/10 text-blue-600 dark:text-blue-400";
  }
}

function summarizeText(value: string, maxLength = 88) {
  const normalized = value.trim().replace(/\s+/g, " ");
  if (!normalized) {
    return "";
  }
  if (normalized.length <= maxLength) {
    return normalized;
  }
  return `${normalized.slice(0, maxLength - 3)}...`;
}

function extractTerminalAuditKeyword(message: string) {
  const clientMatch = message.match(/client=([^,\s]+)/i);
  if (clientMatch?.[1]) {
    return clientMatch[1];
  }

  const terminalMatch = message.match(/terminal id:([^,\s]+)/i) || message.match(/id=([^,\s]+)/i);
  if (terminalMatch?.[1]) {
    return terminalMatch[1];
  }

  return "terminal";
}

function FilterField({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="grid gap-2 text-sm">
      <span className="font-medium text-muted-foreground">{label}</span>
      {children}
    </label>
  );
}

type LogDetailProps = {
  log: AuditLog;
  copy: { [key: string]: string };
};

function LogDetail({ log, copy }: LogDetailProps) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {[
        { label: "ID", value: String(log.id) },
        { label: copy.logTypeLabel, value: log.msg_type },
        { label: copy.timeLabel, value: new Date(log.time).toLocaleString() },
        { label: copy.ipLabel, value: log.ip || copy.dash },
        { label: copy.uuidLabel, value: log.uuid || copy.dash },
        { label: copy.messageLabel, value: log.message || copy.dash },
      ].map((item) => (
        <div key={item.label} className="rounded-2xl border border-border/60 bg-background/70 p-4">
          <div className="text-[11px] uppercase tracking-[0.2em] text-muted-foreground">{item.label}</div>
          <div className="mt-2 break-all text-sm font-semibold text-foreground">{item.value}</div>
        </div>
      ))}
    </div>
  );
}

export function LogsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { lang } = useLang();
  const copy = useMemo(() => lang === "zh"
    ? {
        logTypeLabel: "类型",
        timeLabel: "时间",
        ipLabel: "IP",
        uuidLabel: "UUID",
        messageLabel: "消息",
        loadingTitle: "正在加载日志",
        loadingDesc: "正在读取系统日志与分页信息。",
        headerEyebrow: "Logs",
        headerTitle: "日志",
        headerDesc: "查看分页日志列表、类型标签和右侧完整详情。",
        pageSizeLabel: "每页条数",
        summaryTitle: "敏感操作摘要",
        summaryDesc: "聚合最近高风险远程执行、执行任务和终端审计，先看风险，再下钻日志。",
        summaryHighRisk: "最近高风险执行",
        summaryPending: "待完成执行",
        summaryTerminal: "最近终端事件",
        summaryLatest: "最近敏感事件",
        summaryLatestEmpty: "暂无",
        summaryRefresh: "刷新摘要",
        summaryLoading: "正在加载敏感操作摘要...",
        summaryLoadFailed: "加载敏感操作摘要失败",
        summaryRecentTitle: "最近敏感事件",
        summaryRecentDesc: "可直接带筛选跳到下方日志列表。",
        summaryEmpty: "暂无敏感事件",
        summaryOpenLogs: "查看日志",
        summaryKindExec: "远程执行",
        summaryKindHighRisk: "高风险执行",
        summaryKindTerminal: "终端",
        summaryNodes: (count: number) => `${count} 个节点`,
        filterTitle: "日志筛选",
        filterDesc: "按类型、UUID 或关键词缩小结果范围，方便快速定位远程执行和终端相关审计。",
        filterType: "日志类型",
        filterUuid: "关联 UUID",
        filterKeyword: "关键词",
        filterKeywordPlaceholder: "例如: exec task created / request terminal",
        filterTypeAll: "全部类型",
        filterApply: "应用筛选",
        filterClear: "清空筛选",
        quickFilters: "快捷筛选",
        quickTerminal: "终端",
        quickExec: "远程执行",
        quickWarn: "告警",
        quickError: "错误",
        statFilters: "筛选条件",
        statTotal: "日志总数",
        statPage: "当前页",
        statRecords: "当前页记录",
        listTitle: "日志列表",
        listDesc: "点击日志行可查看完整消息、来源 IP 和关联 UUID；筛选结果会同步影响总数与分页。",
        thId: "ID",
        thType: "类型",
        thIp: "IP",
        thMessage: "消息",
        thTime: "时间",
        emptyLogs: "暂无日志",
        pageInfo: (page: number, totalPages: number) => `第 ${page} 页，共 ${totalPages} 页`,
        prevPage: "上一页",
        nextPage: "下一页",
        detailEyebrow: "Log Detail",
        detailTitle: "日志详情",
        detailDesc: "保留原有真实数据链路，只统一到新的详情面板视觉语言。",
        emptyDetail: "暂无详情",
        dash: "—",
      }
    : {
        logTypeLabel: "Type",
        timeLabel: "Time",
        ipLabel: "IP",
        uuidLabel: "UUID",
        messageLabel: "Message",
        loadingTitle: "Loading Logs",
        loadingDesc: "Reading system logs and pagination information.",
        headerEyebrow: "Logs",
        headerTitle: "Logs",
        headerDesc: "View paginated log list, type badges, and full details on the right.",
        pageSizeLabel: "Items per page",
        summaryTitle: "Sensitive Audit Summary",
        summaryDesc: "Aggregate recent high-risk remote execution, execution tasks, and terminal audits before drilling into raw logs.",
        summaryHighRisk: "Recent High-Risk Exec",
        summaryPending: "Pending Exec Tasks",
        summaryTerminal: "Recent Terminal Events",
        summaryLatest: "Latest Sensitive Event",
        summaryLatestEmpty: "None",
        summaryRefresh: "Refresh Summary",
        summaryLoading: "Loading sensitive audit summary...",
        summaryLoadFailed: "Failed to load sensitive audit summary",
        summaryRecentTitle: "Recent Sensitive Events",
        summaryRecentDesc: "Jump into the log list below with one-click filters.",
        summaryEmpty: "No sensitive events yet",
        summaryOpenLogs: "View Logs",
        summaryKindExec: "Remote Exec",
        summaryKindHighRisk: "High-Risk Exec",
        summaryKindTerminal: "Terminal",
        summaryNodes: (count: number) => `${count} nodes`,
        filterTitle: "Log Filters",
        filterDesc: "Narrow results by type, UUID, or keyword to quickly locate remote execution and terminal audit events.",
        filterType: "Log Type",
        filterUuid: "Related UUID",
        filterKeyword: "Keyword",
        filterKeywordPlaceholder: "e.g. exec task created / request terminal",
        filterTypeAll: "All Types",
        filterApply: "Apply Filters",
        filterClear: "Clear Filters",
        quickFilters: "Quick Filters",
        quickTerminal: "Terminal",
        quickExec: "Remote Exec",
        quickWarn: "Warn",
        quickError: "Error",
        statFilters: "Active Filters",
        statTotal: "Total Logs",
        statPage: "Current Page",
        statRecords: "Current Page Records",
        listTitle: "Log List",
        listDesc: "Click a log row to view full message, source IP, and associated UUID. Filters also affect total count and pagination.",
        thId: "ID",
        thType: "Type",
        thIp: "IP",
        thMessage: "Message",
        thTime: "Time",
        emptyLogs: "No logs",
        pageInfo: (page: number, totalPages: number) => `Page ${page} of ${totalPages}`,
        prevPage: "Previous",
        nextPage: "Next",
        detailEyebrow: "Log Detail",
        detailTitle: "Log Detail",
        detailDesc: "Preserves the original data pipeline with a unified detail panel visual language.",
        emptyDetail: "No details",
        dash: "—",
      }, [lang]);
  const urlFilters = useMemo(() => parseLogFiltersFromSearchParams(searchParams), [searchParams]);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(20);
  const [selected, setSelected] = useState<AuditLog | null>(null);
  const [draftFilters, setDraftFilters] = useState<LogFilters>(() => urlFilters);
  const [filters, setFilters] = useState<LogFilters>(() => urlFilters);
  const { payload, loading, error } = useLogs(page, limit, filters);
  const { summary, loading: summaryLoading, error: summaryError, reload: reloadSummary } = useSensitiveAuditSummary();

  const totalPages = Math.max(Math.ceil((payload.total || 0) / limit), 1);
  const activeFilterCount = useMemo(() => [filters.msg_type, filters.uuid, filters.keyword].filter((value) => value.trim().length > 0).length, [filters]);
  const selectedLog = useMemo(() => {
    if (selected) {
      return payload.logs.find((log) => log.id === selected.id) ?? payload.logs[0] ?? null;
    }
    return payload.logs[0] ?? null;
  }, [payload.logs, selected]);
  const pendingExecCount = useMemo(() => summary.recentTasks.filter((task) => task.pending_count > 0).length, [summary.recentTasks]);
  const latestSensitiveTime = useMemo(() => {
    const timestamps = [
      ...summary.recentTasks.map((task) => task.created_at),
      ...summary.terminalLogs.map((log) => log.time),
    ]
      .map((value) => Date.parse(value))
      .filter((value) => Number.isFinite(value));

    if (timestamps.length === 0) {
      return null;
    }

    return new Date(Math.max(...timestamps)).toLocaleString();
  }, [summary.recentTasks, summary.terminalLogs]);

  const formatTaskStatus = useCallback((status: string) => {
    switch (status.toLowerCase()) {
      case "success":
        return lang === "zh" ? "成功" : "Success";
      case "failed":
        return lang === "zh" ? "失败" : "Failed";
      case "partial":
        return lang === "zh" ? "部分失败" : "Partial Failure";
      case "running":
        return lang === "zh" ? "执行中" : "Running";
      default:
        return lang === "zh" ? "待执行" : "Pending";
    }
  }, [lang]);

  const recentSensitiveItems = useMemo(() => {
    type SensitiveItem = {
      key: string;
      kind: "exec" | "high-risk-exec" | "terminal";
      label: string;
      title: string;
      subtitle: string;
      time: string;
      status?: string;
      statusTone?: string;
      filters: LogFilters;
    };

    const execItems = summary.recentTasks.map((task): SensitiveItem => {
      const highRisk = task.risk_level.toLowerCase() === "high";
      return {
        key: `task-${task.task_id}`,
        kind: highRisk ? "high-risk-exec" : "exec",
        label: highRisk ? copy.summaryKindHighRisk : copy.summaryKindExec,
        title: summarizeText(task.command || task.reason || task.task_id),
        subtitle: [task.requested_by || copy.dash, formatTaskStatus(task.status), copy.summaryNodes(task.requested_count)].join(" · "),
        time: task.created_at,
        status: formatTaskStatus(task.status),
        statusTone: taskStatusClass(task.status),
        filters: {
          msg_type: "warn",
          uuid: task.requested_by || "",
          keyword: task.task_id || "exec task created",
        },
      };
    });

    const terminalItems = summary.terminalLogs.map((log): SensitiveItem => {
      const keyword = extractTerminalAuditKeyword(log.message);
      return {
        key: `terminal-${log.id}`,
        kind: "terminal",
        label: copy.summaryKindTerminal,
        title: summarizeText(log.message),
        subtitle: [keyword, log.ip || copy.dash].join(" · "),
        time: log.time,
        filters: {
          msg_type: "terminal",
          uuid: "",
          keyword,
        },
      };
    });

    return [...execItems, ...terminalItems]
      .sort((left, right) => Date.parse(right.time) - Date.parse(left.time))
      .slice(0, 6);
  }, [copy, formatTaskStatus, summary.recentTasks, summary.terminalLogs]);

  function updateDraftFilter(key: keyof LogFilters, value: string) {
    setDraftFilters((current) => ({ ...current, [key]: value }));
  }

  useEffect(() => {
    setDraftFilters((current) => sameLogFilters(current, urlFilters) ? current : urlFilters);
    setFilters((current) => sameLogFilters(current, urlFilters) ? current : urlFilters);
    setPage(1);
    setSelected(null);
  }, [urlFilters]);

  function commitFilters(nextFilters: Partial<LogFilters>) {
    const normalized = normalizeLogFilters(nextFilters);
    setDraftFilters(normalized);
    setFilters(normalized);
    setSearchParams(buildLogSearchParams(normalized), { replace: true });
    setPage(1);
    setSelected(null);
  }

  function applyFilters(nextFilters = draftFilters) {
    commitFilters(nextFilters);
  }

  function clearFilters() {
    commitFilters(emptyLogFilters);
  }

  function applyQuickFilter(nextFilters: LogFilters) {
    commitFilters(nextFilters);
  }

  if (loading) {
    return <LoadingView title={copy.loadingTitle} description={copy.loadingDesc} />;
  }

  return (
    <div className="grid gap-6">
      <Card className="border-border/60 bg-card/70 shadow-sm backdrop-blur">
        <CardHeader className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <div className="text-sm font-medium text-primary">{copy.headerEyebrow}</div>
            <CardTitle className="mt-2 text-3xl">{copy.headerTitle}</CardTitle>
            <CardDescription className="mt-2">{copy.headerDesc}</CardDescription>
          </div>
          <div className="rounded-2xl border border-border/60 bg-background/70 p-4">
            <label className="grid gap-2 text-sm font-medium text-foreground">
              <span className="flex items-center gap-2 text-muted-foreground">
                <ListFilter className="h-4 w-4" />
                {copy.pageSizeLabel}
              </span>
              <select
                className="h-11 rounded-xl border border-input bg-background px-3 text-sm text-foreground outline-none ring-offset-background transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                value={String(limit)}
                onChange={(event) => {
                  setLimit(Number.parseInt(event.target.value, 10) || 20);
                  setPage(1);
                }}
              >
                <option value="10">10</option>
                <option value="20">20</option>
                <option value="50">50</option>
                <option value="100">100</option>
              </select>
            </label>
          </div>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div className="rounded-2xl border border-border/60 bg-background/70 p-4">
            <div className="text-xs uppercase tracking-wide text-muted-foreground">{copy.statTotal}</div>
            <div className="mt-2 text-2xl font-semibold text-foreground">{payload.total}</div>
          </div>
          <div className="rounded-2xl border border-border/60 bg-background/70 p-4">
            <div className="text-xs uppercase tracking-wide text-muted-foreground">{copy.statPage}</div>
            <div className="mt-2 text-2xl font-semibold text-foreground">{page} / {totalPages}</div>
          </div>
          <div className="rounded-2xl border border-border/60 bg-background/70 p-4">
            <div className="text-xs uppercase tracking-wide text-muted-foreground">{copy.statRecords}</div>
            <div className="mt-2 text-2xl font-semibold text-foreground">{payload.logs.length}</div>
          </div>
          <div className="rounded-2xl border border-border/60 bg-background/70 p-4 sm:col-span-2 lg:col-span-3">
            <div className="text-xs uppercase tracking-wide text-muted-foreground">{copy.statFilters}</div>
            <div className="mt-2 text-2xl font-semibold text-foreground">{activeFilterCount}</div>
          </div>
        </CardContent>
      </Card>

      <Card className="border-border/60 bg-card/70 shadow-sm backdrop-blur">
        <CardHeader className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <div className="text-sm font-medium text-primary">{copy.summaryTitle}</div>
            <CardTitle className="mt-2 text-xl">{copy.summaryTitle}</CardTitle>
            <CardDescription className="mt-2">{copy.summaryDesc}</CardDescription>
          </div>
          <Button variant="outline" type="button" onClick={() => void reloadSummary()} disabled={summaryLoading}>
            <RotateCcw className={cn("h-4 w-4", summaryLoading ? "animate-spin" : "")} />
            {copy.summaryRefresh}
          </Button>
        </CardHeader>
        <CardContent className="grid gap-4">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-border/60 bg-background/70 p-4">
              <div className="text-xs uppercase tracking-wide text-muted-foreground">{copy.summaryHighRisk}</div>
              <div className="mt-2 text-2xl font-semibold text-foreground">{summary.highRiskTasks.length}</div>
            </div>
            <div className="rounded-2xl border border-border/60 bg-background/70 p-4">
              <div className="text-xs uppercase tracking-wide text-muted-foreground">{copy.summaryPending}</div>
              <div className="mt-2 text-2xl font-semibold text-foreground">{pendingExecCount}</div>
            </div>
            <div className="rounded-2xl border border-border/60 bg-background/70 p-4">
              <div className="text-xs uppercase tracking-wide text-muted-foreground">{copy.summaryTerminal}</div>
              <div className="mt-2 text-2xl font-semibold text-foreground">{summary.terminalLogs.length}</div>
            </div>
            <div className="rounded-2xl border border-border/60 bg-background/70 p-4">
              <div className="text-xs uppercase tracking-wide text-muted-foreground">{copy.summaryLatest}</div>
              <div className="mt-2 text-sm font-semibold text-foreground">{latestSensitiveTime || copy.summaryLatestEmpty}</div>
            </div>
          </div>

          {summaryError ? (
            <div className="rounded-2xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">
              {copy.summaryLoadFailed}: {summaryError}
            </div>
          ) : null}

          {summaryLoading ? (
            <div className="rounded-2xl border border-border/60 bg-background/70 px-4 py-6 text-sm text-muted-foreground">
              {copy.summaryLoading}
            </div>
          ) : (
            <div className="grid gap-3">
              <div>
                <div className="text-sm font-medium text-foreground">{copy.summaryRecentTitle}</div>
                <div className="mt-1 text-sm text-muted-foreground">{copy.summaryRecentDesc}</div>
              </div>
              {recentSensitiveItems.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-border/60 px-4 py-10 text-center text-sm text-muted-foreground">
                  {copy.summaryEmpty}
                </div>
              ) : (
                <div className="grid gap-3">
                  {recentSensitiveItems.map((item) => (
                    <div key={item.key} className="rounded-2xl border border-border/60 bg-background/70 p-4">
                      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <Badge className={cn("border-0", sensitiveKindClass(item.kind))}>{item.label}</Badge>
                            {item.status ? (
                              <Badge className={cn("border-0", item.statusTone)}>{item.status}</Badge>
                            ) : null}
                          </div>
                          <div className="mt-3 text-sm font-semibold text-foreground">{item.title || copy.dash}</div>
                          <div className="mt-1 text-xs text-muted-foreground">{item.subtitle}</div>
                        </div>
                        <div className="flex flex-col items-start gap-3 lg:items-end">
                          <div className="text-xs text-muted-foreground">{new Date(item.time).toLocaleString()}</div>
                          <Button variant="outline" size="sm" type="button" onClick={() => commitFilters(item.filters)}>
                            {copy.summaryOpenLogs}
                          </Button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      <Card className="border-border/60 bg-card/70 shadow-sm backdrop-blur">
        <CardHeader>
          <div className="flex items-center gap-2 text-sm font-medium text-primary">
            <Search className="h-4 w-4" />
            {copy.filterTitle}
          </div>
          <CardTitle className="text-xl">{copy.filterTitle}</CardTitle>
          <CardDescription>{copy.filterDesc}</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4">
          <div className="grid gap-4 lg:grid-cols-[220px_minmax(0,1fr)_minmax(0,1fr)_auto]">
            <FilterField label={copy.filterType}>
              <select
                className="h-11 rounded-xl border border-input bg-background px-3 text-sm text-foreground outline-none ring-offset-background transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                value={draftFilters.msg_type}
                onChange={(event) => updateDraftFilter("msg_type", event.target.value)}
              >
                <option value="">{copy.filterTypeAll}</option>
                <option value="info">info</option>
                <option value="warn">warn</option>
                <option value="error">error</option>
                <option value="login">login</option>
                <option value="logout">logout</option>
                <option value="terminal">terminal</option>
              </select>
            </FilterField>

            <FilterField label={copy.filterUuid}>
              <input
                className="h-11 rounded-xl border border-input bg-background px-3 text-sm text-foreground outline-none ring-offset-background transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                value={draftFilters.uuid}
                onChange={(event) => updateDraftFilter("uuid", event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    applyFilters();
                  }
                }}
              />
            </FilterField>

            <FilterField label={copy.filterKeyword}>
              <input
                className="h-11 rounded-xl border border-input bg-background px-3 text-sm text-foreground outline-none ring-offset-background transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                value={draftFilters.keyword}
                onChange={(event) => updateDraftFilter("keyword", event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    applyFilters();
                  }
                }}
                placeholder={copy.filterKeywordPlaceholder}
              />
            </FilterField>

            <div className="grid gap-2 sm:flex sm:flex-wrap sm:items-end">
              <Button type="button" className="w-full sm:w-auto" onClick={() => applyFilters()}>{copy.filterApply}</Button>
              <Button variant="outline" type="button" className="w-full sm:w-auto" onClick={clearFilters}>
                <RotateCcw className="h-4 w-4" />
                {copy.filterClear}
              </Button>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <Badge className="border-0 bg-secondary/60 text-secondary-foreground">{copy.quickFilters}</Badge>
            <Button variant="outline" size="sm" type="button" onClick={() => applyQuickFilter({ msg_type: "terminal", uuid: "", keyword: "" })}>
              {copy.quickTerminal}
            </Button>
            <Button variant="outline" size="sm" type="button" onClick={() => applyQuickFilter({ msg_type: "", uuid: "", keyword: "exec task created" })}>
              {copy.quickExec}
            </Button>
            <Button variant="outline" size="sm" type="button" onClick={() => applyQuickFilter({ msg_type: "warn", uuid: "", keyword: "" })}>
              {copy.quickWarn}
            </Button>
            <Button variant="outline" size="sm" type="button" onClick={() => applyQuickFilter({ msg_type: "error", uuid: "", keyword: "" })}>
              {copy.quickError}
            </Button>
          </div>
        </CardContent>
      </Card>

      {error ? <div className="rounded-2xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">{error}</div> : null}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <Card className="border-border/60 bg-card/70 shadow-sm backdrop-blur">
          <CardHeader>
            <CardTitle className="text-xl">{copy.listTitle}</CardTitle>
            <CardDescription>{copy.listDesc}</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4">
            <ResponsiveDataView
              breakpoint="md"
              mobile={(
                <div className="grid gap-3">
                  {payload.logs.map((log) => {
                    const active = selectedLog?.id === log.id;
                    return (
                      <button
                        key={log.id}
                        type="button"
                        className={cn(
                          "rounded-2xl border px-4 py-4 text-left transition-colors",
                          active ? "border-primary/40 bg-primary/5" : "border-border/60 bg-background/70 hover:bg-secondary/20",
                        )}
                        onClick={() => setSelected(log)}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <Badge className={cn("border-0", logTypeClass(log.msg_type))}>{log.msg_type}</Badge>
                              <span className="text-xs text-muted-foreground">#{log.id}</span>
                            </div>
                            <div className="mt-3 text-sm font-semibold text-foreground">{summarizeText(log.message, 120) || copy.dash}</div>
                          </div>
                          <div className="text-right text-xs text-muted-foreground">{new Date(log.time).toLocaleString()}</div>
                        </div>
                        <div className="mt-3 flex flex-wrap gap-3 text-xs text-muted-foreground">
                          <span>{copy.ipLabel}: {log.ip || copy.dash}</span>
                          <span>{copy.uuidLabel}: {log.uuid || copy.dash}</span>
                        </div>
                      </button>
                    );
                  })}
                  {payload.logs.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-border/60 px-4 py-12 text-center text-sm text-muted-foreground">
                      {copy.emptyLogs}
                    </div>
                  ) : null}
                </div>
              )}
              desktop={(
                <div className="overflow-x-auto rounded-2xl border border-border/60">
                  <table className="min-w-[760px] w-full border-collapse text-sm">
                    <thead className="bg-secondary/40 text-left text-xs uppercase tracking-wide text-muted-foreground">
                      <tr>
                        <th className="px-4 py-3">{copy.thId}</th>
                        <th className="px-4 py-3">{copy.thType}</th>
                        <th className="px-4 py-3">{copy.thIp}</th>
                        <th className="px-4 py-3">{copy.thMessage}</th>
                        <th className="px-4 py-3">{copy.thTime}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {payload.logs.map((log) => {
                        const active = selectedLog?.id === log.id;
                        return (
                          <tr
                            key={log.id}
                            className={active ? "cursor-pointer border-t border-border/40 bg-primary/5" : "cursor-pointer border-t border-border/40 transition-colors hover:bg-secondary/20"}
                            onClick={() => setSelected(log)}
                          >
                            <td className="px-4 py-3 font-medium text-foreground">{log.id}</td>
                            <td className="px-4 py-3">
                              <Badge className={cn("border-0", logTypeClass(log.msg_type))}>{log.msg_type}</Badge>
                            </td>
                            <td className="px-4 py-3">{log.ip || copy.dash}</td>
                            <td className="max-w-[360px] px-4 py-3">{log.message.length > 88 ? `${log.message.slice(0, 88)}...` : log.message}</td>
                            <td className="px-4 py-3">{new Date(log.time).toLocaleString()}</td>
                          </tr>
                        );
                      })}
                      {payload.logs.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="px-4 py-12 text-center text-sm text-muted-foreground">
                            {copy.emptyLogs}
                          </td>
                        </tr>
                      ) : null}
                    </tbody>
                  </table>
                </div>
              )}
            />

            <div className="flex flex-col gap-3 rounded-2xl border border-border/60 bg-background/70 p-4 sm:flex-row sm:items-center sm:justify-between">
              <span className="text-sm text-muted-foreground">{copy.pageInfo(page, totalPages)}</span>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((current) => clampPage(current - 1, totalPages))}>
                  {copy.prevPage}
                </Button>
                <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => setPage((current) => clampPage(current + 1, totalPages))}>
                  {copy.nextPage}
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="border-border/60 bg-card/70 shadow-sm backdrop-blur">
          <CardHeader>
            <div className="flex items-center gap-2 text-sm font-medium text-primary">
              <FileText className="h-4 w-4" />
              {copy.detailEyebrow}
            </div>
            <CardTitle className="text-xl">{copy.detailTitle}</CardTitle>
            <CardDescription>{copy.detailDesc}</CardDescription>
          </CardHeader>
          <CardContent>
            {selectedLog ? (
              <LogDetail log={selectedLog} copy={copy as unknown as { [key: string]: string }} />
            ) : (
              <div className="rounded-2xl border border-dashed border-border/60 px-4 py-12 text-center text-sm text-muted-foreground">{copy.emptyDetail}</div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
