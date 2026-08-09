import { memo, useEffect, useMemo, useState } from "react";
import { Link } from "react-router";
import { Activity, ArrowUpRight, Cpu, HardDrive, Network, X } from "lucide-react";

import type { LiveDataRecord, NodeBasicInfo } from "../types";
import { liveRecordsEqual } from "../utils/liveData";
import { requestEnvelope } from "@/shared/utils/http";
import { normalizeCurrency, toCNY, type RateMap } from "@/shared/utils/fxRate";
import { formatBytes, formatSpeed } from "@/shared/utils/format";
import { getOSImage } from "@/shared/utils/os";
import { Button } from "@/shared/ui/Button";
import { Card, CardContent } from "@/shared/ui/Card";
import { cn } from "@/shared/utils/cn";
import { useLang } from "@/shared/i18n/LangProvider";
import { useLocalStorageState } from "@/shared/utils/storage";
import { NetworkQualityChart } from "./NetworkQualityChart";
import { buildLatencySeries, isLatencyChartMode, LATENCY_CHART_MODES } from "../utils/latencyChart";

type BillingHealth = "green" | "yellow" | "red";
type PingHours = 1 | 6 | 24;

type PingRecord = {
  task_id: number;
  time: string;
  value: number;
};

type PingTaskSummary = {
  id: number;
  name: string;
  interval: number;
  loss: number;
  avg?: number;
  min?: number;
  max?: number;
};

type PingResponse = {
  records?: PingRecord[];
  tasks?: PingTaskSummary[];
};

type HomeNodeCardProps = {
  basic: NodeBasicInfo;
  live?: LiveDataRecord;
  online: boolean;
  rates?: RateMap;
};

const PING_DOT_CLASSES = ["bg-blue-500", "bg-rose-500", "bg-emerald-500"] as const;

function getBillingCycleLabel(billingCycle: number, t: (key: string) => string): string {
  if (billingCycle === -1) return t("home.card.billingCycle.onetime");
  if (billingCycle >= 27 && billingCycle <= 32) return t("home.card.billingCycle.month");
  if (billingCycle >= 87 && billingCycle <= 95) return t("home.card.billingCycle.quarter");
  if (billingCycle >= 175 && billingCycle <= 185) return t("home.card.billingCycle.halfyear");
  if (billingCycle >= 360 && billingCycle <= 370) return t("home.card.billingCycle.year");
  if (billingCycle >= 720 && billingCycle <= 750) return t("home.card.billingCycle.years2");
  if (billingCycle >= 1080 && billingCycle <= 1150) return t("home.card.billingCycle.years3");
  if (billingCycle >= 1800 && billingCycle <= 1850) return t("home.card.billingCycle.years5");
  return t("home.card.billingCycle.days").replace("{d}", String(billingCycle));
}

function getDaysUntilExpire(expiredAt: string | number): number {
  const expires = new Date(expiredAt).getTime();
  if (!Number.isFinite(expires)) return 0;
  return Math.ceil((expires - Date.now()) / (1000 * 60 * 60 * 24));
}

function getBillingThresholds(billingCycle: number) {
  if (billingCycle >= 360) return { red: 30, yellow: 60 };
  if (billingCycle >= 27 && billingCycle <= 32) return { red: 7, yellow: 14 };

  const red = Math.max(7, Math.round(billingCycle * 0.2));
  const yellow = Math.max(red + 1, Math.round(billingCycle * 0.4));
  return { red, yellow };
}

function getBillingHealth(daysLeft: number, billingCycle: number): BillingHealth {
  if (daysLeft <= 0) return "red";
  const { red, yellow } = getBillingThresholds(billingCycle);
  if (daysLeft <= red) return "red";
  if (daysLeft <= yellow) return "yellow";
  return "green";
}

function getBillingStatusLabel(status: BillingHealth, t: (key: string) => string): string {
  if (status === "red") return t("home.card.billingStatus.urgent");
  if (status === "yellow") return t("home.card.billingStatus.warning");
  return t("home.card.billingStatus.safe");
}

function getBillingStatusColor(status: BillingHealth): string {
  if (status === "red") return "bg-red-500/10 text-red-600 dark:text-red-400";
  if (status === "yellow") return "bg-amber-500/10 text-amber-600 dark:text-amber-400";
  return "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400";
}

