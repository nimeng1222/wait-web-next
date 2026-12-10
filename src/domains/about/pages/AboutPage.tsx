import { useEffect, useState } from "react";
import { LayoutDashboard, Package2, ShieldCheck } from "lucide-react";

import { useAppState } from "@/app/providers/AppStateProvider";
import { useLang } from "@/shared/i18n/LangProvider";
import { AlertBanner } from "@/shared/ui/AlertBanner";
import { Badge } from "@/shared/ui/Badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/Card";
import { LoadingView } from "@/shared/ui/LoadingView";
import { StatCard, StatCardSmall } from "@/shared/ui/StatCard";
import { fetchVersion, type VersionPayload } from "../api";

export function AboutPage() {
  const { t } = useLang();
  const { publicInfo } = useAppState();
  const [version, setVersion] = useState<VersionPayload | null>(null);
  const [error, setError] = useState<string | null>(null);

  const copy = {
    loadingTitle: t("about.loading.title"),
    loadingDesc: t("about.loading.desc"),
    loadError: t("about.loadError"),
    headerLabel: t("about.header.label"),
    headerTitle: t("about.header.title"),
    headerDesc: t("about.header.desc"),
    siteName: t("about.siteName"),
    version: t("about.version"),
    buildHash: t("about.buildHash"),
    siteOverviewLabel: t("about.siteOverview.label"),
    siteOverviewTitle: t("about.siteOverview.title"),
    siteOverviewDesc: t("about.siteOverview.desc"),
    desc: t("about.desc"),
    theme: t("about.theme"),
    privateSite: t("about.privateSite"),
    oauth: t("about.oauth"),
    recordPreserve: t("about.recordPreserve"),
    pingRecordPreserve: t("about.pingRecordPreserve"),
    enabled: t("about.enabled"),
    disabled: t("about.disabled"),
    hours: t("about.hours"),
    ossLabel: t("about.oss.label"),
    ossTitle: t("about.oss.title"),
    ossDesc: t("about.oss.desc"),
    mitGroup: t("about.group.mit"),
    goGroup: t("about.group.go"),
  };

  const licenseGroups = [
    {
      name: copy.mitGroup,
      // review-2026-11-30: removed unused xterm dependency; review-2026-12-10: removed unused next-themes
      items: ["React", "React Router", "Vite", "TypeScript", "lucide-react"],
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
          <StatCard label={copy.siteName} valueClassName="text-lg">{publicInfo?.sitename || "wait"}</StatCard>
          <StatCard label={copy.version} valueClassName="text-lg">{version?.version || "unknown"}</StatCard>
          <StatCard label={copy.buildHash} valueClassName="font-mono text-sm" className="sm:col-span-2 lg:col-span-1">{version?.hash || "unknown"}</StatCard>
        </CardContent>
      </Card>

      {error ? <AlertBanner variant="error">{error}</AlertBanner> : null}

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
              <StatCardSmall key={item.label} label={item.label} value={item.value} />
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
