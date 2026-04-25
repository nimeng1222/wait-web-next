import { MonitorSmartphone } from "lucide-react";
import { Badge } from "@/shared/ui/Badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/Card";
import { formatBytes } from "@/shared/utils/format";
import type { AdminClient } from "../types";

type AdminClientDetailPanelProps = {
  activeClient: AdminClient | null;
  lang: "zh" | "en";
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
  };
  formatBillingCycle: (days: number, lang: "zh" | "en") => string;
  formatDisplayDate: (value: string | null | undefined, lang: "zh" | "en") => string;
};

function DetailLine({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-border/60 bg-background/70 p-4">
      <div className="text-[11px] uppercase tracking-[0.2em] text-muted-foreground">{label}</div>
      <div className="mt-2 break-all text-sm font-semibold text-foreground">{value}</div>
    </div>
  );
}

export function AdminClientDetailPanel({
  activeClient,
  lang,
  copy,
  formatBillingCycle,
  formatDisplayDate,
}: AdminClientDetailPanelProps) {
  return (
    <Card className="border-border/60 bg-card/70 shadow-sm backdrop-blur">
      <CardHeader>
        <div className="flex items-center gap-2 text-sm font-medium text-primary">
          <MonitorSmartphone className="h-4 w-4" />
          {lang === "zh" ? "Client Detail" : "Client detail"}
        </div>
        <CardTitle className="text-xl">{copy.nodeDetail}</CardTitle>
        <CardDescription>{copy.nodeDetailDesc}</CardDescription>
      </CardHeader>
      <CardContent>
        {activeClient ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <DetailLine label="UUID" value={activeClient.uuid} />
            <DetailLine label={copy.os} value={activeClient.os || "Unknown"} />
            <DetailLine label="CPU" value={`${activeClient.cpu_name || "Unknown"}${activeClient.cpu_cores > 0 ? ` x${activeClient.cpu_cores}` : ""}`} />
            <DetailLine label={copy.arch} value={activeClient.arch || "Unknown"} />
            <DetailLine label={copy.virtualization} value={activeClient.virtualization || "Unknown"} />
            <DetailLine label="GPU" value={activeClient.gpu_name || "Unknown"} />
            <DetailLine label={copy.memory} value={formatBytes(activeClient.mem_total)} />
            <DetailLine label={copy.disk} value={formatBytes(activeClient.disk_total)} />
            <DetailLine label="IPv4" value={activeClient.ipv4 || "—"} />
            <DetailLine label="IPv6" value={activeClient.ipv6 || "—"} />
            <DetailLine label={copy.publicRemark} value={activeClient.public_remark || "—"} />
            <DetailLine label={copy.purchaseDate} value={formatDisplayDate(activeClient.purchase_date, lang)} />
            <DetailLine label={copy.expiryDate} value={formatDisplayDate(activeClient.expired_at, lang)} />
            <div className="rounded-2xl border border-border/60 bg-background/70 p-4">
              <div className="text-[11px] uppercase tracking-[0.2em] text-muted-foreground">{copy.billingStatus}</div>
              <div className="mt-2 flex items-center gap-2">
                <Badge variant="outline">{activeClient.group || copy.ungrouped}</Badge>
                <span className="text-sm font-semibold text-foreground">
                  {activeClient.price > 0
                    ? `${activeClient.currency || "$"}${activeClient.price.toFixed(2)} / ${formatBillingCycle(activeClient.billing_cycle, lang)}`
                    : copy.free}
                </span>
              </div>
            </div>
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-border/60 px-4 py-12 text-center text-sm text-muted-foreground">
            {copy.noDetail}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
