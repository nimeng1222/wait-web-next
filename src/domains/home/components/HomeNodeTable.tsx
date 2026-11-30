import { memo, useEffect, useMemo, useState, type ReactNode } from "react";
import { Link } from "react-router";
import { ArrowUpDown } from "lucide-react";
import type { LiveData, LiveDataRecord, NodeBasicInfo } from "../types";
import { trafficQuotaUsage } from "../utils/traffic";
import { formatBytes, formatSpeed, formatUptime } from "@/shared/utils/format";
import { Card, CardContent } from "@/shared/ui/Card";
import { cn } from "@/shared/utils/cn";
import { useLang } from "@/shared/i18n/LangProvider";

type HomeNodeTableProps = {
  nodes: NodeBasicInfo[];
  liveData: LiveData;
};

type BarTone = "blue" | "violet" | "emerald" | "amber" | "red";
type BillingHealth = "green" | "yellow" | "red";

const toneFill: Record<BarTone, string> = {
  blue: "from-primary/12 to-primary/30",
  violet: "from-violet-500/12 to-violet-500/30",
  emerald: "from-emerald-500/12 to-emerald-500/30",
  amber: "from-amber-500/18 to-amber-500/36",
  red: "from-destructive/18 to-destructive/36",
};

const toneEdge: Record<BarTone, string> = {
  blue: "bg-primary",
  violet: "bg-violet-500",
  emerald: "bg-emerald-500",
  amber: "bg-amber-500",
  red: "bg-destructive",
};

const healthTone: Record<BillingHealth, BarTone> = {
  green: "emerald",
  yellow: "amber",
  red: "red",
};

