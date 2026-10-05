import { useEffect, useMemo, useState } from "react";
import { FileText, ListFilter, RotateCcw, Search } from "lucide-react";
import { useSearchParams } from "react-router";

import { AlertBanner } from "@/shared/ui/AlertBanner";
import { Badge } from "@/shared/ui/Badge";
import { Button } from "@/shared/ui/Button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/Card";
import { EmptyState } from "@/shared/ui/EmptyState";
import { LoadingView } from "@/shared/ui/LoadingView";
import { ResponsiveDataView } from "@/shared/ui/ResponsiveDataView";
import { cn } from "@/shared/utils/cn";
import { useLang } from "@/shared/i18n/LangProvider";
import { deferEffectTask } from "@/shared/utils/deferredEffect";
import { buildLogSearchParams, emptyLogFilters, normalizeLogFilters, parseLogFiltersFromSearchParams, sameLogFilters } from "../query";
import { useLogs } from "../hooks/useLogs";
import type { AuditLog, LogFilters } from "../types";
import { StatCard, StatCardSmall } from "@/shared/ui/StatCard";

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
        <StatCardSmall key={item.label} label={item.label} value={item.value} />
      ))}
    </div>
  );
}

export function LogsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { t } = useLang();
  const copy = useMemo(() => ({
    logTypeLabel: t("logs.logTypeLabel"),
    timeLabel: t("logs.timeLabel"),
    ipLabel: t("logs.ipLabel"),
    uuidLabel: t("logs.uuidLabel"),
    messageLabel: t("logs.messageLabel"),
    loadingTitle: t("logs.loadingTitle"),
    loadingDesc: t("logs.loadingDesc"),
    headerEyebrow: t("logs.headerEyebrow"),
    headerTitle: t("logs.headerTitle"),
    headerDesc: t("logs.headerDesc"),
    pageSizeLabel: t("logs.pageSizeLabel"),
    filterTitle: t("logs.filterTitle"),
    filterDesc: t("logs.filterDesc"),
    filterType: t("logs.filterType"),
    filterUuid: t("logs.filterUuid"),
    filterKeyword: t("logs.filterKeyword"),
    filterKeywordPlaceholder: t("logs.filterKeywordPlaceholder"),
    filterTypeAll: t("logs.filterTypeAll"),
    filterApply: t("logs.filterApply"),
    filterClear: t("logs.filterClear"),
    quickFilters: t("logs.quickFilters"),
    quickWarn: t("logs.quickWarn"),
    quickError: t("logs.quickError"),
    statFilters: t("logs.statFilters"),
    statTotal: t("logs.statTotal"),
    statPage: t("logs.statPage"),
    statRecords: t("logs.statRecords"),
    listTitle: t("logs.listTitle"),
    listDesc: t("logs.listDesc"),
    thId: t("logs.thId"),
    thType: t("logs.thType"),
    thIp: t("logs.thIp"),
    thMessage: t("logs.thMessage"),
    thTime: t("logs.thTime"),
    emptyLogs: t("logs.emptyLogs"),
    pageInfo: (page: number | string, total: number | string) => t("logs.pageInfo").replace("{page}", String(page)).replace("{total}", String(total)),
    prevPage: t("logs.prevPage"),
    nextPage: t("logs.nextPage"),
    detailEyebrow: t("logs.detailEyebrow"),
    detailTitle: t("logs.detailTitle"),
    detailDesc: t("logs.detailDesc"),
    emptyDetail: t("logs.emptyDetail"),
    dash: t("logs.dash"),
  }), [t]);
  const urlFilters = useMemo(() => parseLogFiltersFromSearchParams(searchParams), [searchParams]);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(20);
  const [selected, setSelected] = useState<AuditLog | null>(null);
  const [draftFilters, setDraftFilters] = useState<LogFilters>(() => urlFilters);
  const [filters, setFilters] = useState<LogFilters>(() => urlFilters);
  const { payload, loading, error } = useLogs(page, limit, filters);

  const totalPages = Math.max(Math.ceil((payload.total || 0) / limit), 1);
  const activeFilterCount = useMemo(() => [filters.msg_type, filters.uuid, filters.keyword].filter((value) => value.trim().length > 0).length, [filters]);
  const selectedLog = useMemo(() => {
    if (selected) {
      return payload.logs.find((log) => log.id === selected.id) ?? payload.logs[0] ?? null;
    }
    return payload.logs[0] ?? null;
  }, [payload.logs, selected]);

  function updateDraftFilter(key: keyof LogFilters, value: string) {
    setDraftFilters((current) => ({ ...current, [key]: value }));
  }

  useEffect(() => {
    return deferEffectTask(() => {
      setDraftFilters((current) => sameLogFilters(current, urlFilters) ? current : urlFilters);
      setFilters((current) => sameLogFilters(current, urlFilters) ? current : urlFilters);
      setPage(1);
      setSelected(null);
    });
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
          <StatCard label={copy.statTotal}>{payload.total}</StatCard>
          <StatCard label={copy.statPage}>{page} / {totalPages}</StatCard>
          <StatCard label={copy.statRecords}>{payload.logs.length}</StatCard>
          <StatCard label={copy.statFilters} valueClassName="text-3xl" className="sm:col-span-2 lg:col-span-3">{activeFilterCount}</StatCard>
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
            <Button variant="outline" size="sm" type="button" onClick={() => applyQuickFilter({ msg_type: "warn", uuid: "", keyword: "" })}>
              {copy.quickWarn}
            </Button>
            <Button variant="outline" size="sm" type="button" onClick={() => applyQuickFilter({ msg_type: "error", uuid: "", keyword: "" })}>
              {copy.quickError}
            </Button>
          </div>
        </CardContent>
      </Card>

      {error ? <AlertBanner variant="error">{error}</AlertBanner> : null}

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
                    <EmptyState>{copy.emptyLogs}</EmptyState>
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
              <EmptyState>{copy.emptyDetail}</EmptyState>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
