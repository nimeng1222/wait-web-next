import { memo, useEffect, useMemo, useRef, useState } from "react";

import { useLang } from "@/shared/i18n/LangProvider";
import { cn } from "@/shared/utils/cn";
import {
  buildHeatBuckets,
  buildLatencySeries,
  buildLinePath,
  getCurrentLatency,
  getLatencyChartMax,
  getNetworkQuality,
  percentile,
  type LatencyChartMode,
  type LatencySeries,
  type NetworkQuality,
  type PingResponse,
} from "../utils/latencyChart";
import { loadNodeLatency } from "../utils/latencyApi";

type HomeNodeLatencyProps = {
  nodeUuid: string;
  online: boolean;
  mode: LatencyChartMode;
};

const SERIES_STYLES = [
  { text: "text-blue-500", dot: "bg-blue-500" },
  { text: "text-rose-500", dot: "bg-rose-500" },
  { text: "text-emerald-500", dot: "bg-emerald-500" },
] as const;

function formatLatencyValue(value: number | null): string {
  return value === null ? "—" : String(Math.round(value));
}

type TimeWindow = {
  start: number;
  end: number;
};

function currentPointPosition(series: LatencySeries, width: number, height: number, maxValue: number, timeWindow: TimeWindow) {
  const latest = series.points.at(-1);
  const current = getCurrentLatency(series, timeWindow.end);
  if (!latest || current === null) return null;
  const x = ((latest.time - timeWindow.start) / Math.max(1, timeWindow.end - timeWindow.start)) * width;
  const y = height - (Math.max(0, Math.min(current, maxValue)) / maxValue) * height;
  return { x: Math.max(0, Math.min(width, x)), y };
}

function TracksChart({ series, maxValue, timeWindow }: { series: LatencySeries[]; maxValue: number; timeWindow: TimeWindow }) {
  return (
    <div>
      {series.map((item, index) => {
        const style = SERIES_STYLES[index];
        const current = getCurrentLatency(item, timeWindow.end);
        const currentPosition = currentPointPosition(item, 240, 28, maxValue, timeWindow);
        const gapThreshold = Math.max(1, item.summary.interval) * 2_500;
        return (
          <div key={item.id} className="grid min-h-10 grid-cols-[64px_minmax(0,1fr)_42px] items-center gap-2 border-b border-border/30 last:border-b-0">
            <div className="flex min-w-0 items-center gap-1.5 text-[10px] font-medium text-foreground">
              <span className={cn("h-1.5 w-1.5 shrink-0 rounded-full", style.dot)} />
              <span className="truncate" title={item.name}>{item.name}</span>
            </div>
            <svg viewBox="0 0 240 32" className={cn("h-8 w-full overflow-visible", style.text)} role="img" aria-label={`${item.name}: ${formatLatencyValue(current)}ms`}>
              <line x1="0" x2="240" y1="28" y2="28" stroke="currentColor" strokeOpacity="0.12" />
              <path d={buildLinePath(item.points, 240, 28, maxValue, timeWindow.start, timeWindow.end, gapThreshold)} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              {currentPosition ? <circle cx={currentPosition.x} cy={currentPosition.y} r="2.75" fill="currentColor" /> : null}
            </svg>
            <span className="text-right font-mono text-[11px] font-semibold tabular-nums text-foreground">{formatLatencyValue(current)}<span className="ml-0.5 text-[9px] font-normal text-muted-foreground">ms</span></span>
          </div>
        );
      })}
    </div>
  );
}

