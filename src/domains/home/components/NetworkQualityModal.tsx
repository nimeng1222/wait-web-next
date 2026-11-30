import { useEffect, useMemo, useRef, useState } from "react";
import { X } from "lucide-react";

import { useLatestRequest } from "@/shared/hooks/useLatestRequest";
import { useLang } from "@/shared/i18n/LangProvider";
import { Button } from "@/shared/ui/Button";
import { cn } from "@/shared/utils/cn";
import { deferEffectTask } from "@/shared/utils/deferredEffect";
import { useLocalStorageState } from "@/shared/utils/storage";
import { fetchNetworkQuality } from "../api";
import {
  buildLatencySeries,
  isLatencyChartMode,
  LATENCY_CHART_MODES,
  type PingRecord,
  type PingTaskSummary,
} from "../utils/latencyChart";
import { NetworkQualityChart } from "./NetworkQualityChart";

type PingHours = 1 | 6 | 24;

const PING_DOT_CLASSES = ["bg-blue-500", "bg-rose-500", "bg-emerald-500"] as const;

function formatLatency(value?: number) {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) return "--";
  return `${value.toFixed(2)}ms`;
}

function formatLoss(value?: number) {
  if (typeof value !== "number" || !Number.isFinite(value)) return "--";
  return `${value.toFixed(2)}%`;
}

function getLossValueClass(value?: number) {
  if (typeof value !== "number" || !Number.isFinite(value)) return "text-muted-foreground";
  if (value >= 5) return "text-red-600 dark:text-red-400";
  if (value >= 1) return "text-amber-600 dark:text-amber-400";
  return "text-emerald-600 dark:text-emerald-400";
}

function getLossCardClass(value?: number) {
  if (typeof value !== "number" || !Number.isFinite(value)) return "";
  if (value >= 5) return "border-red-500/35 bg-red-500/[0.04]";
  if (value >= 1) return "border-amber-500/30 bg-amber-500/[0.03]";
  return "";
}

