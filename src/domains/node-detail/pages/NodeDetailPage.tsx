import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router";
import { Activity, ArrowDown, ArrowLeft, ArrowUp, ChevronDown, Cpu, HardDrive, Network, Thermometer } from "lucide-react";

import { useRpc } from "@/app/providers/RpcProvider";
import { RPC2ConnectionState } from "@/shared/utils/rpc2";
import { useHomeNodes } from "@/domains/home/hooks/useHomeNodes";
import type { NodeBasicInfo } from "@/domains/home/types";
import { Badge } from "@/shared/ui/Badge";
import { Button } from "@/shared/ui/Button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/Card";
import { LoadingView } from "@/shared/ui/LoadingView";
import { formatBytes, formatUptime } from "@/shared/utils/format";
import { formatHostTemp, hasHostTempReading } from "@/domains/home/utils/liveData";
import { trafficQuotaUsage } from "@/domains/home/utils/traffic";
import { useLang } from "@/shared/i18n/LangProvider";
import { deferEffectTask } from "@/shared/utils/deferredEffect";
import { buildLinePathWithGaps, getNodeStatus, nearestPoint, pointTolerance, makeYScaler, HOST_TEMP_Y_MIN, HOST_TEMP_Y_MAX, HOST_TEMP_UNIT, type ChartPoint, type ChartSeries, type NodeStatus } from "../utils/chart";
import { buildTemperatureSeries, formatTempPointValue } from "../utils/tempChart";

type HistoryHours = 1 | 6 | 24;

type HistoryRecord = {
  client: string;
  time: string;
  cpu: number;
  ram: number;
  ram_total: number;
  swap: number;
  swap_total: number;
  load: number;
  temp?: number;
  temp_status?: string;
  disk: number;
  disk_total: number;
  net_in: number;
  net_out: number;
  net_total_up: number;
  net_total_down: number;
  process: number;
  connections: number;
  connections_udp: number;
};

type HistoryResponse = {
  records?: Record<string, HistoryRecord[]>;
};

export function TempBadge({
  value,
  status,
  labels,
}: {
  value: number | undefined;
  status: string | undefined;
  labels: { missing: string; unsupported: string; unavailable: string; error: string };
}) {
  if (status !== "ok" || typeof value !== "number" || !Number.isFinite(value)) {
    return (
      <div className="flex h-16 w-16 flex-col items-center justify-center rounded-full border border-border/60 text-center text-[10px] text-muted-foreground" data-testid="temp-status-label">
        <Thermometer className="h-4 w-4" />
        <span className="mt-1 max-w-[3.5rem] truncate">{formatHostTemp(value, status, labels)}</span>
      </div>
    );
  }
  // Show the reading itself in °C — never as a percentage fill.
  return (
    <div className="flex h-16 w-16 flex-col items-center justify-center rounded-full border border-rose-500/40 bg-rose-500/10" data-testid="temp-value-badge">
      <Thermometer className="h-4 w-4 text-rose-500" />
      <span className="mt-0.5 font-mono text-sm font-semibold text-rose-600 dark:text-rose-400" data-testid="temp-value-celsius">
        {value.toFixed(1)}
        {HOST_TEMP_UNIT}
      </span>
    </div>
  );
}

function nodeStatusDotClass(status: NodeStatus) {
  if (status === "online") return "bg-emerald-500";
  if (status === "offline") return "bg-red-500";
  return "bg-muted-foreground/45";
}

