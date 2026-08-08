import { useMemo, useState } from "react";

import { useLang } from "@/shared/i18n/LangProvider";
import { cn } from "@/shared/utils/cn";
import {
  buildHeatBuckets,
  buildLatencySeries,
  buildLinePath,
  getCurrentLatency,
  getLatencyChartMax,
  percentile,
  type LatencyChartMode,
  type LatencySeries,
  type PingRecord,
  type PingTaskSummary,
} from "../utils/latencyChart";

type NetworkQualityChartProps = {
  mode: LatencyChartMode;
  tasks: PingTaskSummary[];
  records: PingRecord[];
  hours: number;
};

type TimeWindow = {
  start: number;
  end: number;
};

const SERIES_STYLES = [
  { text: "text-blue-500", dot: "bg-blue-500" },
  { text: "text-rose-500", dot: "bg-rose-500" },
  { text: "text-emerald-500", dot: "bg-emerald-500" },
] as const;

function formatLatency(value: number | null): string {
  return value === null ? "--" : Math.round(value).toString();
}

function formatTime(value: number): string {
  return new Intl.DateTimeFormat(undefined, { hour: "2-digit", minute: "2-digit" }).format(value);
}

function currentPointPosition(series: LatencySeries, width: number, height: number, maxValue: number, timeWindow: TimeWindow) {
  const latest = series.points.at(-1);
  const current = getCurrentLatency(series, timeWindow.end);
  if (!latest || current === null) return null;
  const x = ((latest.time - timeWindow.start) / Math.max(1, timeWindow.end - timeWindow.start)) * width;
  const y = height - (Math.max(0, Math.min(current, maxValue)) / maxValue) * height;
  return { x: Math.max(0, Math.min(width, x)), y };
}

function TimeLabels({ timeWindow, className }: { timeWindow: TimeWindow; className?: string }) {
  return (
    <div className={cn("mt-2 flex justify-between text-[10px] tabular-nums text-muted-foreground", className)}>
      <span>{formatTime(timeWindow.start)}</span>
      <span>{formatTime(timeWindow.start + (timeWindow.end - timeWindow.start) / 2)}</span>
      <span>{formatTime(timeWindow.end)}</span>
    </div>
  );
}

function TracksChart({ series, maxValue, timeWindow }: { series: LatencySeries[]; maxValue: number; timeWindow: TimeWindow }) {
  return (
    <div>
      {series.map((item, index) => {
        const style = SERIES_STYLES[index];
        const current = getCurrentLatency(item, timeWindow.end);
        const currentPosition = currentPointPosition(item, 760, 58, maxValue, timeWindow);
        return (
          <div key={item.id} className="grid min-h-24 grid-cols-[72px_minmax(0,1fr)_52px] items-center gap-3 border-b border-border/40 py-2 last:border-b-0 sm:grid-cols-[110px_minmax(0,1fr)_70px]">
            <div className="flex min-w-0 items-center gap-2 text-xs font-medium text-foreground sm:text-sm">
              <span className={cn("h-2 w-2 shrink-0 rounded-full", style.dot)} />
              <span className="truncate" title={item.name}>{item.name}</span>
            </div>
            <svg viewBox="0 0 760 64" className={cn("h-16 w-full overflow-visible", style.text)} role="img" aria-label={`${item.name}: ${formatLatency(current)}ms`}>
              {[0, 0.5, 1].map((ratio) => <line key={ratio} x1="0" x2="760" y1={ratio * 58} y2={ratio * 58} stroke="currentColor" strokeOpacity="0.1" />)}
              <path d={buildLinePath(item.points, 760, 58, maxValue, timeWindow.start, timeWindow.end, Math.max(1, item.summary.interval) * 2_500)} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
              {currentPosition ? <circle cx={currentPosition.x} cy={currentPosition.y} r="3.5" fill="currentColor" /> : null}
            </svg>
            <span className="text-right font-mono text-sm font-semibold tabular-nums text-foreground sm:text-base">{formatLatency(current)}<span className="ml-1 text-[10px] font-normal text-muted-foreground">ms</span></span>
          </div>
        );
      })}
      <TimeLabels timeWindow={timeWindow} className="ml-[87px] mr-[64px] sm:ml-[125px] sm:mr-[85px]" />
    </div>
  );
}