function formatCurrencyValue(value: number, currency: string): string {
  if (!Number.isFinite(value)) return `${currency}0`;
  const rounded = value < 100 ? value.toFixed(2) : value.toFixed(1);
  return `${currency}${rounded.replace(/\.0$/, "")}`;
}

function formatCNYValue(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return "--";
  const rounded = value < 100 ? value.toFixed(2) : value.toFixed(1);
  return `¥${rounded.replace(/\.0$/, "")}`;
}

function metricBarColor(value: number, fallback: string) {
  if (value >= 80) return "bg-red-500";
  if (value >= 60) return "bg-amber-500";
  return fallback;
}

function formatLatency(value?: number) {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) return "—";
  return `${value.toFixed(2)}ms`;
}

function formatLoss(value?: number) {
  if (typeof value !== "number" || !Number.isFinite(value)) return "—";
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

function MetricBlock({
  label,
  value,
  subValue,
  percentage,
  icon,
  barColor,
}: {
  label: string;
  value: string;
  subValue?: string;
  percentage: number;
  icon: React.ReactNode;
  barColor: string;
}) {
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
          {icon}
          {label}
        </div>
        <span className="font-mono text-xs font-semibold text-foreground">{value}</span>
      </div>
      <div className="h-1 overflow-hidden rounded-full bg-secondary">
        <div
          className={cn("h-full rounded-full transition-[width] duration-500 ease-out", metricBarColor(percentage, barColor))}
          style={{ width: `${Math.min(percentage, 100)}%` }}
        />
      </div>
      {subValue ? <div className="text-[10px] text-muted-foreground">{subValue}</div> : null}
    </div>
  );
}