function formatDateTime(value: string | number | undefined, t: (key: string) => string) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString(t("common.locale") === "zh" ? "zh-CN" : "en-US", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

function formatBillingCycle(days: number, t: (key: string) => string): string {
  if (days === -1) return t("nodeDetail.billing.onetime");
  if (days >= 27 && days <= 32) return t("nodeDetail.billing.monthly");
  if (days >= 87 && days <= 95) return t("nodeDetail.billing.quarterly");
  if (days >= 175 && days <= 185) return t("nodeDetail.billing.semiannual");
  if (days >= 360 && days <= 370) return t("nodeDetail.billing.yearly");
  if (days >= 720 && days <= 750) return t("nodeDetail.billing.twoYear");
  if (days >= 1080 && days <= 1150) return t("nodeDetail.billing.threeYear");
  if (days >= 1800 && days <= 1850) return t("nodeDetail.billing.fiveYear");
  if (days > 0) return `${days} ${t("nodeDetail.days")}`;
  return t("nodeDetail.unknown");
}

function getDaysUntilExpire(expiredAt: string) {
  if (!expiredAt) return null;
  const date = new Date(expiredAt);
  if (Number.isNaN(date.getTime())) return null;
  return Math.ceil((date.getTime() - Date.now()) / (1000 * 60 * 60 * 24));
}

function getGroupedNodes(nodes: NodeBasicInfo[], online: string[], t: (key: string) => string) {
  const onlineSet = new Set(online);
  const groups = new Map<string, NodeBasicInfo[]>();

  nodes.forEach((node) => {
    const key = node.group.trim() || t("home.table.ungrouped");
    if (!groups.has(key)) {
      groups.set(key, []);
    }
    groups.get(key)?.push(node);
  });

  return Array.from(groups.entries())
    .sort(([a], [b]) => a.localeCompare(b, t("common.locale") === "zh" ? "zh-CN" : "en-US"))
    .map(([group, list]) => ({
      group,
      nodes: [...list].sort((a, b) => {
        const aOnline = onlineSet.has(a.uuid);
        const bOnline = onlineSet.has(b.uuid);
        if (aOnline !== bOnline) return aOnline ? -1 : 1;
        return a.weight - b.weight;
      }),
    }));
}

function ratio(used: number, total: number) {
  if (!total || total <= 0) return 0;
  return (used / total) * 100;
}

function roundChartMax(value: number) {
  if (!Number.isFinite(value) || value <= 0) return 10;
  if (value <= 10) return 10;
  if (value <= 50) return Math.ceil(value / 10) * 10;
  if (value <= 100) return Math.ceil(value / 20) * 20;
  return Math.ceil(value / 50) * 50;
}

// review-2026-11-30 P3: respect active locale instead of hardcoding zh-CN.
function formatTimeLabel(value: number, locale: "zh-CN" | "en-US") {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString(locale, {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function ProgressRing({ percent, color, label }: { percent: number; color: string; label: string }) {
  const value = Math.max(0, Math.min(100, percent));
  const radius = 30;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference * (1 - value / 100);

  return (
    <div className="relative h-24 w-24 shrink-0">
      <svg viewBox="0 0 84 84" className="h-full w-full -rotate-90">
        <circle cx="42" cy="42" r={radius} fill="none" stroke="currentColor" strokeOpacity="0.08" strokeWidth="6" />
        <circle
          cx="42"
          cy="42"
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth="6"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <div className="text-base font-semibold text-foreground">{Math.round(value)}%</div>
        <div className="text-xs font-medium" style={{ color }}>
          {label}
        </div>
      </div>
    </div>
  );
}

function DualMemoryRing({ ramPercent, swapPercent }: { ramPercent: number; swapPercent: number }) {
  const outerRadius = 30;
  const innerRadius = 21;
  const outerCircumference = 2 * Math.PI * outerRadius;
  const innerCircumference = 2 * Math.PI * innerRadius;
  const ramOffset = outerCircumference * (1 - Math.max(0, Math.min(100, ramPercent)) / 100);
  const swapOffset = innerCircumference * (1 - Math.max(0, Math.min(100, swapPercent)) / 100);

  return (
    <div className="relative h-24 w-24 shrink-0">
      <svg viewBox="0 0 84 84" className="h-full w-full -rotate-90">
        <circle cx="42" cy="42" r={outerRadius} fill="none" stroke="currentColor" strokeOpacity="0.08" strokeWidth="6" />
        <circle cx="42" cy="42" r={outerRadius} fill="none" stroke="#3b82f6" strokeWidth="6" strokeLinecap="round" strokeDasharray={outerCircumference} strokeDashoffset={ramOffset} />
        <circle cx="42" cy="42" r={innerRadius} fill="none" stroke="currentColor" strokeOpacity="0.08" strokeWidth="5" />
        <circle cx="42" cy="42" r={innerRadius} fill="none" stroke="#f59e0b" strokeWidth="5" strokeLinecap="round" strokeDasharray={innerCircumference} strokeDashoffset={swapOffset} />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <div className="text-xs font-semibold text-blue-500">RAM</div>
        <div className="text-[10px] font-medium text-amber-500">SWAP</div>
      </div>
    </div>
  );
}

function trafficUsageLabel(total: number | null, limit: number, unlimitedLabel: string) {
  if (total === null) return "—";
  if (!limit || limit <= 0) return `${formatBytes(total)} ${unlimitedLabel}`;
  return `${formatBytes(total)} / ${formatBytes(limit)}`;
}

function trafficBarPercent(total: number | null, limit: number) {
  if (total === null) return 0;
  if (!limit || limit <= 0) {
    return total > 0 ? 18 : 0;
  }
  return Math.max(0, Math.min(100, ratio(total, limit)));
}

function TrafficTotalItem({
  direction,
  total,
  icon,
  className,
}: {
  direction: string;
  total: number;
  icon: React.ReactNode;
  className: string;
}) {
  return (
    <div className={`flex items-center justify-between rounded-xl px-3 py-2 ${className}`}>
      <span className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground">
        {icon}
        {direction}
      </span>
      <div className="text-xl font-semibold leading-none text-foreground">{formatBytes(total)}</div>
    </div>
  );
}

function TrafficOverviewCard({
  total,
  limit,
  downTotal,
  upTotal,
  copy,
}: {
  total: number | null;
  limit: number;
  downTotal: number;
  upTotal: number;
  copy: {
    networkTraffic: string;
    trafficDown: string;
    trafficUp: string;
    trafficMonthly: string;
    trafficUnlimited: string;
  };
}) {
  return (
    <Card className="h-full border-border/60 bg-card/70 shadow-sm backdrop-blur">
      <CardContent className="flex h-full flex-col p-4">
        <div className="flex items-center gap-2">
          <div className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-500">
            <Network className="h-4 w-4" />
          </div>
          <div className="text-lg font-semibold text-foreground">{copy.networkTraffic}</div>
        </div>

        <div className="mt-3 grid gap-2">
          <TrafficTotalItem
            direction={copy.trafficDown}
            total={downTotal}
            icon={<ArrowDown className="h-3.5 w-3.5 text-emerald-500" />}
            className="bg-emerald-500/10"
          />
          <TrafficTotalItem
            direction={copy.trafficUp}
            total={upTotal}
            icon={<ArrowUp className="h-3.5 w-3.5 text-blue-500" />}
            className="bg-blue-500/10"
          />
        </div>

        <div className="mt-auto pt-3">
          <div className="flex items-center justify-between text-xs">
            <span className="text-muted-foreground">{copy.trafficMonthly}</span>
            <span className="font-semibold text-foreground">{trafficUsageLabel(total, limit, copy.trafficUnlimited)}</span>
          </div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-border/60">
            <div className="h-full rounded-full bg-emerald-500" style={{ width: `${trafficBarPercent(total, limit)}%` }} />
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function OverviewCard({
  icon,
  title,
  extra,
  metric,
  subMetric,
  details,
  ring,
}: {
  icon: React.ReactNode;
  title: string;
  extra?: string;
  metric: string;
  subMetric?: string;
  details?: React.ReactNode;
  ring?: React.ReactNode;
}) {
  return (
    <Card className="border-border/60 bg-card/70 shadow-sm backdrop-blur">
      <CardContent className="flex h-full flex-col items-start gap-4 p-4 sm:flex-row sm:justify-between">
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-3">
            <div className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-primary/10 text-primary">{icon}</div>
            {extra ? <div className="text-sm text-muted-foreground">{extra}</div> : null}
          </div>
          <div className="mt-3 text-lg font-semibold text-foreground">{title}</div>
          <div className="mt-4 text-3xl font-semibold leading-none text-foreground">{metric}</div>
          {subMetric ? <div className="mt-2 text-sm text-muted-foreground">{subMetric}</div> : null}
          {details ? <div className="mt-3">{details}</div> : null}
        </div>
        {ring}
      </CardContent>
    </Card>
  );
}

export function TemperatureOverviewCard({
  live,
  copy,
}: {
  live?: { temp?: number; temp_status?: string };
  copy: {
    temperature: string;
    tempStatusHint: string;
    tempMissing: string;
    tempUnsupported: string;
    tempUnavailable: string;
    tempError: string;
  };
}) {
  // Hosts without a sensor never reach the ok path; hide the whole card instead
  // of stacking status text and a hint into the metric row.
  if (!hasHostTempReading(live?.temp, live?.temp_status)) return null;
  return (
    <OverviewCard
      icon={<Thermometer className="h-4 w-4" />}
      title={copy.temperature}
      metric={formatHostTemp(live?.temp, live?.temp_status, {
        missing: copy.tempMissing,
        unsupported: copy.tempUnsupported,
        unavailable: copy.tempUnavailable,
        error: copy.tempError,
      })}
      subMetric={live?.temp_status === "ok" ? HOST_TEMP_UNIT : copy.tempStatusHint}
      ring={
        <TempBadge
          value={live?.temp}
          status={live?.temp_status}
          labels={{
            missing: copy.tempMissing,
            unsupported: copy.tempUnsupported,
            unavailable: copy.tempUnavailable,
            error: copy.tempError,
          }}
        />
      }
    />
  );
}

function DetailStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-border/60 bg-background/80 p-4">
      <div className="text-xs uppercase tracking-wide text-muted-foreground">{label}</div>
      <div className="mt-2 text-sm font-semibold text-foreground">{value}</div>
    </div>
  );
}

export function ChartPanel({
  title,
  description,
  series,
  hours,
  onHoursChange,
  ySuffix,
  fixedMax,
  fixedMin,
  loading,
  emptyText,
  hoursLabels,
  locale,
  loadingText,
}: {
  title: string;
  description: string;
  series: ChartSeries[];
  hours: HistoryHours;
  onHoursChange: (hours: HistoryHours) => void;
  ySuffix: string;
  fixedMax?: number;
  fixedMin?: number;
  loading: boolean;
  emptyText: string;
  hoursLabels: { h1: string; h6: string; h24: string };
  locale: "zh-CN" | "en-US";
  loadingText: string;
}) {
  const [hoverTime, setHoverTime] = useState<number | null>(null);
  const [lockedTime, setLockedTime] = useState<number | null>(null);
  const chartRootRef = useRef<HTMLDivElement>(null);
  // visibleSeries 必须用 useMemo（review-P1 #30）：原实现 series.filter(...) 在函数体内联，
  // 每次 render 都是新数组引用，导致下游 meta/yTicks/timeTicks 的 useMemo 永远 miss，
  // 实时推送时整个 ChartPanel 每帧都重算所有 SVG path 字符串。
  const visibleSeries = useMemo(() => series.filter((item) => item.points.length > 0).map((item) => ({ ...item, points: [...item.points].sort((a, b) => a.time - b.time) })), [series]);
  // review-2026-09-20 performance: prepare once per dataset, not per pointer event.
  const hoverTimeline = useMemo(() => visibleSeries.flatMap((item) => item.points).sort((a, b) => a.time - b.time), [visibleSeries]);
  const hoverTolerance = useMemo(() => pointTolerance(hoverTimeline), [hoverTimeline]);

  const meta = useMemo(() => {
    const allPoints = visibleSeries.flatMap((item) => item.points).filter((point) => typeof point.value === "number");
    if (allPoints.length === 0) {
      return null;
    }

    const minTime = Math.min(...visibleSeries.flatMap((item) => item.points).map((point) => point.time));
    const maxTime = Math.max(...visibleSeries.flatMap((item) => item.points).map((point) => point.time));
    const yMin = fixedMin ?? 0;
    const maxValue = fixedMax ?? roundChartMax(Math.max(...allPoints.map((point) => point.value as number)));

    return {
      minTime,
      maxTime,
      yMin,
      maxValue,
    };
  }, [fixedMax, fixedMin, visibleSeries]);

  const yTicks = useMemo(() => {
    if (!meta) return [] as number[];
    return Array.from({ length: 5 }, (_, index) => meta.maxValue - ((meta.maxValue - meta.yMin) * index) / 4);
  }, [meta]);

  const timeTicks = useMemo(() => {
    if (!meta) return [] as Array<{ value: number; label: string }>;
    if (meta.maxTime === meta.minTime) {
      return [{ value: meta.minTime, label: formatTimeLabel(meta.minTime, locale) }];
    }
    return Array.from({ length: 6 }, (_, index) => {
      const value = meta.minTime + ((meta.maxTime - meta.minTime) * index) / 5;
      return {
        value,
        label: formatTimeLabel(value, locale),
      };
    });
  }, [locale, meta]);

  const plot = { width: 920, height: 300, left: 60, right: 20, top: 12, bottom: 28 };
  const xForTime = (value: number) => {
    if (!meta || meta.maxTime === meta.minTime) return plot.left + (plot.width - plot.left - plot.right) / 2;
    return plot.left + ((value - meta.minTime) / (meta.maxTime - meta.minTime)) * (plot.width - plot.left - plot.right);
  };
  const timeForX = (x: number) => {
    if (!meta) return null;
    const plotWidth = plot.width - plot.left - plot.right;
    if (meta.maxTime === meta.minTime) return meta.minTime;
    return meta.minTime + ((Math.max(plot.left, Math.min(plot.left + plotWidth, x)) - plot.left) / plotWidth) * (meta.maxTime - meta.minTime);
  };
  const selectTimeFromClientX = (clientX: number, currentTarget: SVGSVGElement) => {
    const rect = currentTarget.getBoundingClientRect();
    const viewBoxX = ((clientX - rect.left) / rect.width) * plot.width;
    const time = timeForX(viewBoxX);
    if (time === null) return null;
    return nearestPoint(hoverTimeline, time, hoverTolerance)?.time ?? null;
  };
  const selectedTime = lockedTime ?? hoverTime;
  const tooltip = useMemo(() => {
    if (selectedTime === null || !meta) return null;
    const maxDistance = hoverTolerance;
    return {
      time: selectedTime,
      points: visibleSeries.map((item) => ({ ...item, point: nearestPoint(item.points, selectedTime, maxDistance) })),
    };
  }, [meta, selectedTime, visibleSeries, hoverTolerance]);

  useEffect(() => {
    if (lockedTime === null) return undefined;
    const closeOutside = (event: PointerEvent) => {
      if (!chartRootRef.current?.contains(event.target as Node)) {
        setLockedTime(null);
        setHoverTime(null);
      }
    };
    document.addEventListener("pointerdown", closeOutside);
    return () => document.removeEventListener("pointerdown", closeOutside);
  }, [lockedTime]);

  const formatTooltipTime = (value: number) =>
    new Date(value).toLocaleString(locale, {
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });

  function buildLinePath(points: ChartPoint[]) {
    if (!meta || points.length === 0) return "";

    const { width, height, left, right, top, bottom } = plot;
    const plotWidth = width - left - right;
    const plotHeight = height - top - bottom;

    const xForTime = (value: number) => {
      if (meta.maxTime === meta.minTime) return left + plotWidth / 2;
      return left + ((value - meta.minTime) / (meta.maxTime - meta.minTime)) * plotWidth;
    };

    // Explicit domain (may include negatives for °C). Null values break the path.
    const yForValue = makeYScaler(meta.yMin, meta.maxValue, top, plotHeight);
    return buildLinePathWithGaps(points, xForTime, yForValue);
  }

  return (
    <Card className="border-border/60 bg-card/70 shadow-sm backdrop-blur">
      <CardHeader className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <CardTitle className="text-xl">{title}</CardTitle>
          <CardDescription className="mt-2">{description}</CardDescription>
        </div>
        <div className="flex flex-wrap gap-2">
          {[
            { value: 1 as HistoryHours, label: hoursLabels.h1 },
            { value: 6 as HistoryHours, label: hoursLabels.h6 },
            { value: 24 as HistoryHours, label: hoursLabels.h24 },
          ].map((item) => (
            <Button
              key={item.value}
              variant={hours === item.value ? "secondary" : "outline"}
              size="sm"
              onClick={() => {
                setHoverTime(null);
                setLockedTime(null);
                onHoursChange(item.value);
              }}
            >
              {item.label}
            </Button>
          ))}
        </div>
      </CardHeader>
      <CardContent>
        {loading ? <div className="rounded-2xl border border-border/60 bg-background/80 px-4 py-16 text-center text-sm text-muted-foreground">{loadingText}</div> : null}
        {!loading && !meta ? <div className="rounded-2xl border border-border/60 bg-background/80 px-4 py-16 text-center text-sm text-muted-foreground">{emptyText}</div> : null}
        {!loading && meta ? (
          <div className="grid gap-4">
            <div className="flex flex-wrap items-center justify-center gap-4 text-sm text-muted-foreground">
              {visibleSeries.map((item) => (
                <div key={item.name} className="inline-flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: item.color }} />
                  <span>{item.name}</span>
                </div>
              ))}
            </div>
            <div ref={chartRootRef} className="overflow-x-auto rounded-2xl border border-border/60 bg-background/80 p-4 md:p-6">
              <div className="relative w-[920px] min-w-[720px]">
              <svg
                viewBox="0 0 920 300"
                className="w-full max-w-none text-muted-foreground"
                onPointerMove={(event) => {
                  if (lockedTime !== null || event.pointerType !== "mouse") return;
                  setHoverTime(selectTimeFromClientX(event.clientX, event.currentTarget));
                }}
                onPointerLeave={() => {
                  if (lockedTime === null) setHoverTime(null);
                }}
                onClick={(event) => {
                  const nextTime = selectTimeFromClientX(event.clientX, event.currentTarget);
                  if (lockedTime !== null) {
                    setLockedTime(null);
                    setHoverTime(null);
                  } else if (nextTime !== null) {
                    setLockedTime(nextTime);
                  }
                }}
              >
                {yTicks.map((tick) => {
                  const y = makeYScaler(meta.yMin, meta.maxValue, 12, 300 - 12 - 28)(tick);
                  return (
                    <g key={tick}>
                      <line x1="60" x2="900" y1={y} y2={y} stroke="currentColor" strokeOpacity="0.12" />
                      <text x="0" y={y + 4} fontSize="12" fill="currentColor">
                        {tick.toFixed(tick < 10 ? 1 : 0)}{ySuffix}
                      </text>
                    </g>
                  );
                })}
                {timeTicks.map((tick) => {
                  const x = meta.maxTime === meta.minTime ? 60 + (920 - 60 - 20) / 2 : 60 + ((tick.value - meta.minTime) / (meta.maxTime - meta.minTime)) * (920 - 60 - 20);
                  return (
                    <text key={tick.value} x={x} y="292" textAnchor="middle" fontSize="12" fill="currentColor">
                      {tick.label}
                    </text>
                  );
                })}
                {visibleSeries.map((item) => (
                  <path
                    key={item.name}
                    d={buildLinePath(item.points)}
                    fill="none"
                    stroke={item.color}
                    strokeWidth="2.25"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                ))}
                {tooltip?.points.map((item) => {
                  if (!item.point || typeof item.point.value !== "number") return null;
                  const plotHeight = plot.height - plot.top - plot.bottom;
                  const y = makeYScaler(meta.yMin, meta.maxValue, plot.top, plotHeight)(item.point.value);
                  return <circle key={item.name} cx={xForTime(item.point.time)} cy={y} r="4" fill={item.color} stroke="var(--card)" strokeWidth="2" />;
                })}
                {tooltip ? <line x1={xForTime(tooltip.time)} x2={xForTime(tooltip.time)} y1={plot.top} y2={plot.height - plot.bottom} stroke="currentColor" strokeOpacity="0.45" strokeDasharray="4 4" /> : null}
                <rect x={plot.left} y={plot.top} width={plot.width - plot.left - plot.right} height={plot.height - plot.top - plot.bottom} fill="transparent" />
              </svg>
              {tooltip ? (
                <div
                  className="pointer-events-none absolute top-3 z-10 w-52 -translate-x-1/2 rounded-xl border border-border/70 bg-card/95 p-3 text-xs shadow-xl backdrop-blur"
                  style={{ left: `${Math.max(112, Math.min(808, xForTime(tooltip.time)))}px` }}
                >
                  <div className="font-medium text-foreground">{formatTooltipTime(tooltip.time)}</div>
                  <div className="mt-2 grid gap-1.5">
                    {tooltip.points.map((item) => (
                      <div key={item.name} className="grid gap-0.5">
                        <div className="flex items-center justify-between gap-3">
                          <span className="inline-flex min-w-0 items-center gap-1.5 text-muted-foreground"><span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: item.color }} />{item.name}</span>
                          <span className="font-mono font-semibold text-foreground">
                            {item.point && typeof item.point.value === "number"
                              ? ySuffix === HOST_TEMP_UNIT
                                ? formatTempPointValue(item.point.value)
                                : `${item.point.value.toFixed(item.point.value < 10 ? 2 : 1)}${ySuffix}`
                              : "—"}
                          </span>
                        </div>
                        {item.point && item.point.time !== tooltip.time ? <div className="pl-3.5 text-[10px] text-muted-foreground">{formatTooltipTime(item.point.time)}</div> : null}
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}
              </div>
            </div>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}

export function NodeDetailPage() {
  const { t } = useLang();
  const navigate = useNavigate();
  const { uuid } = useParams();
  const { call, connectionState } = useRpc();
  // review-2026-08-12: 侧边服务器列表必须基于全量快照，不能用当前节点的单机快照
  // 推断其他节点离线。
  const { nodes, liveData, loading, error, liveReady, liveFresh } = useHomeNodes();
  const [historyHours, setHistoryHours] = useState<HistoryHours>(1);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [historyRecords, setHistoryRecords] = useState<HistoryRecord[]>([]);

  const copy = {
    chooseNode: t("nodeDetail.chooseNode"),
    loadingTitle: t("nodeDetail.loading.title"),
    loadingDesc: t("nodeDetail.loading.desc"),
    nodeNotFound: t("nodeDetail.nodeNotFound"),
    loadHistoryFailed: t("nodeDetail.loadHistoryFailed"),
    serverList: t("nodeDetail.serverList"),
    clickSwitchNode: t("nodeDetail.clickSwitchNode"),
    backHome: t("nodeDetail.backHome"),
    online: t("nodeDetail.online"),
    offline: t("nodeDetail.offline"),
    unknown: t("nodeDetail.unknown"),
    billing: t("nodeDetail.billing"),
    free: t("nodeDetail.free"),
    expiry: t("nodeDetail.expiry"),
    notSet: t("nodeDetail.notSet"),
    expiredAgo: t("nodeDetail.expiredAgo"),
    expireIn: t("nodeDetail.expireIn"),
    cpu: t("nodeDetail.cpu"),
    cores: t("nodeDetail.cores"),
    usage: t("nodeDetail.usage"),
    memory: t("nodeDetail.memory"),
    disk: t("nodeDetail.disk"),
    load: t("nodeDetail.load"),
    temperature: t("nodeDetail.temperature"),
    tempChartDesc: t("nodeDetail.tempChartDesc"),
    tempStatusHint: t("temp.status.hint"),
    tempMissing: t("temp.status.missing"),
    tempUnsupported: t("temp.status.unsupported"),
    tempUnavailable: t("temp.status.unavailable"),
    tempError: t("temp.status.error"),
    loadDetail: t("nodeDetail.loadDetail"),
    loadDesc: t("nodeDetail.loadDesc"),
    noLoad: t("nodeDetail.noLoad"),
    bandwidth: t("nodeDetail.bandwidth"),
    bandwidthDesc: t("nodeDetail.bandwidthDesc"),
    noBandwidth: t("nodeDetail.noBandwidth"),
    nodeInfo: t("nodeDetail.nodeInfo"),
    nodeInfoDesc: t("nodeDetail.nodeInfoDesc"),
    os: t("nodeDetail.os"),
    arch: t("nodeDetail.arch"),
    virtualization: t("nodeDetail.virtualization"),
    cpuModel: t("nodeDetail.cpuModel"),
    gpu: t("nodeDetail.gpu"),
    kernel: t("nodeDetail.kernel"),
    totalMemory: t("nodeDetail.totalMemory"),
    totalDisk: t("nodeDetail.totalDisk"),
    uptime: t("nodeDetail.uptime"),
    process: t("nodeDetail.process"),
    connections: t("nodeDetail.connections"),
    updatedAt: t("nodeDetail.updatedAt"),
    ramSeries: t("nodeDetail.ramSeries"),
    downSeries: t("nodeDetail.downSeries"),
    upSeries: t("nodeDetail.upSeries"),
    loadingChart: t("nodeDetail.loadingChart"),
    networkTraffic: t("nodeDetail.networkTraffic"),
    trafficMonthly: t("nodeDetail.trafficMonthly"),
    trafficDown: t("nodeDetail.trafficDown"),
    trafficUp: t("nodeDetail.trafficUp"),
    trafficUnlimited: t("nodeDetail.trafficUnlimited"),
    ungrouped: t("home.table.ungrouped"),
    expiredAgoReplaced: t("nodeDetail.expiredAgo"),
    expireInReplaced: t("nodeDetail.expireIn"),
    hoursH1: t("nodeDetail.hours.h1"),
    hoursH6: t("nodeDetail.hours.h6"),
    hoursH24: t("nodeDetail.hours.h24"),
  };

  const node = useMemo(() => nodes.find((item) => item.uuid === uuid), [nodes, uuid]);
  const live = uuid ? liveData.data[uuid] : undefined;
  // Push and HTTP fallback snapshots have the same authority. Connection state
  // selects the transport; freshness decides whether status is displayable.
  // review-2026-08-16 P2-16
  // review-2026-11-30 P2-22: when WS is connected and 0 nodes are online, no agent pushes are
  // expected, so keep offline nodes as "offline" instead of flipping them to "unknown".
  const statusReady =
    liveReady &&
    (liveFresh || (connectionState === RPC2ConnectionState.CONNECTED && liveData.online.length === 0));
  const currentStatus = uuid ? getNodeStatus(uuid, statusReady, liveData) : "unknown";
  const groupedNodes = useMemo(() => getGroupedNodes(nodes, liveData.online, t), [t, liveData.online, nodes]);


  useEffect(() => {
    return deferEffectTask(() => {
      if (!uuid) {
        setHistoryRecords([]);
        return;
      }

      let cancelled = false;
      setHistoryLoading(true);
      setHistoryError(null);

      void call<{ uuid: string; type: string; hours: number; maxCount: number }, HistoryResponse>(
        "common:getRecords",
        {
          uuid,
          type: "load",
          hours: historyHours,
          maxCount: 180,
        },
        { idempotent: true },
      )
        .then((result) => {
          if (cancelled) return;
          const entries = result?.records?.[uuid] ?? Object.values(result?.records ?? {})[0] ?? [];
          setHistoryRecords(Array.isArray(entries) ? entries : []);
        })
        .catch((cause) => {
          if (cancelled) return;
          setHistoryError(cause instanceof Error ? cause.message : copy.loadHistoryFailed);
          setHistoryRecords([]);
        })
        .finally(() => {
          if (!cancelled) setHistoryLoading(false);
        });

      return () => { cancelled = true; };
    });
  }, [call, copy.loadHistoryFailed, historyHours, uuid]);

  const memoryUsagePercent = node?.mem_total ? ratio(live?.ram.used ?? 0, node.mem_total) : 0;
  const swapUsagePercent = node?.swap_total ? ratio(live?.swap.used ?? 0, node.swap_total) : 0;
  const diskUsagePercent = node?.disk_total ? ratio(live?.disk.used ?? 0, node.disk_total) : 0;
  const expiryDays = node ? getDaysUntilExpire(node.expired_at) : null;

  const latestHistory = historyRecords[historyRecords.length - 1];
  const totalTrafficUp = live?.network.totalUp ?? latestHistory?.net_total_up ?? 0;
  const totalTrafficDown = live?.network.totalDown ?? latestHistory?.net_total_down ?? 0;
  // review-2026-10-23 R08/R09: raw history cannot establish monthly usage
  // without a cycle baseline. Keep totals visible while awaiting a snapshot.
  const quotaTraffic = live
    ? trafficQuotaUsage(live.network, node?.traffic_limit_type)
    : node?.traffic_reset_type && node.traffic_reset_type !== "none"
      ? null
      : trafficQuotaUsage({ totalUp: totalTrafficUp, totalDown: totalTrafficDown }, node?.traffic_limit_type);
  const trafficLimit = node?.traffic_limit ?? 0;
  const totalConnections = (live?.connections.tcp ?? latestHistory?.connections ?? 0) + (live?.connections.udp ?? latestHistory?.connections_udp ?? 0);

  // CPU/RAM/SWAP stay on the percentage load chart. Host temperature is a
  // separate °C chart so it is never scaled/clamped as 0–100%.
  const loadSeries = useMemo<ChartSeries[]>(() => {
    const points = historyRecords
      .map((record) => {
        const time = new Date(record.time).getTime();
        return {
          time,
          label: record.time,
          cpu: Number(record.cpu ?? 0),
          ram: ratio(Number(record.ram ?? 0), Number(record.ram_total ?? 0)),
          swap: ratio(Number(record.swap ?? 0), Number(record.swap_total ?? 0)),
        };
      })
      .filter((record) => Number.isFinite(record.time));

    return [
      { name: "CPU", color: "#3b82f6", points: points.map((item) => ({ time: item.time, label: item.label, value: item.cpu })) },
      { name: copy.ramSeries, color: "#a855f7", points: points.map((item) => ({ time: item.time, label: item.label, value: item.ram })) },
      { name: "SWAP", color: "#f97316", points: points.map((item) => ({ time: item.time, label: item.label, value: item.swap })) },
    ];
  }, [copy.ramSeries, historyRecords]);

  const temperatureSeries = useMemo<ChartSeries[]>(
    () => [buildTemperatureSeries(historyRecords, copy.temperature)],
    [copy.temperature, historyRecords],
  );
  const hasTemperaturePoints = useMemo(
    () => temperatureSeries.some((item) => item.points.some((point) => point.value !== null)),
    [temperatureSeries],
  );

  const bandwidthSeries = useMemo<ChartSeries[]>(() => {
    const points = historyRecords
      .map((record) => {
        const time = new Date(record.time).getTime();
        return {
          time,
          label: record.time,
          down: (Number(record.net_in ?? 0) * 8) / 1000 / 1000,
          up: (Number(record.net_out ?? 0) * 8) / 1000 / 1000,
        };
      })
      .filter((record) => Number.isFinite(record.time));

    return [
      { name: copy.downSeries, color: "#10b981", points: points.map((item) => ({ time: item.time, label: item.label, value: item.down })) },
      { name: copy.upSeries, color: "#3b82f6", points: points.map((item) => ({ time: item.time, label: item.label, value: item.up })) },
    ];
  }, [copy.downSeries, copy.upSeries, historyRecords]);

  if (!uuid) {
    return (
      <Card className="border-border/60 bg-card/70 shadow-sm backdrop-blur">
        <CardContent className="px-6 py-12 text-sm text-muted-foreground">{copy.chooseNode}</CardContent>
      </Card>
    );
  }

  if (loading && !node) {
    return <LoadingView title={copy.loadingTitle} description={copy.loadingDesc} />;
  }

  if (!node) {
    return (
      <Card className="border-border/60 bg-card/70 shadow-sm backdrop-blur">
        <CardContent className="px-6 py-12 text-sm text-muted-foreground">{copy.nodeNotFound}</CardContent>
      </Card>
    );
  }

  const currentNode: NodeBasicInfo = node;

  return (
    <div className="grid gap-6">
      <Card className="border-border/60 bg-card/70 shadow-sm backdrop-blur lg:hidden">
        <CardHeader>
          <CardTitle className="text-lg">{copy.serverList}</CardTitle>
          <CardDescription>{copy.clickSwitchNode}</CardDescription>
        </CardHeader>
        <CardContent>
          <details className="group">
            <summary className="flex cursor-pointer list-none items-center justify-between rounded-2xl border border-border/60 bg-background/80 px-4 py-3 text-sm font-medium text-foreground">
              <span className="truncate">{currentNode.name || currentNode.uuid}</span>
              <ChevronDown className="h-4 w-4 text-muted-foreground transition-transform group-open:rotate-180" />
            </summary>
            <div className="mt-4 max-h-[50vh] overflow-y-auto">
              <div className="grid gap-4">
                {groupedNodes.map((group) => (
                  <div key={group.group} className="grid gap-2">
                    <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{group.group}</div>
                    <div className="grid gap-1">
                      {group.nodes.map((entry) => {
                        const isCurrent = entry.uuid === uuid;
                        const entryStatus = getNodeStatus(entry.uuid, statusReady, liveData);
                        return (
                          <button
                            key={entry.uuid}
                            className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm transition-colors ${isCurrent ? "bg-primary/10 text-primary" : "hover:bg-accent hover:text-accent-foreground"}`}
                            type="button"
                            onClick={() => navigate(`/instance/${entry.uuid}`)}
                          >
                            <span className={`h-2.5 w-2.5 rounded-full ${nodeStatusDotClass(entryStatus)}`} title={copy[entryStatus]} />
                            <span className="truncate">{entry.name || entry.uuid}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </details>
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-[260px_minmax(0,1fr)]">
        <Card className="hidden border-border/60 bg-card/70 shadow-sm backdrop-blur lg:sticky lg:top-24 lg:block lg:h-fit">
        <CardHeader>
          <CardTitle className="text-lg">{copy.serverList}</CardTitle>
          <CardDescription>{copy.clickSwitchNode}</CardDescription>
        </CardHeader>
        <CardContent className="max-h-[70vh] overflow-y-auto">
          <div className="grid gap-4">
            {groupedNodes.map((group) => (
              <div key={group.group} className="grid gap-2">
                <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{group.group}</div>
                <div className="grid gap-1">
                  {group.nodes.map((entry) => {
                    const isCurrent = entry.uuid === uuid;
                    const entryStatus = getNodeStatus(entry.uuid, statusReady, liveData);
                    return (
                      <button
                        key={entry.uuid}
                        className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm transition-colors ${isCurrent ? "bg-primary/10 text-primary" : "hover:bg-accent hover:text-accent-foreground"}`}
                        type="button"
                        onClick={() => navigate(`/instance/${entry.uuid}`)}
                      >
                        <span className={`h-2.5 w-2.5 rounded-full ${nodeStatusDotClass(entryStatus)}`} title={copy[entryStatus]} />
                        <span className="truncate">{entry.name || entry.uuid}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </CardContent>
        </Card>

        <div className="grid gap-6">
        <Card className="border-border/60 bg-card/70 shadow-sm backdrop-blur">
          <CardContent className="p-6">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
              <div>
                <div className="flex flex-wrap items-center gap-3">
                  <Button variant="outline" size="sm" onClick={() => navigate("/")}>
                    <ArrowLeft className="h-4 w-4" />
                    {copy.backHome}
                  </Button>
                  <Badge
                    variant={currentStatus === "offline" ? "destructive" : "secondary"}
                    className={currentStatus === "online" ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" : currentStatus === "unknown" ? "bg-muted text-muted-foreground" : ""}
                  >
                    {copy[currentStatus]}
                  </Badge>
                  <Badge variant="outline">{currentNode.region || "🌐"}</Badge>
                </div>
                <div className="mt-4 text-3xl font-semibold tracking-tight text-foreground">{currentNode.name || currentNode.uuid}</div>
                <div className="mt-2 text-sm text-muted-foreground">{currentNode.public_remark?.trim() || currentNode.uuid}</div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2 lg:min-w-[320px] xl:min-w-[380px]">
                <DetailStat label={copy.billing} value={currentNode.price > 0 ? `${currentNode.currency || "$"}${currentNode.price.toFixed(2)} / ${formatBillingCycle(currentNode.billing_cycle, t)}` : copy.free} />
                <DetailStat label={copy.expiry} value={expiryDays === null ? copy.notSet : expiryDays < 0 ? copy.expiredAgo.replace("{d}", String(Math.abs(expiryDays))) : copy.expireIn.replace("{d}", String(expiryDays))} />
              </div>
            </div>
            {error ? <div className="mt-4 rounded-2xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">{error}</div> : null}
            {historyError ? <div className="mt-4 rounded-2xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">{historyError}</div> : null}
          </CardContent>
        </Card>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          <OverviewCard
            icon={<Cpu className="h-4 w-4" />}
            title={copy.cpu}
            extra={`${currentNode.cpu_cores || 0} ${copy.cores}`}
            metric={`${(live?.cpu.usage ?? 0).toFixed(0)}%`}
            subMetric={copy.usage}
            ring={<ProgressRing percent={live?.cpu.usage ?? 0} color="#3b82f6" label="CPU" />}
          />
          <OverviewCard
            icon={<Activity className="h-4 w-4" />}
            title={copy.memory}
            metric={`${memoryUsagePercent.toFixed(0)}%`}
            details={
              <div className="space-y-2 text-sm">
                <div>
                  <div className="text-muted-foreground">RAM</div>
                  <div className="text-muted-foreground">{formatBytes(live?.ram.used ?? 0)} / {formatBytes(currentNode.mem_total)}</div>
                </div>
                <div>
                  <div className="text-muted-foreground">Swap</div>
                  <div className="text-muted-foreground">{formatBytes(live?.swap.used ?? 0)} / {formatBytes(currentNode.swap_total)}</div>
                </div>
              </div>
            }
            ring={<DualMemoryRing ramPercent={memoryUsagePercent} swapPercent={swapUsagePercent} />}
          />
          <OverviewCard
            icon={<HardDrive className="h-4 w-4" />}
            title={copy.disk}
            metric={`${diskUsagePercent.toFixed(0)}%`}
            subMetric={`${formatBytes(live?.disk.used ?? 0)} / ${formatBytes(currentNode.disk_total)}`}
            details={<div className="text-sm text-muted-foreground">{copy.load} {Number(live?.load.load1 ?? 0).toFixed(2)}</div>}
            ring={<ProgressRing percent={diskUsagePercent} color="#f59e0b" label="DISK" />}
          />
          <TemperatureOverviewCard live={live} copy={copy} />
          <TrafficOverviewCard
            total={quotaTraffic}
            limit={trafficLimit}
            downTotal={totalTrafficDown}
            upTotal={totalTrafficUp}
            copy={{
              networkTraffic: copy.networkTraffic,
              trafficDown: copy.trafficDown,
              trafficUp: copy.trafficUp,
              trafficMonthly: copy.trafficMonthly,
              trafficUnlimited: copy.trafficUnlimited,
            }}
          />
        </div>

        <ChartPanel
          key={`load-${uuid}-${historyHours}`}
          title={copy.loadDetail}
          description={copy.loadDesc}
          series={loadSeries}
          hours={historyHours}
          onHoursChange={setHistoryHours}
          ySuffix="%"
          fixedMax={100}
          loading={historyLoading}
          emptyText={copy.noLoad}
          hoursLabels={{ h1: copy.hoursH1, h6: copy.hoursH6, h24: copy.hoursH24 }}
          locale={t("common.locale") === "zh" ? "zh-CN" : "en-US"}
          loadingText={copy.loadingChart}
        />

        {hasTemperaturePoints ? (
          <ChartPanel
            key={`temp-${uuid}-${historyHours}`}
            title={copy.temperature}
            description={copy.tempChartDesc}
            series={temperatureSeries}
            hours={historyHours}
            onHoursChange={setHistoryHours}
            ySuffix={HOST_TEMP_UNIT}
            fixedMin={HOST_TEMP_Y_MIN}
            fixedMax={HOST_TEMP_Y_MAX}
            loading={historyLoading}
            emptyText={copy.tempMissing}
            hoursLabels={{ h1: copy.hoursH1, h6: copy.hoursH6, h24: copy.hoursH24 }}
            locale={t("common.locale") === "zh" ? "zh-CN" : "en-US"}
            loadingText={copy.loadingChart}
          />
        ) : null}

        <ChartPanel
          key={`bandwidth-${uuid}-${historyHours}`}
          title={copy.bandwidth}
          description={copy.bandwidthDesc}
          series={bandwidthSeries}
          hours={historyHours}
          onHoursChange={setHistoryHours}
          ySuffix="Mbps"
          loading={historyLoading}
          emptyText={copy.noBandwidth}
          hoursLabels={{ h1: copy.hoursH1, h6: copy.hoursH6, h24: copy.hoursH24 }}
          locale={t("common.locale") === "zh" ? "zh-CN" : "en-US"}
          loadingText={copy.loadingChart}
        />

        <Card className="border-border/60 bg-card/70 shadow-sm backdrop-blur">
          <CardHeader>
            <CardTitle className="text-xl">{copy.nodeInfo}</CardTitle>
            <CardDescription>{copy.nodeInfoDesc}</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              <DetailStat label={copy.os} value={currentNode.os || "Unknown"} />
              <DetailStat label={copy.arch} value={currentNode.arch || "Unknown"} />
              <DetailStat label={copy.virtualization} value={currentNode.virtualization || "Unknown"} />
              <DetailStat label={copy.cpuModel} value={`${currentNode.cpu_name || "Unknown"}${currentNode.cpu_cores > 0 ? ` (x${currentNode.cpu_cores})` : ""}`} />
              <DetailStat label={copy.gpu} value={currentNode.gpu_name || "Unknown"} />
              <DetailStat label={copy.kernel} value={currentNode.kernel_version || "Unknown"} />
              <DetailStat label={copy.totalMemory} value={formatBytes(currentNode.mem_total)} />
              <DetailStat label={copy.totalDisk} value={formatBytes(currentNode.disk_total)} />
              <DetailStat label={copy.uptime} value={formatUptime(live?.uptime ?? 0)} />
              <DetailStat label={copy.process} value={String(live?.process ?? latestHistory?.process ?? 0)} />
              <DetailStat label={copy.connections} value={String(totalConnections)} />
              <DetailStat label={copy.updatedAt} value={formatDateTime((live?.updated_at as string | number | undefined) || latestHistory?.time || currentNode.updated_at, t)} />
            </div>
          </CardContent>
        </Card>
      </div>
      </div>
    </div>
  );
}