function SharedChart({ series, maxValue, timeWindow, ariaLabel }: { series: LatencySeries[]; maxValue: number; timeWindow: TimeWindow; ariaLabel: string }) {
  const width = 900;
  const height = 260;
  const plotLeft = 48;
  const plotRight = 890;
  const plotTop = 10;
  const plotBottom = 232;
  const plotWidth = plotRight - plotLeft;
  const plotHeight = plotBottom - plotTop;

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-x-5 gap-y-2">
        {series.map((item, index) => (
          <div key={item.id} className="flex min-w-0 items-center gap-2 text-xs sm:text-sm">
            <span className={cn("h-2.5 w-2.5 shrink-0 rounded-full", SERIES_STYLES[index].dot)} />
            <span className="max-w-32 truncate text-muted-foreground" title={item.name}>{item.name}</span>
            <span className="font-mono font-semibold tabular-nums text-foreground">{formatLatency(getCurrentLatency(item, timeWindow.end))}ms</span>
          </div>
        ))}
      </div>
      <svg viewBox={`0 0 ${width} ${height}`} className="h-auto min-h-44 w-full text-muted-foreground" role="img" aria-label={ariaLabel}>
        {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
          const y = plotTop + ratio * plotHeight;
          return (
            <g key={ratio}>
              <line x1={plotLeft} x2={plotRight} y1={y} y2={y} stroke="currentColor" strokeOpacity="0.12" />
              <text x="0" y={y + 4} fill="currentColor" fontSize="11">{Math.round(maxValue * (1 - ratio))}ms</text>
            </g>
          );
        })}
        {series.map((item, index) => {
          const position = currentPointPosition(item, plotWidth, plotHeight, maxValue, timeWindow);
          return (
            <g key={item.id} className={SERIES_STYLES[index].text} transform={`translate(${plotLeft} ${plotTop})`}>
              <path d={buildLinePath(item.points, plotWidth, plotHeight, maxValue, timeWindow.start, timeWindow.end, Math.max(1, item.summary.interval) * 2_500)} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
              {position ? <circle cx={position.x} cy={position.y} r="3.5" fill="currentColor" /> : null}
            </g>
          );
        })}
        <text x={plotLeft} y="255" fill="currentColor" fontSize="11">{formatTime(timeWindow.start)}</text>
        <text x={(plotLeft + plotRight) / 2} y="255" textAnchor="middle" fill="currentColor" fontSize="11">{formatTime(timeWindow.start + (timeWindow.end - timeWindow.start) / 2)}</text>
        <text x={plotRight} y="255" textAnchor="end" fill="currentColor" fontSize="11">{formatTime(timeWindow.end)}</text>
      </svg>
    </div>
  );
}

function heatClass(value: number | null): string {
  if (value === null) return "bg-muted";
  if (value < 0) return "bg-red-500/80";
  if (value < 80) return "bg-emerald-500/50";
  if (value < 150) return "bg-amber-500/65";
  return "bg-red-500/75";
}

function HeatChart({ series, timeWindow }: { series: LatencySeries[]; timeWindow: TimeWindow }) {
  return (
    <div>
      {series.map((item, index) => {
        const buckets = buildHeatBuckets(item.points, 24, timeWindow.start, timeWindow.end);
        return (
          <div key={item.id} className="grid min-h-20 grid-cols-[72px_minmax(0,1fr)_52px] items-center gap-3 border-b border-border/40 py-2 last:border-b-0 sm:grid-cols-[110px_minmax(0,1fr)_70px]">
            <div className="flex min-w-0 items-center gap-2 text-xs font-medium text-foreground sm:text-sm">
              <span className={cn("h-2 w-2 shrink-0 rounded-full", SERIES_STYLES[index].dot)} />
              <span className="truncate" title={item.name}>{item.name}</span>
            </div>
            <div className="grid h-9 grid-cols-[repeat(24,minmax(2px,1fr))] gap-0.5 sm:h-11 sm:gap-1" role="img" aria-label={`${item.name}: ${formatLatency(getCurrentLatency(item, timeWindow.end))}ms`}>
              {buckets.map((value, bucketIndex) => <span key={bucketIndex} className={cn("min-w-0 rounded-[2px]", heatClass(value))} title={value === null ? "--" : value < 0 ? "loss" : `${Math.round(value)}ms`} />)}
            </div>
            <span className="text-right font-mono text-sm font-semibold tabular-nums text-foreground sm:text-base">{formatLatency(getCurrentLatency(item, timeWindow.end))}<span className="ml-1 text-[10px] font-normal text-muted-foreground">ms</span></span>
          </div>
        );
      })}
      <TimeLabels timeWindow={timeWindow} className="ml-[87px] mr-[64px] sm:ml-[125px] sm:mr-[85px]" />
    </div>
  );
}

