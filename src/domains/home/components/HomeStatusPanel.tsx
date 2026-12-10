import { memo, useEffect, useState } from "react";
import { Activity, ArrowDownUp, CheckCircle2, Clock3, Globe2 } from "lucide-react";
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

function StatusTile({
  label,
  value,
  sub,
  icon,
  accentClass,
  barPercent,
  className,
}: {
  label: string;
  value: React.ReactNode;
  sub?: React.ReactNode;
  icon: React.ReactNode;
  accentClass: string;
  barPercent?: number;
  className?: string;
}) {
  return (
    <div className={cn("wm-card flex flex-col justify-between rounded-xl border border-border/85 bg-card px-3.5 py-2.5", className)}>
      <div className="flex items-center justify-between gap-2">
        <span className="truncate text-[11px] font-medium tracking-wide text-muted-foreground">
          {label}
        </span>
        <span className={cn("inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md", accentClass)}>
          {icon}
        </span>
      </div>
      <div className="mt-1.5 flex items-baseline justify-between gap-2">
        <div className="min-w-0 font-mono text-xs font-semibold tracking-tight tabular-nums text-foreground sm:truncate sm:text-[15px]">
          {value}
        </div>
        {sub ? <div className="shrink-0 font-mono text-[11px] tabular-nums text-muted-foreground">{sub}</div> : null}
      </div>
      {barPercent !== undefined ? (
        <div className="mt-2 h-1 overflow-hidden rounded-full bg-secondary">
          <div
            className="h-full rounded-full bg-emerald-500 transition-[width] duration-500 ease-out"
            style={{ width: `${Math.max(0, Math.min(100, barPercent))}%` }}
          />
        </div>
      ) : null}
    </div>
  );
}

// 时钟独立成小组件：每秒只重渲这一张卡片，不再带动整个面板；后台标签页暂停 1s 定时器。
function CurrentTimeCard({ label }: { label: string }) {
  const [currentTime, setCurrentTime] = useState(() => new Date().toLocaleTimeString());

  useEffect(() => {
    let timer: number | undefined;

    const start = () => {
      if (timer !== undefined) return;
      timer = window.setInterval(() => {
        setCurrentTime(new Date().toLocaleTimeString());
      }, 1000);
    };

    const stop = () => {
      if (timer === undefined) return;
      window.clearInterval(timer);
      timer = undefined;
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        stop();
      } else {
        setCurrentTime(new Date().toLocaleTimeString());
        start();
      }
    };

    if (typeof document === "undefined" || !document.hidden) {
      start();
    }
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      stop();
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, []);

  return (
    <StatusTile
      label={label}
      value={currentTime}
      icon={<Clock3 className="h-3.5 w-3.5" />}
      accentClass="bg-primary/12 text-primary"
      className="col-span-2 md:col-span-1"
    />
  );
}

export const HomeStatusPanel = memo(function HomeStatusPanel(props: HomeStatusPanelProps) {
  const { t } = useLang();
  const onlineRatio = props.total > 0 ? Math.round((props.online / props.total) * 100) : 0;

  return (
    <section className="grid grid-cols-2 gap-2.5 md:grid-cols-3 xl:grid-cols-5">
      <StatusTile
        label={t("home.status.onlineNodes")}
        value={
          <span>
            <span className="text-emerald-600 dark:text-emerald-400">{props.online}</span>
            <span className="mx-1 text-muted-foreground/60">/</span>
            <span>{props.total}</span>
          </span>
        }
        sub={`${onlineRatio}%`}
        barPercent={onlineRatio}
        icon={<CheckCircle2 className="h-3.5 w-3.5" />}
        accentClass="bg-emerald-500/12 text-emerald-600 dark:text-emerald-400"
      />
      <StatusTile
        label={t("home.status.onlineRegions")}
        value={String(props.onlineRegions)}
        icon={<Globe2 className="h-3.5 w-3.5" />}
        accentClass="bg-violet-500/12 text-violet-600 dark:text-violet-400"
      />
      <StatusTile
        label={t("home.status.realtimeSpeed")}
        value={
          <span className="flex flex-col gap-0.5 sm:inline-flex sm:flex-row sm:items-center sm:gap-1.5">
            <span className="text-emerald-600 dark:text-emerald-400">↑{formatSpeed(props.speedUp)}</span>
            <span className="hidden text-muted-foreground/45 sm:inline">/</span>
            <span className="text-primary">↓{formatSpeed(props.speedDown)}</span>
          </span>
        }
        icon={<ArrowDownUp className="h-3.5 w-3.5" />}
        accentClass="bg-cyan-500/12 text-cyan-600 dark:text-cyan-400"
      />
      <StatusTile
        label={t("home.status.traffic")}
        value={
          <span className="flex flex-col gap-0.5 sm:inline-flex sm:flex-row sm:items-center sm:gap-1.5">
            <span>↑{formatBytes(props.totalUp)}</span>
            <span className="hidden text-muted-foreground/45 sm:inline">/</span>
            <span>↓{formatBytes(props.totalDown)}</span>
          </span>
        }
        icon={<Activity className="h-3.5 w-3.5" />}
        accentClass="bg-amber-500/12 text-amber-600 dark:text-amber-400"
      />
      <CurrentTimeCard label={t("home.status.currentTime")} />
    </section>
  );
});
