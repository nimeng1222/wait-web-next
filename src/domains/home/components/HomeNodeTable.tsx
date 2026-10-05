import { memo, useEffect, useMemo, useState, type ReactNode } from "react";
import { Link } from "react-router";
import { ArrowUpDown } from "lucide-react";
import type { LiveData, NodeBasicInfo } from "../types";
import { formatBytes, formatSpeed, formatUptime } from "@/shared/utils/format";
import { Card, CardContent } from "@/shared/ui/Card";
import { Badge } from "@/shared/ui/Badge";
import { cn } from "@/shared/utils/cn";
import { useLang } from "@/shared/i18n/LangProvider";

type HomeNodeTableProps = {
  nodes: NodeBasicInfo[];
  liveData: LiveData;
};

type BarTone = "blue" | "violet" | "emerald" | "amber" | "red";
type BillingHealth = "green" | "yellow" | "red";

const toneFill: Record<BarTone, string> = {
  blue: "from-blue-500/15 to-blue-500/35",
  violet: "from-violet-500/15 to-violet-500/35",
  emerald: "from-emerald-500/15 to-emerald-500/35",
  amber: "from-amber-500/20 to-amber-500/40",
  red: "from-red-500/20 to-red-500/40",
};

const toneEdge: Record<BarTone, string> = {
  blue: "bg-blue-500",
  violet: "bg-violet-500",
  emerald: "bg-emerald-500",
  amber: "bg-amber-500",
  red: "bg-red-500",
};

const healthTone: Record<BillingHealth, BarTone> = {
  green: "emerald",
  yellow: "amber",
  red: "red",
};