function SharedChart({ series, maxValue, timeWindow, ariaLabel }: { series: LatencySeries[]; maxValue: number; timeWindow: TimeWindow; ariaLabel: string }) {
  const width = 300;
  const height = 84;
  const plotHeight = 66;

  return (
    <div>
      <div className="mb-1.5 flex flex-wrap items-center gap-x-3 gap-y-1">
        {series.map((item, index) => (
          <div key={item.id} className="flex min-w-0 items-center gap-1.5 text-[10px]">
            <span className={cn("h-1.5 w-1.5 shrink-0 rounded-full", SERIES_STYLES[index].dot)} />
            <span className="max-w-20 truncate text-muted-foreground" title={item.name}>{item.name}</span>
            <span className="font-mono font-semibold tabular-nums text-foreground">{formatLatencyValue(getCurrentLatency(item, timeWindow.end))}ms</span>
          </div>
        ))}
      </div>
      <svg viewBox={`0 0 ${width} ${height}`} className="h-[84px] w-full" role="img" aria-label={ariaLabel}>
        {[0, 0.5, 1].map((ratio) => {
          const y = ratio * plotHeight;
          return <line key={ratio} x1="0" x2={width} y1={y} y2={y} stroke="currentColor" strokeOpacity="0.09" />;
        })}
        {series.map((item, index) => {
          const currentPosition = currentPointPosition(item, width, plotHeight, maxValue, timeWindow);
          return (
            <g key={item.id} className={SERIES_STYLES[index].text}>
              <path
                d={buildLinePath(item.points, width, plotHeight, maxValue, timeWindow.start, timeWindow.end, Math.max(1, item.summary.interval) * 2_500)}
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {currentPosition ? <circle cx={currentPosition.x} cy={currentPosition.y} r="2.5" fill="currentColor" /> : null}
            </g>
          );
        })}
        <text x="0" y="82" fill="currentColor" fillOpacity="0.55" fontSize="9">-1h</text>
        <text x="150" y="82" textAnchor="middle" fill="currentColor" fillOpacity="0.55" fontSize="9">-30m</text>
        <text x="300" y="82" textAnchor="end" fill="currentColor" fillOpacity="0.55" fontSize="9">now</text>
      </svg>
    </div>
  );
}

function heatClass(value: number | null): string {
  if (value === null) return "bg-muted";
  if (value < 0) return "bg-red-500/80";
  if (value < 80) return "bg-emerald-500/45";
  if (value < 150) return "bg-amber-500/60";
  return "bg-red-500/70";
}

function HeatChart({ series, timeWindow }: { series: LatencySeries[]; timeWindow: TimeWindow }) {
  return (
    <div>
      {series.map((item, index) => {
        const buckets = buildHeatBuckets(item.points, 14, timeWindow.start, timeWindow.end);
        return (
          <div key={item.id} className="grid min-h-10 grid-cols-[64px_minmax(0,1fr)_42px] items-center gap-2 border-b border-border/30 last:border-b-0">
            <div className="flex min-w-0 items-center gap-1.5 text-[10px] font-medium text-foreground">
              <span className={cn("h-1.5 w-1.5 shrink-0 rounded-full", SERIES_STYLES[index].dot)} />
              <span className="truncate" title={item.name}>{item.name}</span>
            </div>
            <div className="grid h-5 grid-cols-[repeat(14,minmax(3px,1fr))] gap-0.5" role="img" aria-label={`${item.name}: ${formatLatencyValue(getCurrentLatency(item, timeWindow.end))}ms`}>
              {buckets.map((value, bucketIndex) => (
                <span key={bucketIndex} className={cn("min-w-0 rounded-[2px]", heatClass(value))} />
              ))}
            </div>
            <span className="text-right font-mono text-[11px] font-semibold tabular-nums text-foreground">{formatLatencyValue(getCurrentLatency(item, timeWindow.end))}<span className="ml-0.5 text-[9px] font-normal text-muted-foreground">ms</span></span>
          </div>
        );
      })}
      <div className="ml-[72px] mr-[50px] mt-1 flex justify-between text-[9px] text-muted-foreground"><span>-1h</span><span>-30m</span><span>now</span></div>
    </div>
  );
}