function NetworkQualityModal({ nodeUuid, nodeName, onClose }: { nodeUuid: string; nodeName: string; onClose: () => void }) {
  const { t } = useLang();
  const [hours, setHours] = useState<PingHours>(24);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tasks, setTasks] = useState<PingTaskSummary[]>([]);
  const [records, setRecords] = useState<PingRecord[]>([]);
  const [storedChartMode, setStoredChartMode] = useLocalStorageState("home:latency-chart-mode", "tracks");
  const chartMode = isLatencyChartMode(storedChartMode) ? storedChartMode : "tracks";

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };

    window.addEventListener("keydown", handler);
    document.body.style.overflow = "hidden";

    return () => {
      window.removeEventListener("keydown", handler);
      document.body.style.overflow = "";
    };
  }, [onClose]);

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();

    setLoading(true);
    setError(null);

    void requestEnvelope<PingResponse>(`/api/records/ping?uuid=${encodeURIComponent(nodeUuid)}&hours=${hours}`, {
      signal: controller.signal,
    })
      .then((payload) => {
        if (cancelled) return;
        setTasks(Array.isArray(payload.data?.tasks) ? payload.data.tasks : []);
        setRecords(Array.isArray(payload.data?.records) ? payload.data.records : []);
      })
      .catch((cause) => {
        if (cancelled || (cause as { name?: string })?.name === "AbortError") {
          return;
        }
        setError(cause instanceof Error ? cause.message : t("home.card.loadQualityFailed"));
        setTasks([]);
        setRecords([]);
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [hours, nodeUuid, t]);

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

const defaultLive: LiveDataRecord = {
  cpu: { usage: 0 },
  ram: { used: 0 },
  swap: { used: 0 },
  load: { load1: 0, load5: 0, load15: 0 },
  disk: { used: 0 },
  network: { up: 0, down: 0, totalUp: 0, totalDown: 0 },
  connections: { tcp: 0, udp: 0 },
  uptime: 0,
  process: 0,
  message: "",
  updated_at: "",
};

const defaultRates: RateMap = { CNY: 1 };

function ratesEqual(prevRates: RateMap | undefined, nextRates: RateMap | undefined, currency: string) {
  const code = normalizeCurrency(currency || "$");
  if (code === "CNY") {
    return true;
  }
  return (prevRates?.[code] ?? 1) === (nextRates?.[code] ?? 1);
}

function basicInfoEqual(prevBasic: NodeBasicInfo, nextBasic: NodeBasicInfo) {
  return (
    prevBasic.uuid === nextBasic.uuid &&
    prevBasic.name === nextBasic.name &&
    prevBasic.region === nextBasic.region &&
    prevBasic.os === nextBasic.os &&
    prevBasic.mem_total === nextBasic.mem_total &&
    prevBasic.disk_total === nextBasic.disk_total &&
    prevBasic.price === nextBasic.price &&
    prevBasic.currency === nextBasic.currency &&
    prevBasic.billing_cycle === nextBasic.billing_cycle &&
    prevBasic.expired_at === nextBasic.expired_at &&
    prevBasic.traffic_limit === nextBasic.traffic_limit &&
    prevBasic.traffic_reset_type === nextBasic.traffic_reset_type &&
    prevBasic.purchase_date === nextBasic.purchase_date
  );
}

function HomeNodeCardComponent({ basic, live, online, rates = defaultRates }: HomeNodeCardProps) {
  const { t } = useLang();
  const [showQualityModal, setShowQualityModal] = useState(false);
  const liveData = live ?? defaultLive;
  const memoryUsagePercent = basic.mem_total ? (liveData.ram.used / basic.mem_total) * 100 : 0;
  const diskUsagePercent = basic.disk_total ? (liveData.disk.used / basic.disk_total) * 100 : 0;
  const cpuUsage = liveData.cpu.usage ?? 0;
  const billingCycle = basic.billing_cycle || 30;
  const billingLabel = getBillingCycleLabel(billingCycle, t);
  const daysLeft = getDaysUntilExpire(basic.expired_at);
  const billingHealth = getBillingHealth(daysLeft, billingCycle);
  const periodProgressBase = billingCycle > 0 ? Math.min(daysLeft / billingCycle, 1) : 0;
  const normalizedCycleDays = billingCycle > 0 ? billingCycle : 30;
  const remainingRatio = billingCycle === -1 ? 1 : Math.max(0, Math.min(daysLeft / normalizedCycleDays, 1));
  const remainingValueBase = basic.price > 0 ? basic.price * remainingRatio : 0;
  const remainingValueCNY = remainingValueBase > 0 ? toCNY(remainingValueBase, basic.currency || "$", rates) : 0;
  const osImage = getOSImage(basic.os);
  const trafficUsed = (liveData.network.cycleUp ?? liveData.network.totalUp) + (liveData.network.cycleDown ?? liveData.network.totalDown);
  const trafficPercent = basic.traffic_limit > 0 ? (trafficUsed / Math.max(basic.traffic_limit, 1)) * 100 : 0;

  return (
    <>
      <Card className={cn("group overflow-hidden rounded-2xl border border-border/40 bg-card shadow-sm transition-all duration-300 hover:border-border/60 hover:shadow-md", !online && "relative")}>
        {!online && <div className="absolute inset-0 z-10 flex items-center justify-center bg-background/40"><div className="rounded-lg bg-black/70 px-3 py-1.5 text-sm font-medium text-white backdrop-blur-sm">{t("home.table.offline")}</div></div>}
        <CardContent className={cn("p-0 transition-all", !online && "opacity-60 pointer-events-none select-none")}>
          <div className={cn("h-1", online ? "bg-gradient-to-r from-emerald-500 to-blue-500" : "bg-gradient-to-r from-slate-500 to-slate-700")} />

          <div className="p-3">
            <div className="mb-2 flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-1.5">
                <span className="text-base leading-none">{basic.region || "🌐"}</span>
                <Link to={`/instance/${basic.uuid}`} className="truncate text-sm font-semibold text-foreground hover:text-primary">
                  {basic.name || basic.uuid}
                </Link>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setShowQualityModal(true)}
                  className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-border/60 bg-background/80 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                  aria-label={t("home.card.networkQualityBtn")}
                  title={t("home.card.networkQualityBtn")}
                >
                  <Activity className="h-3.5 w-3.5" />
                </button>
                <Link
                  to={`/instance/${basic.uuid}`}
                  className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-border/60 bg-background/80 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                  aria-label={t("home.card.detailBtn")}
                  title={t("home.card.detailBtn")}
                >
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </Link>
                <img src={osImage} alt={basic.os} className="h-4 w-4" loading="lazy" />
                <span className={cn("h-2 w-2 rounded-full", online ? "bg-emerald-500" : "bg-red-500")} />
              </div>
            </div>

            {live?.message ? <div className="mb-2 rounded-lg bg-destructive/10 px-2 py-1 text-[11px] text-destructive">{live.message}</div> : null}

            <div className="mb-2 rounded-lg bg-secondary/50 p-2.5">
              <div className="mb-1 flex items-center justify-between gap-2">
                <span className="text-xs text-muted-foreground">{t("home.card.billing")}</span>
                <span className="text-sm font-semibold text-foreground">{basic.price <= 0 ? t("home.card.free") : `${formatCurrencyValue(basic.price, basic.currency || "$")}/${billingLabel}`}</span>
              </div>
              <div className="mb-1 flex items-start justify-between gap-2">
                <span className="text-xs text-muted-foreground">{t("home.card.remainingValue")}</span>
                <div className="text-right">
                  <div className="text-sm font-semibold text-red-500 dark:text-red-400">{basic.price <= 0 ? "--" : formatCNYValue(remainingValueCNY)}</div>
                </div>
              </div>
              <div className="mb-1 h-1 overflow-hidden rounded-full bg-background">
                <div
                  className={cn(
                    "h-full rounded-full",
                    billingHealth === "green" ? "bg-emerald-500" : billingHealth === "yellow" ? "bg-amber-500" : "bg-red-500",
                  )}
                  style={{ width: `${Math.max(0, Math.min(100, periodProgressBase * 100))}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                <span>{daysLeft > 0 ? t("home.card.daysLeft", { d: String(daysLeft) }) : t("home.card.expired")}</span>
                <span className="inline-flex items-center gap-1">
                  {t("home.card.status")}
                  <span className={cn("rounded-full px-1.5 py-0 font-medium", getBillingStatusColor(billingHealth))}>{getBillingStatusLabel(billingHealth, t)}</span>
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-x-3 gap-y-2">
              <MetricBlock
                label="CPU"
                value={`${cpuUsage.toFixed(1)}%`}
                percentage={cpuUsage}
                icon={<Cpu className="h-3 w-3 text-blue-500" />}
                barColor="bg-blue-500"
              />
              <MetricBlock
                label="MEM"
                value={`${memoryUsagePercent.toFixed(1)}%`}
                subValue={`${formatBytes(liveData.ram.used)} / ${formatBytes(basic.mem_total || 0)}`}
                percentage={memoryUsagePercent}
                icon={<Activity className="h-3 w-3 text-violet-500" />}
                barColor="bg-violet-500"
              />
              <MetricBlock
                label="DISK"
                value={`${diskUsagePercent.toFixed(1)}%`}
                subValue={`${formatBytes(liveData.disk.used)} / ${formatBytes(basic.disk_total || 0)}`}
                percentage={diskUsagePercent}
                icon={<HardDrive className="h-3 w-3 text-emerald-500" />}
                barColor="bg-emerald-500"
              />
              <MetricBlock
                label="TRAFFIC"
                value={formatBytes(trafficUsed)}
                subValue={
                  basic.traffic_limit > 0
                    ? `/ ${formatBytes(basic.traffic_limit)}`
                    : t("home.card.trafficUnlimited")
                }
                percentage={trafficPercent}
                icon={<Activity className="h-3 w-3 text-amber-500" />}
                barColor="bg-amber-500"
              />
            </div>

            <div className="mt-2 flex items-center justify-between border-t border-border/30 pt-2 text-[11px] text-muted-foreground">
              <span className="inline-flex items-center gap-1">
                <Network className="h-3 w-3" />
                {t("home.card.network")}
              </span>
              <span className="font-mono">
                <span className="text-emerald-600 dark:text-emerald-400">↑ {formatSpeed(liveData.network.up)}</span>
                <span className="mx-1.5">·</span>
                <span className="text-blue-600 dark:text-blue-400">↓ {formatSpeed(liveData.network.down)}</span>
              </span>
            </div>

          </div>
        </CardContent>
      </Card>

      {showQualityModal ? <NetworkQualityModal nodeUuid={basic.uuid} nodeName={basic.name || basic.uuid} onClose={() => setShowQualityModal(false)} /> : null}
    </>
  );
}

export const HomeNodeCard = memo(HomeNodeCardComponent, (prevProps, nextProps) => {
  return (
    prevProps.online === nextProps.online &&
    basicInfoEqual(prevProps.basic, nextProps.basic) &&
    liveRecordsEqual(prevProps.live, nextProps.live) &&
    ratesEqual(prevProps.rates, nextProps.rates, nextProps.basic.currency)
  );
});

HomeNodeCard.displayName = "HomeNodeCard";
