import { memo, useEffect, useMemo, useState, type PointerEvent as ReactPointerEvent } from "react";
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

type ChartPoint = {
  time: number;
  label: string;
  value: number;
};

type ChartSeries = {
  id: number;
  name: string;
  color: string;
  points: ChartPoint[];
  summary: PingTaskSummary;
};

type HoveredChartSeriesPoint = {
  seriesId: number;
  seriesName: string;
  color: string;
  point: ChartPoint;
  x: number;
  y: number;
};

type HoveredChartGroup = {
  anchorTime: number;
  anchorX: number;
  points: HoveredChartSeriesPoint[];
};

const PING_COLORS = ["#2563eb", "#ef4444", "#f59e0b", "#a855f7", "#14b8a6", "#ec4899"];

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

function formatTimeLabel(value: number) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString("zh-CN", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function roundChartMax(value: number) {
  if (!Number.isFinite(value) || value <= 0) return 10;
  if (value <= 10) return 10;
  if (value <= 50) return Math.ceil(value / 10) * 10;
  if (value <= 100) return Math.ceil(value / 20) * 20;
  return Math.ceil(value / 50) * 50;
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
  const [hoveredGroup, setHoveredGroup] = useState<HoveredChartGroup | null>(null);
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

  const chartSeries = useMemo<ChartSeries[]>(() => {
    const recordMap = new Map<number, ChartPoint[]>();

    records.forEach((record) => {
      if (record.value < 0) return;
      const time = new Date(record.time).getTime();
      if (!Number.isFinite(time)) return;

      const points = recordMap.get(record.task_id) ?? [];
      points.push({
        time,
        label: record.time,
        value: record.value,
      });
      recordMap.set(record.task_id, points);
    });

    return tasks.map((task, index) => ({
      id: task.id,
      name: task.name,
      color: PING_COLORS[index % PING_COLORS.length],
      summary: task,
      points: (recordMap.get(task.id) ?? []).sort((a, b) => a.time - b.time),
    }));
  }, [records, tasks]);

  const chartMeta = useMemo(() => {
    const selectedIds = new Set(buildLatencySeries(tasks, records, 3).map((series) => series.id));
    const validSeries = chartSeries.filter((series) => series.points.length > 0 && selectedIds.has(series.id));
    const allPoints = validSeries.flatMap((series) => series.points);
    if (allPoints.length === 0) {
      return null;
    }

    const minTime = Math.min(...allPoints.map((point) => point.time));
    const maxTime = Math.max(...allPoints.map((point) => point.time));
    const maxValue = roundChartMax(Math.max(...allPoints.map((point) => point.value)));

    return {
      series: validSeries,
      minTime,
      maxTime,
      maxValue,
    };
  }, [chartSeries, records, tasks]);

  const timeTicks = useMemo(() => {
    if (!chartMeta) {
      return [] as Array<{ value: number; label: string }>;
    }

    if (chartMeta.maxTime === chartMeta.minTime) {
      return [{ value: chartMeta.minTime, label: formatTimeLabel(chartMeta.minTime) }];
    }

    return Array.from({ length: 5 }, (_, index) => {
      const value = chartMeta.minTime + ((chartMeta.maxTime - chartMeta.minTime) * index) / 4;
      return {
        value,
        label: formatTimeLabel(value),
      };
    });
  }, [chartMeta]);

  const yTicks = useMemo(() => {
    if (!chartMeta) {
      return [] as number[];
    }

    return Array.from({ length: 5 }, (_, index) => (chartMeta.maxValue * (4 - index)) / 4);
  }, [chartMeta]);

  const chartLayout = {
    width: 900,
    height: 280,
    left: 56,
    right: 16,
    top: 12,
    bottom: 28,
  };
  const plotWidth = chartLayout.width - chartLayout.left - chartLayout.right;
  const plotHeight = chartLayout.height - chartLayout.top - chartLayout.bottom;

  const getChartX = (time: number) => {
    if (!chartMeta) {
      return chartLayout.left;
    }
    if (chartMeta.maxTime === chartMeta.minTime) {
      return chartLayout.left + plotWidth / 2;
    }
    return chartLayout.left + ((time - chartMeta.minTime) / (chartMeta.maxTime - chartMeta.minTime)) * plotWidth;
  };

  const getChartY = (value: number) => {
    if (!chartMeta) {
      return chartLayout.top + plotHeight;
    }
    return chartLayout.top + plotHeight - (Math.max(0, Math.min(value, chartMeta.maxValue)) / chartMeta.maxValue) * plotHeight;
  };

  const handleChartPointerMove = (event: ReactPointerEvent<SVGRectElement>) => {
    if (!chartMeta) {
      return;
    }

    const bounds = event.currentTarget.getBoundingClientRect();
    if (!bounds.width || !bounds.height) {
      return;
    }

    const scaleX = chartLayout.width / bounds.width;
    const pointerX = (event.clientX - bounds.left) * scaleX;
    const clampedX = Math.max(chartLayout.left, Math.min(pointerX, chartLayout.width - chartLayout.right));

    let anchorTime: number | null = null;
    let minDistance = Number.POSITIVE_INFINITY;

    chartMeta.series.forEach((series) => {
      series.points.forEach((point) => {
        const x = getChartX(point.time);
        const distance = Math.abs(x - clampedX);
        if (distance < minDistance) {
          minDistance = distance;
          anchorTime = point.time;
        }
      });
    });

    if (anchorTime === null) {
      setHoveredGroup(null);
      return;
    }

    const resolvedAnchorTime = anchorTime;
    const points: HoveredChartSeriesPoint[] = [];

    chartMeta.series.forEach((series) => {
      let nearestPoint: ChartPoint | null = null;
      let nearestDistance = Number.POSITIVE_INFINITY;

      for (const point of series.points) {
        const distance = Math.abs(point.time - resolvedAnchorTime);
        if (distance < nearestDistance) {
          nearestDistance = distance;
          nearestPoint = point;
        }
      }

      if (!nearestPoint) {
        return;
      }

      points.push({
        seriesId: series.id,
        seriesName: series.name,
        color: series.color,
        point: nearestPoint,
        x: getChartX(nearestPoint.time),
        y: getChartY(nearestPoint.value),
      });
    });

    points.sort((a, b) => b.point.value - a.point.value);

    if (points.length === 0) {
      setHoveredGroup(null);
      return;
    }

    setHoveredGroup({
      anchorTime,
      anchorX: getChartX(anchorTime),
      points,
    });
  };

  const handleChartPointerLeave = () => {
    setHoveredGroup(null);
  };

  function buildLinePath(points: ChartPoint[]) {
    if (!chartMeta || points.length === 0) {
      return "";
    }

    return points.map((point, index) => `${index === 0 ? "M" : "L"} ${getChartX(point.time).toFixed(2)} ${getChartY(point.value).toFixed(2)}`).join(" ");
  }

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
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {chartSeries.map((task) => (
                  <div key={task.id} className="rounded-3xl border border-border/60 bg-background/80 p-4 shadow-sm">
                    <div className="text-sm text-muted-foreground">{task.name || t("home.card.taskId", { id: String(task.id) })}</div>
                    <div className="mt-2 text-[32px] font-semibold leading-none text-foreground">{formatLatency(task.summary.avg)}</div>
                    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                      <span className="text-muted-foreground">{formatLoss(task.summary.loss)} {t("home.card.avgLoss")}</span>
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
                {chartMode !== "shared" ? <NetworkQualityChart mode={chartMode} tasks={tasks} records={records} hours={hours} /> : null}

                {chartMode === "shared" && chartMeta ? (
                  <>
                    <div className="relative overflow-x-auto">
                      <svg
                      viewBox="0 0 900 280"
                      className="w-[900px] min-w-[720px] max-w-none text-muted-foreground"
                      role="img"
                      aria-label={t("home.card.chartAriaLabel")}
                    >
                      {yTicks.map((tick) => {
                        const y = getChartY(tick);
                        return (
                          <g key={tick}>
                            <line x1="56" x2="884" y1={y} y2={y} stroke="currentColor" strokeOpacity="0.12" />
                            <text x="0" y={y + 4} fontSize="12" fill="currentColor">
                              {Math.round(tick)}ms
                            </text>
                          </g>
                        );
                      })}

                      {timeTicks.map((tick) => {
                        const x = getChartX(tick.value);
                        return (
                          <g key={tick.value}>
                            <text x={x} y="274" textAnchor="middle" fontSize="12" fill="currentColor">
                              {tick.label}
                            </text>
                          </g>
                        );
                      })}

                      {chartMeta.series.map((series) => (
                        <path
                          key={series.id}
                          d={buildLinePath(series.points)}
                          fill="none"
                          stroke={series.color}
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      ))}

                      {hoveredGroup ? (
                        <>
                          <line x1={hoveredGroup.anchorX} x2={hoveredGroup.anchorX} y1={chartLayout.top} y2={chartLayout.height - chartLayout.bottom} stroke="currentColor" strokeOpacity="0.3" strokeDasharray="4 4" />
                          {hoveredGroup.points.map((item) => (
                            <circle key={`${item.seriesId}-${item.point.time}`} cx={item.x} cy={item.y} r="4" fill={item.color} stroke="white" strokeWidth="2" />
                          ))}
                        </>
                      ) : null}

                      <rect
                        x={chartLayout.left}
                        y={chartLayout.top}
                        width={plotWidth}
                        height={plotHeight}
                        fill="transparent"
                        onPointerMove={handleChartPointerMove}
                        onPointerLeave={handleChartPointerLeave}
                      />
                      </svg>

                    {hoveredGroup ? (
                      <div
                        className="pointer-events-none absolute z-10 min-w-[208px] overflow-hidden rounded-[20px] border border-white/20 bg-background/78 px-3.5 py-3 text-sm text-foreground shadow-[0_18px_48px_rgba(15,23,42,0.24)] ring-1 ring-black/5 backdrop-blur-xl"
                        style={{
                          left: Math.min(Math.max((hoveredGroup.anchorX / chartLayout.width) * 100, 16), 78) + "%",
                          top: "7%",
                          transform: "translate(-50%, 0)",
                        }}
                      >
                        <div className="mb-2 flex items-center justify-between gap-3 border-b border-border/45 pb-2">
                          <span className="text-[11px] font-semibold tracking-[0.02em] text-foreground/75">{formatTimeLabel(hoveredGroup.anchorTime)}</span>
                          <span className="text-[10px] uppercase tracking-[0.16em] text-muted-foreground/90">Latency</span>
                        </div>
                        <div className="space-y-1.5">
                          {hoveredGroup.points.map((item) => (
                            <div key={`${item.seriesId}-${item.point.time}`} className="grid grid-cols-[1fr_auto] items-center gap-x-4">
                              <div className="flex min-w-0 items-center gap-2">
                                <span className="h-2.5 w-2.5 shrink-0 rounded-full shadow-[0_0_0_2px_rgba(255,255,255,0.65)]" style={{ backgroundColor: item.color }} />
                                <span className="truncate text-[13px] font-medium text-foreground/90">{item.seriesName || t("home.card.taskId", { id: String(item.seriesId) })}</span>
                              </div>
                              <span className="shrink-0 text-right font-mono text-[13px] font-semibold tabular-nums text-foreground">{item.point.value.toFixed(2)}<span className="ml-1 text-[11px] font-medium text-muted-foreground">ms</span></span>
                            </div>
                          ))}
                        </div>
                      </div>
                    ) : null}
                  </div>

                  <div className="mt-4 flex flex-wrap items-center justify-center gap-4 text-sm text-muted-foreground">
                    {chartMeta.series.map((series) => (
                      <div key={series.id} className="inline-flex items-center gap-2">
                        <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: series.color }} />
                        <span>{series.name || t("home.card.taskId", { id: String(series.id) })}</span>
                      </div>
                    ))}
                  </div>
                  </>
                ) : chartMode === "shared" ? (
                  <div className="flex min-h-48 items-center justify-center px-5 text-center text-sm text-muted-foreground">{t("home.card.noPingData")}</div>
                ) : null}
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