function RangeChart({ series, maxValue, timeWindow }: { series: LatencySeries[]; maxValue: number; timeWindow: TimeWindow }) {
  return (
    <div>
      {series.map((item, index) => {
        const values = item.points.flatMap((point) => point.value === null ? [] : [point.value]);
        const p50 = percentile(values, 0.5) ?? 0;
        const p95 = percentile(values, 0.95) ?? p50;
        const current = getCurrentLatency(item, timeWindow.end);
        const left = Math.min((p50 / maxValue) * 100, 100);
        const right = Math.min((p95 / maxValue) * 100, 100);
        const marker = current === null ? 0 : Math.min((current / maxValue) * 100, 100);

        return (
          <div key={item.id} className="grid min-h-10 grid-cols-[64px_minmax(0,1fr)_42px] items-center gap-2 border-b border-border/30 py-1 last:border-b-0">
            <div className="flex min-w-0 items-center gap-1.5 text-[10px] font-medium text-foreground">
              <span className={cn("h-1.5 w-1.5 shrink-0 rounded-full", SERIES_STYLES[index].dot)} />
              <span className="truncate" title={item.name}>{item.name}</span>
            </div>
            <div>
              <div className="relative flex h-1.5 overflow-visible rounded-full bg-muted">
                <span className="h-full w-[40%] rounded-l-full bg-emerald-500/20" />
                <span className="h-full w-[35%] bg-amber-500/20" />
                <span className="h-full flex-1 rounded-r-full bg-red-500/20" />
                <span className={cn("absolute top-0 h-full rounded-full opacity-60", SERIES_STYLES[index].dot)} style={{ left: `${left}%`, width: `${Math.max(1.5, right - left)}%` }} />
                {current === null ? null : <span className={cn("absolute top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-card", SERIES_STYLES[index].dot)} style={{ left: `${marker}%` }} />}
              </div>
              <div className="mt-1 flex justify-between font-mono text-[8px] tabular-nums text-muted-foreground"><span>P50 {Math.round(p50)}</span><span>P95 {Math.round(p95)}</span></div>
            </div>
            <span className="text-right font-mono text-[11px] font-semibold tabular-nums text-foreground">{formatLatencyValue(current)}<span className="ml-0.5 text-[9px] font-normal text-muted-foreground">ms</span></span>
          </div>
        );
      })}
      <div className="ml-[72px] mr-[50px] mt-1 flex justify-between text-[9px] text-muted-foreground"><span>0</span><span>{Math.round(maxValue * 0.4)}</span><span>{Math.round(maxValue * 0.75)}</span><span>{maxValue}ms</span></div>
    </div>
  );
}

function renderChart(mode: LatencyChartMode, series: LatencySeries[], maxValue: number, timeWindow: TimeWindow, ariaLabel: string) {
  if (mode === "shared") return <SharedChart series={series} maxValue={maxValue} timeWindow={timeWindow} ariaLabel={ariaLabel} />;
  if (mode === "heat") return <HeatChart series={series} timeWindow={timeWindow} />;
  if (mode === "range") return <RangeChart series={series} maxValue={maxValue} timeWindow={timeWindow} />;
  return <TracksChart series={series} maxValue={maxValue} timeWindow={timeWindow} />;
}

const QUALITY_STYLES: Record<NetworkQuality, string> = {
  excellent: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
  stable: "bg-blue-500/10 text-blue-600 dark:text-blue-400",
  degraded: "bg-amber-500/10 text-amber-600 dark:text-amber-400",
  outage: "bg-red-500/10 text-red-600 dark:text-red-400",
  unknown: "bg-muted text-muted-foreground",
};

