import { Link } from "react-router-dom";
import { ArrowUpDown } from "lucide-react";
import type { LiveData, NodeBasicInfo } from "../types";
import { formatBytes, formatSpeed, formatUptime } from "@/shared/utils/format";
import { Card, CardContent } from "@/shared/ui/Card";
import { Badge } from "@/shared/ui/Badge";
import { useLang } from "@/shared/i18n/LangProvider";

type HomeNodeTableProps = {
  nodes: NodeBasicInfo[];
  liveData: LiveData;
};

export function HomeNodeTable({ nodes, liveData }: HomeNodeTableProps) {
  const { lang } = useLang();
  const onlineSet = new Set(liveData.online);
  const copy = lang === "zh"
    ? {
        tableView: "表格视图",
        node: "节点",
        region: "地区",
        status: "状态",
        memory: "内存",
        disk: "磁盘",
        speed: "网速",
        traffic: "流量",
        billing: "账单",
        expiry: "到期",
        uptime: "运行时长",
        free: "免费",
        expired: "已到期",
        day: "天",
        online: "在线",
        offline: "离线",
      }
    : {
        tableView: "Table view",
        node: "Node",
        region: "Region",
        status: "Status",
        memory: "Memory",
        disk: "Disk",
        speed: "Speed",
        traffic: "Traffic",
        billing: "Billing",
        expiry: "Expiry",
        uptime: "Uptime",
        free: "Free",
        expired: "Expired",
        day: "d",
        online: "Online",
        offline: "Offline",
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
          <table className="min-w-[1080px] w-full border-collapse text-sm">
            <thead className="bg-secondary/40 text-left text-xs uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="px-4 py-3">{copy.node}</th>
                <th className="px-4 py-3">{copy.region}</th>
                <th className="px-4 py-3">{copy.status}</th>
                <th className="px-4 py-3">CPU</th>
                <th className="px-4 py-3">{copy.memory}</th>
                <th className="px-4 py-3">{copy.disk}</th>
                <th className="px-4 py-3">{copy.speed}</th>
                <th className="px-4 py-3">{copy.traffic}</th>
                <th className="px-4 py-3">{copy.billing}</th>
                <th className="px-4 py-3">{copy.expiry}</th>
                <th className="px-4 py-3">{copy.uptime}</th>
              </tr>
            </thead>
            <tbody>
              {nodes.map((node) => {
                const record = liveData.data[node.uuid];
                const online = onlineSet.has(node.uuid);
                const trafficUsed = (record?.network.totalUp ?? 0) + (record?.network.totalDown ?? 0);
                const daysLeft = node.expired_at ? Math.ceil((new Date(node.expired_at).getTime() - Date.now()) / (1000 * 60 * 60 * 24)) : 0;

                return (
                  <tr key={node.uuid} className="border-b border-border/40 transition-colors hover:bg-secondary/20">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <span>{node.region || "🌐"}</span>
                        <Link className="font-medium text-foreground hover:text-primary" to={`/instance/${node.uuid}`}>
                          {node.name}
                        </Link>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">{node.group || node.region || "-"}</td>
                    <td className="px-4 py-3">
                      <Badge variant={online ? "secondary" : "destructive"} className={online ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" : ""}>
                        {online ? copy.online : copy.offline}
                      </Badge>
                    </td>
                    <td className="px-4 py-3">{record ? `${record.cpu.usage.toFixed(1)}%` : "-"}</td>
                    <td className="px-4 py-3">{record ? `${formatBytes(record.ram.used)} / ${formatBytes(node.mem_total)}` : formatBytes(node.mem_total)}</td>
                    <td className="px-4 py-3">{record ? `${formatBytes(record.disk.used)} / ${formatBytes(node.disk_total)}` : formatBytes(node.disk_total)}</td>
                    <td className="px-4 py-3">{record ? `↑ ${formatSpeed(record.network.up)} · ↓ ${formatSpeed(record.network.down)}` : "-"}</td>
                    <td className="px-4 py-3">{record ? formatBytes(trafficUsed) : "-"}</td>
                    <td className="px-4 py-3">{node.price > 0 ? `${node.currency || "$"}${node.price}` : copy.free}</td>
                    <td className="px-4 py-3">{daysLeft > 0 ? `${daysLeft} ${copy.day}` : node.expired_at ? copy.expired : "-"}</td>
                    <td className="px-4 py-3">{record ? formatUptime(record.uptime) : "-"}</td>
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
