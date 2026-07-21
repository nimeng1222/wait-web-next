import { memo, useEffect, useState } from "react";
import { Activity, CheckCircle2, Clock3, Globe2, Upload } from "lucide-react";
import { formatBytes, formatSpeed } from "@/shared/utils/format";
import { cn } from "@/shared/utils/cn";
import { useLang } from "@/shared/i18n/LangProvider";

type HomeStatusPanelProps = {
  online: number;
  total: number;
  onlineRegions: number;
  totalUp: number;
  totalDown: number;
  speedUp: number;
  speedDown: number;
};

function StatusMetricCard({ label, value, icon, accentClass }: { label: string; value: string; icon: React.ReactNode; accentClass: string }) {
  return (
    <div className="flex items-center gap-2 rounded-xl border border-border/60 bg-card/70 px-3 py-2 shadow-sm backdrop-blur sm:gap-3 sm:px-3.5 sm:py-2.5">
      <div className={cn("inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg sm:h-9 sm:w-9", accentClass)}>{icon}</div>
      <div className="min-w-0">
        <div className="text-[10px] leading-tight text-muted-foreground sm:text-xs">{label}</div>
        <div className="mt-0.5 truncate text-sm font-semibold tracking-tight text-foreground sm:text-base">{value}</div>
      </div>
    </div>
  );
}

const statusCards = [
  { key: "currentTime", label: "当前时间", icon: <Clock3 className="h-4 w-4" />, accentClass: "bg-blue-500/10 text-blue-600 dark:text-blue-400" },
  { key: "currentOnline", label: "在线节点", icon: <CheckCircle2 className="h-4 w-4" />, accentClass: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" },
  { key: "regionOverview", label: "在线地区", icon: <Globe2 className="h-4 w-4" />, accentClass: "bg-violet-500/10 text-violet-600 dark:text-violet-400" },
  { key: "trafficOverview", label: "总流量", icon: <Activity className="h-4 w-4" />, accentClass: "bg-amber-500/10 text-amber-600 dark:text-amber-400" },
  { key: "networkSpeed", label: "实时网速", icon: <Upload className="h-4 w-4" />, accentClass: "bg-cyan-500/10 text-cyan-600 dark:text-cyan-400" },
] as const;

function getStatusValue(key: (typeof statusCards)[number]["key"], props: HomeStatusPanelProps) {
  switch (key) {
    case "currentOnline":
      return `${props.online} / ${props.total}`;
    case "regionOverview":
      return String(props.onlineRegions);
    case "trafficOverview":
      return `↑ ${formatBytes(props.totalUp)} / ↓ ${formatBytes(props.totalDown)}`;
    case "networkSpeed":
      return `↑ ${formatSpeed(props.speedUp)} / ↓ ${formatSpeed(props.speedDown)}`;
    default:
      return "";
  }
}

// 时钟独立成小组件：每秒只重渲这一张卡片，不再带动整个面板。
function CurrentTimeCard({ label }: { label: string }) {
  const [currentTime, setCurrentTime] = useState(() => new Date().toLocaleTimeString());

  useEffect(() => {
    const timer = window.setInterval(() => {
      setCurrentTime(new Date().toLocaleTimeString());
    }, 1000);

    return () => {
      window.clearInterval(timer);
    };
  }, []);

  return <StatusMetricCard label={label} value={currentTime} icon={statusCards[0].icon} accentClass={statusCards[0].accentClass} />;
}

export const HomeStatusPanel = memo(function HomeStatusPanel(props: HomeStatusPanelProps) {
  const { t } = useLang();

  const cards = [
    { ...statusCards[1], label: t("home.status.onlineNodes") },
    { ...statusCards[2], label: t("home.status.onlineRegions") },
    { ...statusCards[3], label: t("home.status.traffic") },
    { ...statusCards[4], label: t("home.status.realtimeSpeed") },
  ];

  return (
    <div className="grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-5">
      <CurrentTimeCard label={t("home.status.currentTime")} />
      {cards.map((card) => (
        <StatusMetricCard key={card.key} label={card.label} value={getStatusValue(card.key, props)} icon={card.icon} accentClass={card.accentClass} />
      ))}
    </div>
  );
});