export function NetworkQualityModal({ nodeUuid, nodeName, onClose }: { nodeUuid: string; nodeName: string; onClose: () => void }) {
  const { t } = useLang();
  const [hours, setHours] = useState<PingHours>(24);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tasks, setTasks] = useState<PingTaskSummary[]>([]);
  const [records, setRecords] = useState<PingRecord[]>([]);
  const [storedChartMode, setStoredChartMode] = useLocalStorageState("home:latency-chart-mode", "tracks");
  const { run: runQualityRequest, cancel: cancelQualityRequest } = useLatestRequest();
  const chartMode = isLatencyChartMode(storedChartMode) ? storedChartMode : "tracks";

  // review-2026-11-30 P3: stabilize onClose in a ref so HomeNodeCard live pushes
  // do not churn keydown listeners or reset body.style.overflow.
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if (event.key === "Escape") onCloseRef.current();
    };
    window.addEventListener("keydown", handler);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", handler);
      document.body.style.overflow = "";
    };
  }, []);

  useEffect(() => deferEffectTask(() => {
    const load = async () => {
      setLoading(true);
      setError(null);
      const result = await runQualityRequest((signal) => fetchNetworkQuality(nodeUuid, hours, signal));
      if (result.status === "cancelled") return;
      if (result.status === "success") {
        setTasks(Array.isArray(result.data?.tasks) ? result.data.tasks : []);
        setRecords(Array.isArray(result.data?.records) ? result.data.records : []);
      } else {
        setError(result.error instanceof Error ? result.error.message : t("home.card.loadQualityFailed"));
        setTasks([]);
        setRecords([]);
      }
      setLoading(false);
    };
    void load();
    return cancelQualityRequest;
  }), [cancelQualityRequest, hours, nodeUuid, runQualityRequest, t]);

  const qualitySeries = useMemo(() => buildLatencySeries(tasks, records, 3), [records, tasks]);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-0 backdrop-blur-sm sm:items-center sm:p-4" onClick={onClose} role="dialog" aria-modal="true">
      <div className="w-full max-w-5xl overflow-hidden rounded-t-[28px] border border-border/60 bg-card shadow-2xl sm:rounded-[28px]" onClick={(event) => event.stopPropagation()}>
        <div className="flex flex-col gap-3 border-b border-border/50 px-4 py-5 sm:px-6 md:flex-row md:items-start md:justify-between">
          <div>
            <div className="text-xl font-semibold tracking-tight text-foreground">{t("home.card.networkQualityTitle")}</div>
            <div className="mt-1 text-sm text-muted-foreground">{nodeName}</div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-2 rounded-full border border-border/60 bg-background/80 p-1">
              {[1, 6, 24].map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => setHours(item as PingHours)}
                  aria-pressed={hours === item}
                  className={cn(
                    "rounded-full px-3 py-1 text-xs font-medium transition-colors",
                    hours === item ? "bg-foreground text-background" : "text-muted-foreground hover:bg-secondary hover:text-foreground",
                  )}
                >
                  {item}h
                </button>
              ))}
            </div>
            <Button variant="ghost" size="icon" onClick={onClose} aria-label={t("home.card.close")}>
              <X className="h-4 w-4" />
            </Button>
          </div>
        </div>

        <div className="grid max-h-[calc(92vh-5rem)] gap-5 overflow-y-auto p-4 sm:p-6">
          {loading ? <div className="rounded-3xl border border-border/60 bg-background/70 px-5 py-16 text-center text-sm text-muted-foreground">{t("home.card.loadingQuality")}</div> : null}
          {error ? <div className="rounded-3xl border border-destructive/40 bg-destructive/10 px-5 py-4 text-sm text-destructive">{error}</div> : null}

          {!loading && !error ? (
            <>
              <div className="grid gap-2 md:grid-cols-3">
                {qualitySeries.map((series, index) => (
                  <div
                    key={series.id}
                    className={cn(
                      "grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-3 rounded-xl border border-border/60 bg-background/80 px-3 py-3 shadow-sm md:grid-cols-1 md:items-start md:gap-2 md:p-4",
                      getLossCardClass(series.summary.loss),
                    )}
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <span className={cn("h-2.5 w-2.5 shrink-0 rounded-full", PING_DOT_CLASSES[index])} />
                      <span className="truncate text-sm font-medium text-foreground" title={series.name}>
                        {series.name || t("home.card.taskId", { id: String(series.id) })}
                      </span>
                    </div>
                    <div className="min-w-[4.75rem] text-right md:text-left">
                      <div className="text-[10px] text-muted-foreground">{t("home.card.avgLatency")}</div>
                      <div className="mt-0.5 text-lg font-semibold leading-none tabular-nums text-foreground md:text-2xl">{formatLatency(series.summary.avg)}</div>
                    </div>
                    <div className="min-w-[4.75rem] border-l border-border/50 pl-3 text-right md:border-l-0 md:border-t md:pt-2 md:pl-0 md:text-left">
                      <div className="text-[10px] text-muted-foreground">{t("home.card.avgLoss")}</div>
                      <div className={cn("mt-0.5 text-lg font-semibold leading-none tabular-nums md:text-2xl", getLossValueClass(series.summary.loss))}>
                        {formatLoss(series.summary.loss)}
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="rounded-3xl border border-border/60 bg-background/80 p-4 md:p-6">
                <div className="mb-4 flex flex-col gap-3 border-b border-border/40 pb-4 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <div className="text-sm font-semibold text-foreground">{t("home.controls.latencyChart")}</div>
                    <div className="mt-1 text-xs text-muted-foreground">{t("home.card.latencyComparisonAria")}</div>
                  </div>
                  <div className="grid grid-cols-4 gap-0.5 rounded-xl border border-border/60 bg-background/80 p-0.5" role="group" aria-label={t("home.controls.latencyChart")}>
                    {LATENCY_CHART_MODES.map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        className={cn(
                          "min-w-0 rounded-lg px-2 py-1.5 text-xs font-medium transition-colors sm:px-3",
                          chartMode === mode ? "bg-foreground text-background" : "text-muted-foreground hover:bg-secondary hover:text-foreground",
                        )}
                        aria-pressed={chartMode === mode}
                        onClick={() => setStoredChartMode(mode)}
                      >
                        {t(`home.controls.latency.${mode}`)}
                      </button>
                    ))}
                  </div>
                </div>
                <NetworkQualityChart mode={chartMode} tasks={tasks} records={records} hours={hours} />
              </div>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
