import { MonitorSmartphone } from "lucide-react";
import { Badge } from "@/shared/ui/Badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/Card";
import { EmptyState } from "@/shared/ui/EmptyState";
import { StatCardSmall } from "@/shared/ui/StatCard";
import { formatBytes } from "@/shared/utils/format";
import type { AdminClient } from "../types";

type AdminClientDetailPanelProps = {
  activeClient: AdminClient | null;
  t: (key: string) => string;
  copy: {
    nodeDetail: string;
    nodeDetailDesc: string;
    noDetail: string;
    os: string;
    arch: string;
    virtualization: string;
    memory: string;
    disk: string;
    publicRemark: string;
    purchaseDate: string;
    expiryDate: string;
    billingStatus: string;
    ungrouped: string;
    free: string;
    clientDetail: string;
  };
  formatBillingCycle: (days: number, t: (key: string) => string) => string;
  formatDisplayDate: (value: string | null | undefined, t: (key: string) => string) => string;
};

export function AdminClientDetailPanel({
  activeClient,
  t,
  copy,
  formatBillingCycle,
  formatDisplayDate,
}: AdminClientDetailPanelProps) {
  return (
    <Card>
      <CardHeader>
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-primary">
          <MonitorSmartphone className="h-3.5 w-3.5" />
          {t("adminClients.clientDetail")}
        </div>
        <CardTitle className="text-xl">{copy.nodeDetail}</CardTitle>
        <CardDescription>{copy.nodeDetailDesc}</CardDescription>
      </CardHeader>
      <CardContent>
        {activeClient ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <StatCardSmall label="UUID" value={activeClient.uuid} />
            <StatCardSmall label={copy.os} value={activeClient.os || "Unknown"} />
            <StatCardSmall label="CPU" value={`${activeClient.cpu_name || "Unknown"}${activeClient.cpu_cores > 0 ? ` x${activeClient.cpu_cores}` : ""}`} />
            <StatCardSmall label={copy.arch} value={activeClient.arch || "Unknown"} />
            <StatCardSmall label={copy.virtualization} value={activeClient.virtualization || "Unknown"} />
            <StatCardSmall label="GPU" value={activeClient.gpu_name || "Unknown"} />
            <StatCardSmall label={copy.memory} value={formatBytes(activeClient.mem_total)} />
            <StatCardSmall label={copy.disk} value={formatBytes(activeClient.disk_total)} />
            <StatCardSmall label="IPv4" value={activeClient.ipv4 || "—"} />
            <StatCardSmall label="IPv6" value={activeClient.ipv6 || "—"} />
            <StatCardSmall label={copy.publicRemark} value={activeClient.public_remark || "—"} />
            <StatCardSmall label={copy.purchaseDate} value={formatDisplayDate(activeClient.purchase_date, t)} />
            <StatCardSmall label={copy.expiryDate} value={formatDisplayDate(activeClient.expired_at, t)} />
            <div className="wm-surface-subtle rounded-xl border border-border/80 px-3.5 py-3">
              <div className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">{copy.billingStatus}</div>
              <div className="mt-1.5 flex items-center gap-2">
                <Badge variant="outline">{activeClient.group || copy.ungrouped}</Badge>
                <span className="font-mono text-xs font-semibold tabular-nums text-foreground sm:text-sm">
                  {activeClient.price > 0
                    ? `${activeClient.currency || "$"}${activeClient.price.toFixed(2)} / ${formatBillingCycle(activeClient.billing_cycle, t)}`
                    : copy.free}
                </span>
              </div>
            </div>
          </div>
        ) : (
          <EmptyState>{copy.noDetail}</EmptyState>
        )}
      </CardContent>
    </Card>
  );
}