function RangeChart({ series, maxValue }: { series: LatencySeries[]; maxValue: number }) {
  return (
    <div>
      {series.map((item, index) => {
        const values = item.points.flatMap((point) => point.value === null ? [] : [point.value]);
        const p50 = percentile(values, 0.5) ?? 0;
        const p95 = percentile(values, 0.95) ?? p50;
        const current = getCurrentLatency(item);
        const left = Math.min((p50 / maxValue) * 100, 100);
        const right = Math.min((p95 / maxValue) * 100, 100);
        const marker = current === null ? 0 : Math.min((current / maxValue) * 100, 100);

        return (
          <div key={item.id} className="grid min-h-24 grid-cols-[72px_minmax(0,1fr)_52px] items-center gap-3 border-b border-border/40 py-3 last:border-b-0 sm:grid-cols-[110px_minmax(0,1fr)_70px]">
            <div className="flex min-w-0 items-center gap-2 text-xs font-medium text-foreground sm:text-sm">
              <span className={cn("h-2 w-2 shrink-0 rounded-full", SERIES_STYLES[index].dot)} />
              <span className="truncate" title={item.name}>{item.name}</span>
            </div>
            <div>
              <div className="relative flex h-2.5 overflow-visible rounded-full bg-muted">
                <span className="h-full w-[40%] rounded-l-full bg-emerald-500/25" />
                <span className="h-full w-[35%] bg-amber-500/25" />
                <span className="h-full flex-1 rounded-r-full bg-red-500/25" />
                <span className={cn("absolute top-0 h-full rounded-full opacity-70", SERIES_STYLES[index].dot)} style={{ left: `${left}%`, width: `${Math.max(1.5, right - left)}%` }} />
                {current === null ? null : <span className={cn("absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-card shadow-sm", SERIES_STYLES[index].dot)} style={{ left: `${marker}%` }} />}
              </div>
              <div className="mt-2 flex justify-between font-mono text-[10px] tabular-nums text-muted-foreground"><span>P50 {Math.round(p50)}ms</span><span>P95 {Math.round(p95)}ms</span></div>
            </div>
            <span className="text-right font-mono text-sm font-semibold tabular-nums text-foreground sm:text-base">{formatLatency(current)}<span className="ml-1 text-[10px] font-normal text-muted-foreground">ms</span></span>
          </div>
        );
      })}
      <div className="ml-[87px] mr-[64px] mt-2 flex justify-between text-[10px] tabular-nums text-muted-foreground sm:ml-[125px] sm:mr-[85px]"><span>0</span><span>{Math.round(maxValue * 0.4)}</span><span>{Math.round(maxValue * 0.75)}</span><span>{maxValue}ms</span></div>
    </div>
  );
}

export function NetworkQualityChart({ mode, tasks, records, hours }: NetworkQualityChartProps) {
  const { t } = useLang();
  const [fallbackEnd] = useState(() => Date.now());
  const series = useMemo(() => buildLatencySeries(tasks, records, 3), [records, tasks]);
  const maxValue = useMemo(() => getLatencyChartMax(series), [series]);
  const timeWindow = useMemo<TimeWindow>(() => {
    const latestTime = Math.max(0, ...series.flatMap((item) => item.points.map((point) => point.time)));
    const end = latestTime || fallbackEnd;
    return { start: end - hours * 60 * 60 * 1_000, end };
  }, [fallbackEnd, hours, series]);

  if (series.length === 0) {
    return <div className="flex min-h-48 items-center justify-center px-5 text-center text-sm text-muted-foreground">{t("home.card.noPingData")}</div>;
  }
  if (mode === "shared") return <SharedChart series={series} maxValue={maxValue} timeWindow={timeWindow} ariaLabel={t("home.card.chartAriaLabel")} />;
  if (mode === "heat") return <HeatChart series={series} timeWindow={timeWindow} />;
  if (mode === "range") return <RangeChart series={series} maxValue={maxValue} />;
  return <TracksChart series={series} maxValue={maxValue} timeWindow={timeWindow} />;
}
