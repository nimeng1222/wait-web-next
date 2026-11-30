import { memo, Suspense, useState } from "react";
import { Link } from "react-router";
import { Activity, ArrowUpRight, Cpu, HardDrive, MemoryStick, Network, Thermometer } from "lucide-react";

import type { LiveDataRecord, NodeBasicInfo } from "../types";
import { formatHostTemp, hasHostTempReading, liveRecordsEqual } from "../utils/liveData";
import { trafficQuotaUsage } from "../utils/traffic";
import { normalizeCurrency, toCNY, type RateMap } from "@/shared/utils/fxRate";
import { formatBytes, formatSpeed, formatUptime } from "@/shared/utils/format";
import { getOSImage } from "@/shared/utils/os";
import { cn } from "@/shared/utils/cn";
import { useLang } from "@/shared/i18n/LangProvider";
import { lazyPage } from "@/app/router/lazyPage";

type BillingHealth = "green" | "yellow" | "red";
type HomeNodeCardProps = {
  basic: NodeBasicInfo;
  live?: LiveDataRecord;
  online: boolean;
  rates?: RateMap;
};

const NetworkQualityModal = lazyPage(() => import("./NetworkQualityModal"), "NetworkQualityModal");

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
  if (status === "red") return "bg-destructive/12 text-destructive";
  if (status === "yellow") return "bg-amber-500/12 text-amber-600 dark:text-amber-400";
  return "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400";
}

function formatCurrencyValue(value: number, currency: string): string {
  if (!Number.isFinite(value)) return `${currency}0`;
  const rounded = value < 100 ? value.toFixed(2) : value.toFixed(1);
  return `${currency}${rounded.replace(/\.0$/, "")}`;
}

function formatCNYValue(value: number | null): string {
  if (value === null) return "--";
  if (!Number.isFinite(value) || value <= 0) return "--";
  const rounded = value < 100 ? value.toFixed(2) : value.toFixed(1);
  return `¥${rounded.replace(/\.0$/, "")}`;
}

function metricBarColor(value: number, fallback: string) {
  if (value >= 85) return "bg-destructive";
  if (value >= 65) return "bg-amber-500";
  return fallback;
}

