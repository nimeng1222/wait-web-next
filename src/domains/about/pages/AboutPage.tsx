import { useEffect, useState } from "react";
import { LayoutDashboard, Package2, ShieldCheck } from "lucide-react";

import { useAppState } from "@/app/providers/AppStateProvider";
import { useLang } from "@/shared/i18n/LangProvider";
import { Badge } from "@/shared/ui/Badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/Card";
import { LoadingView } from "@/shared/ui/LoadingView";
import { fetchVersion, type VersionPayload } from "../api";

export function AboutPage() {
  const { lang } = useLang();
  const { publicInfo } = useAppState();
  const [version, setVersion] = useState<VersionPayload | null>(null);
  const [error, setError] = useState<string | null>(null);

  const copy = lang === "zh"
    ? {
        loadingTitle: "正在加载关于页",
        loadingDesc: "正在读取站点版本与公开配置摘要。",
        loadError: "加载版本信息失败",
        headerLabel: "关于",
        headerTitle: "关于",
        headerDesc: "查看当前部署环境、版本摘要与开源依赖概览。",
        siteName: "站点名称",
        version: "版本",
        buildHash: "构建哈希",
        siteOverviewLabel: "站点摘要",
        siteOverviewTitle: "站点摘要",
        siteOverviewDesc: "直接展示公开配置里的关键状态，便于快速核对部署环境。",
        desc: "描述",
        theme: "主题",
        privateSite: "私有站点",
        oauth: "OAuth",
        recordPreserve: "记录保留",
        pingRecordPreserve: "Ping 记录保留",
        enabled: "已启用",
        disabled: "未启用",
        hours: "小时",
        ossLabel: "开源依赖",
        ossTitle: "开源依赖摘要",
        ossDesc: "保留精简摘要，集中展示当前站点依赖概览。",
        mitGroup: "MIT / UI & Tooling",
        goGroup: "Go 后端依赖",
      }
    : {
        loadingTitle: "Loading About",
        loadingDesc: "Reading site version and public configuration summary.",
        loadError: "Failed to load version info",
        headerLabel: "About",
        headerTitle: "About",
        headerDesc: "View deployment environment, version summary, and open source dependency overview.",
        siteName: "Site Name",
        version: "Version",
        buildHash: "Build Hash",
        siteOverviewLabel: "Site Overview",
        siteOverviewTitle: "Site Summary",
        siteOverviewDesc: "Displays key status from public config for quick deployment verification.",
        desc: "Description",
        theme: "Theme",
        privateSite: "Private Site",
        oauth: "OAuth",
        recordPreserve: "Record Retention",
        pingRecordPreserve: "Ping Record Retention",
        enabled: "Enabled",
        disabled: "Disabled",
        hours: "hours",
        ossLabel: "Dependencies",
        ossTitle: "Open Source Dependencies",
        ossDesc: "Condensed summary of current site dependencies.",
        mitGroup: "MIT / UI & Tooling",
        goGroup: "Go Backend Dependencies",
      };

  const licenseGroups = [
    {
      name: copy.mitGroup,
      items: ["React", "React Router", "Vite", "TypeScript", "xterm", "lucide-react", "next-themes"],
    },
    {
      name: copy.goGroup,
      items: ["gin-gonic/gin", "gorm", "gorilla/websocket", "spf13/cobra", "pquerna/otp"],
    },
  ];

  useEffect(() => {
    let cancelled = false;

    void fetchVersion()
      .then((payload) => {
        if (!cancelled) {
          setVersion(payload);
        }
      })
      .catch((cause) => {
        if (!cancelled) {
          setError(cause instanceof Error ? cause.message : copy.loadError);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [copy.loadError]);

  if (!version && !error) {
    return <LoadingView title={copy.loadingTitle} description={copy.loadingDesc} />;
  }

  return (
    <div className="grid gap-6">
      <Card className="border-border/60 bg-card/70 shadow-sm backdrop-blur">
        <CardHeader>
          <div className="text-sm font-medium text-primary">{copy.headerLabel}</div>
          <CardTitle className="mt-2 text-3xl">{copy.headerTitle}</CardTitle>
          <CardDescription className="mt-2">{copy.headerDesc}</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div className="rounded-2xl border border-border/60 bg-background/70 p-4">
            <div className="text-xs uppercase tracking-wide text-muted-foreground">{copy.siteName}</div>
            <div className="mt-2 text-lg font-semibold text-foreground">{publicInfo?.sitename || "wait"}</div>
          </div>
          <div className="rounded-2xl border border-border/60 bg-background/70 p-4">
            <div className="text-xs uppercase tracking-wide text-muted-foreground">{copy.version}</div>
            <div className="mt-2 text-lg font-semibold text-foreground">{version?.version || "unknown"}</div>
          </div>
          <div className="rounded-2xl border border-border/60 bg-background/70 p-4 sm:col-span-2 lg:col-span-1">
            <div className="text-xs uppercase tracking-wide text-muted-foreground">{copy.buildHash}</div>
            <div className="mt-2 font-mono text-sm font-semibold text-foreground">{version?.hash || "unknown"}</div>
          </div>
        </CardContent>
      </Card>

      {error ? <div className="rounded-2xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">{error}</div> : null}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
        <Card className="border-border/60 bg-card/70 shadow-sm backdrop-blur">
          <CardHeader>
            <div className="flex items-center gap-2 text-sm font-medium text-primary">
              <LayoutDashboard className="h-4 w-4" />
              {copy.siteOverviewLabel}
            </div>
            <CardTitle className="text-xl">{copy.siteOverviewTitle}</CardTitle>
            <CardDescription>{copy.siteOverviewDesc}</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-2">
            {[
              { label: copy.desc, value: typeof publicInfo?.description === "string" && publicInfo.description.trim() ? publicInfo.description : "—" },
              { label: copy.theme, value: typeof publicInfo?.theme === "string" && publicInfo.theme.trim() ? publicInfo.theme : "default" },
              { label: copy.privateSite, value: publicInfo?.private_site ? copy.enabled : copy.disabled },
              { label: copy.oauth, value: publicInfo?.oauth_enable ? publicInfo.oauth_provider || copy.enabled : copy.disabled },
              { label: copy.recordPreserve, value: typeof publicInfo?.record_preserve_time === "number" ? `${publicInfo.record_preserve_time} ${copy.hours}` : "—" },
              { label: copy.pingRecordPreserve, value: typeof publicInfo?.ping_record_preserve_time === "number" ? `${publicInfo.ping_record_preserve_time} ${copy.hours}` : "—" },
            ].map((item) => (
              <div key={item.label} className="rounded-2xl border border-border/60 bg-background/70 p-4">
                <div className="text-[11px] uppercase tracking-[0.2em] text-muted-foreground">{item.label}</div>
                <div className="mt-2 text-sm font-semibold text-foreground">{item.value}</div>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card className="border-border/60 bg-card/70 shadow-sm backdrop-blur">
          <CardHeader>
            <div className="flex items-center gap-2 text-sm font-medium text-primary">
              <Package2 className="h-4 w-4" />
              {copy.ossLabel}
            </div>
            <CardTitle className="text-xl">{copy.ossTitle}</CardTitle>
            <CardDescription>{copy.ossDesc}</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4">
            {licenseGroups.map((group) => (
              <div key={group.name} className="rounded-2xl border border-border/60 bg-background/70 p-4">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-primary" />
                  <strong className="text-sm text-foreground">{group.name}</strong>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {group.items.map((item) => (
                    <Badge key={item} variant="outline">{item}</Badge>
                  ))}
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