function HomeNodeLatencyComponent({ nodeUuid, online, mode }: HomeNodeLatencyProps) {
  const { t } = useLang();
  const containerRef = useRef<HTMLDivElement>(null);
  const hasSuccessfulResponseRef = useRef(false);
  const [isNearViewport, setIsNearViewport] = useState(false);
  const [loading, setLoading] = useState(false);
  const [response, setResponse] = useState<PingResponse>({});
  const [loadError, setLoadError] = useState(false);
  const [windowEnd, setWindowEnd] = useState(() => Date.now());

  useEffect(() => {
    if (!online) return;
    const element = containerRef.current;
    if (!element || typeof IntersectionObserver === "undefined") {
      setIsNearViewport(true);
      return;
    }

    // review-2026-08-08: Fetch card charts only near the viewport to bound fan-out on large dashboards.
    const observer = new IntersectionObserver(
      (entries) => {
        setIsNearViewport(entries.some((entry) => entry.isIntersecting));
      },
      { rootMargin: "240px" },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [online]);

  useEffect(() => {
    if (!online || !isNearViewport) return;
    const controller = new AbortController();
    let cancelled = false;
    let inFlight = false;

    const load = async (showLoading: boolean) => {
      if (inFlight) return;
      inFlight = true;
      if (showLoading) setLoading(true);
      setLoadError(false);
      try {
        const payload = await loadNodeLatency(nodeUuid, controller.signal);
        if (!cancelled) {
          hasSuccessfulResponseRef.current = true;
          setResponse(payload);
          setWindowEnd(Date.now());
        }
      } catch (cause) {
        if (!cancelled && !hasSuccessfulResponseRef.current && (cause as { name?: string })?.name !== "AbortError") {
          setLoadError(true);
        }
      } finally {
        inFlight = false;
        if (!cancelled && showLoading) setLoading(false);
      }
    };

    void load(true);
    const refreshTimer = window.setInterval(() => void load(false), 60_000);
    return () => {
      cancelled = true;
      controller.abort();
      window.clearInterval(refreshTimer);
    };
  }, [isNearViewport, nodeUuid, online]);

  const series = useMemo(
    () => buildLatencySeries(Array.isArray(response.tasks) ? response.tasks : [], Array.isArray(response.records) ? response.records : []),
    [response.records, response.tasks],
  );
  const maxValue = useMemo(() => getLatencyChartMax(series), [series]);
  const quality = useMemo(() => getNetworkQuality(series, windowEnd), [series, windowEnd]);
  const timeWindow = useMemo(() => ({ start: windowEnd - 60 * 60 * 1_000, end: windowEnd }), [windowEnd]);
  const hasConfiguredTasks = Array.isArray(response.tasks) && response.tasks.length > 0;

  return (
    <div ref={containerRef} className="mt-2 border-t border-border/30 pt-2">
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <span className="text-[11px] font-medium text-foreground">{t("home.card.latencyTitle")}</span>
        <span className="flex items-center gap-1.5 text-[9px] text-muted-foreground">
          {series.length > 0 ? <span className={cn("rounded-full px-1.5 py-0.5 font-medium", QUALITY_STYLES[quality])}>{t(`home.card.latencyQuality.${quality}`)}</span> : null}
          <span>1h · {t(`home.controls.latency.${mode}`)}</span>
        </span>
      </div>
      {!online || !isNearViewport || loading ? (
        <div className="flex h-[122px] items-center justify-center text-[10px] text-muted-foreground">{online ? t("home.card.latencyLoading") : t("home.card.latencyNoData")}</div>
      ) : loadError ? (
        <div className="flex h-[122px] items-center justify-center px-4 text-center text-[10px] text-destructive">{t("home.card.latencyLoadFailed")}</div>
      ) : series.length > 0 ? (
        renderChart(mode, series, maxValue, timeWindow, t("home.card.latencyComparisonAria"))
      ) : (
        <div className="flex h-[122px] items-center justify-center px-4 text-center text-[10px] text-muted-foreground">{t(hasConfiguredTasks ? "home.card.latencyNoSamples" : "home.card.latencyNotConfigured")}</div>
      )}
    </div>
  );
}

export const HomeNodeLatency = memo(HomeNodeLatencyComponent);

HomeNodeLatency.displayName = "HomeNodeLatency";