function TelemetryMetric({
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
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[11px] font-medium tracking-wide text-muted-foreground">
          {icon}
          <span>{label}</span>
        </div>
        <span className="font-mono text-xs font-semibold tabular-nums text-foreground">{value}</span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-secondary">
        <div
          className={cn(
            "h-full rounded-full transition-[width] duration-500 ease-out",
            metricBarColor(percentage, barColor),
          )}
          style={{ width: `${Math.max(0, Math.min(percentage, 100))}%` }}
        />
      </div>
      {subValue ? (
        <div className="truncate font-mono text-[10px] tabular-nums text-muted-foreground">{subValue}</div>
      ) : null}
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
    prevBasic.traffic_limit_type === nextBasic.traffic_limit_type &&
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
  const highLoad = online && (cpuUsage >= 85 || memoryUsagePercent >= 85);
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
  const trafficUsed = trafficQuotaUsage(liveData.network, basic.traffic_limit_type);
  const trafficPercent = basic.traffic_limit > 0 ? (trafficUsed / Math.max(basic.traffic_limit, 1)) * 100 : 0;

  return (
    <>
      <article
        className={cn(
          "wm-card-interactive group relative flex flex-col overflow-hidden rounded-2xl border bg-card",
          online
            ? highLoad
              ? "border-amber-500/45 hover:border-amber-500/70"
              : "border-border/85 hover:border-primary/45"
            : "border-border/60 opacity-85",
        )}
      >
        {/* Top status signal bar */}
        <div
          className={cn(
            "h-[2px] w-full",
            !online
              ? "bg-muted-foreground/30"
              : highLoad
                ? "bg-gradient-to-r from-amber-500 via-destructive to-amber-500/50"
                : "bg-gradient-to-r from-emerald-500 via-primary to-primary/30",
          )}
        />

        <div className="flex flex-1 flex-col p-3.5">
          {/* Header Row: Node Identity + Actions */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <span
                className={cn(
                  "h-2 w-2 shrink-0 rounded-full",
                  online ? "bg-emerald-500 wm-pulse-dot text-emerald-500" : "bg-destructive/80",
                )}
                title={online ? t("home.table.online") : t("home.table.offline")}
              />
              <span className="text-base leading-none">{basic.region || "🌐"}</span>
              <Link
                to={`/instance/${basic.uuid}`}
                className="truncate text-[14px] font-semibold tracking-tight text-foreground transition-colors hover:text-primary"
              >
                {basic.name || basic.uuid}
              </Link>
              {!online ? (
                <span className="shrink-0 rounded-md border border-destructive/30 bg-destructive/12 px-1.5 py-0.5 text-[10px] font-semibold text-destructive">
                  {t("home.table.offline")}
                </span>
              ) : null}
            </div>

            <div className="flex shrink-0 items-center gap-1">
              <img src={osImage} alt={basic.os} className="mr-0.5 h-3.5 w-3.5 opacity-85" loading="lazy" />
              <button
                type="button"
                onClick={() => setShowQualityModal(true)}
                onPointerEnter={() => void NetworkQualityModal.preload().catch(() => undefined)}
                onFocus={() => void NetworkQualityModal.preload().catch(() => undefined)}
                onTouchStart={() => void NetworkQualityModal.preload().catch(() => undefined)}
                className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-border/80 bg-secondary/50 text-muted-foreground transition-colors hover:border-primary/40 hover:bg-accent hover:text-primary"
                aria-label={t("home.card.networkQualityBtn")}
                title={t("home.card.networkQualityBtn")}
              >
                <Activity className="h-3.5 w-3.5" />
              </button>
              <Link
                to={`/instance/${basic.uuid}`}
                className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-border/80 bg-secondary/50 text-muted-foreground transition-colors hover:border-primary/40 hover:bg-accent hover:text-primary"
                aria-label={t("home.card.detailBtn")}
                title={t("home.card.detailBtn")}
              >
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>

          {live?.message ? (
            <div className="mt-2 rounded-lg border border-destructive/30 bg-destructive/10 px-2.5 py-1 text-[11px] text-destructive">
              {live.message}
            </div>
          ) : null}

          {/* Primary Telemetry Grid */}
          <div className={cn("mt-3 grid grid-cols-2 gap-x-3.5 gap-y-2.5", !online && "opacity-55")}>
            <TelemetryMetric
              label="CPU"
              value={`${cpuUsage.toFixed(1)}%`}
              subValue={basic.cpu_cores > 0 ? `${basic.cpu_cores}C · L ${Number(liveData.load.load1 ?? 0).toFixed(2)}` : undefined}
              percentage={cpuUsage}
              icon={<Cpu className="h-3 w-3 text-primary" />}
              barColor="bg-primary"
            />
            <TelemetryMetric
              label="MEM"
              value={`${memoryUsagePercent.toFixed(1)}%`}
              subValue={`${formatBytes(liveData.ram.used)} / ${formatBytes(basic.mem_total || 0)}`}
              percentage={memoryUsagePercent}
              icon={<MemoryStick className="h-3 w-3 text-violet-500" />}
              barColor="bg-violet-500"
            />
            <TelemetryMetric
              label="DISK"
              value={`${diskUsagePercent.toFixed(1)}%`}
              subValue={`${formatBytes(liveData.disk.used)} / ${formatBytes(basic.disk_total || 0)}`}
              percentage={diskUsagePercent}
              icon={<HardDrive className="h-3 w-3 text-emerald-500" />}
              barColor="bg-emerald-500"
            />
            <TelemetryMetric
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
            {hasHostTempReading(liveData.temp, liveData.temp_status) ? (
              <div className="col-span-2">
                <TelemetryMetric
                  label={t("home.card.temp")}
                  value={formatHostTemp(liveData.temp, liveData.temp_status, {
                    missing: t("temp.status.missing"),
                    unsupported: t("temp.status.unsupported"),
                    unavailable: t("temp.status.unavailable"),
                    error: t("temp.status.error"),
                  })}
                  subValue={liveData.temp_status === "ok" ? undefined : t("temp.status.hint")}
                  percentage={
                    liveData.temp_status === "ok" && typeof liveData.temp === "number"
                      ? Math.min(Math.max(liveData.temp, 0), 100)
                      : 0
                  }
                  icon={<Thermometer className="h-3 w-3 text-rose-500" />}
                  barColor="bg-rose-500"
                />
              </div>
            ) : null}
          </div>

          {/* Realtime Network Throughput Strip */}
          <div className={cn("mt-auto pt-3", !online && "opacity-55")}>
          <div className="flex items-center justify-between gap-2 border-t border-border/60 pt-2.5 text-[11px]">
            <span className="inline-flex items-center gap-1.5 font-mono tabular-nums">
              <Network className="h-3 w-3 text-muted-foreground" />
              <span className="text-emerald-600 dark:text-emerald-400">↑ {formatSpeed(liveData.network.up)}</span>
              <span className="text-muted-foreground/45">·</span>
              <span className="text-primary">↓ {formatSpeed(liveData.network.down)}</span>
            </span>
            {liveData.uptime > 0 ? (
              <span className="truncate font-mono text-[10px] tabular-nums text-muted-foreground">
                {formatUptime(liveData.uptime)}
              </span>
            ) : null}
          </div>
          </div>

          {/* Compact Recessed Billing Footer */}
          <div className="wm-surface-subtle mt-2.5 rounded-xl border border-border/60 px-2.5 py-2">
            <div className="flex items-center justify-between gap-2 text-[11px]">
              <div className="flex min-w-0 items-center gap-1.5">
                <span className="font-semibold tabular-nums text-foreground">
                  {basic.price <= 0
                    ? t("home.card.free")
                    : `${formatCurrencyValue(basic.price, basic.currency || "$")}/${billingLabel}`}
                </span>
                {basic.price > 0 ? (
                  <span className="font-mono text-[10px] font-medium tabular-nums text-muted-foreground">
                    · {t("home.card.remainingValue")} {formatCNYValue(remainingValueCNY)}
                  </span>
                ) : null}
              </div>
              <span className={cn("shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-semibold", getBillingStatusColor(billingHealth))}>
                {daysLeft > 0 ? t("home.card.daysLeft", { d: String(daysLeft) }) : getBillingStatusLabel(billingHealth, t)}
              </span>
            </div>
            <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-secondary">
              <div
                className={cn(
                  "h-full rounded-full transition-[width] duration-500",
                  billingHealth === "green"
                    ? "bg-emerald-500"
                    : billingHealth === "yellow"
                      ? "bg-amber-500"
                      : "bg-destructive",
                )}
                style={{ width: `${Math.max(0, Math.min(100, periodProgressBase * 100))}%` }}
              />
            </div>
          </div>
        </div>
      </article>

      {showQualityModal ? (
        <Suspense fallback={<div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-sm" aria-busy="true" />}>
          <NetworkQualityModal
            nodeUuid={basic.uuid}
            nodeName={basic.name || basic.uuid}
            onClose={() => setShowQualityModal(false)}
          />
        </Suspense>
      ) : null}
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