function usageTone(percent: number, base: BarTone): BarTone {
  if (percent >= 85) return "red";
  if (percent >= 65) return "amber";
  return base;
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

function MetricBar({
  percent,
  tone,
  left,
  right,
  className,
}: {
  percent: number;
  tone: BarTone;
  left: ReactNode;
  right?: ReactNode;
  className?: string;
}) {
  const width = Math.max(0, Math.min(100, percent));
  return (
    <div className={cn("relative h-6 min-w-[124px] overflow-hidden rounded-md border border-border/50 bg-secondary/50", className)}>
      <div
        className={cn("absolute inset-y-0 left-0 bg-gradient-to-r transition-[width] duration-500 ease-out", toneFill[tone])}
        style={{ width: `${width}%` }}
      />
      <div
        className={cn("absolute inset-y-0 w-[2px] transition-[left] duration-500 ease-out", toneEdge[tone])}
        style={{ left: `calc(${width}% - 1px)` }}
      />
      <div className="relative flex h-full items-center justify-between gap-2 px-2">
        <span className="truncate font-mono text-[11px] leading-none text-foreground/85">{left}</span>
        {right !== undefined ? (
          <span className="shrink-0 font-mono text-[11px] font-semibold leading-none tabular-nums text-foreground">
            {right}
          </span>
        ) : null}
      </div>
    </div>
  );
}

// review-2026-11-30 N16: memoized row component so a single node's live update
// does not rebuild every row in the table.
type HomeNodeTableRowCopy = {
  online: string;
  offline: string;
  day: string;
  free: string;
  expired: string;
};

type HomeNodeTableRowProps = {
  node: NodeBasicInfo;
  record: LiveDataRecord | undefined;
  online: boolean;
  renderedAt: number;
  copy: HomeNodeTableRowCopy;
};

const HomeNodeTableRow = memo(function HomeNodeTableRow({
  node,
  record,
  online,
  renderedAt,
  copy,
}: HomeNodeTableRowProps) {
  const trafficUsed = record ? trafficQuotaUsage(record.network, node.traffic_limit_type) : 0;
  const trafficPercent = node.traffic_limit > 0 ? (trafficUsed / Math.max(node.traffic_limit, 1)) * 100 : 0;
  const memPercent = record && node.mem_total > 0 ? (record.ram.used / node.mem_total) * 100 : 0;
  const diskPercent = record && node.disk_total > 0 ? (record.disk.used / node.disk_total) * 100 : 0;
  const cpuUsage = record?.cpu.usage ?? 0;
  const billingCycle = node.billing_cycle || 30;
  const daysLeft = node.expired_at ? Math.ceil((new Date(node.expired_at).getTime() - renderedAt) / (1000 * 60 * 60 * 24)) : 0;
  const remainingPercent = billingCycle === -1 ? 100 : Math.max(0, Math.min(100, (daysLeft / Math.max(billingCycle, 1)) * 100));
  const billingHealth = getBillingHealth(daysLeft, billingCycle);

  return (
    <tr className="border-t border-border/50 transition-colors hover:bg-accent/50">
      <td className="px-4 py-2.5">
        <div className="flex items-center gap-2">
          <span className={cn("h-2 w-2 shrink-0 rounded-full", online ? "bg-emerald-500" : "bg-destructive/80")} />
          <span>{node.region || "🌐"}</span>
          <Link className="font-semibold text-foreground transition-colors hover:text-primary" to={`/instance/${node.uuid}`}>
            {node.name || node.uuid.slice(0, 8)}
          </Link>
        </div>
      </td>
      <td className="px-3 py-2.5 text-xs text-muted-foreground">{node.group || node.region || "-"}</td>
      <td className="px-3 py-2.5">
        <span
          className={cn(
            "inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium",
            online
              ? "border-emerald-500/25 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
              : "border-destructive/30 bg-destructive/12 text-destructive",
          )}
        >
          {online ? copy.online : copy.offline}
        </span>
      </td>
      <td className="px-3 py-2.5">
        {record ? (
          <MetricBar className="min-w-[96px]" percent={cpuUsage} tone={usageTone(cpuUsage, "blue")} left="CPU" right={`${cpuUsage.toFixed(1)}%`} />
        ) : (
          <span className="font-mono text-xs text-muted-foreground">—</span>
        )}
      </td>
      <td className="px-3 py-2.5">
        {record ? (
          <MetricBar
            className="min-w-[172px]"
            percent={memPercent}
            tone={usageTone(memPercent, "violet")}
            left={`${formatBytes(record.ram.used)} / ${formatBytes(node.mem_total)}`}
            right={`${memPercent.toFixed(0)}%`}
          />
        ) : (
          <span className="font-mono text-xs text-muted-foreground">{formatBytes(node.mem_total)}</span>
        )}
      </td>
      <td className="px-3 py-2.5">
        {record ? (
          <MetricBar
            className="min-w-[172px]"
            percent={diskPercent}
            tone={usageTone(diskPercent, "emerald")}
            left={`${formatBytes(record.disk.used)} / ${formatBytes(node.disk_total)}`}
            right={`${diskPercent.toFixed(0)}%`}
          />
        ) : (
          <span className="font-mono text-xs text-muted-foreground">{formatBytes(node.disk_total)}</span>
        )}
      </td>
      <td className="px-3 py-2.5 font-mono text-xs tabular-nums">
        {record ? (
          <span>
            <span className="text-emerald-600 dark:text-emerald-400">↑ {formatSpeed(record.network.up)}</span>
            <span className="mx-1 text-muted-foreground/45">·</span>
            <span className="text-primary">↓ {formatSpeed(record.network.down)}</span>
          </span>
        ) : (
          "—"
        )}
      </td>
      <td className="px-3 py-2.5 font-mono text-xs tabular-nums">
        {record ? (
          node.traffic_limit > 0 ? (
            <MetricBar
              className="min-w-[150px]"
              percent={trafficPercent}
              tone={usageTone(trafficPercent, "amber")}
              left={`${formatBytes(trafficUsed)} / ${formatBytes(node.traffic_limit)}`}
              right={`${trafficPercent.toFixed(0)}%`}
            />
          ) : (
            formatBytes(trafficUsed)
          )
        ) : (
          "—"
        )}
      </td>
      <td className="px-3 py-2.5 font-mono text-xs tabular-nums">
        {node.price > 0 ? `${node.currency || "$"}${node.price}` : copy.free}
      </td>
      <td className="px-3 py-2.5">
        {node.expired_at ? (
          <MetricBar
            className="min-w-[126px]"
            percent={remainingPercent}
            tone={healthTone[billingHealth]}
            left={daysLeft > 0 ? `${Math.round(remainingPercent)}%` : undefined}
            right={daysLeft > 0 ? `${daysLeft} ${copy.day}` : copy.expired}
          />
        ) : (
          <span className="font-mono text-xs text-muted-foreground">—</span>
        )}
      </td>
      <td className="px-4 py-2.5 font-mono text-xs tabular-nums text-muted-foreground">
        {record ? formatUptime(record.uptime) : "—"}
      </td>
    </tr>
  );
});
HomeNodeTableRow.displayName = "HomeNodeTableRow";

function HomeNodeTableComponent({ nodes, liveData }: HomeNodeTableProps) {
  const { t } = useLang();
  const onlineSet = useMemo(() => new Set(liveData.online), [liveData.online]);
  const [renderedAt, setRenderedAt] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setRenderedAt(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);
  const copy = useMemo(
    () => ({
      tableView: t("home.table.title"),
      node: t("home.table.node"),
      region: t("home.table.region"),
      status: t("home.table.status"),
      memory: t("home.table.memory"),
      disk: t("home.table.disk"),
      speed: t("home.table.speed"),
      traffic: t("home.table.traffic"),
      billing: t("home.table.billing"),
      expiry: t("home.table.expiry"),
      uptime: t("home.table.uptime"),
    }),
    [t],
  );
  const rowCopy = useMemo<HomeNodeTableRowCopy>(
    () => ({
      online: t("home.table.online"),
      offline: t("home.table.offline"),
      day: t("home.table.day"),
      free: t("home.card.free"),
      expired: t("home.card.expired"),
    }),
    [t],
  );

  return (
    <Card className="overflow-hidden border-border/85 bg-card">
      <CardContent className="p-0">
        <div className="flex items-center justify-between border-b border-border/60 px-4 py-3">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
            <ArrowUpDown className="h-3.5 w-3.5 text-primary" />
            {copy.tableView}
          </div>
          <span className="font-mono text-xs tabular-nums text-muted-foreground">{nodes.length}</span>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-[1260px] w-full border-collapse whitespace-nowrap text-sm">
            <thead className="wm-surface-subtle text-left text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
              <tr>
                <th className="px-4 py-2.5">{copy.node}</th>
                <th className="px-3 py-2.5">{copy.region}</th>
                <th className="px-3 py-2.5">{copy.status}</th>
                <th className="px-3 py-2.5">CPU</th>
                <th className="px-3 py-2.5">{copy.memory}</th>
                <th className="px-3 py-2.5">{copy.disk}</th>
                <th className="px-3 py-2.5">{copy.speed}</th>
                <th className="px-3 py-2.5">{copy.traffic}</th>
                <th className="px-3 py-2.5">{copy.billing}</th>
                <th className="px-3 py-2.5">{copy.expiry}</th>
                <th className="px-4 py-2.5">{copy.uptime}</th>
              </tr>
            </thead>
            <tbody>
              {nodes.map((node) => (
                <HomeNodeTableRow
                  key={node.uuid}
                  node={node}
                  record={liveData.data[node.uuid]}
                  online={onlineSet.has(node.uuid)}
                  renderedAt={renderedAt}
                  copy={rowCopy}
                />
              ))}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  );
}

export const HomeNodeTable = memo(HomeNodeTableComponent);
HomeNodeTable.displayName = "HomeNodeTable";