function usageTone(percent: number, base: BarTone): BarTone {
  if (percent >= 80) return "red";
  if (percent >= 60) return "amber";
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

// 沉浸式进度条：渐变填充铺满单元格背景，文字浮在填充层之上。
function MetricBar({ percent, tone, left, right, className }: { percent: number; tone: BarTone; left: ReactNode; right?: ReactNode; className?: string }) {
  const width = Math.max(0, Math.min(100, percent));
  return (
    <div className={cn("relative h-6 min-w-[132px] overflow-hidden rounded-md bg-secondary/50", className)}>
      <div
        className={cn("absolute inset-y-0 left-0 bg-gradient-to-r transition-[width] duration-500 ease-out", toneFill[tone])}
        style={{ width: `${width}%` }}
      />
      <div className={cn("absolute inset-y-0 w-[2px] rounded-full transition-[left] duration-500 ease-out", toneEdge[tone])} style={{ left: `calc(${width}% - 1px)` }} />
      <div className="relative flex h-full items-center justify-between gap-2 px-2">
        <span className="truncate font-mono text-[11px] leading-none text-foreground/85">{left}</span>
        {right !== undefined ? <span className="shrink-0 font-mono text-[11px] font-semibold leading-none tabular-nums text-foreground">{right}</span> : null}
      </div>
    </div>
  );
}

// 用 memo + onlineSet useMemo（review-P2 #46）：原实现每次 render 都 new Set，
// 且整个函数未 memo，高频推送时表格视图每帧都重算 formatBytes 等。
function HomeNodeTableComponent({ nodes, liveData }: HomeNodeTableProps) {
  const { t } = useLang();
  const onlineSet = useMemo(() => new Set(liveData.online), [liveData.online]);
  const [renderedAt, setRenderedAt] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setRenderedAt(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);
  const copy = {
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
    online: t("home.table.online"),
    offline: t("home.table.offline"),
    day: t("home.table.day"),
    free: t("home.card.free"),
    expired: t("home.card.expired"),
  };

  return (
    <Card className="border-border/60 bg-card/80 shadow-sm">
      <CardContent className="p-0">
        <div className="border-b border-border/40 px-5 py-4">
          <div className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
            <ArrowUpDown className="h-4 w-4" />
            {copy.tableView}
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-[1280px] w-full border-collapse whitespace-nowrap text-sm">
            <thead className="bg-secondary/40 text-left text-xs uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="px-4 py-2">{copy.node}</th>
                <th className="px-4 py-2">{copy.region}</th>
                <th className="px-4 py-2">{copy.status}</th>
                <th className="px-4 py-2">CPU</th>
                <th className="px-4 py-2">{copy.memory}</th>
                <th className="px-4 py-2">{copy.disk}</th>
                <th className="px-4 py-2">{copy.speed}</th>
                <th className="px-4 py-2">{copy.traffic}</th>
                <th className="px-4 py-2">{copy.billing}</th>
                <th className="px-4 py-2">{copy.expiry}</th>
                <th className="px-4 py-2">{copy.uptime}</th>
              </tr>
            </thead>
            <tbody>
              {nodes.map((node) => {
                const record = liveData.data[node.uuid];
                const online = onlineSet.has(node.uuid);
                const trafficUsed = (record?.network.totalUp ?? 0) + (record?.network.totalDown ?? 0);
                const trafficPercent = node.traffic_limit > 0 ? (trafficUsed / Math.max(node.traffic_limit, 1)) * 100 : 0;
                const memPercent = record && node.mem_total > 0 ? (record.ram.used / node.mem_total) * 100 : 0;
                const diskPercent = record && node.disk_total > 0 ? (record.disk.used / node.disk_total) * 100 : 0;
                const cpuUsage = record?.cpu.usage ?? 0;
                const billingCycle = node.billing_cycle || 30;
                const daysLeft = node.expired_at ? Math.ceil((new Date(node.expired_at).getTime() - renderedAt) / (1000 * 60 * 60 * 24)) : 0;
                const remainingPercent = billingCycle === -1 ? 100 : Math.max(0, Math.min(100, (daysLeft / Math.max(billingCycle, 1)) * 100));
                const billingHealth = getBillingHealth(daysLeft, billingCycle);

                return (
                  <tr key={node.uuid} className="border-b border-border/40 transition-colors hover:bg-secondary/20">
                    <td className="px-4 py-2">
                      <div className="flex items-center gap-2">
                        <span>{node.region || "🌐"}</span>
                        <Link className="font-medium text-foreground hover:text-primary" to={`/instance/${node.uuid}`}>
                          {node.name || node.uuid.slice(0, 8)}
                        </Link>
                      </div>
                    </td>
                    <td className="px-4 py-2 text-muted-foreground">{node.group || node.region || "-"}</td>
                    <td className="px-4 py-2">
                      <Badge variant={online ? "secondary" : "destructive"} className={online ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" : ""}>
                        {online ? copy.online : copy.offline}
                      </Badge>
                    </td>
                    <td className="px-4 py-2">
                      {record ? (
                        <MetricBar className="min-w-[96px]" percent={cpuUsage} tone={usageTone(cpuUsage, "blue")} left="CPU" right={`${cpuUsage.toFixed(1)}%`} />
                      ) : (
                        "-"
                      )}
                    </td>
                    <td className="px-4 py-2">
                      {record ? (
                        <MetricBar
                          className="min-w-[180px]"
                          percent={memPercent}
                          tone={usageTone(memPercent, "violet")}
                          left={`${formatBytes(record.ram.used)} / ${formatBytes(node.mem_total)}`}
                          right={`${memPercent.toFixed(0)}%`}
                        />
                      ) : (
                        formatBytes(node.mem_total)
                      )}
                    </td>
                    <td className="px-4 py-2">
                      {record ? (
                        <MetricBar
                          className="min-w-[180px]"
                          percent={diskPercent}
                          tone={usageTone(diskPercent, "emerald")}
                          left={`${formatBytes(record.disk.used)} / ${formatBytes(node.disk_total)}`}
                          right={`${diskPercent.toFixed(0)}%`}
                        />
                      ) : (
                        formatBytes(node.disk_total)
                      )}
                    </td>
                    <td className="px-4 py-2">{record ? `↑ ${formatSpeed(record.network.up)} · ↓ ${formatSpeed(record.network.down)}` : "-"}</td>
                    <td className="px-4 py-2">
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
                        "-"
                      )}
                    </td>
                    <td className="px-4 py-2">{node.price > 0 ? `${node.currency || "$"}${node.price}` : copy.free}</td>
                    <td className="px-4 py-2">
                      {node.expired_at ? (
                        <MetricBar
                          className="min-w-[130px]"
                          percent={remainingPercent}
                          tone={healthTone[billingHealth]}
                          left={daysLeft > 0 ? `${Math.round(remainingPercent)}%` : undefined}
                          right={daysLeft > 0 ? `${daysLeft} ${copy.day}` : copy.expired}
                        />
                      ) : (
                        "-"
                      )}
                    </td>
                    <td className="px-4 py-2">{record ? formatUptime(record.uptime) : "-"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  );
}

export const HomeNodeTable = memo(HomeNodeTableComponent);
HomeNodeTable.displayName = "HomeNodeTable";
